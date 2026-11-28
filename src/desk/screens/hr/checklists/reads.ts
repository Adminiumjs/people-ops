/**
 * Checklists' reads and writes through the door, as HR makes them. The
 * contract runs these same functions over a real HR session.
 */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import { num, same, type Id, type Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { assigneeOf, changedValues, copiedTasks, listsOf, startable, templateOf, templateValues, type CopyFor, type ListKind, type Lists, type RunningList, type RunningTask, type TaskForm, type Template } from "./model.ts";

export interface TemplatesRead {
  joining: Template;
  leaving: Template;
  lists: Lists;
}

/** Both templates, and how many lists are running (D27's side line). */
export async function readTemplates(door: DeskDoor): Promise<TemplatesRead> {
  const [templates, tasks, lists] = await Promise.all([door.rows("checklist_templates"), door.rows("template_tasks"), readLists(door)]);
  return { joining: templateOf(templates, tasks, "joining"), leaving: templateOf(templates, tasks, "leaving"), lists };
}

export interface ListsRead extends Lists {
  /** People a joining list can start for. */
  canStart: Row[];
  employees: Row[];
  employment: Row[];
  joining: Template;
}

async function readLists(door: DeskDoor): Promise<Lists> {
  const [lists, tasks, employees] = await Promise.all([door.rows("checklists"), door.rows("checklist_tasks"), door.rows("employees")]);
  return listsOf(lists, tasks, employees);
}

/** The lists running now (D28), and what "Start a joining list" needs. */
export async function readRunning(door: DeskDoor): Promise<ListsRead> {
  const [lists, tasks, employees, employment, templates, templateTasks] = await Promise.all([
    door.rows("checklists"),
    door.rows("checklist_tasks"),
    door.rows("employees"),
    door.rows("employment"),
    door.rows("checklist_templates"),
    door.rows("template_tasks"),
  ]);
  return { ...listsOf(lists, tasks, employees), canStart: startable(employees, employment, lists), employees, employment, joining: templateOf(templates, templateTasks, "joining") };
}

/**
 * A template task saved. A kind with no template yet gets one in the same
 * write, named as HR's screen names the kind, with this task under it.
 */
export async function saveTemplateTask(door: DeskDoor, template: Template, form: TaskForm, nameForNew: string): Promise<HrResult<Row> | null> {
  const hr = hrOf(door);
  if (template.id === null) return hr.create("checklist_templates", { name: nameForNew, kind: template.kind }, { template_tasks: [templateValues(template, form)] });
  if (form.id === null) return hr.create("template_tasks", { template_id: template.id, ...templateValues(template, form) });
  const values = changedValues(template, form);
  if (Object.keys(values).length === 0) return null;
  return hr.save("template_tasks", form.id, values);
}

export const removeTemplateTask = (door: DeskDoor, id: Id): Promise<HrResult<null>> => hrOf(door).remove("template_tasks", id);

export interface StartAsk {
  kind: ListKind;
  employee: Row;
  anchor: string;
  buddyId: Id | null;
  /** The HR person starting it, for the tasks "People Ops" does. */
  hrId: Id | null;
}

/**
 * A list started from the kind's template. The engine copies the template's
 * tasks with the list, in one write (S28 `fromTemplate`); who does each is the
 * template's role, made a person here and saved on each copied task after it.
 * A kind with no template row yet is copied by hand, in the same one write.
 */
export async function startList(door: DeskDoor, template: Template, ask: StartAsk): Promise<HrResult<Row>> {
  const hr = hrOf(door);
  const people: CopyFor = { employeeId: ask.employee.id, managerId: (ask.employee["manager_id"] as Id | null | undefined) ?? null, buddyId: ask.buddyId, hrId: ask.hrId };
  const values = { employee_id: ask.employee.id, kind: ask.kind, anchor_date: ask.anchor, buddy_id: ask.buddyId };
  if (template.id === null) return hr.create("checklists", values, { checklist_tasks: copiedTasks(template, people) });
  const made = await hr.create("checklists", { ...values, template_id: template.id });
  if (!made.ok) return made;
  const copied = await door.rows("checklist_tasks", { where: { column: "checklist_id", op: "eq", value: made.value.id } });
  for (const task of template.tasks) {
    const row = copied.find((one) => num(one["position"]) === task.position);
    if (row === undefined) continue;
    const change: Record<string, unknown> = {};
    const who = assigneeOf(task.who, people);
    if (who !== null) change["assignee_id"] = who;
    if (Object.keys(change).length > 0) await hr.save("checklist_tasks", row.id, change);
  }
  return made;
}

/** A task ticked or unticked. A tick made by someone else since is refused, never overwritten. */
export const setDone = (door: DeskDoor, task: RunningTask, done: boolean): Promise<HrResult<Row>> => hrOf(door).save("checklist_tasks", task.id, { done }, { done: task.done });

/**
 * One task's date and who does it. The date goes as its offset from the list's
 * date, so the server stamps it and a later move of the list carries it along.
 */
export function changeTask(door: DeskDoor, task: RunningTask, change: { offset: number; assigneeId: Id | null }): Promise<HrResult<Row>> | null {
  const values: Record<string, unknown> = {};
  if (change.offset !== task.offset) values["offset_days"] = change.offset;
  if (!same(change.assigneeId, task.assigneeId) && !(change.assigneeId === null && task.assigneeId === null)) values["assignee_id"] = change.assigneeId;
  if (Object.keys(values).length === 0) return null;
  return hrOf(door).save("checklist_tasks", task.id, values, { offset_days: task.offset });
}

/** A list's date moved: every task not done moves with it (S15v); a done one keeps its dates. */
export function moveList(door: DeskDoor, list: RunningList, anchor: string): Promise<HrResult<Row>> | null {
  if (anchor === list.anchor) return null;
  return hrOf(door).save("checklists", list.id, { anchor_date: anchor }, list.anchor === null ? undefined : { anchor_date: list.anchor });
}
