/**
 * A typed door over Foundry's sample, for the website's demo (T08), the
 * preview and tests. Only the demo build reaches it: the staff build's entry
 * never imports `demo/`, and `shipped.test.ts` holds the staff bundle free of
 * it. It writes nothing: every write is refused, so the demo shows the sample
 * and saves nothing.
 *
 * It answers as the real door would for a SAMPLE person: every leave verb is
 * refused with `LEAVE_SAMPLE_PERSON`, which is what Adminium does. A later
 * screen that needs a verb's success on the preview passes `verbs`.
 *
 * Joiners: the sample's `roles` list says "employee", and the server's door
 * assigns `starter` by start date (D30). Here a `joining` person is `starter`,
 * in this file only. No shipped code assigns or fakes a role.
 */
import { addDays, weekdayOf } from "../leave-core/civil.ts";
import { awayFor, type AwayFacts, type AwayPerson } from "../leave-core/away.ts";
import type { DeskDoor, DeskFacts, DeskRole, Me, OwnTable, OwnWrite, Person, RowQuery, Standing, Table } from "../desk/door.ts";
import type { HrDoor } from "../desk/hr/door.ts";
import type { LeaveDoor, LeaveDoorCard, LeaveQueueLine, LeaveQuote, LeaveRefusal, LeaveResult, LeaveStanding, LeaveTeamLine } from "../desk/leave.ts";
import type { ListCondition } from "../desk/transport/snapshotPort.ts";
import { type Id, type Row } from "../desk/wire.ts";
import { switchedOff, typesSwitchedOff } from "../desk/switches.ts";
import type { Installed } from "./installed.ts";
import { demoRefusal, sampleHr } from "./sampleHr.ts";

type Doc = Record<string, unknown>;

/** The parts of `foundry-sample.json` the fake reads. */
export interface FakeWorld {
  now: { iso: string; time: string; zone: string };
  company: { name: string; app: string };
  people: (Doc & { id: string; name: string; first: string; loc: string; dept: string; mgr: string | null; role: string; status: string; started: string; tint: string; listed: boolean; roles: string[]; terms: { from: string; to: string | null; pattern: string }[] })[];
  locations: (Doc & { id: string; name: string; zone: string })[];
  departments: (Doc & { id: string; name: string })[];
  positions: (Doc & { id: string; name: string })[];
  patterns: (Doc & { id: string; days: string[] })[];
  types: (Doc & { id: string; name: string; visibility: string })[];
  balances: { person: string; type: string; year: number; opened: boolean; granted: number; carried: number; taken: number; booked: number; pending: number; lapsed: number; left: number }[];
  lots: { person: string; type: string; tier: string | null; usableFrom: string; expiresOn: string | null; amount: number; used: number; left: number }[];
  leaveDays: { request: string | null; person: string; type: string; day: string; part: string; state: string; live: boolean }[];
  covers: { for: string; by: string; from: string; to: string }[];
  requests: { code: string; person: string; type: string; from: string; to: string; firstPart: string; lastPart: string; units: number; state: string; step: number | null; asked: string; returnedAt?: string; events: { at: string; kind: string; by: string }[] }[];
  notices: { id: string; person: string; year: number; kind: string; expires: string; sentAt: string | null; seenAt: string | null; state: string; language: string; text: string; atRisk: number; carryUnits: number; carryUntil: string | null }[];
  handbook: { id: string; title: string; versions: { v: number; on: string; summary: string; readBy: string[] }[] }[];
  checklists: { id: string; person: string; kind: string; starts: string; buddy: string | null; tasks: { id: string; group: string; label: string; due: string; done: boolean; visibleFrom: string }[] }[];
  /** A location's public and company days. */
  days: Record<string, { day: string; name: string; kind: string }[]>;
  blocked: { id: string; team: string; from: string; to: string; why: string }[];
  policies: { id: string; group: string; thresholdDays: number }[];
}

export type FakeState = "ready" | "unlinked" | "offline";

export interface FakeDoorOptions {
  world: FakeWorld;
  viewer: string;
  state?: FakeState;
  /** What the dry-run answers. Default: nothing to book, so a screen never draws a figure the fake made up. */
  quote?: (ask: Parameters<LeaveDoor["quote"]>[0]) => LeaveQuote;
  /** Overrides for a verb, by name. */
  verbs?: Partial<LeaveDoor>;
  /** The website's demo: a person's own saves are refused too, so nothing looks saved that isn't. */
  readOnly?: boolean;
  /**
   * The sample's rows as the install writes them (`installed.ts`): the tables
   * the world above does not map are read from here, and the ones it does gain
   * the columns it leaves out. HR's screens read them.
   */
  installed?: Installed;
}

const refusal = <C extends string>(code: C, message: string): { ok: false; refusal: LeaveRefusal<C> } => ({ ok: false, refusal: { code, wireCode: code, status: 409, message, details: {} } });
const sample = (): { ok: false; refusal: LeaveRefusal<"LEAVE_SAMPLE_PERSON"> } => refusal("LEAVE_SAMPLE_PERSON", "This person is part of the sample data, so their leave cannot change.");

const ROLES: readonly DeskRole[] = ["starter", "employee", "manager", "hr", "confidential"];

/** The `where` a real read would send, so a screen that forgets to ask for its own rows shows it here too. */
function matches(row: Row, where: ListCondition): boolean {
  if ("and" in where) return where.and.every((one) => matches(row, one));
  if ("or" in where) return where.or.some((one) => matches(row, one));
  const value = row[where.column];
  const key = (v: unknown) => String(v);
  switch (where.op) {
    case "eq":
      return key(value) === key(where.value);
    case "neq":
      return key(value) !== key(where.value);
    case "in":
      return (where.value as unknown[]).map(key).includes(key(value));
    case "gt":
      return key(value) > key(where.value);
    case "gte":
      return key(value) >= key(where.value);
    case "lt":
      return key(value) < key(where.value);
    case "lte":
      return key(value) <= key(where.value);
    case "is_null":
      return value === null || value === undefined;
    case "not_null":
      return value !== null && value !== undefined;
    default:
      throw new Error(`The fake door does not read "${where.op}" yet.`);
  }
}

/** The sample writes two waiting states and one past one the server stores otherwise (CONTRACT S8). */
const STORED_STATE: Readonly<Record<string, string>> = { hr: "pending", change: "approved", taken: "approved" };
const moment = (at: string | null): string | null => (at === null ? null : `${at}:00Z`);

export class FakeDoor implements DeskDoor {
  readonly leave: LeaveDoor;
  /** HR's door over the same rows: its reads answer from the sample, and every write is the demo's refusal. */
  readonly hr: HrDoor;
  private readonly world: FakeWorld;
  private readonly installed: Installed;
  private readonly viewer: FakeWorld["people"][number];
  private readonly state: FakeState;
  private readonly readOnly: boolean;

  constructor(options: FakeDoorOptions) {
    this.world = options.world;
    const viewer = options.world.people.find((p) => p.id === options.viewer);
    if (viewer === undefined) throw new Error(`No sample person "${options.viewer}"`);
    this.viewer = viewer;
    this.state = options.state ?? "ready";
    this.readOnly = options.readOnly === true;
    this.installed = options.installed ?? {};
    this.leave = { ...this.leaveDoor(options.quote), ...options.verbs };
    this.hr = sampleHr((table) => this.rows(table), () => options.world.now.iso);
  }

  private get roles(): DeskRole[] {
    if (this.viewer.status === "joining") return ["starter"];
    return ROLES.filter((role) => this.viewer.roles.includes(role));
  }

  who(): Person {
    return { id: `user-${this.viewer.id}`, name: this.viewer.name, email: String(this.viewer["email"] ?? ""), roles: this.roles, can: () => true };
  }

  facts(): DeskFacts {
    return { zone: this.world.now.zone, connectionId: "preview", appName: this.world.company.app, addOns: [], modules: null };
  }

  now(): number {
    return Date.parse(`${this.world.now.iso}T${this.world.now.time}:00Z`);
  }

  private fail(): Promise<never> {
    return Promise.reject(new Error("The preview is showing a failed read."));
  }

  async standing(): Promise<Standing> {
    if (this.state === "offline") return this.fail();
    if (this.state === "unlinked") return { state: "unlinked" };
    const [settings] = await this.rows("settings", { limit: 1 });
    const p = this.viewer;
    const location = this.world.locations.find((l) => l.id === p.loc) ?? null;
    const me: Me = {
      employee: this.employeeRow(p),
      employment: { id: p.id, employee_id: p.id, start_date: p.started, status: p.status },
      location: location === null ? null : { id: location.id, name: location.name, time_zone: location.zone },
      position: { id: p.role, name: p.role, department_id: p.dept },
      zone: location?.zone ?? this.world.now.zone,
      company: this.world.company.name,
      off: switchedOff(settings),
      offTypes: typesSwitchedOff(settings),
    };
    return { state: "linked", me };
  }

  private employeeRow(p: FakeWorld["people"][number]): Row {
    return { id: p.id, name: p.name, preferred_name: p.first, work_email: p["email"] ?? null, location_id: p.loc, position_id: this.world.positions.find((pos) => pos.name === p.role)?.id ?? p.role, manager_id: p.mgr, listed: p.listed, tint: p.tint, user_id: `user-${p.id}` };
  }

  /** The sample's rows for the tables a screen has needed so far. Add a table here when a screen does. */
  rows(table: Table, query: RowQuery = {}): Promise<Row[]> {
    if (this.state === "offline") return this.fail();
    const w = this.world;
    const mapped: Partial<Record<Table, () => Row[]>> = {
      employees: () => w.people.map((p) => this.employeeRow(p)),
      locations: () => w.locations.map((l) => ({ id: l.id, name: l.name, time_zone: l.zone })),
      departments: () => w.departments.map((d) => ({ id: d.id, name: d.name })),
      positions: () => w.positions.map((p) => ({ id: p.id, name: p.name, department_id: p["department"] })),
      leave_types: () => w.types.map((t) => ({ id: t.id, code: t.id, name: t.name, short_name: t["short"], icon: t["icon"], color: t["color"], kind: t["kind"], visibility: t.visibility, asks_reason: t["reasonField"], needs_approval: t.id !== "sick" && t.id !== "parental" })),
      days: () => Object.entries(w.days).flatMap(([location, rows]) => rows.map((d) => ({ id: `${location}:${d.day}`, location_id: location, day: d.day, name: d.name, kind: d.kind }))),
      // The one row the install writes, as a company that set nothing else: every switch at its default (S45).
      settings: () => [
        { id: 1, company_name: w.company.name, reply_to: null, help_line: null, default_language: null, away_scope: "team", joining_template_id: null, go_live: null, time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false },
      ],
      leave_requests: () =>
        w.requests.map((r) => ({ id: r.code, number: Number(r.code.slice(3)), employee_id: r.person, leave_type_id: r.type, first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart, status: STORED_STATE[r.state] ?? r.state, step: r.step, units: r.units, proposal_first_day: r.state === "change" ? r.from : null, proposal_last_day: r.state === "change" ? r.to : null, asked_at: moment(r.asked), updated_at: moment(r.asked) })),
      // As the engine writes it at `3bedb26c7`: `sick-reported` holds `{ units }` and no `told` (progress-e, Found 5).
      request_events: () => w.requests.flatMap((r) => r.events.map((e, index) => ({ id: `${r.code}:${String(index)}`, request_id: r.code, kind: e.kind === "reported" ? "sick-reported" : e.kind, at: moment(e.at), data: e.kind === "reported" ? { units: r.units } : {} }))),
      expiry_notices: () =>
        w.notices.map((n) => ({ id: n.id, employee_id: n.person, person_user_id: `user-${n.person}`, leave_type_id: "annual", source_year: n.year, kind: n.kind, generation: 1, at_risk: n.atRisk, carry_units: n.carryUnits, carry_until: n.carryUntil, text: n.text, language: n.language, sent_at: moment(n.sentAt), seen_at: moment(n.seenAt) })),
      handbook: () => w.handbook.map((h) => ({ id: h.id, slug: h.id, title: h.title })),
      handbook_versions: () => w.handbook.flatMap((h) => h.versions.map((v) => ({ id: `${h.id}:${String(v.v)}`, handbook_id: h.id, version: v.v, summary: v.summary, state: "published", published_on: v.on }))),
      // A receipt row per person IS the audience (AP-20). The workshop's rules are for the workshop (comp 1738).
      read_receipts: () => w.handbook.flatMap((h) => h.versions.flatMap((v) => w.people.filter((p) => h.id !== "workshop-safety" || p.dept === "workshop").map((p) => ({ id: `${h.id}:${String(v.v)}:${p.id}`, version_id: `${h.id}:${String(v.v)}`, employee_id: p.id, state: v.readBy.includes(p.id) ? "read" : "unread" })))),
      employment_terms: () => w.people.flatMap((p) => p.terms.map((term, index) => ({ id: `${p.id}:${String(index)}`, employee_id: p.id, valid_from: term.from, valid_to: term.to, pattern_id: term.pattern, share: (term as { share?: number }).share ?? 1000 }))),
      work_patterns: () => w.patterns.map((p) => ({ id: p.id, name: p["name"], share: p["share"], weeks: 1 })),
      pattern_days: () => w.patterns.flatMap((p) => p.days.map((day) => ({ id: `${p.id}:${day}`, pattern_id: p.id, week: 1, weekday: day }))),
      leave_days: () => w.leaveDays.map((d, index) => ({ id: `day-${String(index)}`, request_id: d.request, employee_id: d.person, leave_type_id: d.type, day: d.day, part: d.part, state: d.state, live: d.live ? 1 : 0, returned_at: d.state === "displaced" ? moment(w.requests.find((r) => r.code === d.request)?.returnedAt ?? null) : null })),
      checklists: () => w.checklists.map((c) => ({ id: c.id, employee_id: c.person, kind: c.kind, anchor_date: c.starts, buddy_id: c.buddy })),
      checklist_tasks: () => w.checklists.flatMap((c) => c.tasks.map((task) => ({ id: task.id, checklist_id: c.id, employee_id: c.person, group_name: task.group, title: task.label, due_on: task.due, visible_from: task.visibleFrom, done: task.done, shown: task.visibleFrom <= w.now.iso ? 1 : 0 }))),
    };
    const all = this.withInstalled(table, mapped[table]?.());
    const rows = query.where === undefined ? all : all.filter((row) => matches(row, query.where!));
    return Promise.resolve(query.limit === undefined ? rows : rows.slice(0, query.limit));
  }

  /** The world's rows with the installed row of the same id under each, or the installed rows alone. */
  private withInstalled(table: Table, mapped: Row[] | undefined): Row[] {
    const installed = this.installed[table];
    if (mapped === undefined) return installed ?? [];
    if (installed === undefined) return mapped;
    const byId = new Map(installed.map((row) => [String(row.id), row]));
    return mapped.map((row) => ({ ...byId.get(String(row.id)), ...row }));
  }

  async row(table: Table, id: Id): Promise<Row | null> {
    return (await this.rows(table)).find((r) => String(r.id) === String(id)) ?? null;
  }

  createOwn(_table: OwnTable, values: Record<string, unknown>): Promise<Row> {
    if (this.readOnly) return Promise.reject(demoRefusal());
    return Promise.resolve({ id: `new-${String(Date.now())}`, ...values });
  }

  saveOwn(_table: OwnTable, id: Id, values: Record<string, unknown>, _write?: OwnWrite): Promise<Row> {
    if (this.readOnly) return Promise.reject(demoRefusal());
    return Promise.resolve({ id, ...values });
  }

  /** The preview has no statement: Records says the list is still to come, as on an older Adminium. */
  recordsStatement(): Promise<null> {
    return Promise.resolve(null);
  }

  signOut(): Promise<void> {
    return Promise.resolve();
  }

  private standingOf(): LeaveStanding {
    const w = this.world;
    const id = this.viewer.id;
    const typeIds = [...new Set(w.balances.filter((b) => b.person === id).map((b) => b.type))];
    return {
      asOf: w.now.iso,
      types: typeIds.map((type) => ({
        typeId: type,
        code: type,
        years: w.balances.filter((b) => b.person === id && b.type === type).map((b) => ({ year: b.year, opened: b.opened, granted: b.granted, carried: b.carried, restored: 0, taken: b.taken, booked: b.booked, pending: b.pending, lapsed: b.lapsed, overdraft: 0, left: b.left })),
        lots: w.lots.filter((l) => l.person === id && l.type === type).map((l) => ({ tier: l.tier, from: l.usableFrom, until: l.expiresOn, state: "open", amount: l.amount, used: l.used, left: l.left, virtual: false })),
      })),
    };
  }

  /** The same `awayFor` the server calls, over the sample's rows: a name, "Away" and the days. */
  private awayFacts(): AwayFacts {
    const w = this.world;
    const people = new Map<string, AwayPerson>(w.people.map((p) => [p.id, { id: p.id, name: p.name, listed: p.listed, team: p.dept, location: p.loc, managerId: p.mgr }]));
    const discreet = new Set(w.types.filter((t) => t.visibility === "discreet").map((t) => t.id));
    const patterns = new Map(w.patterns.map((p) => [p.id, p.days]));
    const today = w.now.iso;
    return {
      people,
      rows: w.leaveDays.filter((d) => d.day >= addDays(today, -30) && d.day <= addDays(today, 90)).map((d) => ({ personId: d.person, day: d.day, part: d.part as AwayFacts["rows"][number]["part"], live: d.live, state: d.state, hasRequest: d.request !== null, discreet: discreet.has(d.type) })),
      covers: w.covers.map((c) => ({ forId: c.for, coverId: c.by, from: c.from, to: c.to })),
      todayOf: () => today,
      isWorking: (id, day) => {
        const terms = w.people.find((p) => p.id === id)?.terms ?? [];
        const term = terms.filter((t) => t.from <= day).at(-1);
        return term !== undefined && (patterns.get(term.pattern) ?? []).includes(weekdayOf(day));
      },
    };
  }

  private leaveDoor(quote?: FakeDoorOptions["quote"]): LeaveDoor {
    const refused = <T, C extends string>(): Promise<LeaveResult<T, C | "LEAVE_SAMPLE_PERSON">> => Promise.resolve(sample());
    return {
      state: () => (this.state === "offline" ? this.fail() : Promise.resolve(this.standingOf())),
      quote: (ask) =>
        Promise.resolve(
          quote?.(ask) ?? { days: "0", skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year: null, deciders: [], refusal: { code: "LEAVE_NOTHING_TO_BOOK", message: "The preview answers no quote." } },
        ),
      request: () => refused(),
      addNote: () => Promise.resolve(refusal("FORBIDDEN", "The preview writes nothing.")),
      cancel: () => refused(),
      changeAsk: () => refused(),
      backEarlyAsk: () => refused(),
      askCancel: () => refused(),
      sick: () => refused(),
      sickExtend: () => refused(),
      sickEnd: () => refused(),
      noticeRead: () => refused(),
      expirySeen: () => refused(),
      away: (from, to) => Promise.resolve(awayFor(this.viewer.id, from, to, this.awayFacts())),
      // The demo has no server to fetch a calendar from: Me draws no calendar card, as for somebody with no feed.
      feed: () => Promise.resolve(null),
      renewFeed: () => Promise.resolve(refusal("NOT_FOUND", "Record not found.")),
      covers: () => Promise.resolve([]),
      coverSet: () => refused(),
      coverRemove: () => Promise.resolve(refusal("FORBIDDEN", "The preview writes nothing.")),
      queue: () => (this.state === "offline" ? this.fail() : Promise.resolve(((data) => ({ data, nextCursor: null, badge: String(data.length) }))(this.queueLines()))),
      card: (id) => Promise.resolve(this.cardOf(String(id))),
      decide: () => refused(),
      changeDecide: () => refused(),
      backEarlyConfirm: () => refused(),
      withdraw: () => refused(),
      confirmReturn: () => refused(),
      team: (from, to) => Promise.resolve(this.teamOf(from, to)),
      // The sample's limit has no id a preview could hand the real route; it answers as somebody who decides none of them.
      contested: () => Promise.resolve(refusal("NOT_FOUND", "Record not found.")),
      contestedApply: () => Promise.resolve(refusal("NOT_FOUND", "Record not found.")),
    };
  }

  /**
   * The viewer's reports' waiting requests, as a manager's queue would list
   * them. TESTING ONLY: the real queue is the server's `decidersOf`, and this
   * stand-in knows no cover, next person up or second step.
   */
  private queueLines(): LeaveQueueLine[] {
    const w = this.world;
    const mine = new Set(w.people.filter((p) => p.mgr === this.viewer.id).map((p) => p.id));
    return w.requests
      .filter((r) => mine.has(r.person) && (r.state === "pending" || r.state === "change"))
      .map((r) => {
        const person = w.people.find((p) => p.id === r.person)!;
        const changing = r.state === "change";
        return { id: r.code, as: "manager", status: changing ? "approved" : "pending", step: r.step, name: person.name, first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart, units: r.units, updated_at: moment(r.asked), may: changing ? ["approve-change", "decline-change"] : ["approve", "decline"], type: { id: r.type, code: r.type }, ...(changing ? { proposal: { first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart } } : {}) };
      });
  }

  /** A request as its own person, their manager or HR would read its card. TESTING ONLY, as `queueLines`. */
  private cardOf(id: string): LeaveDoorCard | null {
    const w = this.world;
    const r = w.requests.find((one) => one.code === id);
    if (r === undefined) return null;
    const person = w.people.find((p) => p.id === r.person)!;
    const as = r.person === this.viewer.id ? "person" : person.mgr === this.viewer.id ? "manager" : this.roles.includes("hr") ? "hr" : null;
    if (as === null) return null;
    const line = this.queueLines().find((one) => one.id === id);
    const status = (STORED_STATE[r.state] ?? r.state) as LeaveDoorCard["status"];
    return { id, as, status, step: r.step, name: person.name, first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart, units: r.units, updated_at: moment(r.asked), fits: true, may: as === "person" ? [] : (line?.may ?? (status === "approved" ? ["withdraw"] : [])), type: { id: r.type, code: r.type }, alsoAway: [], ...(line?.proposal === undefined ? {} : { proposal: line.proposal }) };
  }

  /** The viewer's reports and their booked days. TESTING ONLY. */
  private teamOf(from: string, to: string): LeaveTeamLine[] {
    const w = this.world;
    return w.people
      .filter((p) => p.mgr === this.viewer.id)
      .map((p) => ({ person: p.id, name: p.name, days: w.leaveDays.filter((d) => d.person === p.id && d.live && d.request !== null && d.day >= from && d.day <= to).map((d) => ({ day: d.day, parts: [d.part], state: d.state, type: { id: d.type, code: d.type } })) }));
  }
}
