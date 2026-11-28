/**
 * The rules the app ships (`automations`).
 *
 * A joiner's checklist (S25, S28, lane D). When a person's employment is made
 * while they are joining, the rule makes their joining checklist, dated their
 * first day, from the template Settings names. The checklist's own
 * `fromTemplate` word then gives it the template's tasks in the same write.
 * Settings naming no template makes the list with no tasks, for HR to fill.
 * Only a `joining` employment: someone brought in who already works here is
 * `active`, and is given no joining list.
 *
 * The mails that no leave notice carries (T08), each about one row, each to
 * the people the rule names (`rule-mails.ts` has their words).
 *
 *  - M14: a policy version is published. Each person its read receipts list
 *    while unread gets "Please read" (AP-20). The receipts are written in the
 *    same save that publishes it (a receipt can't name somebody who can't
 *    open the draft): receipts added after the publish are not mailed.
 *  - M15: at 07:00, a joining list whose first day is today welcomes its
 *    person; and each task shown, open, not done and assigned to somebody is
 *    told to whoever does it, once.
 *
 * M16 (a confidential document expiring) is no rule: `confidential_documents`
 * is read-logged, and the engine lets no rule name a read-logged table. It
 * waits for the engine's daily job.
 *
 * Every mail goes to somebody's Adminium sign-in, and only when they can open
 * the row: a sample person, who can't sign in, is told nothing.
 */
import { l } from "./labels.ts";

const node = (id: string, kind: string, title: string, more: Record<string, unknown> = {}) => ({ id, kind, title: l(title), ...more });
const graph = (trigger: string, step: string, action: Record<string, unknown>) => ({ version: 1, nodes: [node("t", "trigger", trigger), node("tell", "action", step, { action })] });
const is = (field: string, right: unknown) => ({ left: { field }, op: "is", right });
const DAILY = { kind: "daily", time: "07:00" } as const;
/** A day column is today: between today and today, at a 07:00 run. */
const TODAY = { amount: 1, unit: "minutes" } as const;

export const JOINING_RULE = "joining-checklist";

export const AUTOMATIONS = [
  {
    key: JOINING_RULE,
    name: l("A joiner gets the joining checklist"),
    description: l("When a joiner's employment is made, makes their joining checklist from the template in Settings, dated their first day."),
    enabled: true,
    trigger: { kind: "record", event: "created", table: "employment", when: [{ left: { field: "status" }, op: "is", right: "joining" }] },
    graph: {
      version: 1,
      nodes: [
        { id: "t", kind: "trigger", title: l("A joiner gets the joining checklist") },
        {
          id: "list",
          kind: "action",
          title: l("Make the joining checklist"),
          action: {
            kind: "record.create",
            table: "checklists",
            values: {
              employee_id: "{{record.employee_id}}",
              kind: "joining",
              anchor_date: { daysAfter: { column: "start_date", days: 0 } },
              template_id: { setting: { table: "settings", column: "joining_template_id" } },
            },
          },
        },
      ],
    },
  },
  {
    key: "policy-to-read",
    name: l("A policy is published: everyone asked to read it is told"),
    description: l("E-mails each person the version's read receipts list while they have not read it. It names the policy, its version and what changed."),
    enabled: true,
    trigger: { kind: "record", event: "updated", table: "handbook_versions", changedColumn: "state", when: [is("state", "published")] },
    graph: graph("A policy is published", "Ask them to read it", {
      kind: "email",
      templateKey: "hr-policy-to-read",
      to: { kind: "listed", table: "read_receipts" },
      vars: { policy: "{{handbook_id.title}}" },
    }),
  },
  {
    key: "first-day-welcome",
    name: l("A first day: the person is welcomed"),
    description: l("At 7:00, e-mails a person whose joining checklist starts today, at their Adminium sign-in."),
    enabled: true,
    trigger: { kind: "schedule", schedule: DAILY, forEach: { table: "checklists", where: [is("kind", "joining"), { left: { field: "anchor_date" }, op: "within_next", right: TODAY }], once: true } },
    graph: graph("A joining checklist starts today", "Welcome the person", { kind: "email", templateKey: "hr-first-day", to: { kind: "staff", column: "person_user_id" } }),
  },
  {
    key: "task-assigned",
    name: l("A checklist task is shown: whoever does it is told"),
    description: l("At 7:00, e-mails whoever does each task that is shown, open and not done, once."),
    enabled: true,
    trigger: {
      kind: "schedule",
      schedule: DAILY,
      forEach: { table: "checklist_tasks", where: [is("visibility", "visible"), is("open", 1), is("done", "no"), { left: { field: "assignee_user_id" }, op: "not_empty" }], once: true },
    },
    graph: graph("A task is shown", "Tell whoever does it", { kind: "email", templateKey: "hr-task-assigned", to: { kind: "staff", column: "assignee_user_id" } }),
  },
];
