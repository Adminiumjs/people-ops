/**
 * The company's shape and its people.
 *
 * `employees` is the directory and nothing more: what a colleague may see. What
 * is only the person's, or HR's, sits in its own one-to-one table, so a role's
 * reach is a table and never a list of columns to remember.
 */
import { MINE, address, at, audited, bool, choice, date, fk, id, int, mine, named, opt, personOf, staff, text, type Table } from "../columns.ts";

const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export const ORG_TABLES: Table[] = [
  {
    ref: "departments",
    ...named("Department", "Departments"),
    keyField: "name",
    // `lead` is a staff column, not a link: a link would close a loop through employees and positions (AP-18).
    columns: [id, text("name", 80, "Name", { semantic: "name", unique: true }), staff("lead", "Lead")],
  },
  {
    ref: "positions",
    ...named("Position", "Positions"),
    keyField: "name",
    columns: [id, text("name", 120, "Name", { semantic: "name", unique: true }), fk("department_id", "departments", "Department")],
  },
  {
    ref: "locations",
    ...named("Location", "Locations"),
    keyField: "name",
    columns: [
      id,
      text("name", 80, "Name", { semantic: "name", unique: true }),
      text("kind", 80, "What it is", opt),
      text("country", 2, "Country"),
      text("region", 60, "Region", opt),
      text("time_zone", 64, "Time zone"),
      fk("policy_group_id", "policy_groups", "Leave rules", opt),
    ],
  },
  {
    ref: "work_patterns",
    ...named("Work pattern", "Work patterns"),
    keyField: "name",
    columns: [
      id,
      text("name", 80, "Name", { semantic: "name", unique: true }),
      int("share", "Share of a full week, in thousandths", { default: 1000 }),
      int("weeks", "Weeks before it repeats", { default: 1 }),
    ],
  },
  {
    ref: "pattern_days",
    ...named("Pattern day", "Pattern days"),
    unique: [["pattern_id", "week", "weekday"]],
    columns: [
      id,
      fk("pattern_id", "work_patterns", "Pattern"),
      int("week", "Week", { default: 1 }),
      choice("weekday", "Day", DAYS),
      int("hours", "Hours", { default: 8 }),
    ],
  },
  {
    ref: "employees",
    ...named("Person", "People"),
    keyField: "name",
    belongs: [{ column: "user_id", identity: true }],
    columns: [
      id,
      audited(mine(text("name", 120, "Name [person]", { semantic: "name" }))),
      audited(mine(text("preferred_name", 80, "Preferred name", opt))),
      address(audited(mine(text("work_email", 191, "Work e-mail", { ...opt, semantic: "email", unique: true })))),
      audited(fk("position_id", "positions", "Position", opt)),
      audited(fk("location_id", "locations", "Location", opt)),
      // Nobody changes their own manager, and no edit makes a loop (DC-6).
      audited(fk("manager_id", "employees", "Manager", { ...opt, rules: { changes: [{ notBy: ["user_id"], notLoop: true }] } })),
      bool("listed", "Listed in the directory", true),
      // The day they left, set by the leaving run. Records kept "after the person leaves" count from it; empty is never due.
      date("left_on", "Left on", opt),
      text("staff_ref", 40, "Staff reference", { ...opt, unique: true }),
      text("tint", 7, "Picture colour", opt),
      // Text, because the outbox writes a person's mail in the language this holds.
      text("language", 16, "Language", opt),
      staff("user_id", "Account", { unique: true }),
      staff("manager_user_id", "Manager's account", { rules: { copy: { via: "manager_id", from: "user_id", mode: "always", follow: true, clearsWithLink: true } } }),
      // From this day the manager may see a discreet type. Adminium's alone: a person can't move it back.
      date("manager_since", "Manager since", { ...opt, rules: { stamp: { set: "today", on: ["create", { columns: ["manager_id"] }], strict: true } } }),
    ],
  },
  {
    ref: "employment",
    ...named("Employment", "Employment"),
    belongs: [...MINE, { via: "employee_id" }],
    columns: [
      id,
      fk("employee_id", "employees", "Person", { unique: true }),
      personOf(),
      date("start_date", "Start date"),
      int("prior_service_months", "Earlier service, in months", opt),
      choice("status", "Status", { joining: "Joining", active: "Active", leaving: "Leaving", left: "Left" }, { default: "joining", tones: { joining: "info", active: "pos", leaving: "warn", left: "neutral" } }),
      mine(text("pronouns", 40, "Pronouns", opt)),
      // The welcome shows once: the person's own tick, and the server's time.
      bool("welcomed", "Has seen the welcome", false),
      at("welcomed_at", "Welcomed", { ...opt, rules: { stamp: { set: "now", on: { column: "welcomed", values: [true] }, strict: true } } }),
    ],
  },
  {
    ref: "leaving_cases",
    ...named("Leaving case", "Leaving cases"),
    // Announce is one-way (D33, S51 L4): an announced case never goes back to being prepared.
    states: { column: "state", initial: "draft", moves: { draft: ["announced", "closed"], announced: ["closed"], closed: [] } },
    columns: [
      id,
      fk("employee_id", "employees", "Person", { unique: true }),
      date("last_day", "Last day"),
      mine(text("reason", 500, "Reason", opt)),
      at("access_ends_at", "Access ends", opt),
      choice("state", "State", { draft: "Being prepared", announced: "Announced", closed: "Closed" }, { default: "draft", tones: { draft: "neutral", announced: "warn", closed: "pos" } }),
    ],
  },
  {
    ref: "employee_private",
    ...named("Private details", "Private details"),
    belongs: MINE,
    columns: [
      id,
      fk("employee_id", "employees", "Person", { unique: true }),
      personOf(),
      mine(date("birth_date", "Birth date", opt)),
      mine(text("phone", 40, "Phone", opt)),
      address(mine(text("personal_email", 191, "Personal e-mail", opt))),
      mine(text("home_address", 300, "Home address", opt)),
      mine(text("emergency_relation", 40, "Emergency contact", opt)),
      mine(text("emergency_phone", 40, "Emergency phone", opt)),
    ],
  },
  {
    ref: "employment_terms",
    ...named("Terms", "Terms"),
    belongs: [...MINE, { via: "employee_id" }],
    unique: [["employee_id", "valid_from"]],
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      personOf(),
      date("valid_from", "From"),
      date("valid_to", "To", opt),
      fk("pattern_id", "work_patterns", "Pattern"),
      int("share", "Share of a full week, in thousandths", { default: 1000 }),
      fk("location_id", "locations", "Location", opt),
    ],
  },
];
