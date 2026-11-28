import { describe, expect, it } from "vitest";

import type { RunLine } from "../../hr/door.ts";
import { agreedFrom, balancesFrom, dayOfText, guessColumns, parseCsv, partOf, personOf, refused, toApply, typeOf, unitsOf, viewOf } from "./importing/opening.ts";

const employees = [
  { id: 1, name: "Carl Real", work_email: "carl@foundry.test", staff_ref: "F-01" },
  { id: 2, name: "Mia Real", work_email: null, staff_ref: "F-02" },
  { id: 3, name: "Sam Twin", work_email: null, staff_ref: null },
  { id: 4, name: "Sam Twin", work_email: null, staff_ref: null },
];
const types = [{ id: 10, code: "annual", name: "Annual leave" }, { id: 11, code: "toil", name: "Time in lieu", short_name: "TOIL" }, { id: 12, code: "sick", name: "Sick leave" }];

describe("import steps 2 and 3: reading the files", () => {
  it("reads a CSV with quotes, doubled quotes and any of three separators", () => {
    expect(parseCsv('Name,Note\n"Real, Carl","said ""hi"""\r\n\nMia,x\n')).toEqual({ headers: ["Name", "Note"], rows: [["Real, Carl", 'said "hi"'], ["Mia", "x"]] });
    expect(parseCsv("Name;Tage\nCarl;12,5").rows).toEqual([["Carl", "12,5"]]);
    expect(parseCsv("Name\tLeft\nCarl\t3").rows).toEqual([["Carl", "3"]]);
  });

  it("guesses each column from its header words, each column once", () => {
    expect(guessColumns(["E-mail", "Name", "Resturlaub"], ["person", "left"] as const)).toEqual({ person: "E-mail", left: "Resturlaub" });
    expect(guessColumns(["Who", "From", "To"], ["person", "type", "first", "last", "firstPart", "lastPart"] as const)).toEqual({ person: null, type: null, first: "From", last: "To", firstPart: null, lastPart: null });
  });

  it("finds a person by e-mail, staff number or a name nobody else has", () => {
    expect(personOf(" CARL@foundry.test ", employees)).toEqual({ id: "1", name: "Carl Real" });
    expect(personOf("f-02", employees)).toEqual({ id: "2", name: "Mia Real" });
    expect(personOf("mia real", employees)).toEqual({ id: "2", name: "Mia Real" });
    expect(personOf("Sam Twin", employees)).toBe("many");
    expect(personOf("Nobody", employees)).toBe("none");
    expect(personOf("", employees)).toBe("none");
  });

  it("reads days, dates, parts and types as written", () => {
    expect([unitsOf("12,5"), unitsOf("0"), unitsOf("3.125"), unitsOf("-1"), unitsOf("lots")]).toEqual([12500, 0, 3125, null, null]);
    expect([dayOfText("2026-12-21"), dayOfText("1.2.2027"), dayOfText("21/12/2026"), dayOfText("12/21")]).toEqual(["2026-12-21", "2027-02-01", "2026-12-21", null]);
    expect([partOf(""), partOf("AM"), partOf("Nachmittag"), partOf("evening")]).toEqual(["full", "am", "pm", null]);
    expect([typeOf("", types), typeOf("TOIL", types), typeOf("Annual leave", types), typeOf("sick leave", types), typeOf("Other", types)]).toEqual(["annual", "toil", "annual", null, null]);
  });

  it("names every row it can't read, and a person written twice", () => {
    const b = parseCsv("Who,Left\nCarl Real,10\nNobody,1\nMia Real,x\nF-01,2\nSam Twin,1\n");
    expect(balancesFrom(b.rows, b.headers, { person: "Who", left: "Left" }, employees)).toEqual({
      balances: [{ employee_id: "1", left: 10000 }],
      problems: [
        { row: 3, key: "opening.issue.nobody", params: { row: 3, value: "Nobody" } },
        { row: 4, key: "opening.issue.days", params: { row: 4, value: "x" } },
        { row: 5, key: "opening.issue.twice", params: { row: 5, name: "Carl Real" } },
        { row: 6, key: "opening.issue.many", params: { row: 6, value: "Sam Twin" } },
      ],
    });
    const a = parseCsv("Who,Type,From,To,From part\nCarl Real,,2026-12-21,2026-12-22,pm\nMia Real,Sick leave,2026-12-01,2026-12-01,\nMia Real,annual,2026-12-03,2026-12-01,\nMia Real,annual,soon,2026-12-01,\nMia Real,annual,2026-12-01,2026-12-01,noon\n");
    const out = agreedFrom(a.rows, a.headers, { person: "Who", type: "Type", first: "From", last: "To", firstPart: "From part", lastPart: null }, employees, types);
    expect(out.agreed).toEqual([{ employee_id: "1", type: "annual", first_day: "2026-12-21", last_day: "2026-12-22", first_part: "pm", last_part: "full" }]);
    expect(out.problems.map((p) => [p.row, p.key])).toEqual([[3, "opening.issue.type"], [4, "opening.issue.order"], [5, "opening.issue.date"], [6, "opening.issue.part"]]);
  });

  it("reads the run's line as the engine wrote it", () => {
    const line = (outcome: string, figures: Record<string, unknown>): RunLine => ({ id: outcome, employee_id: "1", name: "Carl Real", leave_type_id: null, outcome, figures, applied_at: null, undone_at: null, error: outcome === "error" ? "already kept here" : null });
    const lines = [
      line("previewed", { goLive: "2026-11-17", balance: { typeId: "10", year: 2026, gives: 25000, left: 12500, taken: 12500 }, agreed: [{ code: "annual", first_day: "2026-12-21", last_day: "2026-12-22", units: 2000 }], before: 25000, after: 10500 }),
      line("error", { balance: null }),
      line("done", {}),
    ].map(viewOf);
    expect(lines[0]).toMatchObject({ goLive: "2026-11-17", balance: { year: 2026, gives: 25000, left: 12500, taken: 12500 }, agreed: [{ code: "annual", first: "2026-12-21", last: "2026-12-22", units: 2000 }], before: 25000, after: 10500 });
    expect([lines[1]!.balance, lines[1]!.before]).toEqual([null, null]);
    expect(toApply(lines).map((l) => l.id)).toEqual(["previewed"]);
    expect(refused(lines).map((l) => l.id)).toEqual(["error"]);
  });
});
