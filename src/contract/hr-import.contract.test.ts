/**
 * HR'S IMPORT, STEP 1 (PEOPLE), ON THE REAL ROUTES (T07 F2: D24; A6).
 *
 * The screen's own calls (`screens/hr/importing/reads.ts`) run through
 * `AdminiumDesk` over Hana's session: the CSV goes up as `/imports/upload`
 * takes it, the people door keeps the import and judges every line, and the
 * run is a job. The shipped manifest has no `personImport` block yet (lane D),
 * so this contract installs it with the block below added, and pins the gap.
 * Steps 2 and 3 (balances, leave already agreed) wait on lane A's `opening`
 * run (B13). SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { guessMapping, issuesOf, mappingProblems, runnable, willMake } from "../desk/screens/hr/importing/model.ts";
import { openImport, runImport } from "../desk/screens/hr/importing/reads.ts";
import { readPeople } from "../desk/screens/hr/people/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's import contract must run here, and cannot: ${why}`);

const DB = "lane_f_import";

/** The block the HR app is to carry (S15u), without `employee_private`: the door brings no file into a private table. */
export const PERSON_IMPORT = {
  root: "employees",
  keys: ["staff_ref", "work_email"],
  self: { column: "manager_id", header: "manager" },
  parts: [
    { table: "employment", via: "employee_id" },
    { table: "employment_terms", via: "employee_id", firstFrom: "valid_from" },
  ],
  find: [
    { column: "location_id", table: "locations", by: "name" },
    { in: "employment_terms", column: "pattern_id", table: "work_patterns", by: "name" },
  ],
  findOrCreate: [{ column: "position_id", table: "positions", by: "name", within: { column: "department_id", table: "departments", by: "name" } }],
};

const withImport = (): string => JSON.stringify({ ...(JSON.parse(MANIFEST_TEXT) as object), personImport: PERSON_IMPORT }, null, 2);

describe.skipIf(why !== null)(`HR's import on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  it.fails("carries the personImport block in the shipped manifest (lane D, S15u)", () => {
    expect((JSON.parse(MANIFEST_TEXT) as { personImport?: unknown }).personImport).toBeDefined();
  });

  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let place: string;
      let pattern: string;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 180 + index * PORTS_PER_ENGINE, DB, { manifest: withImport() });
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        place = String((await stand.rows("locations"))[0]!["name"]);
        pattern = String((await stand.rows("work_patterns"))[0]!["name"]);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      const csv = (lines: string[]) => ["Name,E-mail,Team,Position,Place,Manager,Started,Pattern", ...lines].join("\n") + "\n";

      it("guesses the mapping from the headers, and asks for a key when there is none", () => {
        const m = guessMapping(["Name", "E-mail", "Team", "Position", "Place", "Manager", "Started", "Pattern", "Shoe size"]);
        expect(m).toMatchObject({ Name: "employees.name", "E-mail": "employees.work_email", Team: "positions.department_id", Manager: "employees.manager_id", Started: "employment.start_date", "Shoe size": null });
        expect(mappingProblems(m)).toEqual([]);
        expect(mappingProblems({ Name: "employees.name" })).toEqual(["noKey"]);
      });

      it("judges every line and writes nothing: new people, a manager further down, a new team, a line to fix (D24)", async () => {
        const before = (await stand.rows("employees")).length;
        const text = csv([
          `Ada Import,ada.${engine}@foundry-staff.dev,Kiln,Glazer,${place},ben.${engine}@foundry-staff.dev,2026-12-01,${pattern}`,
          `Ben Import,ben.${engine}@foundry-staff.dev,Kiln,Kiln lead,${place},,2025-03-03,${pattern}`,
          `Cy Import,,Kiln,Glazer,${place},,2026-12-01,${pattern}`,
        ]);
        const out = await openImport(hana, text, (file) => guessMapping(file.columns));
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const { preview } = out.value;
        expect(out.value.file).toMatchObject({ totalRows: 3, columns: ["Name", "E-mail", "Team", "Position", "Place", "Manager", "Started", "Pattern"] });
        expect(preview.total).toBe(3);
        expect(preview.counts.refused).toBe(1);
        expect(preview.counts.new + preview.counts.waiting).toBe(2);
        expect(willMake(preview).departments).toEqual(["Kiln"]);
        expect(willMake(preview).positions.sort()).toEqual(["Glazer", "Kiln lead"]);
        const issues = issuesOf(preview);
        expect(issues.filter((x) => x.tone === "danger").map((x) => x.params["row"])).toEqual([4]);
        expect(runnable(preview)).toBe(true);
        expect((await stand.rows("employees")).length).toBe(before);
        (globalThis as { __importId?: string }).__importId = out.value.id;
      });

      it("brings the new people in as a job, each with their employment and first terms, and invites nobody", async () => {
        const id = (globalThis as { __importId?: string }).__importId!;
        const out = await runImport(hana, id, { waitMs: 90_000 });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.status).toBe("succeeded");
        const people = await stand.rows("employees");
        const ada = people.find((p) => p["name"] === "Ada Import")!;
        const ben = people.find((p) => p["name"] === "Ben Import")!;
        expect(ada).toBeDefined();
        expect(String(ada["manager_id"])).toBe(String(ben.id));
        expect(people.some((p) => p["name"] === "Cy Import")).toBe(false);
        const employment = (await stand.rows("employment")).find((e) => String(e["employee_id"]) === String(ada.id))!;
        expect(String(employment["start_date"]).slice(0, 10)).toBe("2026-12-01");
        const terms = (await stand.rows("employment_terms")).filter((t) => String(t["employee_id"]) === String(ada.id));
        expect(terms).toHaveLength(1);
        expect(String(terms[0]!["valid_from"]).slice(0, 10)).toBe("2026-12-01");
        // On People with no account: the import invites nobody.
        const row = (await readPeople(hana)).people.find((p) => p.id === String(ada.id))!;
        expect(row.access?.state).toBe("none");
      });

      it("refuses the import to someone who is not HR", async () => {
        const { desk } = await deskOf(co.mia.caller);
        const out = await openImport(desk, csv([`Di Import,di.${engine}@foundry-staff.dev,Kiln,Glazer,${place},,2026-12-01,${pattern}`]), (file) => guessMapping(file.columns));
        expect(out.ok).toBe(false);
        if (!out.ok) expect([403, 404]).toContain(out.refusal.status);
      });
    });
  });
});
