/**
 * The rules the app ships (`automations`).
 *
 * One: a joiner's checklist (S25, S28). When a person's employment is made
 * while they are joining, the rule makes their joining checklist, dated their
 * first day, from the template Settings names. The checklist's own
 * `fromTemplate` word then gives it the template's tasks in the same write.
 * Settings naming no template makes the list with no tasks, for HR to fill.
 *
 * Only a `joining` employment: someone brought in who already works here is
 * `active`, and is given no joining list.
 */
import { l } from "./labels.ts";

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
];
