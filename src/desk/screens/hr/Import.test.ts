/** Import, step 1 (D24), as pure answers. */
import { describe, expect, it } from "vitest";

import type { ImportPreview } from "../../hr/door.ts";
import { guessMapping, issuesOf, mappingProblems, runnable, willMake } from "./importing/model.ts";

describe("import, step 1 (D24)", () => {
  it("guesses each header once, in any case and spacing, and leaves an unknown one out", () => {
    expect(guessMapping(["Full_Name", "E-Mail", "Abteilung", "Email", "Hobby"])).toEqual({ Full_Name: "employees.name", "E-Mail": "employees.work_email", Abteilung: "positions.department_id", Email: null, Hobby: null });
  });

  it("needs a key and each target once", () => {
    expect(mappingProblems({ a: "employees.staff_ref" })).toEqual([]);
    expect(mappingProblems({ a: "employees.name", b: "employees.name" })).toEqual(["noKey", "twice"]);
  });

  it("says what each line needs, counting the header as row 1", () => {
    const preview: ImportPreview = {
      total: 3,
      counts: { new: 1, here: 0, refused: 1, waiting: 1 },
      lines: [
        { line: 1, outcome: "waiting", waitingOn: 2 },
        { line: 2, outcome: "new", manager: { line: 3 } },
        { line: 3, outcome: "refused", reason: "MANAGER_IS_A_NAME", column: "manager" },
      ],
      willCreate: { departments: [{ name: "Kiln" }], positions: [{ name: "Glazer", within: "Kiln" }] },
      needsUpdate: [],
    };
    expect(issuesOf(preview).map((x) => [x.key, x.params["row"]])).toEqual([["import.issue.waiting", 2], ["import.issue.managerBelow", 3], ["import.issue.managerName", 4]]);
    expect(willMake(preview)).toEqual({ departments: ["Kiln"], positions: ["Glazer"] });
    expect(runnable(preview)).toBe(true);
    expect(runnable({ ...preview, counts: { new: 0, here: 2, refused: 1, waiting: 0 } })).toBe(false);
  });
});
