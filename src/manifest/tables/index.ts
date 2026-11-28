/**
 * Every table of the app, one module per group, with the two rules that hold
 * across them: a wildcard grant reaches none of them (`access: "named"`), and
 * the leave type and free text are personal wherever they appear.
 */
import { filled, mine, type Table } from "../columns.ts";
import { LEAVE_TABLES, POLICY_TABLES } from "./leave.ts";
import { ORG_TABLES } from "./org.ts";
import { RECORD_TABLES } from "./records.ts";

/** Beyond what each module marks: the leave type, and the free text about a person. */
const PERSONAL: Readonly<Record<string, readonly string[]>> = {
  leave_requests: ["leave_type_id"],
  request_notes: ["body"],
  request_events: ["data"],
  leave_days: ["leave_type_id"],
  leave_balances: ["leave_type_id"],
  leave_lots: ["leave_type_id"],
  leave_entries: ["reason"],
  period_run_lines: ["leave_type_id", "figures", "error"],
  sick_records: ["note"],
  expiry_notices: ["leave_type_id", "text"],
  asks: ["about"],
  checklist_tasks: ["title"],
};

/**
 * The words a person types that a row means nothing without: names, titles, what an ask is about and says, a note's
 * words. A typed `""` or spaces is refused on every write (S30). The kinds, states and keys the engine writes are not here.
 */
export const NOT_BLANK: Readonly<Record<string, readonly string[]>> = {
  policy_groups: ["name"],
  leave_types: ["name", "short_name"],
  departments: ["name"],
  positions: ["name"],
  locations: ["name", "country", "time_zone"],
  work_patterns: ["name"],
  employees: ["name"],
  request_notes: ["body"],
  days: ["name"],
  asks: ["about", "body"],
  checklist_templates: ["name"],
  template_tasks: ["group_name", "title"],
  checklist_tasks: ["group_name", "title"],
  documents: ["title"],
  confidential_documents: ["title"],
  handbook: ["slug", "title"],
};

/** Every open of a row is logged first, under the person it is about. */
const READ_LOGGED: Readonly<Record<string, { subject: string }>> = {
  confidential_documents: { subject: "employee_id" },
};

function held(table: Table): Table {
  const marks = PERSONAL[table.ref] ?? [];
  const typed = NOT_BLANK[table.ref] ?? [];
  const readLog = READ_LOGGED[table.ref];
  return {
    ...table,
    access: "named",
    ...(readLog === undefined ? {} : { readLog }),
    columns: table.columns.map((column) => {
      const marked = marks.includes(column.ref) ? mine(column) : column;
      return typed.includes(column.ref) ? filled(marked) : marked;
    }),
  };
}

export const TABLES: Table[] = [...POLICY_TABLES, ...ORG_TABLES, ...LEAVE_TABLES, ...RECORD_TABLES].map(held);
