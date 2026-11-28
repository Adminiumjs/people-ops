/**
 * The desk's door into a real Adminium: the data API as the person signed in,
 * the app served at `/apps/hr/staff/`, riding that person's session. Their
 * roles and row limits hold every read and write.
 *
 * Each engine spells a moment, a date and a yes/no its own way; every row is
 * read back here as the screens expect it: an ISO instant, `YYYY-MM-DD`, a
 * boolean.
 */
import { DAYS, MOMENTS, YES_NO } from "./columns.ts";
import type { Action, DeskDoor, DeskFacts, Me, OwnTable, OwnWrite, Person, RowQuery, Standing, Table } from "./door.ts";
import { makeHr, type HrDoor } from "./hr/door.ts";
import { switchedOff, typesSwitchedOff } from "./switches.ts";
import { makeLeave, type LeaveDoor } from "./leave.ts";
import { deskRolesOf } from "./nav.ts";
import type { RecordsStatement } from "./records.ts";
import { momentOf } from "./time.ts";
import { SessionPortError, type SessionTransport } from "./transport/sessionSource.ts";
import type { StaffConfig } from "./transport/staffConnection.ts";
import { ApiError, dayOf, text, type Id, type Row } from "./wire.ts";

export const APP_KEY = "hr";
const PAGE = 200;

/**
 * A person has 300 requests a minute. What rarely changes (the company's own
 * setup) is kept briefly, and dropped at once when this desk writes it.
 */
const KEPT_MS = 120_000;
const RARELY_CHANGES: ReadonlySet<Table> = new Set<Table>(["policy_groups", "leave_types", "leave_policies", "departments", "positions", "locations", "work_patterns", "pattern_days", "settings", "handbook", "handbook_versions"]);

const yesNo = (value: unknown): unknown => (value === null || value === undefined || typeof value === "boolean" ? value : value === 1 || value === "1" || value === "true");

export function asApiError(error: unknown): unknown {
  if (error instanceof SessionPortError) {
    const details = error.details !== null && typeof error.details === "object" && !Array.isArray(error.details) ? (error.details as Record<string, unknown>) : {};
    return new ApiError(error.status, error.code, error.message, details);
  }
  return error;
}

const q = (value: unknown) => encodeURIComponent(JSON.stringify(value));

/** A read this person's grants don't reach, or a row that isn't there for them. */
const refusedRead = (error: unknown): boolean => error instanceof SessionPortError && (error.status === 403 || error.status === 404);

export interface DeskDoorOptions {
  /** The server's clock less the device's, as the config said it. */
  skew?: number;
  /** HR's uploads only (a raw CSV or file body the JSON transport does not send). The page's own `fetch` when left out. */
  fetchImpl?: typeof fetch;
}

export class AdminiumDesk implements DeskDoor {
  protected readonly t: SessionTransport;
  protected readonly cfg: StaffConfig;
  private readonly skew: number;
  private readonly kept = new Map<string, { at: number; value: Row[] }>();
  /** Bumped by every write: a read that began before it may not be kept. */
  private readonly written = new Map<string, number>();
  readonly leave: LeaveDoor;
  readonly hr: HrDoor;

  constructor(transport: SessionTransport, config: StaffConfig, options: DeskDoorOptions = {}) {
    this.t = transport;
    this.cfg = config;
    this.skew = options.skew ?? 0;
    this.leave = makeLeave({
      connection: () => this.conn(),
      table: (table) => this.real(table),
      get: (path) => this.run(() => this.t.get(path)),
      send: (method, path, body) =>
        this.run(async () => {
          // The session's write token comes with the first read.
          await this.t.port.config();
          return this.t.mutate(path, method, body);
        }),
      shaped: (table, row) => this.shaped(table, row),
    });
    this.hr = makeHr({
      connection: () => this.conn(),
      table: (table) => this.real(table),
      get: (path) => this.run(() => this.t.get(path)),
      send: (method, path, body) =>
        this.run(async () => {
          await this.t.port.config();
          return this.t.mutate(path, method, body);
        }),
      shaped: (table, row) => this.shaped(table, row),
      forget: (table) => this.forget(table),
      upload: (path, body, type) => this.run(() => this.uploadRaw(options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init)), path, body, type ?? "text/csv")),
      addOnTable: (addOn, table) => this.cfg.addOns[addOn]?.tables?.[table] ?? null,
    });
  }

  // ── the wire ──────────────────────────────────────────────────────────────

  private get serverZone(): string {
    return this.cfg.serverTimezone ?? "UTC";
  }
  protected real(table: Table): string {
    return this.cfg.tables[table] ?? `hr_${table}`;
  }
  /**
   * A raw body: a CSV as the `text/csv` `/imports/upload` takes, or a file as
   * `/files` takes it, in its own type. Over the same session, with the
   * session's write token and this install's header.
   * A refusal comes back as the transport's own error, so HR's door reads it
   * as any other.
   */
  private async uploadRaw<T>(doFetch: typeof fetch, path: string, body: string | Blob, type: string): Promise<T> {
    await this.t.port.config();
    const res = await doFetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { accept: "application/json", "content-type": type, ...(this.cfg.csrfToken === null ? {} : { "x-adminium-csrf": this.cfg.csrfToken }), ...(this.cfg.installId === null ? {} : { "x-adminium-install": this.cfg.installId }) },
      body,
    });
    const reply = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null;
    if (!res.ok) throw new ApiError(res.status, reply?.error?.code ?? "HTTP_ERROR", reply?.error?.message ?? `HTTP ${String(res.status)}`, reply?.error?.details ?? {});
    return reply as T;
  }
  protected async conn(): Promise<string> {
    return this.cfg.connectionId ?? (await this.t.connection());
  }
  private async path(table: Table, rest = ""): Promise<string> {
    return `/api/v1/data/${encodeURIComponent(await this.conn())}/${encodeURIComponent(this.real(table))}${rest}`;
  }
  private shaped(table: Table, row: Row): Row {
    const out: Row = { ...row };
    for (const column of MOMENTS[table] ?? []) if (column in out) out[column] = momentOf(out[column], this.serverZone);
    for (const column of DAYS[table] ?? []) if (column in out) out[column] = dayOf(out[column]);
    for (const column of YES_NO[table] ?? []) if (column in out) out[column] = yesNo(out[column]);
    return out;
  }
  protected async run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      throw asApiError(error);
    }
  }
  private async read(table: Table, query: RowQuery): Promise<Row[]> {
    const rows: Row[] = [];
    const extra = `${query.where === undefined ? "" : `&where=${q(query.where)}`}${query.order === undefined ? "" : `&order=${encodeURIComponent(query.order)}`}`;
    const cap = query.limit ?? 50 * PAGE;
    for (let offset = 0; offset < cap; offset += PAGE) {
      const size = Math.min(PAGE, cap - offset);
      const got = await this.t.get<{ data: Row[] }>(await this.path(table, `?limit=${String(size)}&offset=${String(offset)}${extra}`));
      rows.push(...got.data.map((r) => this.shaped(table, r)));
      if (got.data.length < size) break;
    }
    return rows;
  }
  /** What this desk just wrote is read afresh, and a read still on its way cannot put the old answer back. */
  private forget(table: Table): void {
    this.kept.delete(table);
    this.written.set(table, (this.written.get(table) ?? 0) + 1);
  }
  private async writing<T>(table: Table, work: () => Promise<T>): Promise<T> {
    this.forget(table);
    try {
      return await work();
    } finally {
      this.forget(table);
    }
  }

  // ── who, and the desk ─────────────────────────────────────────────────────

  who(): Person {
    const access = this.cfg.access;
    return {
      id: this.cfg.user?.id ?? null,
      name: this.cfg.user?.name ?? "",
      email: this.cfg.user?.email ?? "",
      roles: deskRolesOf(access, APP_KEY),
      can: (table: Table, action: Action) => access === null || (access.tables[table]?.includes(action) ?? access.tables[this.real(table)]?.includes(action) ?? false),
    };
  }

  facts(): DeskFacts {
    return {
      zone: this.cfg.timezone ?? this.cfg.serverTimezone ?? "UTC",
      connectionId: this.cfg.connectionId,
      appName: this.cfg.appName,
      addOns: Object.keys(this.cfg.addOns),
      modules: this.cfg.modules,
    };
  }

  now(): number {
    return Date.now() + this.skew;
  }

  async signOut(): Promise<void> {
    await this.run(async () => {
      await this.t.port.config();
      await this.t.mutate("/api/v1/auth/logout", "POST", {});
    });
  }

  signInIssued(): Promise<{ at: number } | null> {
    return this.run(async () => {
      const got = await this.t.get<{ data: { signInIssued?: { at: number } | null } }>("/api/v1/me");
      const issued = got.data.signInIssued;
      return issued === undefined || issued === null || typeof issued.at !== "number" ? null : { at: issued.at };
    });
  }

  async dismissSignInIssued(): Promise<void> {
    await this.run(async () => {
      await this.t.port.config();
      await this.t.mutate("/api/v1/me/sign-in-issued/dismiss", "POST", {});
    });
  }

  /**
   * This account's `employees` row, found through its own `employment` row
   * (`person_user_id = me`, S18): an employee's grants never read a colleague's
   * account id. No row, or a person whose grants don't reach the table at all,
   * is `unlinked`. A read that failed for any other reason throws: "we can't
   * tell" is never "not linked".
   */
  standing(): Promise<Standing> {
    return this.run(async () => {
      // The session's write token comes with the first read.
      await this.t.port.config();
      const person = this.who();
      if (person.id === null || !person.can("employment", "read") || !person.can("employees", "read")) return { state: "unlinked" };
      let found: Row[];
      try {
        found = await this.read("employment", { where: { column: "person_user_id", op: "eq", value: person.id }, limit: 2 });
      } catch (error) {
        // Refused outright: no grant, so no person here. A masked `person_user_id` is a grant the manifest forgot, and a 404
        // a table that is not there: neither says this account is unlinked.
        if (error instanceof SessionPortError && error.status === 403 && error.code !== "COLUMN_FORBIDDEN") return { state: "unlinked" };
        throw error;
      }
      const employment = found[0];
      if (employment === undefined || employment["employee_id"] === null || employment["employee_id"] === undefined) return { state: "unlinked" };
      // The person's own row, by its key. Refused or missing while their employment names it is a grant the manifest
      // forgot, never "not linked".
      const got = await this.t.get<{ data: Row }>(await this.path("employees", `/${encodeURIComponent(String(employment["employee_id"]))}`));
      return { state: "linked", me: await this.meFrom(this.shaped("employees", got.data), employment) };
    });
  }

  private async optional<T>(read: () => Promise<T>, none: T): Promise<T> {
    try {
      return await read();
    } catch (error) {
      if (refusedRead(error)) return none;
      throw error;
    }
  }

  private async meFrom(employee: Row, employment: Row): Promise<Me> {
    const one = (table: Table, id: unknown): Promise<Row | null> => (id === null || id === undefined ? Promise.resolve(null) : this.optional(() => this.row(table, id as Id), null));
    const [location, position, settings] = await Promise.all([
      one("locations", employee["location_id"]),
      one("positions", employee["position_id"]),
      this.optional(() => this.rows("settings", { limit: 1 }), []),
    ]);
    return {
      employee,
      employment,
      location,
      position,
      zone: text(location?.["time_zone"]) ?? this.facts().zone,
      company: text(settings[0]?.["company_name"]),
      off: switchedOff(settings[0]),
      offTypes: typesSwitchedOff(settings[0]),
    };
  }

  // ── rows ──────────────────────────────────────────────────────────────────

  rows(table: Table, query: RowQuery = {}): Promise<Row[]> {
    return this.run(async () => {
      if (!this.who().can(table, "read")) return [];
      const plain = query.where === undefined && query.order === undefined && query.limit === undefined;
      if (!plain || !RARELY_CHANGES.has(table)) return this.read(table, query);
      const held = this.kept.get(table);
      if (held !== undefined && Date.now() - held.at < KEPT_MS) return held.value;
      const before = this.written.get(table) ?? 0;
      const value = await this.read(table, query);
      if ((this.written.get(table) ?? 0) === before) this.kept.set(table, { at: Date.now(), value });
      return value;
    });
  }

  row(table: Table, id: Id): Promise<Row | null> {
    return this.run(async () => {
      try {
        const got = await this.t.get<{ data: Row }>(await this.path(table, `/${encodeURIComponent(String(id))}`));
        return this.shaped(table, got.data);
      } catch (error) {
        if (refusedRead(error)) return null;
        throw error;
      }
    });
  }

  recordsStatement(locale: string): Promise<RecordsStatement | null> {
    return this.run(async () => {
      try {
        return (await this.t.get<{ data: RecordsStatement }>(`/api/v1/apps/${APP_KEY}/records-statement?locale=${encodeURIComponent(locale)}`)).data;
      } catch (error) {
        // An Adminium before the statement has no such route.
        if (error instanceof SessionPortError && error.status === 404) return null;
        throw error;
      }
    });
  }

  createOwn(table: OwnTable, values: Record<string, unknown>, clientKey?: string): Promise<Row> {
    const body = clientKey === undefined ? { values } : { values, clientKey };
    return this.run(() => this.writing(table, async () => this.shaped(table, (await this.t.mutate<{ data: Row }>(await this.path(table), "POST", body)).data)));
  }

  saveOwn(table: OwnTable, id: Id, values: Record<string, unknown>, write: OwnWrite = {}): Promise<Row> {
    const body = { values, ...(write.from === undefined ? {} : { from: write.from }), ...(write.seen === undefined ? {} : { seen: write.seen }) };
    return this.run(() => this.writing(table, async () => this.shaped(table, (await this.t.mutate<{ data: Row }>(await this.path(table, `/${encodeURIComponent(String(id))}`), "PATCH", body)).data)));
  }
}
