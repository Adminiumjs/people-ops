/**
 * Who may do what, enforced by Adminium on every read and write (plan §7).
 *
 *   starter       before the first day: their own rows, checklist and documents,
 *                 and the company handbook. Nothing about a colleague (AP-9).
 *   employee      from day one: their own rows, the directory, the company's rules.
 *   manager       follows from having direct reports: their employment and terms,
 *                 and the teams' absence limits and blocked periods (S31).
 *                 Team leave comes through the `leave` door, never a table read.
 *   hr            every record by name, except confidential documents.
 *   confidential  only `roles.manage` gives it: confidential documents, and the
 *                 confidential area's switch in settings (S45).
 *
 * All five open screens only. Grants add up across a person's roles, so every
 * read here carries its own row limit: one plain read would lift the others.
 * Nobody holds a generic update on `leave_requests` or a write on a kept table.
 * A cover holds no reach on any leave table.
 */
import { HOLIDAY_READS } from "./add-ons.ts";
import { titles } from "./labels.ts";
import { LEAVE_KEPT_KEYS } from "../leave-core/leave-shape.ts";
import { pages } from "./pages.ts";
import { TABLES } from "./tables/index.ts";

const grant = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);
const pii = (table: string) => `table:@${table}:read_pii`;
const reads = (...tables: string[]) => tables.flatMap((table) => grant(table, "read"));
const columnsOf = (ref: string) => TABLES.find((t) => t.ref === ref)!.columns;

/** The columns of a table Adminium decides: no role types them. */
const decided = (ref: string): Set<string> =>
  new Set(
    columnsOf(ref)
      .filter((c) => c.ref === "id" || ["rollup", "formula", "copy", "stamp", "sequence"].some((rule) => c.rules?.[rule] !== undefined))
      .map((c) => c.ref),
  );
const typed = (ref: string, ...leaveOut: string[]): string[] => columnsOf(ref).map((c) => c.ref).filter((c) => !decided(ref).has(c) && !leaveOut.includes(c));
const allBut = (ref: string, ...leaveOut: string[]): string[] => columnsOf(ref).map((c) => c.ref).filter((c) => !leaveOut.includes(c));

const OWN = { reach: "own" } as const;
const ownRead = { rows: { read: OWN } };

/** What a colleague sees of a person. Never an account, a staff reference, a language, or who managed them since when. */
export const DIRECTORY = ["id", "name", "preferred_name", "work_email", "position_id", "location_id", "manager_id", "listed", "tint"];
/** The kept tables, by their refs: read, and never written by a role. */
export const KEPT_REFS = ["leave_days", "leave_day_lots", "leave_lots", "leave_entries", "leave_balances", "request_events", "notices", "covers", "period_runs", "period_run_lines", "expiry_notices"];
if (KEPT_REFS.length !== LEAVE_KEPT_KEYS.length) throw new Error("the kept tables have moved");

/** A person's own leave rows: the only generic read of them besides HR's. */
export const OWN_LEAVE = ["leave_requests", "request_notes", "request_events", "leave_days", "leave_day_lots", "leave_lots", "leave_entries", "leave_balances", "notices", "expiry_notices"];
/** The company's rules: a fact about the company, never about a person. */
const COMPANY_RULES = ["work_patterns", "pattern_days", "policy_groups", "leave_types", "leave_policies", "days", "calendar_years"];
/** A team's rules, also a fact about the company: the manager reads them whole, HR keeps them. */
export const TEAM_RULES = ["absence_limits", "blocked_days"];
/** What's switched on (S45): every screen hides what is off, so everyone reads the switches. */
export const SWITCHES = ["time_in_lieu_on", "checklists_on", "company_documents_on", "confidential_area_on", "absence_by_team_on"];
/** Turning the confidential area off or on is the Confidential role's and the owner's alone (S45): HR reads it. */
export const CONFIDENTIAL_SWITCH = "confidential_area_on";
const SETTINGS_READS = ["id", "company_name", "help_line", "default_language", ...SWITCHES];
/** The company handbook: every policy, and each version once it is published. A fact about the company, so a starter reads it too (S25). */
const HANDBOOK_READS = reads("handbook", "handbook_versions");
const PUBLISHED = { rows: { read: { reach: "all", while: { column: "state", in: ["published"] } } } };
const REQUEST_READS = allBut("leave_requests", "client_key", "staff_ref");
const NOTE_READS = allBut("request_notes", "client_key");
/**
 * What a person asks for. Everything else on a request is the engine's, the
 * retry key included (S51 L3): it comes as `clientKey` and is kept as the
 * engine's hash over the person's account, so the same key from two people is
 * two rows, and nobody can type one in to learn another's is taken.
 */
const REQUEST_MAKES = ["employee_id", "leave_type_id", "first_day", "last_day", "first_part", "last_part"];
const MY_DETAILS = ["phone", "personal_email", "home_address", "emergency_relation", "emergency_phone"];

/** A task is the person's once it is shown, and the assignee's once its list is open. */
const TASK_READS = [
  { reach: "own", by: "person_user_id", while: { column: "shown", in: [1] } },
  { reach: "own", by: "assignee_user_id", while: { column: "open", in: [1] } },
];
const taskLimit = {
  rows: { read: TASK_READS, update: { reach: "own", by: "assignee_user_id", while: { column: "open", in: [1] } } },
  writable: ["done"],
};
const listLimit = { rows: { read: { reach: "own", by: "person_user_id", while: { column: "open", in: [1] } } } };

/** What everyone with an account holds: their own rows and their own first weeks. */
const OWN_GRANTS = [
  "app:@:staff",
  ...reads("departments", "positions", "locations", "settings"),
  ...grant("employees", "read", "read_pii"),
  ...grant("employment", "read", "read_pii", "update"),
  ...grant("employee_private", "read", "read_pii", "update"),
  ...grant("employment_terms", "read"),
  ...grant("checklists", "read"),
  ...grant("checklist_tasks", "read", "read_pii", "update"),
  ...grant("documents", "read", "read_pii"),
];
const OWN_LIMITS = {
  settings: { readable: SETTINGS_READS },
  employment: { rows: { read: OWN, update: OWN }, writable: ["welcomed"], writableValues: { welcomed: [true] } },
  employee_private: { rows: { read: OWN, update: OWN }, writable: MY_DETAILS },
  employment_terms: ownRead,
  checklists: listLimit,
  checklist_tasks: taskLimit,
  documents: ownRead,
};

const HR_READ_ONLY = [...KEPT_REFS, "outbox"];
const HR_NO_DELETE = ["employees", "employment", "leaving_cases", "employee_private", "employment_terms", "documents", "checklists", "checklist_tasks", "handbook", "handbook_versions", "locations", "work_patterns", "policy_groups", "leave_types", "leave_policies", "calendar_years", "sick_records"];
/** A team or a position goes only once nothing links to it: the database refuses it while anything does (Found 30). */
const HR_DELETES = ["departments", "positions", "pattern_days", "days", "blocked_days", "absence_limits", "checklist_templates", "template_tasks"];
const PERSONAL_TO_HR = ["employees", "employment", "leaving_cases", "employee_private", "documents", "checklist_tasks", "leave_requests", "request_notes", "request_events", "leave_days", "leave_lots", "leave_entries", "leave_balances", "period_run_lines", "sick_records", "expiry_notices", "asks", "outbox"];

export const ROLES = [
  {
    key: "starter",
    name: "New starter",
    names: titles("New starter"),
    screensOnly: true,
    invitedByApp: "before-start",
    permissions: [...OWN_GRANTS, ...HANDBOOK_READS],
    limits: {
      ...OWN_LIMITS,
      handbook_versions: PUBLISHED,
      departments: { readable: ["id", "name"] },
      employees: { rows: { read: OWN }, readable: DIRECTORY },
    },
  },
  {
    key: "employee",
    name: "Employee",
    names: titles("Employee"),
    screensOnly: true,
    invitedByApp: "from-start",
    permissions: [
      ...OWN_GRANTS,
      ...reads(...COMPANY_RULES, "covers"),
      ...HANDBOOK_READS,
      ...OWN_LEAVE.flatMap((table) => grant(table, "read")),
      ...["leave_requests", "request_notes", "request_events", "leave_days", "leave_lots", "leave_entries", "leave_balances", "expiry_notices"].map(pii),
      ...grant("leave_requests", "create"),
      ...grant("request_notes", "create"),
      ...grant("read_receipts", "read", "update"),
      ...grant("asks", "read", "read_pii", "create"),
    ],
    limits: {
      ...OWN_LIMITS,
      employees: { rows: { read: [OWN, { reach: "all", while: { column: "listed", in: [true] } }] }, readable: DIRECTORY },
      handbook_versions: PUBLISHED,
      covers: ownRead,
      leave_requests: { rows: { read: OWN }, readable: REQUEST_READS, creatable: REQUEST_MAKES },
      request_notes: { rows: { read: OWN }, readable: NOTE_READS, creatable: ["request_id", "body"] },
      request_events: ownRead,
      leave_days: ownRead,
      leave_day_lots: ownRead,
      // A lot's totals add up rows of other tables: a person's figures come from the leave door's one read.
      leave_lots: { rows: { read: OWN }, readable: allBut("leave_lots", "used", "moved", "left") },
      leave_entries: ownRead,
      leave_balances: ownRead,
      notices: ownRead,
      expiry_notices: ownRead,
      read_receipts: { rows: { read: OWN, update: OWN }, writable: ["state"], writableValues: { state: ["read"] } },
      asks: { rows: { read: OWN }, creatable: ["employee_id", "about", "body"] },
    },
  },
  {
    key: "manager",
    name: "Manager",
    names: titles("Manager"),
    screensOnly: true,
    followsFrom: { table: "employees", column: "manager_user_id", while: { column: "listed", in: [true] } },
    // A team's limits and blocked periods are company facts with no person in them, read whole as the company's rules
    // are (S31: Contested days and the card's limit lines need them). The engine has no reach "my reports' teams".
    permissions: ["app:@:staff", ...grant("employment", "read", "read_pii"), ...grant("employment_terms", "read"), ...reads(...TEAM_RULES)],
    limits: {
      // By the column, so a role that has gone stale reaches nobody.
      employment: { rows: { read: { reach: "own", via: "employee_id", by: "manager_user_id" } } },
      employment_terms: { rows: { read: { reach: "own", via: "employee_id", by: "manager_user_id" } } },
    },
  },
  {
    key: "hr",
    name: "HR",
    names: titles("HR"),
    screensOnly: true,
    permissions: [
      "app:@:staff",
      "people:@:manage",
      // The accountant's report (S6, A3): HR's alone. A manager reads their team's leave through the door, never this file.
      "leave:@:report",
      ...HR_READ_ONLY.flatMap((table) => grant(table, "read")),
      ...HR_NO_DELETE.flatMap((table) => grant(table, "read", "create", "update")),
      ...HR_DELETES.flatMap((table) => grant(table, "read", "create", "update", "delete")),
      ...grant("leave_requests", "read", "create"),
      ...grant("request_notes", "read", "create"),
      ...grant("asks", "read", "update"),
      ...grant("read_receipts", "read", "create"),
      ...grant("settings", "read", "update"),
      ...PERSONAL_TO_HR.map(pii),
      ...pages().map((page) => `page:@${String(page["ref"])}:view`),
    ],
    limits: {
      employees: { writable: typed("employees", "user_id", "left_on"), creatable: typed("employees", "user_id", "left_on") },
      leave_requests: { readable: REQUEST_READS, creatable: REQUEST_MAKES },
      request_notes: { readable: NOTE_READS, creatable: ["request_id", "body"] },
      asks: { writable: ["answer", "state"] },
      // A records-expiring mail's count is about confidential documents, which HR does not read (S39).
      outbox: { readable: allBut("outbox", "was") },
      // Every setting but the confidential area's switch (S45): HR with the Confidential role holds both.
      settings: { writable: typed("settings", CONFIDENTIAL_SWITCH) },
    },
    // Holiday Calendars' public holidays, while it is connected: Places and days fills a place's year from them.
    tables: HOLIDAY_READS,
  },
  {
    key: "confidential",
    name: "Confidential records",
    names: titles("Confidential records"),
    screensOnly: true,
    permissions: ["app:@:staff", ...grant("confidential_documents", "read", "read_pii", "create", "update"), ...grant("settings", "read", "update")],
    // The confidential area's switch and nothing else of the settings (S45). The owner is never limited.
    limits: { settings: { readable: SETTINGS_READS, writable: [CONFIDENTIAL_SWITCH] } },
  },
];

/** Who the app's people are, for its door: it invites and stops them, and hands out no other role. */
export const STAFF_ACCOUNTS = {
  table: "employees",
  identity: "user_id",
  address: "work_email",
  start: { table: "employment", via: "employee_id", column: "start_date" },
  zone: { via: "location_id", table: "locations", column: "time_zone" },
};
