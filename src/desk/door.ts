/**
 * The desk's door into Adminium: who is signed in, the facts about this
 * install, row reads and own-row writes, and (through `leave`) every move of a
 * request. Screens never reach past it, whichever Adminium answers: the real
 * one over the person's session (`adminiumDesk.ts`), or the typed fake the
 * preview runs on (`testing/`).
 *
 * THE CLIENT DECIDES NOTHING. A count, a state, who decides and what a
 * colleague may see are Adminium's answers, carried as they came. A figure a
 * screen shows is a figure the door was handed.
 */
import type { HrDoor } from "./hr/door.ts";
import type { LeaveDoor } from "./leave.ts";
import type { RecordsStatement } from "./records.ts";
import type { ListCondition } from "./transport/snapshotPort.ts";
import type { Id, Row } from "./wire.ts";

/** The app's 43 tables, by the names the manifest gives them. `door.test.ts` holds this list to the manifest. */
export type Table =
  | "policy_groups"
  | "leave_types"
  | "leave_policies"
  | "departments"
  | "positions"
  | "locations"
  | "work_patterns"
  | "pattern_days"
  | "employees"
  | "employment"
  | "leaving_cases"
  | "employee_private"
  | "employment_terms"
  | "leave_requests"
  | "request_notes"
  | "request_events"
  | "notices"
  | "leave_days"
  | "leave_balances"
  | "leave_lots"
  | "leave_day_lots"
  | "period_runs"
  | "period_run_lines"
  | "leave_entries"
  | "sick_records"
  | "days"
  | "calendar_years"
  | "blocked_days"
  | "absence_limits"
  | "covers"
  | "expiry_notices"
  | "asks"
  | "checklist_templates"
  | "template_tasks"
  | "checklists"
  | "checklist_tasks"
  | "documents"
  | "confidential_documents"
  | "handbook"
  | "handbook_versions"
  | "read_receipts"
  | "outbox"
  | "settings";

/**
 * The tables a person writes through `/data`, each to their own row. A leave
 * table is never here: every move of a request goes through `door.leave`.
 */
export type OwnTable = "employee_private" | "employment" | "read_receipts" | "checklist_tasks" | "asks";

export type Action = "read" | "create" | "update" | "delete";

/** The app's roles, by the manifest's key. */
export type DeskRole = "starter" | "employee" | "manager" | "hr" | "confidential";

/** Who is signed in. `roles` shapes the menu; what they may reach is judged by Adminium on every call. */
export interface Person {
  /** Their Adminium account. */
  id: string | null;
  name: string;
  email: string;
  /** The app's roles they hold. */
  roles: DeskRole[];
  /** Whether their grants reach a table, so a screen can leave out a button that would be refused. */
  can(table: Table, action: Action): boolean;
}

/** The facts about this install that are not rows. */
export interface DeskFacts {
  /** The connection's zone: the last resort when a person has no location. */
  zone: string;
  connectionId: string | null;
  /** What the operator called this app. */
  appName: string | null;
  /** The add-ons attached and on, by key. */
  addOns: string[];
  /** The app's parts, each on or off; null when the server does not say. */
  modules: Record<string, boolean> | null;
}

/** The signed-in person's own row and what hangs off it. */
export interface Me {
  /** Their `employees` row. */
  employee: Row;
  /** Their `employment` row; null when the server gives none. */
  employment: Row | null;
  location: Row | null;
  position: Row | null;
  /** Their location's zone: every time and greeting on their screens reads it (P1a-F15). */
  zone: string;
  /** The company's name from `settings`; null when it is unset or unread. */
  company: string | null;
  /** The desk's sections the company has switched off in Settings (S45); none when unset or unread. */
  off?: readonly SwitchableView[];
  /** The leave types switched off in Settings, by code (S47: Time in lieu): offered for nothing new; what is already held stays. */
  offTypes?: readonly string[];
}

/** The desk's sections a Settings switch can hide (S45): First weeks (Checklists) and Documents (Company documents). */
export type SwitchableView = "first" | "docs" | "checklists" | "handbook" | "confidential";

/**
 * Who this account is in the app. `unlinked` is a complete answer (E05): the
 * account has no `employees` row. A read that FAILS is not this; it throws,
 * and the desk shows "can't reach" (E06), never sample data.
 */
export type Standing = { state: "linked"; me: Me } | { state: "unlinked" };

export interface RowQuery {
  where?: ListCondition;
  /** `column.desc,column2.asc`, at most three keys. */
  order?: string;
  /** Stop after this many rows. Absent reads every page. */
  limit?: number;
}

export interface OwnWrite {
  /** The state the screen saw, for a table with states: a row that moved on since is refused. */
  from?: string;
  /** Plain columns as the screen saw them: a change made since is refused (`ROW_CHANGED`). */
  seen?: Record<string, unknown>;
}

export interface DeskDoor {
  who(): Person;
  facts(): DeskFacts;
  /** The server's clock, as epoch ms. Never the device's. */
  now(): number;
  /** Resolves this account to its `employees` row. Throws when the server can't be read. */
  standing(): Promise<Standing>;
  /** Every row this person may read of a table, in pages. A table their grants don't reach reads as empty. */
  rows(table: Table, query?: RowQuery): Promise<Row[]>;
  /** One row by its key; null when it isn't there for this person. */
  row(table: Table, id: Id): Promise<Row | null>;
  /** A new row of the person's own. `clientKey` makes a retry answer the first row. */
  createOwn(table: OwnTable, values: Record<string, unknown>, clientKey?: string): Promise<Row>;
  /** A change to a row of the person's own. */
  saveOwn(table: OwnTable, id: Id, values: Record<string, unknown>, write?: OwnWrite): Promise<Row>;
  /** Every move of a request, and the one colleague read. */
  readonly leave: LeaveDoor;
  /** What this app records (E39), in the reader's language; null on an Adminium without the statement (S24 e). */
  recordsStatement(locale: string): Promise<RecordsStatement | null>;
  /** HR's writes and the people door. The server judges every call: holding this is no grant. */
  readonly hr?: HrDoor;
  signOut?(): Promise<void>;
  /**
   * S51 M3: when somebody at work issued a sign-in for this account that was then
   * used, and the person hasn't dismissed it (`GET /api/v1/me` → `signInIssued`);
   * `at` is when it was made, epoch ms. Null otherwise, and on an engine before it.
   */
  signInIssued?(): Promise<{ at: number } | null>;
  /** The person has seen it (`POST /api/v1/me/sign-in-issued/dismiss`). */
  dismissSignInIssued?(): Promise<void>;
}
