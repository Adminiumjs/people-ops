/**
 * Which columns of the app's tables hold a moment, a calendar day or a yes/no,
 * as `manifest.json` declares them. Each engine spells these its own way, and
 * the door reads every row back to one spelling. `door.test.ts` holds this file
 * to the manifest, so a new column cannot be missed.
 */
import type { Table } from "./door.ts";

/** Timestamps: SQLite hands them back without a zone. */
export const MOMENTS: Readonly<Partial<Record<Table, readonly string[]>>> = {
  employment: ["welcomed_at"],
  leaving_cases: ["access_ends_at"],
  leave_requests: ["asked_at", "updated_at"],
  request_notes: ["at"],
  request_events: ["at"],
  notices: ["read_at", "at"],
  leave_days: ["returned_at"],
  period_runs: ["at"],
  period_run_lines: ["applied_at", "undone_at"],
  leave_entries: ["at"],
  calendar_years: ["confirmed_at"],
  expiry_notices: ["seen_at", "sent_at"],
  asks: ["asked_at", "answered_at"],
  checklist_tasks: ["done_at"],
  read_receipts: ["read_at"],
  outbox: ["due_at", "created_at", "sent_at", "relay_accepted_at"],
};

/** Calendar days: `YYYY-MM-DD`, however the engine spells a date. */
export const DAYS: Readonly<Partial<Record<Table, readonly string[]>>> = {
  leave_policies: ["valid_from"],
  employees: ["left_on", "manager_since"],
  employment: ["start_date"],
  leaving_cases: ["last_day"],
  employee_private: ["birth_date"],
  employment_terms: ["valid_from", "valid_to"],
  leave_requests: ["first_day", "last_day", "proposal_first_day", "proposal_last_day"],
  leave_days: ["day"],
  leave_lots: ["usable_from", "expires_on"],
  sick_records: ["certificate_on", "follow_up_on"],
  days: ["day"],
  blocked_days: ["first_day", "last_day"],
  absence_limits: ["first_day", "last_day", "requests_close_on"],
  covers: ["from_day", "to_day"],
  expiry_notices: ["carry_until"],
  checklists: ["anchor_date"],
  checklist_tasks: ["anchor_date", "due_on", "visible_from"],
  documents: ["added_on", "expires_on"],
  confidential_documents: ["added_on", "expires_on"],
  handbook_versions: ["published_on"],
  settings: ["go_live"],
};

/** Yes/no columns: SQLite and MySQL hand back 0 or 1. */
export const YES_NO: Readonly<Partial<Record<Table, readonly string[]>>> = {
  leave_types: ["needs_approval", "asks_reason"],
  employees: ["listed"],
  employment: ["welcomed"],
  checklist_tasks: ["done"],
  // What's switched on (S45): the desk reads Checklists and Company documents.
  settings: ["time_in_lieu_on", "checklists_on", "company_documents_on", "confidential_area_on", "absence_by_team_on"],
};
