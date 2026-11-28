/**
 * HR BRINGS PEOPLE IN FROM A FILE, THROUGH THE SHIPPED MANIFEST (A6, S15u).
 *
 * The app installed as it ships, with its own `personImport` block (nothing
 * added by the test). Hana uploads a CSV as `/imports/upload` takes it, the
 * people door keeps the import and judges every line, and the run is a job.
 * A line names its manager by key, its team and position by name (a new
 * position made in the team the line names), its place and its work pattern
 * by name (both must be there), and one private detail. SOURCE engines; the
 * meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeCompany, type Company } from "./company.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the people import contract must run here, and cannot: ${why}`);

const HEADERS = ["Name", "E-mail", "Staff ref", "Team", "Position", "Place", "Manager", "Started", "Pattern", "Phone"];
const MAPPING: Record<string, string> = {
  Name: "employees.name",
  "E-mail": "employees.work_email",
  "Staff ref": "employees.staff_ref",
  Team: "positions.department_id",
  Position: "employees.position_id",
  Place: "employees.location_id",
  Manager: "employees.manager_id",
  Started: "employment.start_date",
  Pattern: "employment_terms.pattern_id",
  Phone: "employee_private.phone",
};
const csv = (lines: string[][]) => [HEADERS, ...lines].map((cells) => cells.join(",")).join("\n") + "\n";
const key = (value: unknown) => String(value);

interface Line {
  line: number;
  outcome: "new" | "here" | "refused" | "waiting";
  reason?: string;
  column?: string;
}
interface Preview {
  total: number;
  counts: Record<Line["outcome"], number>;
  lines: Line[];
  willCreate: Record<string, { name: string; within?: string }[]>;
}

describe.skipIf(why !== null)(`HR's people file through the shipped manifest${why === null ? "" : ` — skipped: ${why}`}`, () => {
  it("is carried by the shipped manifest", () => {
    const block = (JSON.parse(MANIFEST_TEXT) as { personImport?: { root: string; parts: { table: string }[] } }).personImport;
    expect(block?.root).toBe("employees");
    expect(block?.parts.map((p) => p.table)).toEqual(["employment", "employee_private", "employment_terms"]);
  });

  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let install: string;
      let place: Row;
      let pattern: Row;
      let taken: { position: Row; team: Row; other: Row };
      let importId: string;
      const people = (rest: string) => `/api/v1/apps/hr/people${rest}`;
      const mail = (who: string) => `${who}.${engine}@foundry-import.dev`;

      /** Up as the screen sends it: a raw CSV body with the session's write token and the install's header. */
      const upload = (who: Caller, text: string) => who.post<{ data: { fileId: string; totalRows: number; columns: string[] } }>("/api/v1/imports/upload", Buffer.from(text, "utf8"), { "content-type": "text/csv", "x-adminium-install": install });
      const open = async (who: Caller, text: string) => {
        const up = await upload(who, text);
        if (up.status !== 200 && up.status !== 201) return up;
        return who.post<{ id: string; report: { total: number } }>(people("/import"), { fileId: up.body.data.fileId, mapping: MAPPING });
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 120 + index * PORTS_PER_ENGINE, "import");
        co = await makeCompany(stand, engine);
        install = ok(await co.hana.caller.get<{ installId: string }>("/apps/hr/staff/surface-config.json")).installId;
        place = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
        pattern = (await stand.rows("work_patterns")).find((p) => p["share"] === 1000)!;
        const teams = await stand.rows("departments");
        const position = (await stand.rows("positions"))[0]!;
        taken = { position, team: teams.find((d) => key(d.id) === key(position["department_id"]))!, other: teams.find((d) => key(d.id) !== key(position["department_id"]))! };
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("judges every line and writes nothing (D24)", async () => {
        const before = (await stand.rows("employees")).length;
        const text = csv([
          // 1: managed by line 2, named by its staff reference.
          ["Ada Import", mail("ada"), `ADA-${engine}`, "Kiln", "Glazer", String(place["name"]), `BEN-${engine}`, "2026-12-01", String(pattern["name"]), ""],
          // 2: a new team and a new position in it, and a private detail.
          ["Ben Import", mail("ben"), `BEN-${engine}`, "Kiln", "Kiln lead", String(place["name"]), "", "2025-03-03", String(pattern["name"]), "+44 7700 900123"],
          // 3: no key.
          ["Cy Import", "", "", "Kiln", "Glazer", String(place["name"]), "", "2026-12-01", String(pattern["name"]), ""],
          // 4: a work pattern nobody made: found, never made.
          ["Dot Import", mail("dot"), "", "Kiln", "Glazer", String(place["name"]), "", "2026-12-01", "Nine-day fortnight", ""],
          // 5: a position already there, named in another team than its own.
          ["Eve Import", mail("eve"), "", String(taken.other["name"]), String(taken.position["name"]), String(place["name"]), "", "2026-12-01", String(pattern["name"]), ""],
          // 6: a manager named by name.
          ["Fay Import", mail("fay"), "", "Kiln", "Glazer", String(place["name"]), "Ben Import", "2026-12-01", String(pattern["name"]), ""],
        ]);
        const made = await open(co.hana.caller, text);
        expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
        importId = (made.body as { id: string }).id;
        const preview = ok(await co.hana.caller.get<Preview>(people(`/import/${importId}/preview`)));
        expect(preview.total).toBe(6);
        const by = new Map(preview.lines.map((l) => [l.line, l]));
        expect([1, 2].map((n) => by.get(n)!.outcome).every((o) => o === "new" || o === "waiting")).toBe(true);
        expect(by.get(3)).toMatchObject({ outcome: "refused", reason: "NO_KEY" });
        expect(by.get(4)).toMatchObject({ outcome: "refused", reason: "NOT_FOUND", column: "employment_terms.pattern_id" });
        expect(by.get(5)).toMatchObject({ outcome: "refused", reason: "WITHIN_DIFFERS" });
        expect(by.get(6)).toMatchObject({ outcome: "refused", reason: "MANAGER_IS_A_NAME" });
        expect((preview.willCreate["departments"] ?? []).map((d) => d.name)).toEqual(["Kiln"]);
        expect((preview.willCreate["positions"] ?? []).map((p) => p.name).sort()).toEqual(["Glazer", "Kiln lead"]);
        expect(preview.willCreate["work_patterns"] ?? []).toEqual([]);
        expect((await stand.rows("employees")).length).toBe(before);
      }, 300_000);

      it("brings the new people in as a job: employment, private details and first terms, the new position in its team, and invites nobody", async () => {
        const started = ok(await co.hana.caller.post<{ jobId: string }>(people(`/import/${importId}/run`)), 202);
        const job = await until(async () => {
          const read = ok(await co.hana.caller.get<{ data: { status: string; lastError: string | null } }>(`/api/v1/jobs/${encodeURIComponent(started.jobId)}`)).data;
          return ["queued", "running", "pending", "waiting"].includes(read.status) ? undefined : read;
        }, "the import's job", 180_000);
        expect(job).toMatchObject({ status: "succeeded" });

        const everyone = await stand.rows("employees");
        const ada = everyone.find((p) => p["name"] === "Ada Import")!;
        const ben = everyone.find((p) => p["name"] === "Ben Import")!;
        expect(key(ada["manager_id"])).toBe(key(ben.id));
        expect(ben["manager_id"]).toBeNull();
        expect([ada["user_id"], ben["user_id"]]).toEqual([null, null]);
        for (const name of ["Cy Import", "Dot Import", "Eve Import", "Fay Import"]) expect(everyone.some((p) => p["name"] === name), name).toBe(false);

        const kiln = (await stand.rows("departments")).filter((d) => d["name"] === "Kiln");
        expect(kiln).toHaveLength(1);
        const positions = await stand.rows("positions");
        for (const name of ["Glazer", "Kiln lead"]) expect(key(positions.find((p) => p["name"] === name)?.["department_id"]), name).toBe(key(kiln[0]!.id));
        expect(key(positions.find((p) => key(p.id) === key(taken.position.id))?.["department_id"])).toBe(key(taken.team.id));
        expect((await stand.rows("work_patterns")).some((p) => p["name"] === "Nine-day fortnight")).toBe(false);

        const of = async (ref: string, person: Row) => (await stand.rows(ref)).filter((r) => key(r["employee_id"]) === key(person.id));
        for (const [person, start] of [[ada, "2026-12-01"], [ben, "2025-03-03"]] as const) {
          const [employment] = await of("employment", person);
          expect(String(employment?.["start_date"]).slice(0, 10)).toBe(start);
          // The first terms start on the first day, never on the day of the import (17 Nov 2026).
          const terms = await of("employment_terms", person);
          expect(terms.map((t) => [String(t["valid_from"]).slice(0, 10), key(t["pattern_id"])])).toEqual([[start, key(pattern.id)]]);
          // Every one-to-one part is made, filled or empty (S34): Ada's line has no private detail, Ben's has his phone.
          const own = await of("employee_private", person);
          expect(own).toHaveLength(1);
          if (person === ada) expect(own[0]?.["phone"] ?? null).toBeNull();
          expect(key(person["location_id"])).toBe(key(place.id));
          // No leave comes in from a file.
          for (const ref of ["leave_requests", "leave_days", "leave_lots", "leave_entries", "leave_balances"]) expect(await of(ref, person), ref).toEqual([]);
        }
        expect((await of("employee_private", ben))[0]?.["phone"]).toBe("+44 7700 900123");
      }, 300_000);

      it("knows the people it brought in when the file comes again, and makes nobody twice", async () => {
        const text = csv([["Ben Import", mail("ben"), `BEN-${engine}`, "Kiln", "Kiln lead", String(place["name"]), "", "2025-03-03", String(pattern["name"]), ""]]);
        const made = await open(co.hana.caller, text);
        expect(made.status).toBeLessThan(300);
        const preview = ok(await co.hana.caller.get<Preview>(people(`/import/${(made.body as { id: string }).id}/preview`)));
        expect(preview.counts).toMatchObject({ new: 0, here: 1 });
        expect(preview.willCreate["departments"] ?? []).toEqual([]);
      }, 300_000);

      it("refuses the import to a manager, who is not HR", async () => {
        const made = await open(co.mia.caller, csv([["Gil Import", mail("gil"), "", "Kiln", "Glazer", String(place["name"]), "", "2026-12-01", String(pattern["name"]), ""]]));
        expect([403, 404]).toContain(made.status);
        expect((await stand.rows("employees")).some((p) => p["name"] === "Gil Import")).toBe(false);
      }, 120_000);
    });
  });
});
