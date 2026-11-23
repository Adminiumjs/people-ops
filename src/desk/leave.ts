/**
 * The leave client: every move of a person's time off, at the routes of
 * `81-t02/leave.md` §3.2-§3.4, reached only through `door.leave`.
 *
 * THE CLIENT DECIDES NOTHING. The count, the balance either side, the state
 * and who decides are the server's answers, carried as they came. A refusal is
 * an answer too: it comes back as a value with its code, so a screen says why
 * in the reader's words. Only a lost session, a rate limit or a server that did
 * not answer throws, and those are not the person's to fix.
 *
 * `away` is the one colleague read: a name, "Away" and the days. Its type holds
 * no leave type and no return date, because the server sends neither (D5, R1).
 *
 * ON THE ENGINE NOW: `state`, the dry-run and the single create, whose shapes
 * are copied from its route schemas. Every other route is written to leave.md
 * and held by the typed fake until lane A lands C24-C35. None of this has run
 * against a live engine yet.
 */
import type { AwayAnswer } from "../leave-core/away.ts";
import type { Table } from "./door.ts";
import { isApiError, type Id, type Row } from "./wire.ts";

export type LeavePart = "full" | "am" | "pm";

/** The states a request is stored in (CONTRACT S8). */
export type LeaveState = "pending" | "approved" | "declined" | "cancelled" | "withdrawn" | "reported" | "recorded" | "closed";

// ── replies ─────────────────────────────────────────────────────────────────

export interface LeaveYearFigures {
  year: number;
  opened: boolean;
  granted: number;
  carried: number;
  restored: number;
  taken: number;
  booked: number;
  pending: number;
  lapsed: number;
  overdraft: number;
  left: number;
}

export interface LeaveLotFigures {
  tier: string | null;
  from: string;
  until: string | null;
  state: string;
  amount: number;
  used: number;
  left: number;
  virtual: boolean;
}

/** `GET …/state`: a person's own figures, from the server's one read. */
export interface LeaveStanding {
  asOf: string;
  types: { typeId: string; code: string; years: LeaveYearFigures[]; lots: LeaveLotFigures[] }[];
}

export type LeaveDecider = { step: number; userId: string } | { step: number; role: "hr" };

export interface LeaveQuoteRefusal {
  code: QuoteRefusalCode | (string & {});
  message: string;
  details?: Record<string, unknown>;
}

/** The dry-run's answer: what the request would take. A refusal is data here. */
export interface LeaveQuote {
  days: string;
  skipped: { day: string; why: string; name?: string }[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
  /** Who would decide, by name alone: never why it is them. */
  deciders: LeaveDecider[];
  refusal: LeaveQuoteRefusal | null;
}

/** What every verb answers: the row's fixed card. A field the person may not see is absent. */
export interface LeaveCard {
  id: Id;
  status: LeaveState;
  step?: number | null;
  updated_at?: string;
  [field: string]: unknown;
}

/** A cover, as the door stores it. */
export interface LeaveCover {
  id: Id;
  for_user_id: string;
  cover_user_id: string;
  from_day: string;
  to_day: string;
}

// ── refusals ────────────────────────────────────────────────────────────────

const MOVED = ["LEAVE_MOVED", "ROW_CHANGED", "STATE_MOVE_REFUSED", "WRITE_CONFLICT"] as const;
const DOOR = ["LEAVE_DOOR_ONLY", "LEAVE_SAMPLE_PERSON", "NOT_FOUND", "FORBIDDEN"] as const;
const JUDGED = ["LEAVE_OVERLAP", "LEAVE_LIMIT", "LEAVE_SHORT", "LEAVE_BLOCKED", "LEAVE_NOTHING_TO_BOOK", "LEAVE_CALENDAR_UNCONFIRMED"] as const;

/** The codes each verb can be refused with (leave.md §3.0, §3.3, §3.4). */
export const REFUSALS = {
  request: [...DOOR, ...MOVED, ...JUDGED],
  cancel: [...DOOR, ...MOVED],
  changeAsk: [...DOOR, ...MOVED, ...JUDGED],
  backEarlyAsk: [...DOOR, ...MOVED],
  /** A report always lands: only the door itself, or a retry in flight, stops it. */
  sick: [...DOOR, "WRITE_CONFLICT"],
  sickExtend: [...DOOR, ...MOVED],
  sickEnd: [...DOOR, ...MOVED],
  noticeRead: ["NOT_FOUND", "FORBIDDEN"],
  /** `seen_at` lands only on a sent notice (BN-07). */
  expirySeen: ["NOT_FOUND", "FORBIDDEN", "LEAVE_MOVED"],
  coverSet: [...DOOR, "WRITE_CONFLICT"],
  coverRemove: ["NOT_FOUND", "FORBIDDEN", "WRITE_CONFLICT"],
} as const;

type CodesOf<V extends keyof typeof REFUSALS> = (typeof REFUSALS)[V][number];

export type RequestRefusalCode = CodesOf<"request">;
export type QuoteRefusalCode = (typeof JUDGED)[number] | "LEAVE_SAMPLE_PERSON";
export type CancelRefusalCode = CodesOf<"cancel">;
export type ChangeAskRefusalCode = CodesOf<"changeAsk">;
export type BackEarlyAskRefusalCode = CodesOf<"backEarlyAsk">;
export type SickRefusalCode = CodesOf<"sick">;
export type SickExtendRefusalCode = CodesOf<"sickExtend">;
export type SickEndRefusalCode = CodesOf<"sickEnd">;
export type NoticeReadRefusalCode = CodesOf<"noticeRead">;
export type ExpirySeenRefusalCode = CodesOf<"expirySeen">;
export type CoverSetRefusalCode = CodesOf<"coverSet">;
export type CoverRemoveRefusalCode = CodesOf<"coverRemove">;

/**
 * A refusal, as a value. `code` is the verb's own union, or `OTHER` for a
 * refusal this build does not name: `wireCode` and `message` still say what
 * the server said, so a new engine code is shown rather than lost.
 */
export interface LeaveRefusal<C extends string> {
  code: C | "OTHER";
  wireCode: string;
  status: number;
  message: string;
  details: Readonly<Record<string, unknown>>;
}

export type LeaveResult<T, C extends string> = { ok: true; value: T } | { ok: false; refusal: LeaveRefusal<C> };

// ── inputs ──────────────────────────────────────────────────────────────────

/** What the row saw: a request that moved on since is refused (409). */
export interface LeaveSeen {
  status: string;
  updated_at: string;
}

/** The columns of a request the person fills in. The state, count and step are never sent. */
export interface LeaveAsk {
  employee_id: Id;
  leave_type_id: Id;
  first_day: string;
  last_day: string;
  first_part: LeavePart;
  last_part: LeavePart;
}

export interface LeaveChange {
  first_day: string;
  last_day: string;
  first_part: LeavePart;
  last_part: LeavePart;
}

export interface SickReport {
  /** Absent: the person reporting for themselves. */
  employee_id?: Id;
  first_day: string;
  first_part: LeavePart;
  client_key: string;
}

export interface CoverInput {
  for_user_id: string;
  cover_user_id: string;
  from_day: string;
  to_day: string;
}

// ── the door ────────────────────────────────────────────────────────────────

export interface LeaveDoor {
  /** The person's own figures; null when they are nobody in this app. */
  state(): Promise<LeaveStanding | null>;
  /** The dry-run: writes nothing, takes no lock. A refusal is in the answer's `refusal`. */
  quote(ask: LeaveAsk): Promise<LeaveQuote>;
  /** Sends the request. A retry with the same key answers the first row. */
  request(ask: LeaveAsk, clientKey: string, note?: string): Promise<LeaveResult<Row, RequestRefusalCode>>;
  cancel(id: Id, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, CancelRefusalCode>>;
  changeAsk(id: Id, change: LeaveChange, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, ChangeAskRefusalCode>>;
  backEarlyAsk(id: Id, lastDay: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, BackEarlyAskRefusalCode>>;
  sick(report: SickReport): Promise<LeaveResult<LeaveCard, SickRefusalCode>>;
  sickExtend(id: Id, day: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, SickExtendRefusalCode>>;
  sickEnd(id: Id, day: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, SickEndRefusalCode>>;
  noticeRead(id: Id): Promise<LeaveResult<null, NoticeReadRefusalCode>>;
  expirySeen(id: Id): Promise<LeaveResult<null, ExpirySeenRefusalCode>>;
  /** Who is away in a window, as this viewer may be told. */
  away(from: string, to: string): Promise<AwayAnswer>;
  coverSet(cover: CoverInput): Promise<LeaveResult<LeaveCover, CoverSetRefusalCode>>;
  coverRemove(id: Id): Promise<LeaveResult<null, CoverRemoveRefusalCode>>;
}

/** The little the client needs from the transport. A failure is an `ApiError`. */
export interface LeaveWire {
  connection(): Promise<string>;
  /** A table's real name in this install. */
  table(table: Table): string;
  get<T>(path: string): Promise<T>;
  send<T>(method: "POST" | "DELETE", path: string, body?: unknown): Promise<T>;
  /** The id the data API names a child link by, in a write's `children`. */
  relation(child: Table, column: string): Promise<string>;
  /** A row read back in the desk's spelling. */
  shaped(table: Table, row: Row): Row;
}

/** A 4xx is the server's answer to this request; a lost session, a rate limit and a 5xx are not. */
const isRefusal = (error: unknown): boolean => isApiError(error) && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;

async function refusable<T, V extends keyof typeof REFUSALS>(verb: V, work: () => Promise<T>): Promise<LeaveResult<T, CodesOf<V>>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (!isRefusal(error) || !isApiError(error)) throw error;
    const known = (REFUSALS[verb] as readonly string[]).includes(error.code);
    return { ok: false, refusal: { code: known ? (error.code as CodesOf<V>) : "OTHER", wireCode: error.code, status: error.status, message: error.message, details: error.params } };
  }
}

export function makeLeave(wire: LeaveWire): LeaveDoor {
  const seg = encodeURIComponent;
  const conn = async () => seg(await wire.connection());
  const requests = () => seg(wire.table("leave_requests"));
  const base = async () => `/api/v1/leave/${await conn()}`;
  const onTable = async (rest: string) => `${await base()}/${requests()}${rest}`;
  const onRow = (id: Id, verb: string) => onTable(`/${seg(String(id))}/${verb}`);
  const data = async (rest = "") => `/api/v1/data/${await conn()}/${requests()}${rest}`;
  const card = async (path: string, body: unknown) => (await wire.send<{ data: LeaveCard }>("POST", path, body)).data;

  return {
    async state() {
      try {
        return (await wire.get<{ data: LeaveStanding }>(await onTable("/state"))).data;
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null;
        throw error;
      }
    },

    async quote(ask) {
      const reply = await wire.send<{ leave?: LeaveQuote }>("POST", await data("/dry-run"), { values: { ...ask } });
      if (reply.leave === undefined) throw new Error("This Adminium answered the dry-run without a leave quote.");
      return reply.leave;
    },

    request(ask, clientKey, note) {
      return refusable("request", async () => {
        const trimmed = note?.trim();
        const children = trimmed === undefined || trimmed === "" ? undefined : { [await wire.relation("request_notes", "request_id")]: [{ values: { body: trimmed } }] };
        const body = { values: { ...ask }, clientKey, ...(children === undefined ? {} : { children }) };
        const reply = await wire.send<{ data: Row }>("POST", await data(), body);
        return wire.shaped("leave_requests", reply.data);
      });
    },

    cancel: (id, seen) => refusable("cancel", async () => card(await onRow(id, "cancel"), { seen })),
    changeAsk: (id, change, seen) => refusable("changeAsk", async () => card(await onRow(id, "change/ask"), { ...change, seen })),
    backEarlyAsk: (id, lastDay, seen) => refusable("backEarlyAsk", async () => card(await onRow(id, "back-early/ask"), { last_day: lastDay, seen })),
    sick: (report) => refusable("sick", async () => card(await onTable("/sick"), { ...report })),
    sickExtend: (id, day, seen) => refusable("sickExtend", async () => card(await onRow(id, "sick/extend"), { day, seen })),
    sickEnd: (id, day, seen) => refusable("sickEnd", async () => card(await onRow(id, "sick/end"), { day, seen })),

    noticeRead: (id) =>
      refusable("noticeRead", async () => {
        await wire.send("POST", `${await base()}/notices/${seg(String(id))}/read`);
        return null;
      }),
    expirySeen: (id) =>
      refusable("expirySeen", async () => {
        await wire.send("POST", `${await base()}/expiry/${seg(String(id))}/seen`);
        return null;
      }),

    async away(from, to) {
      return (await wire.get<{ data: AwayAnswer }>(await onTable(`/away?from=${seg(from)}&to=${seg(to)}`))).data;
    },

    coverSet: (cover) => refusable("coverSet", async () => (await wire.send<{ data: LeaveCover }>("POST", `${await base()}/covers`, { ...cover })).data),
    coverRemove: (id) =>
      refusable("coverRemove", async () => {
        await wire.send("DELETE", `${await base()}/covers/${seg(String(id))}`);
        return null;
      }),
  };
}
