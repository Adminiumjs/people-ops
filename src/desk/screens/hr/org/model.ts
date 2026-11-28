/**
 * Organisation (comp D47, 1552-1563; P2b-F14), as pure answers: each
 * department with its lead, its people and its positions; and what HR may
 * change. A department's `lead` names an account; a position is held by the
 * people whose row names it. A position anyone holds is never removed, nor a
 * department with a position left in it.
 */
import { same, text, type Row } from "../../../wire.ts";
import type { HrPerson } from "../people/model.ts";

export interface OrgPosition {
  id: string;
  name: string;
  departmentId: string;
  /** People on the books (not left) whose row names it. */
  held: number;
}

export interface OrgDepartment {
  id: string;
  name: string;
  /** The account that leads it, and the person whose row names that account. */
  lead: string | null;
  leadName: string | null;
  people: number;
  positions: OrgPosition[];
}

export function departmentsFrom(departments: readonly Row[], positions: readonly Row[], people: readonly HrPerson[]): OrgDepartment[] {
  const here = people.filter((p) => p.status !== "left");
  return departments
    .map((d) => {
      const lead = text(d["lead"]);
      const own = positions
        .filter((p) => same(p["department_id"], d.id))
        .map((p) => ({ id: String(p.id), name: text(p["name"]) ?? "", departmentId: String(d.id), held: here.filter((h) => same(h.positionId, p.id)).length }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        id: String(d.id),
        name: text(d["name"]) ?? "",
        lead,
        leadName: lead === null ? null : (here.find((p) => p.userId === lead)?.name ?? null),
        people: own.reduce((n, p) => n + p.held, 0),
        positions: own,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Who may lead a department: someone on the books with an account. */
export const leadChoices = (people: readonly HrPerson[]): { userId: string; name: string }[] =>
  people
    .filter((p) => p.status !== "left" && p.access?.state !== "sample" && typeof p.userId === "string" && p.userId !== "")
    .map((p) => ({ userId: p.userId!, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

export interface DepartmentForm {
  id: string | null;
  name: string;
  lead: string;
}

export type DepartmentProblem = "name" | "taken" | "lead";

export function departmentProblems(form: DepartmentForm, all: readonly OrgDepartment[]): DepartmentProblem[] {
  const out: DepartmentProblem[] = [];
  const name = form.name.trim();
  if (name === "") out.push("name");
  else if (all.some((d) => d.id !== form.id && d.name.trim().toLowerCase() === name.toLowerCase())) out.push("taken");
  if (form.lead === "") out.push("lead");
  return out;
}

export type PositionProblem = "name" | "taken";

/** A position's name: given, and not one its department already has. */
export function positionProblems(name: string, department: OrgDepartment, id: string | null = null): PositionProblem[] {
  const n = name.trim();
  if (n === "") return ["name"];
  return department.positions.some((p) => p.id !== id && p.name.trim().toLowerCase() === n.toLowerCase()) ? ["taken"] : [];
}

/** A position goes only when nobody holds it; a department only when it has no position left. */
export const mayRemovePosition = (p: OrgPosition): boolean => p.held === 0;
export const mayRemoveDepartment = (d: OrgDepartment): boolean => d.positions.length === 0;

/** What a department's change sends: only what changed. */
export function departmentChange(before: OrgDepartment | null, form: DepartmentForm): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  if (before === null || before.name !== form.name.trim()) values["name"] = form.name.trim();
  if (before === null || (before.lead ?? "") !== form.lead) values["lead"] = form.lead === "" ? null : form.lead;
  return values;
}
