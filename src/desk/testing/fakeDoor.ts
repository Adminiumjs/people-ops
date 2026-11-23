/**
 * A typed door over Foundry's sample, for the preview and tests. It is never
 * imported by shipped code: `testing/` is reachable from no entry point, and the
 * bundle check in `preview.html`'s note proves it.
 *
 * It answers as the real door would for a SAMPLE person: every leave verb is
 * refused with `LEAVE_SAMPLE_PERSON`, which is what Adminium does. A later
 * screen that needs a verb's success on the preview passes `verbs`.
 *
 * Joiners: the sample's `roles` list says "employee", and the server's door
 * assigns `starter` by start date (D30). Here a `joining` person is `starter`,
 * in this file only. No shipped code assigns or fakes a role.
 */
import { addDays, weekdayOf } from "../../leave-core/civil.ts";
import { awayFor, type AwayFacts, type AwayPerson } from "../../leave-core/away.ts";
import type { DeskDoor, DeskFacts, DeskRole, Me, OwnTable, OwnWrite, Person, RowQuery, Standing, Table } from "../door.ts";
import type { LeaveDoor, LeaveQuote, LeaveRefusal, LeaveResult, LeaveStanding } from "../leave.ts";
import type { Id, Row } from "../wire.ts";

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
}

const refusal = <C extends string>(code: C, message: string): { ok: false; refusal: LeaveRefusal<C> } => ({ ok: false, refusal: { code, wireCode: code, status: 409, message, details: {} } });
const sample = (): { ok: false; refusal: LeaveRefusal<"LEAVE_SAMPLE_PERSON"> } => refusal("LEAVE_SAMPLE_PERSON", "This person is part of the sample data, so their leave cannot change.");

const ROLES: readonly DeskRole[] = ["starter", "employee", "manager", "hr", "confidential"];

export class FakeDoor implements DeskDoor {
  readonly leave: LeaveDoor;
  private readonly world: FakeWorld;
  private readonly viewer: FakeWorld["people"][number];
  private readonly state: FakeState;

  constructor(options: FakeDoorOptions) {
    this.world = options.world;
    const viewer = options.world.people.find((p) => p.id === options.viewer);
    if (viewer === undefined) throw new Error(`No sample person "${options.viewer}"`);
    this.viewer = viewer;
    this.state = options.state ?? "ready";
    this.leave = { ...this.leaveDoor(options.quote), ...options.verbs };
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

  standing(): Promise<Standing> {
    if (this.state === "offline") return this.fail();
    if (this.state === "unlinked") return Promise.resolve({ state: "unlinked" });
    const p = this.viewer;
    const location = this.world.locations.find((l) => l.id === p.loc) ?? null;
    const me: Me = {
      employee: this.employeeRow(p),
      employment: { id: p.id, employee_id: p.id, start_date: p.started, status: p.status },
      location: location === null ? null : { id: location.id, name: location.name, time_zone: location.zone },
      position: { id: p.role, name: p.role },
      zone: location?.zone ?? this.world.now.zone,
      company: this.world.company.name,
    };
    return Promise.resolve({ state: "linked", me });
  }

  private employeeRow(p: FakeWorld["people"][number]): Row {
    return { id: p.id, name: p.name, preferred_name: p.first, work_email: p["email"] ?? null, location_id: p.loc, position_id: p.role, manager_id: p.mgr, listed: p.listed, tint: p.tint, user_id: `user-${p.id}` };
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
      leave_types: () => w.types.map((t) => ({ id: t.id, code: t.id, name: t.name, short_name: t["short"], icon: t["icon"], color: t["color"], kind: t["kind"], visibility: t.visibility, asks_reason: t["reasonField"] })),
      settings: () => [{ id: 1, company_name: w.company.name, away_scope: "team" }],
    };
    const rows = mapped[table]?.() ?? [];
    return Promise.resolve(query.limit === undefined ? rows : rows.slice(0, query.limit));
  }

  async row(table: Table, id: Id): Promise<Row | null> {
    return (await this.rows(table)).find((r) => String(r.id) === String(id)) ?? null;
  }

  createOwn(_table: OwnTable, values: Record<string, unknown>): Promise<Row> {
    return Promise.resolve({ id: `new-${String(Date.now())}`, ...values });
  }

  saveOwn(_table: OwnTable, id: Id, values: Record<string, unknown>, _write?: OwnWrite): Promise<Row> {
    return Promise.resolve({ id, ...values });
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
      cancel: () => refused(),
      changeAsk: () => refused(),
      backEarlyAsk: () => refused(),
      sick: () => refused(),
      sickExtend: () => refused(),
      sickEnd: () => refused(),
      noticeRead: () => Promise.resolve(refusal("FORBIDDEN", "The preview writes nothing.")),
      expirySeen: () => Promise.resolve(refusal("FORBIDDEN", "The preview writes nothing.")),
      away: (from, to) => Promise.resolve(awayFor(this.viewer.id, from, to, this.awayFacts())),
      coverSet: () => refused(),
      coverRemove: () => Promise.resolve(refusal("FORBIDDEN", "The preview writes nothing.")),
    };
  }
}
