/**
 * How long each kind of record is kept (A4, P6). A table is in one class.
 *
 * A class with `law` stays through an erasure until its period ends; one
 * without goes when the person is erased (P6-F21). An empty date on `from`
 * means the row is never due, so a person who hasn't left keeps their records
 * and an unread notice stays until it is read.
 *
 * Time off is one bundle: one person's closed year, deleted whole so that
 * totals stay true. A carried lot belongs to the year it feeds (P6-F18).
 */
import { l } from "./labels.ts";

const AFTER_LEAVING = ["employee_id", "left_on"];
const byEmployee = (...tables: string[]) => Object.fromEntries(tables.map((table) => [table, "employee_id"]));

export const RECORD_CLASSES = [
  {
    key: "time-off",
    label: l("Time off records"),
    what: l("Requests, days, balance lots and ledger entries"),
    tables: ["leave_lots", "leave_requests", "leave_days", "leave_day_lots", "leave_entries", "leave_balances", "request_events", "sick_records", "period_run_lines"],
    person: { ...byEmployee("leave_lots", "leave_requests", "leave_days", "leave_entries", "leave_balances", "sick_records", "period_run_lines"), leave_day_lots: "person_user_id", request_events: "person_user_id" },
    keep: { n: 6, unit: "years", from: ["expires_on"] },
    then: "bundle",
    law: "contract",
  },
  {
    key: "request-notes",
    label: l("Notes on requests"),
    what: l("Free-text notes added to time off requests"),
    tables: ["request_notes"],
    person: byEmployee("request_notes"),
    keep: { n: 12, unit: "months", from: ["at"] },
    then: "empty",
    empties: ["body"],
  },
  {
    key: "expiry-notices",
    label: l("Notices about expiring days"),
    what: l("Includes the text as sent"),
    tables: ["expiry_notices"],
    person: byEmployee("expiry_notices"),
    keep: { n: 6, unit: "years", from: ["sent_at"] },
    then: "delete",
    law: "contract",
  },
  {
    // Only a notice someone has read can expire: an unread one stays.
    key: "notices",
    label: l("Messages in the app"),
    what: l("What a person was told about their requests"),
    tables: ["notices"],
    person: byEmployee("notices"),
    keep: { n: 12, unit: "months", from: ["read_at"] },
    then: "delete",
  },
  {
    key: "personal-documents",
    label: l("Personal documents"),
    what: l("Contracts, letters and other files on a person"),
    tables: ["documents"],
    person: byEmployee("documents"),
    keep: { n: 6, unit: "years", from: AFTER_LEAVING },
    then: "delete",
  },
  {
    key: "confidential-documents",
    label: l("Confidential documents"),
    what: l("Right-to-work checks and medical letters"),
    tables: ["confidential_documents"],
    person: byEmployee("confidential_documents"),
    keep: { n: 2, unit: "years", from: AFTER_LEAVING },
    then: "delete",
    law: "contract",
  },
  {
    key: "employment-records",
    label: l("Employment records"),
    what: l("Start date, terms, private details and the leaving case"),
    tables: ["employment", "employee_private", "employment_terms", "leaving_cases"],
    person: byEmployee("employment", "employee_private", "employment_terms", "leaving_cases"),
    keep: { n: 6, unit: "years", from: AFTER_LEAVING },
    then: "delete",
  },
  {
    key: "checklists",
    label: l("Checklists"),
    what: l("Joining and leaving checklists"),
    tables: ["checklists", "checklist_tasks"],
    person: byEmployee("checklists", "checklist_tasks"),
    keep: { n: 2, unit: "years", from: ["anchor_date"] },
    then: "delete",
  },
  {
    key: "corrections",
    label: l("Correction requests"),
    what: l("What a person asked HR to change, and the answer"),
    tables: ["asks"],
    person: byEmployee("asks"),
    keep: { n: 2, unit: "years", from: ["answered_at"] },
    then: "delete",
  },
  {
    key: "policy-reads",
    label: l("Policy read receipts"),
    what: l("Who has read which version of a policy"),
    tables: ["read_receipts"],
    person: byEmployee("read_receipts"),
    keep: { n: 6, unit: "years", from: ["read_at"] },
    then: "delete",
  },
  {
    key: "covers",
    label: l("Covers"),
    what: l("Who decided for whom, and when"),
    tables: ["covers"],
    person: { covers: "for_user_id" },
    keep: { n: 2, unit: "years", from: ["to_day"] },
    then: "delete",
  },
];

/** The tables about people that no class sweeps, and why (P6-F17). */
export const NOT_SWEPT: Readonly<Record<string, string>> = {
  employees: "Every record points at this row. An erasure empties it, and it outlives the classes that read it.",
  outbox: "The engine's own mail log: a sweep here could take a message still queued.",
};
