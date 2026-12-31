/**
 * Leave: the rules a company sets, the requests, and the kept tables only
 * Adminium writes.
 *
 * The kept tables are made FROM the engine's fixed shape (`leave-shape.ts`), so
 * a column can't drift from what the leave rules read. Every one carries its
 * own `person_user_id`: an own-only read never walks a `via`.
 *
 * Amounts are whole thousandths of a day (2.5 days is 2500). A lot's `used` and
 * `moved` are rollups, and `left` is `amount - moved - used`, capped at zero.
 */
import {
  LEAVE_COLUMNS,
  LEAVE_INITIAL,
  LEAVE_MOVES,
  LEAVE_NO_PERSON,
  LEAVE_POST_KEYED,
  LEAVE_STARTS,
  LEAVE_STATES,
  LEAVE_TABLE_KEYS,
  LEAVE_UNIQUE_SETS,
  type LeaveColumnKind,
  type LeaveKeptKey,
} from "../../leave-core/leave-shape.ts";
import { HOLIDAY_CALENDARS, STAFF_ROTA } from "../add-ons.ts";
import { MINE, at, bool, choice, date, fk, id, int, json, named, opt, personOf, staff, text, type Column, type Table, type Tone } from "../columns.ts";

const PARTS = { full: "Whole day", am: "Morning", pm: "Afternoon" };

const STATE_WORDS: Record<(typeof LEAVE_STATES)[number], string> = {
  pending: "Waiting",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  withdrawn: "Withdrawn",
  reported: "Reported",
  recorded: "Recorded",
  closed: "Closed",
};
const STATE_TONES: Record<(typeof LEAVE_STATES)[number], Tone> = {
  pending: "warn",
  approved: "pos",
  declined: "danger",
  cancelled: "neutral",
  withdrawn: "neutral",
  reported: "info",
  recorded: "info",
  closed: "neutral",
};

// ── the rules a company sets ────────────────────────────────────────────────

export const POLICY_TABLES: Table[] = [
  {
    ref: "policy_groups",
    ...named("Leave rule group", "Leave rule groups"),
    keyField: "name",
    columns: [
      id,
      text("name", 80, "Name", { semantic: "name", unique: true }),
      // Which country's rules the engine counts by. The figures are the preset's: this table holds no second copy.
      choice("preset", "Country rules", { "england-wales": "England and Wales", germany: "Germany", us: "United States", france: "France", denmark: "Denmark", czechia: "Czechia" }),
      // The US preset's figure. Empty means HR has not confirmed the default.
      int("days_per_year", "Days a year", opt),
      text("carry_rule", 200, "Carry-over rule", opt),
      text("part_time_rule", 200, "Part-time rule", opt),
      text("holiday_rule", 200, "Public holiday rule", opt),
      text("rounding", 200, "Rounding", opt),
    ],
  },
  {
    ref: "leave_types",
    ...named("Leave type", "Leave types"),
    keyField: "name",
    columns: [
      id,
      choice("code", "What it is", { annual: "Annual leave", sick: "Sickness", parental: "Parental leave", unpaid: "Unpaid leave", toil: "Time in lieu" }, { unique: true }),
      text("name", 80, "Name", { semantic: "name", unique: true }),
      text("short_name", 40, "Short name"),
      text("icon", 40, "Icon", opt),
      text("color", 7, "Colour", opt),
      choice("kind", "Kind", { balance: "Counts against a balance", tracked: "Tracked only" }, { default: "balance" }),
      choice("visibility", "Who sees the type", { "as booked": "As booked", discreet: "Discreet" }, { default: "as booked" }),
      bool("needs_approval", "Needs approval", true),
      bool("asks_reason", "Asks for a note", false),
    ],
  },
  {
    ref: "leave_policies",
    ...named("Leave policy", "Leave policies"),
    unique: [["policy_group_id", "version"]],
    columns: [
      id,
      fk("policy_group_id", "policy_groups", "Rule group"),
      int("version", "Version"),
      date("valid_from", "From"),
      int("threshold_days", "Second approval above (days)", opt),
      int("min_notice_days", "Days' notice before leave lapses"),
      int("grace_days", "Days of grace"),
      int("wait_days", "Working days before it moves up"),
      text("summary", 500, "Summary", opt),
    ],
  },
];

// ── the kept tables, from the engine's shape ────────────────────────────────

/** What each fixed column links to. */
const LINKS: Readonly<Record<string, string>> = {
  employee_id: "employees",
  request_id: "leave_requests",
  leave_type_id: "leave_types",
  day_id: "leave_days",
  lot_id: "leave_lots",
  balance_id: "leave_balances",
  run_id: "period_runs",
  run_line_id: "period_run_lines",
};

/** A link the row can stand without: a holiday day has no request, a grant no run. */
const LOOSE: Readonly<Partial<Record<LeaveKeptKey, readonly string[]>>> = {
  leaveDays: ["request_id"],
  lots: ["balance_id"],
  entries: ["run_line_id"],
  notices: ["request_id"],
  runLines: ["employee_id", "leave_type_id"],
};

/** The values a kept row always has. Anything else may be empty until the engine fills it. */
const REQUIRED: Readonly<Record<LeaveKeptKey, readonly string[]>> = {
  leaveDays: ["day", "part", "units", "state", "kind"],
  charges: ["units"],
  lots: ["source_year", "usable_from", "state", "amount"],
  entries: ["kind", "in_units", "out_units", "post_key", "at"],
  balances: ["year", "granted", "carried", "lapsed", "pending", "left"],
  events: ["kind", "at"],
  notices: ["kind", "post_key", "at"],
  covers: ["from_day", "to_day"],
  runs: ["kind", "year", "state", "at"],
  runLines: ["hash", "outcome"],
  expiry: ["source_year", "kind", "generation", "at_risk", "carry_units", "post_key"],
};

const WORDS: Readonly<Record<string, string>> = {
  request_id: "Request", employee_id: "Person", leave_type_id: "Leave type", day: "Day", part: "Part of the day",
  units: "Amount", live: "Holds the day", state: "State", returned_at: "Given back", kind: "Kind", day_id: "Day",
  lot_id: "Lot", balance_id: "Balance", tier: "Tier", source_year: "Year it came from", usable_from: "Usable from",
  expires_on: "Expires", amount: "Amount", used: "Used", moved: "Moved out", left: "Left [remaining]", earn: "How it was earned",
  post_key: "Posting key", in_units: "In", out_units: "Out", reason: "Reason", run_line_id: "Run line", at: "When",
  year: "Year", granted: "Granted", carried: "Carried", lapsed: "Lapsed", pending: "Waiting", by_user_id: "By",
  as_role: "As", from_state: "From", to_state: "To", data: "Details", step: "Step", outbox_id: "Mail", read_at: "Read",
  for_user_id: "For", cover_user_id: "Covered by", from_day: "From", to_day: "To", policy_version: "Policy version [leave]",
  made_by: "Made by", run_id: "Run", hash: "Input hash", outcome: "Outcome", figures: "Figures", applied_at: "Applied",
  undone_at: "Undone", error: "Error", generation: "Generation", at_risk: "At risk", carry_units: "Would carry",
  carry_until: "Carried until", text: "Text as sent", language: "Language",
  seen_at: "Seen", sent_at: "Sent",
};

function keptColumn(key: LeaveKeptKey, ref: string, kind: LeaveColumnKind): Column {
  if (ref === "id") return id;
  const need = REQUIRED[key].includes(ref) ? {} : opt;
  const label = WORDS[ref] ?? ref;
  if (ref === "person_user_id") {
    // A copy follows one level, so these two take it once from their parent. A person linked later needs them refilled.
    if (key === "charges") return staff(ref, "Person's account", { rules: { copy: { via: "day_id", from: "person_user_id", mode: "always" } } });
    if (key === "events") return staff(ref, "Person's account", { rules: { copy: { via: "request_id", from: "person_user_id", mode: "always" } } });
    return personOf();
  }
  const link = LINKS[ref];
  if (link !== undefined) return fk(ref, link, label, LOOSE[key]?.includes(ref) === true ? opt : {});
  if (ref === "used") return int(ref, label, { default: 0, rules: { rollup: { from: "leave_day_lots", via: "lot_id", sum: "units", balance: { column: "left", of: "amount", minus: ["moved"] }, cap: true } } });
  if (ref === "moved") return int(ref, label, { default: 0, rules: { rollup: { from: "leave_entries", via: "lot_id", sum: "out_units" } } });
  if (key === "lots" && ref === "left") return int(ref, label, { default: 0 });
  if (ref === "part") return choice(ref, label, PARTS);
  if (ref === "post_key") return text(ref, 191, label, { ...need, unique: true });
  switch (kind) {
    case "key":
      return int(ref, label, opt);
    case "staff":
      return staff(ref, label);
    case "day":
      return date(ref, label, need);
    case "int":
    case "flag":
      return int(ref, label, need);
    case "word":
      return text(ref, 40, label, need);
    case "text":
      return text(ref, ref === "text" ? 1000 : 500, label, need);
    case "time":
      return at(ref, label, need);
    case "json":
      return json(ref, label, need);
  }
}

function kept(key: LeaveKeptKey, ref: string, one: string, many: string): Table {
  const columns = Object.entries(LEAVE_COLUMNS[key]).map(([name, kind]) => keptColumn(key, name, kind as LeaveColumnKind));
  const unique = LEAVE_UNIQUE_SETS[key]?.map((set) => [...set]);
  const hasPerson = key !== "covers" && !LEAVE_NO_PERSON.includes(key);
  // A cover row is about both people, and a hand-over moves neither.
  const belongs = key === "covers" ? [{ column: "for_user_id", identity: true }, { column: "cover_user_id", identity: true }] : hasPerson ? MINE : undefined;
  return { ref, ...named(one, many), ...(unique === undefined ? {} : { unique }), ...(belongs === undefined ? {} : { belongs }), columns };
}

// Held to the shape: every posted table must really have its unique key.
for (const key of LEAVE_POST_KEYED) if (!("post_key" in LEAVE_COLUMNS[key])) throw new Error(`${key} has no post_key`);

// ── the tables ──────────────────────────────────────────────────────────────

/** Each table the `leave` word names, by its key. Read through the shape's own list, so a key the engine adds can't be missed. */
const LEAVE_REFS: Readonly<Record<string, string>> = {
  people: "employees",
  employment: "employment",
  terms: "employment_terms",
  patterns: "work_patterns",
  patternDays: "pattern_days",
  positions: "positions",
  locations: "locations",
  days: "days",
  years: "calendar_years",
  groups: "policy_groups",
  types: "leave_types",
  policies: "leave_policies",
  blocked: "blocked_days",
  limits: "absence_limits",
  sick: "sick_records",
  notes: "request_notes",
  leaveDays: "leave_days",
  charges: "leave_day_lots",
  lots: "leave_lots",
  entries: "leave_entries",
  balances: "leave_balances",
  events: "request_events",
  notices: "notices",
  covers: "covers",
  runs: "period_runs",
  runLines: "period_run_lines",
  expiry: "expiry_notices",
};

/** The day Foundry's rows were written for: a sample person's figures read as of this day, for ever (S11). */
export const SAMPLE_AS_OF = "2026-11-17";

/**
 * What Staff rota is told of a request, while it is connected: whose row it
 * is, and the days. A request approved, a sickness reported and a day recorded
 * by HR are the same row there. Days that move, or a sickness that runs on,
 * move there too; a request taken back is taken back. "Closed" is not on the
 * list: somebody who left was still away.
 *
 * No name goes along. A copy of it on the request would stay behind when the
 * person is erased, because the law keeps the request (`record-classes.ts`).
 * The staff reference goes instead, for the planner to match once.
 */
export const AWAY = {
  id: "away",
  into: { addOn: STAFF_ROTA, ledger: "days", action: "away" },
  post: { on: { to: ["approved", "reported", "recorded"] } },
  reverse: { on: { to: ["withdrawn", "cancelled"] } },
  onChange: "repost",
  map: { employee: "employee_id", who: "staff_ref", first_day: "first_day", last_day: "last_day", first_part: "first_part", last_part: "last_part" },
};

const REQUESTS: Table = {
  ref: "leave_requests",
  ...named("Leave request", "Leave requests"),
  belongs: MINE,
  postings: [AWAY],
  leave: {
    version: 1,
    tables: Object.fromEntries(LEAVE_TABLE_KEYS.map((key) => [key, LEAVE_REFS[key]])),
    sampleAsOf: SAMPLE_AS_OF,
    // D35, S53: HR's absence-by-team report and the Overview's figure by team answer only while Settings' one switch is on.
    absenceByTeam: { table: "settings", column: "absence_by_team_on" },
  },
  indexes: [["status", "asked_at", "id"]],
  states: {
    column: "status",
    initial: LEAVE_INITIAL,
    starts: [...LEAVE_STARTS],
    moves: Object.fromEntries(LEAVE_STATES.map((state) => [state, [...LEAVE_MOVES[state]]])),
  },
  columns: [
    id,
    int("number", "Number", { ...opt, rules: { sequence: { start: 1001, gapless: true, sample: true } } }),
    fk("employee_id", "employees", "Person"),
    personOf(),
    fk("leave_type_id", "leave_types", "Leave type"),
    date("first_day", "First day"),
    date("last_day", "Last day"),
    choice("first_part", "First day is", PARTS, { default: "full" }),
    choice("last_part", "Last day is", PARTS, { default: "full" }),
    choice("status", "State", STATE_WORDS, { default: LEAVE_INITIAL, tones: STATE_TONES }),
    int("step", "Step", opt),
    int("units", "Days", opt),
    int("units_frozen", "Days when approved", opt),
    text("client_key", 64, "Retry key", { ...opt, unique: true, rules: { retryKey: true } }),
    date("proposal_first_day", "Proposed first day", opt),
    date("proposal_last_day", "Proposed last day", opt),
    choice("proposal_first_part", "Proposed first day is", PARTS, opt),
    choice("proposal_last_part", "Proposed last day is", PARTS, opt),
    at("asked_at", "Asked", opt),
    at("updated_at", "Updated", opt),
    // The person's staff reference when they asked, for the rota (`AWAY`): a column that follows its row can't be handed on.
    text("staff_ref", 40, "Staff reference", { ...opt, hidden: true, rules: { copy: { via: "employee_id", from: "staff_ref", mode: "always" } } }),
  ],
};

export const LEAVE_TABLES: Table[] = [
  REQUESTS,
  {
    ref: "request_notes",
    ...named("Request note", "Request notes"),
    belongs: MINE,
    columns: [
      id,
      fk("request_id", "leave_requests", "Request"),
      // Its own link to the person, so the account can follow them: a copy follows one level.
      fk("employee_id", "employees", "Person", { ...opt, rules: { copy: { via: "request_id", from: "employee_id", mode: "always" } } }),
      // The request's own account, copied once: a copy through the copied link above is empty while a person writes the note.
      staff("person_user_id", "Person's account", { rules: { copy: { via: "request_id", from: "person_user_id", mode: "always" } } }),
      // Empty once its period ends: the note's row stays and its words go.
      text("body", 1000, "Note", opt),
      // A note sent again after a reply that never came finds the first, so it is kept once (S22 i).
      text("client_key", 64, "Retry key", { ...opt, unique: true, rules: { retryKey: true } }),
      at("at", "When", { rules: { stamp: { set: "now", on: "create", strict: true } } }),
    ],
  },
  kept("events", "request_events", "Request event", "Request events"),
  // One row per person told. It holds no leave type, so whoever is told can't learn it.
  kept("notices", "notices", "Notice", "Notices"),
  kept("leaveDays", "leave_days", "Leave day", "Leave days"),
  kept("balances", "leave_balances", "Leave balance", "Leave balances"),
  kept("lots", "leave_lots", "Leave lot", "Leave lots"),
  kept("charges", "leave_day_lots", "Day charge", "Day charges"),
  kept("runs", "period_runs", "Period run", "Period runs"),
  kept("runLines", "period_run_lines", "Run line", "Run lines"),
  kept("entries", "leave_entries", "Leave entry", "Leave entries"),
  {
    ref: "sick_records",
    ...named("Sickness record", "Sickness records"),
    columns: [
      id,
      fk("request_id", "leave_requests", "Request", { unique: true }),
      // Its own link to the person, so a hold or an erasure can find the row.
      fk("employee_id", "employees", "Person", { ...opt, rules: { copy: { via: "request_id", from: "employee_id", mode: "always" } } }),
      date("certificate_on", "Certificate received", opt),
      date("follow_up_on", "Follow up on", opt),
      text("note", 500, "Note", opt),
    ],
  },
  {
    ref: "days",
    ...named("Company day", "Company days"),
    unique: [["location_id", "day"]],
    columns: [
      id,
      fk("location_id", "locations", "Location"),
      date("day", "Day"),
      text("name", 120, "Name", { semantic: "name" }),
      choice("kind", "Kind", { holiday: "Public holiday", company: "Company day" }, { default: "holiday" }),
      text("source", 40, "Where it came from", opt),
      // The public holiday it was filled from, when Holiday Calendars is connected; empty for a day HR typed.
      int("holiday_id", "Public holiday", { ...opt, rules: { addOnLink: { addOn: HOLIDAY_CALENDARS, table: "holidays" } } }),
    ],
  },
  {
    ref: "calendar_years",
    ...named("Calendar year", "Calendar years"),
    unique: [["location_id", "year"]],
    columns: [
      id,
      fk("location_id", "locations", "Location"),
      int("year", "Year"),
      staff("confirmed_by", "Confirmed by"),
      at("confirmed_at", "Confirmed at", opt),
    ],
  },
  {
    ref: "blocked_days",
    ...named("Blocked period", "Blocked periods"),
    columns: [
      id,
      // Empty is the whole company.
      fk("department_id", "departments", "Team", opt),
      date("first_day", "First day"),
      date("last_day", "Last day"),
      text("reason", 200, "Why", opt),
    ],
  },
  {
    ref: "absence_limits",
    ...named("Absence limit", "Absence limits"),
    columns: [
      id,
      fk("department_id", "departments", "Team", opt),
      date("first_day", "First day"),
      date("last_day", "Last day"),
      int("places", "Places"),
      date("requests_close_on", "Requests close on", opt),
      text("rule", 200, "Rule", opt),
    ],
  },
  kept("covers", "covers", "Cover", "Covers"),
  kept("expiry", "expiry_notices", "Expiry notice", "Expiry notices"),
];
