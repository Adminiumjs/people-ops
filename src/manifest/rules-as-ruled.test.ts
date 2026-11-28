/**
 * The rules plan 81 ruled, read from the manifest as a stranger would (T04-13).
 * Each one fails the build if a later edit quietly undoes it.
 */
import { describe, expect, it } from "vitest";

import { LEAVE_KEPT_KEYS } from "../leave-core/leave-shape.ts";
import { buildManifest } from "./build.ts";
import { DIRECTORY, KEPT_REFS, ROLES } from "./roles.ts";
import { TABLES } from "./tables/index.ts";

type Limit = { readable?: string[]; writable?: string[]; rows?: Record<string, unknown> };
type Role = { key: string; screensOnly?: boolean; permissions: string[]; limits?: Record<string, Limit>; followsFrom?: unknown; invitedByApp?: string };

const roles = ROLES as unknown as Role[];
const table = (ref: string) => TABLES.find((t) => t.ref === ref)!;
const role = (key: string) => roles.find((r) => r.key === key)!;
const holds = (r: Role, ref: string, action: string) => r.permissions.includes(`table:@${ref}:${action}`);
const word = table("leave_requests").leave as { tables: Record<string, string> };
const LEAVE = ["leave_requests", ...LEAVE_KEPT_KEYS.map((key) => word.tables[key]!)];

describe("the tables", () => {
  it("are 43", () => {
    expect(TABLES).toHaveLength(43);
  });

  it("are all closed to a wildcard grant", () => {
    expect(TABLES.filter((t) => t.access !== "named").map((t) => t.ref)).toEqual([]);
  });

  it("never reach a leave table's person through a `via`", () => {
    for (const ref of LEAVE) expect(JSON.stringify(table(ref).belongs ?? []), ref).not.toContain('"via"');
  });

  it("give every leave table but the company's runs and the covers its own person column", () => {
    for (const ref of LEAVE.filter((r) => !["period_runs", "period_run_lines", "covers"].includes(r))) {
      expect(table(ref).columns.some((c) => c.ref === "person_user_id" && c.rules?.["staff"] === true), ref).toBe(true);
    }
  });

  it("hold no leave type on a notice: whoever is told must not learn it", () => {
    expect(table("notices").columns.map((c) => c.ref).filter((c) => /type/.test(c))).toEqual([]);
  });

  it("clear a manager's account with the link, so a stale role reaches nobody (S15k)", () => {
    expect(table("employees").columns.find((c) => c.ref === "manager_user_id")?.rules?.["copy"]).toEqual({ via: "manager_id", from: "user_id", mode: "always", follow: true, clearsWithLink: true });
  });
});

describe("the roles", () => {
  it("are the five ruled, all opening screens only", () => {
    expect(roles.map((r) => r.key)).toEqual(["starter", "employee", "manager", "hr", "confidential"]);
    expect(roles.filter((r) => r.screensOnly !== true)).toEqual([]);
  });

  it("are given by the door or follow the data as ruled", () => {
    expect([role("starter").invitedByApp, role("employee").invitedByApp]).toEqual(["before-start", "from-start"]);
    expect(role("manager").followsFrom).toEqual({ table: "employees", column: "manager_user_id", while: { column: "listed", in: [true] } });
    expect(buildManifest()["staffAccounts"]).toMatchObject({ table: "employees", identity: "user_id" });
  });

  it("let only HR manage people", () => {
    expect(roles.filter((r) => r.permissions.includes("people:@:manage")).map((r) => r.key)).toEqual(["hr"]);
  });

  it("give the accountant's report to HR alone (S6)", () => {
    expect(roles.filter((r) => r.permissions.includes("leave:@:report")).map((r) => r.key)).toEqual(["hr"]);
  });

  it("keep HR HR at the leave door: its role names the read of period runs, which no other role holds (S15x)", () => {
    expect(roles.filter((r) => holds(r, "period_runs", "read")).map((r) => r.key)).toEqual(["hr"]);
    expect(role("hr").permissions.filter((p) => p.includes("*"))).toEqual([]);
  });

  it("let no role but HR read manager_since, a staff reference, an account or a leaving date", () => {
    for (const r of roles.filter((x) => x.key !== "hr" && holds(x, "employees", "read"))) {
      const readable = r.limits?.["employees"]?.readable;
      expect(readable, r.key).toEqual(DIRECTORY);
      for (const name of ["manager_since", "staff_ref", "user_id", "manager_user_id", "left_on", "language"]) expect(readable, `${r.key}.${name}`).not.toContain(name);
    }
  });

  it("hold no generic update, delete or import on a leave request", () => {
    for (const r of roles) for (const action of ["update", "delete", "import", "*"]) expect(holds(r, "leave_requests", action), `${r.key} ${action}`).toBe(false);
  });

  it("write no kept table", () => {
    for (const r of roles) for (const ref of KEPT_REFS) for (const action of ["create", "update", "delete", "import", "*"]) expect(holds(r, ref, action), `${r.key} ${ref} ${action}`).toBe(false);
  });

  it("limit every read of a person's leave to their own rows, but for HR", () => {
    for (const r of roles.filter((x) => x.key !== "hr")) {
      for (const ref of LEAVE) if (holds(r, ref, "read")) expect(r.limits?.[ref]?.rows?.["read"], `${r.key} ${ref}`).toEqual({ reach: "own" });
    }
  });

  it("give a manager no table of a person's leave: team leave comes through the door", () => {
    for (const ref of LEAVE) expect(holds(role("manager"), ref, "read"), ref).toBe(false);
  });

  it("let a manager read the teams' limits and blocked periods, whole, and write neither (S31)", () => {
    for (const ref of ["absence_limits", "blocked_days"]) {
      expect(roles.filter((r) => holds(r, ref, "read")).map((r) => r.key), ref).toEqual(["manager", "hr"]);
      for (const action of ["create", "update", "delete", "import", "*"]) expect(holds(role("manager"), ref, action), `${ref} ${action}`).toBe(false);
      expect(role("manager").limits?.[ref], ref).toBeUndefined();
    }
  });

  it("keep sickness records and leaving cases with HR", () => {
    for (const ref of ["sick_records", "leaving_cases"]) expect(roles.filter((r) => holds(r, ref, "read")).map((r) => r.key), ref).toEqual(["hr"]);
  });

  it("keep confidential documents with the Confidential role alone", () => {
    expect(roles.filter((r) => holds(r, "confidential_documents", "read")).map((r) => r.key)).toEqual(["confidential"]);
  });

  it("keep a private detail from everyone but the person and HR", () => {
    expect(roles.filter((r) => holds(r, "employee_private", "read")).map((r) => r.key)).toEqual(["starter", "employee", "hr"]);
    for (const key of ["starter", "employee"]) expect(role(key).limits?.["employee_private"]?.rows?.["read"]).toEqual({ reach: "own" });
  });

  it("show a starter nothing about a colleague", () => {
    const starter = role("starter");
    expect(starter.limits?.["employees"]?.rows?.["read"]).toEqual({ reach: "own" });
    for (const ref of LEAVE) expect(holds(starter, ref, "read"), ref).toBe(false);
  });

  it("give a starter the company handbook, as published, and only their own documents (S25)", () => {
    for (const key of ["starter", "employee"]) {
      const one = role(key);
      expect(holds(one, "handbook", "read"), key).toBe(true);
      expect(one.limits?.["handbook_versions"]?.rows?.["read"], key).toEqual({ reach: "all", while: { column: "state", in: ["published"] } });
      expect(one.limits?.["documents"]?.rows?.["read"], key).toEqual({ reach: "own" });
      expect(holds(one, "handbook_versions", "update"), key).toBe(false);
    }
  });
});

describe("HR removes a team or a position (lane F's Found 30)", () => {
  it("is HR's alone, on departments and positions, and nothing they link to cascades", () => {
    for (const ref of ["departments", "positions"]) expect(roles.filter((r) => holds(r, ref, "delete")).map((r) => r.key), ref).toEqual(["hr"]);
    // The database refuses the delete while a row links to it: no link into either table removes or empties its rows.
    const links = TABLES.flatMap((t) => t.columns.filter((c) => c.references === "departments" || c.references === "positions").map((c) => `${t.ref}.${c.ref}`));
    expect(links.sort()).toEqual(["absence_limits.department_id", "blocked_days.department_id", "employees.position_id", "positions.department_id"]);
    expect(JSON.stringify(buildManifest())).not.toMatch(/onDelete|cascade/i);
  });
});
