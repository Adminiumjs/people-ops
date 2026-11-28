/**
 * Checklists (comp D27, D28) as pure answers: a kind's template and its tasks,
 * what a template task's save sends, the copy of a template onto a person, and
 * the lists running now with their tasks grouped.
 *
 * A template carries no date and names no person (P2b-F19): each task says who
 * does it by role and when by days from the list's date. The copy turns the
 * role into a person once, when the list starts. A running task's dates are the
 * server's (`due_on`, `visible_from` stamped from the list's date and the
 * task's offsets, S15v); the screen only ever sends an offset.
 */
import { addDays } from "../../../time.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

export type ListKind = "joining" | "leaving";

/** Who does a template task, by role. Null: nobody set yet. */
export type WhoKey = "self" | "manager" | "buddy" | "hr";
export const WHO_KEYS: readonly WhoKey[] = ["self", "manager", "buddy", "hr"];

/** The comp's offsets (1323), and the task's own when it is none of them. */
export const OFFSETS: readonly number[] = [-14, -7, -3, -1, 0, 1, 3, 7, 14, 30];

export const isTrue = (value: unknown): boolean => value === true || value === 1 || value === "1" || value === "true";

const whoOf = (value: unknown): WhoKey | null => {
  const t = text(value);
  return t !== null && (WHO_KEYS as readonly string[]).includes(t) ? (t as WhoKey) : null;
};

export interface TemplateTask {
  id: Id;
  title: string;
  group: string;
  who: WhoKey | null;
  offset: number;
  /** Days from the list's date the person sees it. Null: the copy works it out. */
  visibleOffset: number | null;
  position: number;
}

export interface Template {
  /** Null when this kind has no template yet: the first save makes it. */
  id: Id | null;
  name: string | null;
  kind: ListKind;
  tasks: TemplateTask[];
  /** The groups in the order the tasks first name them. */
  groups: string[];
}

const byPosition = <T extends { position: number; id: Id }>(a: T, b: T) => a.position - b.position || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });

/** A kind's template: the first of that kind by key. A second one of a kind is not the comp's and is not read. */
export function templateOf(templates: readonly Row[], tasks: readonly Row[], kind: ListKind): Template {
  const row = [...templates].filter((one) => one["kind"] === kind).sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }))[0];
  if (row === undefined) return { id: null, name: null, kind, tasks: [], groups: [] };
  const mine = tasks
    .filter((one) => same(one["template_id"], row.id))
    .map((one) => ({
      id: one.id,
      title: text(one["title"]) ?? "",
      group: text(one["group_name"]) ?? "",
      who: whoOf(one["assignee_role"]),
      offset: num(one["offset_days"]) ?? 0,
      visibleOffset: num(one["visible_offset_days"]),
      position: num(one["position"]) ?? 0,
    }))
    .sort(byPosition);
  return { id: row.id, name: text(row["name"]), kind, tasks: mine, groups: [...new Set(mine.map((one) => one.group).filter((g) => g !== ""))] };
}

/** The edit sheet's form for one template task. `id` null: a new task. */
export interface TaskForm {
  id: Id | null;
  title: string;
  /** `""`: nobody set. */
  who: WhoKey | "";
  offset: number;
  group: string;
  /** A group typed in, when `group` is `NEW_GROUP`. */
  newGroup: string;
}

export const NEW_GROUP = "\u0000new";

export function formOf(template: Template, task: TemplateTask | null): TaskForm {
  if (task !== null) return { id: task.id, title: task.title, who: task.who ?? "", offset: task.offset, group: task.group, newGroup: "" };
  const last = template.groups[template.groups.length - 1];
  return { id: null, title: "", who: "hr", offset: 0, group: last ?? NEW_GROUP, newGroup: "" };
}

export type FormProblem = "title" | "group";

export function formProblems(form: TaskForm): FormProblem[] {
  const out: FormProblem[] = [];
  if (form.title.trim() === "") out.push("title");
  if (groupOf(form) === "") out.push("group");
  return out;
}

export const groupOf = (form: TaskForm): string => (form.group === NEW_GROUP ? form.newGroup.trim() : form.group.trim());

/** The offsets the "When" choice offers: the comp's, and the task's own. */
export const offsetsFor = (current: number): number[] => [...new Set([...OFFSETS, current])].sort((a, b) => a - b);

/** Who a kind's task can be for: a leaving list has no buddy (comp 1324). */
export const whoChoices = (kind: ListKind): WhoKey[] => WHO_KEYS.filter((k) => kind === "joining" || k !== "buddy");

/**
 * What a template task's save sends. A new task goes last. The day it is shown
 * stays where it was, unless the task now falls due before it: a task is never
 * shown after its own day.
 */
export function templateValues(template: Template, form: TaskForm): Record<string, unknown> {
  const held = form.id === null ? undefined : template.tasks.find((one) => same(one.id, form.id));
  const position = held?.position ?? Math.max(-1, ...template.tasks.map((one) => one.position)) + 1;
  const shown = held?.visibleOffset ?? null;
  return {
    title: form.title.trim(),
    group_name: groupOf(form),
    assignee_role: form.who === "" ? null : form.who,
    offset_days: form.offset,
    // Never empty (S28): with none of its own, a task is shown from day one, or from its due day if earlier.
    visible_offset_days: Math.min(shown ?? 0, form.offset),
    position,
  };
}

/** Only the columns a saved task changes, so an untouched one is never written. */
export function changedValues(template: Template, form: TaskForm): Record<string, unknown> {
  const values = templateValues(template, form);
  const held = template.tasks.find((one) => same(one.id, form.id));
  if (held === undefined) return values;
  const before: Record<string, unknown> = { title: held.title, group_name: held.group, assignee_role: held.who, offset_days: held.offset, visible_offset_days: held.visibleOffset, position: held.position };
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => before[key] !== value));
}

// ── a list started from a template ──────────────────────────────────────────

/** Who a list's roles are, for the person it is about. */
export interface CopyFor {
  employeeId: Id;
  managerId: Id | null;
  buddyId: Id | null;
  /** The HR person starting the list: "People Ops" is them. */
  hrId: Id | null;
}

export const assigneeOf = (who: WhoKey | null, people: CopyFor): Id | null => {
  if (who === "self") return people.employeeId;
  if (who === "manager") return people.managerId;
  if (who === "buddy") return people.buddyId;
  if (who === "hr") return people.hrId;
  return null;
};

/**
 * The template's tasks as the new list's rows. A task with no day of its own to
 * be shown is shown from its due day, or from the list's day if that is later:
 * the person sees a task before day 1 only when it is theirs to do by then.
 */
export function copiedTasks(template: Template, people: CopyFor): Record<string, unknown>[] {
  return template.tasks.map((task, position) => ({
    group_name: task.group,
    title: task.title,
    position,
    assignee_id: assigneeOf(task.who, people),
    offset_days: task.offset,
    visible_offset_days: task.visibleOffset ?? Math.min(0, task.offset),
  }));
}

// ── the lists running now ───────────────────────────────────────────────────

export interface RunningTask {
  id: Id;
  title: string;
  group: string;
  assigneeId: Id | null;
  assignee: string | null;
  /** The server's dates. */
  due: string | null;
  offset: number;
  done: boolean;
  doneAt: string | null;
  /** The server's word: the person on the list doesn't see it yet. */
  hidden: boolean;
}

export interface RunningList {
  id: Id;
  kind: ListKind;
  employeeId: Id;
  name: string;
  first: string;
  anchor: string | null;
  announced: boolean;
  tasks: RunningTask[];
  groups: string[];
  done: number;
  total: number;
}

const nameOf = (row: Row | undefined): string => text(row?.["preferred_name"]) ?? text(row?.["name"]) ?? "";
export const firstOf = (row: Row | undefined): string => text(row?.["preferred_name"]) ?? (text(row?.["name"]) ?? "").trim().split(/\s+/)[0] ?? "";

export interface Lists {
  running: RunningList[];
  /** Lists with every task done. */
  finished: number;
}

/** Lists with a task still to do, joining first, the latest date first (comp D28: Noa, then Owen). */
export function listsOf(lists: readonly Row[], tasks: readonly Row[], employees: readonly Row[]): Lists {
  const all = listViews(lists, tasks, employees);
  const running = all
    .filter((one) => one.total === 0 || one.done < one.total)
    .sort((a, b) => (a.kind === b.kind ? (b.anchor ?? "").localeCompare(a.anchor ?? "") : a.kind === "joining" ? -1 : 1));
  return { running, finished: all.length - running.length };
}

/** Every list as the screens read it, finished ones too, in the order given. */
export function listViews(lists: readonly Row[], tasks: readonly Row[], employees: readonly Row[]): RunningList[] {
  const person = (id: unknown) => employees.find((e) => same(e.id, id));
  return lists.map((list): RunningList => {
    const mine = tasks
      .filter((one) => same(one["checklist_id"], list.id))
      .map((one) => ({ row: one, position: num(one["position"]) ?? 0, id: one.id }))
      .sort(byPosition)
      .map(({ row }): RunningTask => {
        const who = person(row["assignee_id"]);
        return {
          id: row.id,
          title: text(row["title"]) ?? "",
          group: text(row["group_name"]) ?? "",
          assigneeId: (row["assignee_id"] as Id | null | undefined) ?? null,
          assignee: who === undefined ? null : nameOf(who),
          due: dayOf(row["due_on"]),
          offset: num(row["offset_days"]) ?? 0,
          done: isTrue(row["done"]),
          doneAt: text(row["done_at"]),
          hidden: row["visibility"] !== "visible",
        };
      });
    const who = person(list["employee_id"]);
    return {
      id: list.id,
      kind: list["kind"] === "leaving" ? "leaving" : "joining",
      employeeId: list["employee_id"] as Id,
      name: nameOf(who),
      first: firstOf(who),
      anchor: dayOf(list["anchor_date"]),
      announced: list["announced"] === "yes",
      tasks: mine,
      groups: [...new Set(mine.map((one) => one.group))],
      done: mine.filter((one) => one.done).length,
      total: mine.length,
    };
  });
}

/** Days from the list's date to a day HR picks: the one number a task's date is changed by. */
export function offsetTo(anchor: string, day: string): number {
  const at = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((at(day) - at(anchor)) / 86_400_000);
}

/** The due day an offset gives, for the sheet to show before the server answers. */
export const dueFor = (anchor: string, offset: number): string => addDays(anchor, offset);

/** "Only HR sees this until it's announced" (comp 1304): a leaving list's task its person can't see yet. */
export const hrOnly = (list: RunningList, task: RunningTask): boolean => list.kind === "leaving" && !list.announced && task.hidden;

/** People a joining list can start for: joining or working, with no joining list yet. */
export function startable(employees: readonly Row[], employment: readonly Row[], lists: readonly Row[]): Row[] {
  const has = new Set(lists.filter((l) => l["kind"] === "joining").map((l) => String(l["employee_id"])));
  return employees
    .filter((e) => !has.has(String(e.id)))
    .filter((e) => {
      const job = employment.find((j) => same(j["employee_id"], e.id));
      return job !== undefined && (job["status"] === "joining" || job["status"] === "active");
    })
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

/** A person's first day, for the list's date. */
export const startOf = (employment: readonly Row[], employeeId: Id): string | null => dayOf(employment.find((j) => same(j["employee_id"], employeeId))?.["start_date"]);
