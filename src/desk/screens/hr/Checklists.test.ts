/** Checklists (D27, D28): the template by kind, what a save sends, the copy onto a person, and the lists running now. */
import { describe, expect, it } from "vitest";

import { makeDeskT } from "../../i18n/index.ts";
import { whenLabel, whoLabel } from "./Checklists.tsx";
import { changedValues, copiedTasks, formOf, formProblems, hrOnly, listsOf, NEW_GROUP, offsetsFor, offsetTo, startable, templateOf, templateValues, whoChoices } from "./checklists/model.ts";

const templates = [
  { id: 2, name: "Leaving", kind: "leaving" },
  { id: 1, name: "Joining", kind: "joining" },
  { id: 9, name: "Joining (old)", kind: "joining" },
];
const tasks = [
  { id: 11, template_id: 1, group_name: "Day 1", title: "Tour", assignee_role: "buddy", position: 2, offset_days: 0, visible_offset_days: null },
  { id: 10, template_id: 1, group_name: "Before day 1", title: "Sign the offer", assignee_role: "self", position: 0, offset_days: -7, visible_offset_days: -14 },
  { id: 12, template_id: 1, group_name: "Before day 1", title: "Order a badge", assignee_role: null, position: 1, offset_days: -3, visible_offset_days: null },
  { id: 20, template_id: 2, group_name: "Last day", title: "Return keys", assignee_role: "self", position: 0, offset_days: 0, visible_offset_days: -17 },
  { id: 90, template_id: 9, group_name: "Old", title: "Never read", assignee_role: "hr", position: 0, offset_days: 0, visible_offset_days: null },
];

describe("templates (D27)", () => {
  it("reads a kind's first template, its tasks in order and its groups as they first come", () => {
    const joining = templateOf(templates, tasks, "joining");
    expect(joining.id).toBe(1);
    expect(joining.tasks.map((t) => t.title)).toEqual(["Sign the offer", "Order a badge", "Tour"]);
    expect(joining.groups).toEqual(["Before day 1", "Day 1"]);
    expect(joining.tasks[1]!.who).toBeNull();
    expect(templateOf([], [], "leaving")).toEqual({ id: null, name: null, kind: "leaving", tasks: [], groups: [] });
  });

  it("starts a new task in the last group, done by People Ops on the day", () => {
    const joining = templateOf(templates, tasks, "joining");
    expect(formOf(joining, null)).toEqual({ id: null, title: "", who: "hr", offset: 0, group: "Day 1", newGroup: "" });
    expect(formOf(templateOf([], [], "joining"), null).group).toBe(NEW_GROUP);
    expect(formOf(joining, joining.tasks[1]!).who).toBe("");
  });

  it("asks for a name, and a name for a new group", () => {
    const joining = templateOf(templates, tasks, "joining");
    expect(formProblems({ ...formOf(joining, null), title: "  " })).toEqual(["title"]);
    expect(formProblems({ ...formOf(joining, null), title: "Lunch", group: NEW_GROUP, newGroup: " " })).toEqual(["group"]);
    expect(formProblems({ ...formOf(joining, null), title: "Lunch", group: NEW_GROUP, newGroup: "Week 2" })).toEqual([]);
  });

  it("sends a new task last, and only what an edit changed", () => {
    const joining = templateOf(templates, tasks, "joining");
    expect(templateValues(joining, { ...formOf(joining, null), title: " Lunch ", group: NEW_GROUP, newGroup: "Week 2", offset: 3, who: "" })).toEqual({ title: "Lunch", group_name: "Week 2", assignee_role: null, offset_days: 3, visible_offset_days: null, position: 3 });
    const sign = joining.tasks[0]!;
    expect(changedValues(joining, formOf(joining, sign))).toEqual({});
    expect(changedValues(joining, { ...formOf(joining, sign), who: "manager" })).toEqual({ assignee_role: "manager" });
    // A task moved earlier than the day it was shown from is shown from its new day.
    expect(changedValues(joining, { ...formOf(joining, sign), offset: -30 })).toEqual({ offset_days: -30, visible_offset_days: -30 });
  });

  it("offers the comp's offsets and the task's own; a leaving list has no buddy", () => {
    expect(offsetsFor(5)).toEqual([-14, -7, -3, -1, 0, 1, 3, 5, 7, 14, 30]);
    expect(offsetsFor(0)).toHaveLength(10);
    expect(whoChoices("leaving")).toEqual(["self", "manager", "hr"]);
    expect(whoChoices("joining")).toEqual(["self", "manager", "buddy", "hr"]);
  });

  it("words who and when as the comp does", () => {
    const t = makeDeskT("en-US");
    expect([whoLabel(t, "joining", "self"), whoLabel(t, "leaving", "self"), whoLabel(t, "joining", null)]).toEqual(["The new person", "The person leaving", "Nobody set yet"]);
    expect([whenLabel(t, "joining", 0), whenLabel(t, "leaving", 0), whenLabel(t, "joining", -7), whenLabel(t, "joining", 1)]).toEqual(["On day 1", "On the last day", "7 days before", "1 day after"]);
    const de = makeDeskT("de-DE");
    expect(whenLabel(de, "joining", 25)).toBe("25 Tage danach");
  });
});

describe("a list started from the template", () => {
  it("turns each role into a person once, and shows a task no later than its own day", () => {
    const joining = templateOf(templates, tasks, "joining");
    expect(copiedTasks(joining, { employeeId: 5, managerId: null, buddyId: 7, hrId: 3 })).toEqual([
      { group_name: "Before day 1", title: "Sign the offer", position: 0, assignee_id: 5, offset_days: -7, visible_offset_days: -14 },
      { group_name: "Before day 1", title: "Order a badge", position: 1, assignee_id: null, offset_days: -3, visible_offset_days: -3 },
      { group_name: "Day 1", title: "Tour", position: 2, assignee_id: 7, offset_days: 0, visible_offset_days: 0 },
    ]);
  });

  it("offers people joining or working who have no joining list", () => {
    const employees = [
      { id: 1, name: "Ann" },
      { id: 2, name: "Ben" },
      { id: 3, name: "Cal" },
      { id: 4, name: "Dee" },
    ];
    const employment = [
      { id: 51, employee_id: 1, status: "joining" },
      { id: 52, employee_id: 2, status: "active" },
      { id: 53, employee_id: 3, status: "left" },
      { id: 54, employee_id: 4, status: "joining" },
    ];
    expect(startable(employees, employment, [{ id: 1, employee_id: 4, kind: "joining" }]).map((e) => e.id)).toEqual([1, 2]);
  });
});

describe("the lists running now (D28)", () => {
  const employees = [
    { id: 1, name: "Noa Lindqvist" },
    { id: 2, name: "Owen Hart", preferred_name: "Ow" },
    { id: 3, name: "Callum Reid" },
    { id: 4, name: "Rosa Diaz" },
  ];
  const lists = [
    { id: 100, employee_id: 2, kind: "joining", anchor_date: "2026-11-02", announced: "no" },
    { id: 101, employee_id: 3, kind: "leaving", anchor_date: "2026-11-27", announced: "no" },
    { id: 102, employee_id: 1, kind: "joining", anchor_date: "2026-11-23", announced: "no" },
    { id: 103, employee_id: 4, kind: "joining", anchor_date: "2026-01-05", announced: "no" },
  ];
  const rows = [
    { id: 1, checklist_id: 102, group_name: "Day 1", title: "Tour", position: 1, assignee_id: 4, due_on: "2026-11-23", offset_days: 0, done: 0, visibility: "hidden" },
    { id: 2, checklist_id: 102, group_name: "Before day 1", title: "Sign", position: 0, assignee_id: 1, due_on: "2026-11-16", offset_days: -7, done: 1, done_at: "2026-11-12T12:00:00.000Z", visibility: "visible" },
    { id: 3, checklist_id: 100, group_name: "Week 1", title: "Shadow", position: 0, assignee_id: null, due_on: "2026-11-06", offset_days: 4, done: false, visibility: "visible" },
    { id: 4, checklist_id: 101, group_name: "Last day", title: "Return keys", position: 0, assignee_id: 3, due_on: "2026-11-27", offset_days: 0, done: false, visibility: "hidden" },
    { id: 5, checklist_id: 103, group_name: "Day 1", title: "Tour", position: 0, assignee_id: 1, due_on: "2026-01-05", offset_days: 0, done: true, visibility: "visible" },
  ];
  it("keeps the lists with a task to do: joining first, the latest date first, then leaving", () => {
    const out = listsOf(lists, rows, employees);
    expect(out.running.map((l) => l.id)).toEqual([102, 100, 101]);
    expect(out.finished).toBe(1);
    const noa = out.running[0]!;
    expect([noa.first, noa.done, noa.total, noa.anchor]).toEqual(["Noa", 1, 2, "2026-11-23"]);
    expect(noa.groups).toEqual(["Before day 1", "Day 1"]);
    expect(noa.tasks.map((t) => [t.title, t.assignee, t.due, t.done])).toEqual([
      ["Sign", "Noa Lindqvist", "2026-11-16", true],
      ["Tour", "Rosa Diaz", "2026-11-23", false],
    ]);
    expect(out.running[1]!.first).toBe("Ow");
    expect(out.running[1]!.tasks[0]!.assignee).toBeNull();
  });

  it("says HR alone sees a leaving list's task until it's announced", () => {
    const out = listsOf(lists, rows, employees);
    const callum = out.running[2]!;
    expect(hrOnly(callum, callum.tasks[0]!)).toBe(true);
    expect(hrOnly({ ...callum, announced: true }, callum.tasks[0]!)).toBe(false);
    expect(hrOnly(out.running[0]!, out.running[0]!.tasks[1]!)).toBe(false);
  });

  it("counts a task's offset from the list's day, across a month and backwards", () => {
    expect(offsetTo("2026-11-23", "2026-12-18")).toBe(25);
    expect(offsetTo("2026-11-23", "2026-11-16")).toBe(-7);
    expect(offsetTo("2026-03-28", "2026-03-30")).toBe(2);
  });
});
