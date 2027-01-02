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
 * ON THE ENGINE (`59846637a`): `state`, the dry-run, the single create, every
 * employee verb, `away`, and the manager's door (`queue`, `card`, `decide`,
 * `change/decide`, `back-early/confirm`, `withdraw`, `team`, `contested/*`,
 * `covers`), matched to `routes/leave/index.ts` and proved by the
 * `contract/desk-*.contract.test.ts` files. BUILT TO, NOT ON IT YET: a cover
 * named by their employee row (S19), every verb answering to the card's `may`
 * (S20), and a person's proposal to give up approved leave (S23).
 *
 * A STALE `seen` IS ONE OUTCOME. The engine answers 409 with `LEAVE_MOVED` when
 * a verb judges it and `STATE_MOVE_REFUSED` when the row's state guard does, so
 * both arrive here as `code: "LEAVE_MOVED"`, with `wireCode` saying which.
 */
import type { AwayAnswer } from "../leave-core/away.ts";
import type { Table } from "./door.ts";
import { isApiError, type Id, type Row } from "./wire.ts";

export type LeavePart = "full" | "am" | "pm";

/** The states a request is stored in (CONTRACT S8). */
export type LeaveState = "pending" | "approved" | "declined" | "cancelled" | "withdrawn" | "reported" | "recorded" | "closed";
/**
 * A state as a card or a queue line says it (S51 M1): to somebody the type is
 * hidden from, a sick report, a recording and approved leave of a discreet type
 * all read `away`, so nothing tells a sickness from leave. A move sends back
 * whatever the card said as `seen.status`; the engine holds it to the state stored.
 */
export type CardState = LeaveState | "away";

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

/** `name` is S22 c: the name the card already shows, so a person learns who decides without reading an account id. */
export type LeaveDecider = { step: number; userId: string; name?: string } | { step: number; role: "hr"; name?: string };

export interface LeaveQuoteRefusal {
  code: QuoteRefusalCode | (string & {});
  message: string;
  details?: Record<string, unknown>;
}

/** The dry-run's answer: what the request would take. A refusal is data here. */
export interface LeaveQuote {
  days: string;
  /** `inAllowance` (S22 g): a public holiday already inside a part-timer's allowance. */
  skipped: { day: string; why: string; name?: string; inAllowance?: boolean }[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
  /** Who would decide, by name alone: never why it is them. */
  deciders: LeaveDecider[];
  refusal: LeaveQuoteRefusal | null;
  /** S22 d: one line per leave year the request touches; absent on an engine before it. */
  years?: { year: number; days: string; before: string | null; after: string | null }[];
  /** S22 e: how the request would start. Absent on an engine before it. */
  startsAs?: "pending" | "approved" | "recorded" | "undecidable";
}

/** What every move answers, whoever asks: the row's fixed card. It holds no type (`cardReply` in the leave routes). */
export interface LeaveCard {
  id: string;
  status: CardState;
  step: number | null;
  first_day: string | null;
  last_day: string | null;
  first_part: string | null;
  last_part: string | null;
  units: number;
  proposal_first_day: string | null;
  proposal_last_day: string | null;
  updated_at: string | null;
}

/** Who a card or a queue line is worked out for (`as`). A person never reads somebody else's as `person`. */
export type DoorRole = "person" | "manager" | "cover" | "next-up" | "hr";

/**
 * The change waiting on an approved request. A proposal to give up the whole
 * request (S23) answers `kind: "cancel"` once S31 b is on the engine; before
 * it, `cancel: true` with no days. `reason` (S24 a) is what the person said,
 * and `askedAt` (S31 b) when.
 */
export interface LeaveProposal {
  kind?: "change" | "cancel";
  first_day?: string;
  last_day?: string | null;
  first_part?: string;
  last_part?: string;
  cancel?: boolean;
  reason?: string;
  askedAt?: string;
}

/**
 * The moves a card offers, as `may` names them. Every verb answers to it
 * (S20): a button is drawn only when its move is here.
 */
export type CardMove = "approve" | "decline" | "approve-change" | "decline-change" | "withdraw" | "cancel" | "change" | "back-early" | "ask-cancel" | "sick-extend" | "sick-end" | "confirm-return";

/** One line of what waits for this person (`GET …/queue`). A hidden type reads `label: "Time off"`. */
export interface LeaveQueueLine {
  id: string;
  as: Exclude<DoorRole, "person">;
  status: CardState;
  step: number | null;
  name: string;
  first_day: string | null;
  last_day: string | null;
  first_part: string | null;
  last_part: string | null;
  units: number;
  updated_at: string | null;
  may: string[];
  proposal?: LeaveProposal;
  type?: { id: string; code: string };
  label?: "Time off";
}

/** A page of the queue. `badge` comes on the first page only: a count, or "99+". */
export interface LeaveQueuePage {
  data: LeaveQueueLine[];
  nextCursor: string | null;
  badge?: string;
}

/**
 * The door's card (`GET …/:id/card`): one request, in the shape fixed by who
 * asks. A field this person may not have is absent, never empty.
 */
export interface LeaveDoorCard {
  id: string;
  as: DoorRole;
  status: CardState;
  step: number | null;
  name: string;
  first_day: string | null;
  last_day: string | null;
  first_part: string | null;
  last_part: string | null;
  units: number;
  updated_at: string | null;
  fits: boolean;
  may: string[];
  proposal?: LeaveProposal;
  note?: string;
  /** HR stepping in: a decision needs a reason (422 without one). */
  noteNeeded?: true;
  type?: { id: string; code: string };
  label?: "Time off";
  balance?: { year: number; before: number; after: number }[];
  alsoAway?: { name: string; days: string[] }[];
  events?: { kind: string; at: string | null; as_role: string | null; from_state: string | null; to_state: string | null; data: Record<string, unknown> | null }[];
}

/** `GET …/feed` and `POST …/feed/renew` (A7): the calendar link, or null where the server has no public address. */
export interface LeaveFeedLink {
  link: string | null;
}

/** A manager's report, or anyone for HR, with their days in the window (`GET …/team`). A day before `manager_since` of a discreet type reads `label: "Away"`. */
export interface LeaveTeamLine {
  person: string;
  name: string;
  /** A sample person: listed like anyone, never in a weekly note. */
  sample?: true;
  days: { day: string; parts: string[]; state?: string; type?: { id: string; code: string }; label?: "Away" }[];
}

/** Who competes for a limit's places (`POST …/contested/preview`). */
export interface ContestedPreview {
  limitId: string;
  days: { day: string; places: number; taken: number; left: number }[];
  rows: {
    id: string;
    as: Exclude<DoorRole, "person">;
    name: string;
    status: LeaveState;
    step: number | null;
    first_day: string | null;
    last_day: string | null;
    units: number;
    /** The request's waiting days inside this window. */
    days: string[];
    updated_at: string | null;
    fits: boolean;
    may: string[];
    noteNeeded?: true;
    /** A manager's and HR's only. */
    balanceAfter?: number;
    hadLastYear?: boolean;
  }[];
  /** Requests in the group somebody else decides. */
  others: number;
  hrSeesMore?: true;
}

/** What `contested/apply` did, one request at a time. `notDone` was never tried. */
export interface ContestedApplied {
  approved: string[];
  /** Signed at the first of two steps: it holds no place yet. */
  advanced: string[];
  declined: string[];
  skipped: string[];
  notDone: string[];
  stopped?: { id: string; code: string; message: string };
}

export interface ContestedDecisions {
  approve: string[];
  decline: string[];
  note?: string;
  /** What each request was seen as, by id. */
  seen: Record<string, { status: string; updated_at: string }>;
}

/** `notices/:id/read`: when it was read. Asked again, the first time. */
export interface LeaveNoticeRead {
  id: string;
  read_at: string;
}

/** `expiry/:id/seen`: when it was seen. Asked again, the first time. */
export interface LeaveExpirySeen {
  id: string;
  seen_at: string;
}

/** A cover, as the door stores it. `cover_employee_id` is S19's; absent on an engine before it. */
export interface LeaveCover {
  id: Id;
  for_user_id: string;
  cover_user_id: string;
  cover_employee_id?: string;
  from_day: string;
  to_day: string;
}

/**
 * A cover as the door lists it (`GET …/covers`, S24 c): both people by their
 * row and name. Account ids come to HR only.
 */
export interface LeaveCoverLine {
  id: string;
  for_employee_id: string;
  for_name: string;
  cover_employee_id: string;
  cover_name: string;
  from_day: string;
  to_day: string;
  for_user_id?: string;
  cover_user_id?: string;
}

// ── refusals ────────────────────────────────────────────────────────────────

/** Every route that takes a person's request: it isn't there, isn't theirs, is a sample person's, or is locked this moment. */
const ROUTE = ["NOT_FOUND", "FORBIDDEN", "LEAVE_SAMPLE_PERSON", "WRITE_CONFLICT"] as const;
/** A move of one request. `LEAVE_MOVED` stands for both stale-`seen` codes (see `LOOK_AGAIN`). */
const MOVE = [...ROUTE, "LEAVE_MOVED", "LEAVE_NOT_DECIDER"] as const;
const JUDGED = ["LEAVE_OVERLAP", "LEAVE_LIMIT", "LEAVE_SHORT", "LEAVE_BLOCKED", "LEAVE_NOTHING_TO_BOOK", "LEAVE_CALENDAR_UNCONFIRMED"] as const;

/** The two answers to a stale `seen`. Callers get one outcome for them. */
const LOOK_AGAIN: readonly string[] = ["LEAVE_MOVED", "STATE_MOVE_REFUSED"];

/** The codes each verb can be refused with, as the engine's routes and verbs answer them at `3bedb26c7`. */
export const REFUSALS = {
  request: [...ROUTE, "LEAVE_MOVED", "LEAVE_DOOR_ONLY", "VALIDATION_FAILED", ...JUDGED],
  addNote: ["NOT_FOUND", "FORBIDDEN", "VALIDATION_FAILED"],
  cancel: MOVE,
  /** Holds no days, so only the count can refuse it. Overlap, limit and balance are judged when it is decided. */
  changeAsk: [...MOVE, "VALIDATION_FAILED", "LEAVE_CALENDAR_UNCONFIRMED", "LEAVE_NOTHING_TO_BOOK"],
  backEarlyAsk: [...MOVE, "VALIDATION_FAILED"],
  /** S23: a proposal to give up approved leave that hasn't started. Not on the engine yet. */
  askCancel: [...MOVE, "VALIDATION_FAILED"],
  /** A report always lands, unless that day is already a sick day or hasn't come. */
  sick: [...ROUTE, "LEAVE_OVERLAP", "VALIDATION_FAILED"],
  sickExtend: [...MOVE, "LEAVE_OVERLAP", "VALIDATION_FAILED"],
  sickEnd: [...MOVE, "VALIDATION_FAILED"],
  /** HR only, and not for themselves. Holds no `seen`: a day given back already, or none of the report's, is `details.fields.day_ids.code = "not-displaced"`. */
  confirmReturn: [...MOVE, "LEAVE_CERTIFICATE", "VALIDATION_FAILED"],
  noticeRead: ["NOT_FOUND", "FORBIDDEN", "LEAVE_SAMPLE_PERSON"],
  /** `seen_at` lands only on a sent notice (BN-07). */
  expirySeen: ["NOT_FOUND", "FORBIDDEN", "LEAVE_SAMPLE_PERSON", "LEAVE_NOT_SENT"],
  /** A field is refused by `details.fields.cover_user_id.code` (`self`, `no-account`, `own-report`, `cannot-decide`) or `cover.code` (S19). */
  coverSet: ["LEAVE_DOOR_ONLY", "LEAVE_SAMPLE_PERSON", "LEAVE_NOT_DECIDER", "LEAVE_OVERLAP", "NOT_FOUND", "FORBIDDEN", "VALIDATION_FAILED", "WRITE_CONFLICT"],
  coverRemove: ["NOT_FOUND", "FORBIDDEN", "LEAVE_NOT_DECIDER", "LEAVE_SAMPLE_PERSON", "WRITE_CONFLICT"],
  /** Approving judges the days again: they may no longer fit. HR stepping in without a reason is `VALIDATION_FAILED`. */
  decide: [...MOVE, "VALIDATION_FAILED", ...JUDGED],
  changeDecide: [...MOVE, "VALIDATION_FAILED", ...JUDGED],
  backEarlyConfirm: [...MOVE, "VALIDATION_FAILED"],
  withdraw: [...MOVE, "VALIDATION_FAILED"],
  /** `NOT_FOUND` is also somebody who decides none of these requests: they learn nothing of them. */
  contested: ["NOT_FOUND", "FORBIDDEN", "VALIDATION_FAILED"],
  contestedApply: ["NOT_FOUND", "FORBIDDEN", "VALIDATION_FAILED"],
  /** A new calendar link (A7): somebody who is no person of this company has no feed to renew. */
  renewFeed: ["NOT_FOUND", "FORBIDDEN"],
} as const;

type CodesOf<V extends keyof typeof REFUSALS> = (typeof REFUSALS)[V][number];

export type RequestRefusalCode = CodesOf<"request">;
export type QuoteRefusalCode = (typeof JUDGED)[number] | "LEAVE_SAMPLE_PERSON" | "VALIDATION_FAILED";
export type AddNoteRefusalCode = CodesOf<"addNote">;
export type CancelRefusalCode = CodesOf<"cancel">;
export type ChangeAskRefusalCode = CodesOf<"changeAsk">;
export type BackEarlyAskRefusalCode = CodesOf<"backEarlyAsk">;
export type AskCancelRefusalCode = CodesOf<"askCancel">;
export type SickRefusalCode = CodesOf<"sick">;
export type SickExtendRefusalCode = CodesOf<"sickExtend">;
export type SickEndRefusalCode = CodesOf<"sickEnd">;
export type ConfirmReturnRefusalCode = CodesOf<"confirmReturn">;
export type NoticeReadRefusalCode = CodesOf<"noticeRead">;
export type ExpirySeenRefusalCode = CodesOf<"expirySeen">;
export type CoverSetRefusalCode = CodesOf<"coverSet">;
export type CoverRemoveRefusalCode = CodesOf<"coverRemove">;
export type DecideRefusalCode = CodesOf<"decide">;
export type ChangeDecideRefusalCode = CodesOf<"changeDecide">;
export type BackEarlyConfirmRefusalCode = CodesOf<"backEarlyConfirm">;
export type WithdrawRefusalCode = CodesOf<"withdraw">;
export type ContestedRefusalCode = CodesOf<"contested">;
export type ContestedApplyRefusalCode = CodesOf<"contestedApply">;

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

/** What the row saw: a request that moved on since is refused (409). A row with no `updated_at` is held to its status alone. */
export interface LeaveSeen {
  status: string;
  updated_at: string | null;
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
  /** 22 to 64 letters, digits, `-` or `_`, as `request`'s key. */
  client_key: string;
}

/**
 * A cover, named by their row of the company (S19): the server finds their
 * account, so the picker never reads an account id. `for_user_id` is the
 * person being covered: their own account, from the session.
 */
export interface CoverInput {
  for_user_id: string;
  cover: { employee: Id };
  from_day: string;
  to_day: string;
}

export type Decision = "approved" | "declined";

// ── the door ────────────────────────────────────────────────────────────────

export interface LeaveDoor {
  /** The person's own figures; null when they are nobody in this app. */
  state(): Promise<LeaveStanding | null>;
  /**
   * The dry-run: writes nothing, takes no lock. A refusal is in the answer's `refusal`.
   * `changing` judges the days as a change of that request, with its own days let go
   * (S22 h). An engine without it ignores the key, and its own days overlap.
   */
  quote(ask: LeaveAsk, options?: { changing?: Id }): Promise<LeaveQuote>;
  /**
   * Sends the request. A retry with the same key answers the first row. The key
   * is 22 to 64 letters, digits, `-` or `_` (a UUID fits), or the engine refuses it.
   */
  request(ask: LeaveAsk, clientKey: string): Promise<LeaveResult<Row, RequestRefusalCode>>;
  /**
   * A note on a request already made. The engine takes no rows below a leave
   * request, so this is its own write, after `request`: if it fails, the request
   * still stands. Blank, nothing is sent and the answer is null.
   */
  addNote(requestId: Id, body: string): Promise<LeaveResult<Row | null, AddNoteRefusalCode>>;
  cancel(id: Id, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, CancelRefusalCode>>;
  changeAsk(id: Id, change: LeaveChange, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, ChangeAskRefusalCode>>;
  backEarlyAsk(id: Id, lastDay: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, BackEarlyAskRefusalCode>>;
  /** S23: ask to give up approved leave (`change/ask` with `cancel: true`), decided through `change/decide`. Holds nothing until then. */
  askCancel(id: Id, seen: LeaveSeen, reason?: string): Promise<LeaveResult<LeaveCard, AskCancelRefusalCode>>;
  sick(report: SickReport): Promise<LeaveResult<LeaveCard, SickRefusalCode>>;
  sickExtend(id: Id, day: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, SickExtendRefusalCode>>;
  sickEnd(id: Id, day: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, SickEndRefusalCode>>;
  noticeRead(id: Id): Promise<LeaveResult<LeaveNoticeRead, NoticeReadRefusalCode>>;
  expirySeen(id: Id): Promise<LeaveResult<LeaveExpirySeen, ExpirySeenRefusalCode>>;
  /** Who is away in a window, as this viewer may be told. */
  away(from: string, to: string): Promise<AwayAnswer>;
  /**
   * The person's own calendar link (A7, S48): their own days, each "Away",
   * for a calendar app to fetch. `link` is null on a server with no public
   * address. Null when the person is nobody in this app (the engine's 404).
   */
  feed(): Promise<LeaveFeedLink | null>;
  /** A new calendar link: the old one stops at once. */
  renewFeed(): Promise<LeaveResult<LeaveFeedLink, CodesOf<"renewFeed">>>;
  /** The covers from today on that name this person, or every one for HR (S24 c). */
  covers(): Promise<LeaveCoverLine[]>;
  coverSet(cover: CoverInput): Promise<LeaveResult<LeaveCover, CoverSetRefusalCode>>;
  coverRemove(id: Id): Promise<LeaveResult<null, CoverRemoveRefusalCode>>;

  // ── the manager's door (T06) ──
  /** What waits for this person to decide, a page at a time. The first page carries the badge. */
  queue(cursor?: string | null): Promise<LeaveQueuePage>;
  /** One request as this person may read it; null when it is none of their business. */
  card(id: Id): Promise<LeaveDoorCard | null>;
  /** Approve or decline. The server sets the state: a first step of two stays `pending` at `step: 2`. */
  decide(id: Id, to: Decision, note: string | null, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, DecideRefusalCode>>;
  /** A change of dates (or a proposal to give it up, S23), approved or declined. */
  changeDecide(id: Id, to: Decision, note: string | null, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, ChangeDecideRefusalCode>>;
  /** Back early, confirmed: the days after `lastDay` return. */
  backEarlyConfirm(id: Id, lastDay: string, note: string | null, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, BackEarlyConfirmRefusalCode>>;
  /** Approval taken back, with a reason the person reads. */
  withdraw(id: Id, reason: string, seen: LeaveSeen): Promise<LeaveResult<LeaveCard, WithdrawRefusalCode>>;
  /** HR gives back booked days a sick report fell on. `certificate` says one is there: the server keeps today as its day. */
  confirmReturn(id: Id, dayIds: readonly Id[], certificate: boolean): Promise<LeaveResult<LeaveCard, ConfirmReturnRefusalCode>>;
  /** A manager's direct reports with their days (HR: anyone). At most 92 days. */
  team(from: string, to: string, person?: Id): Promise<LeaveTeamLine[]>;
  contested(limitId: Id, days: readonly string[]): Promise<LeaveResult<ContestedPreview, ContestedRefusalCode>>;
  contestedApply(decisions: ContestedDecisions): Promise<LeaveResult<ContestedApplied, ContestedApplyRefusalCode>>;
}

/** The little the client needs from the transport. A failure is an `ApiError`. */
export interface LeaveWire {
  connection(): Promise<string>;
  /** A table's real name in this install. */
  table(table: Table): string;
  get<T>(path: string): Promise<T>;
  send<T>(method: "POST" | "DELETE", path: string, body?: unknown): Promise<T>;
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
    const said = LOOK_AGAIN.includes(error.code) ? "LEAVE_MOVED" : error.code;
    const known = (REFUSALS[verb] as readonly string[]).includes(said);
    return { ok: false, refusal: { code: known ? (said as CodesOf<V>) : "OTHER", wireCode: error.code, status: error.status, message: error.message, details: error.params } };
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

    async quote(ask, options) {
      const changing = options?.changing === undefined ? {} : { changing: options.changing };
      const reply = await wire.send<{ leave?: LeaveQuote }>("POST", await data("/dry-run"), { values: { ...ask }, ...changing });
      if (reply.leave === undefined) throw new Error("This Adminium answered the dry-run without a leave quote.");
      return reply.leave;
    },

    request: (ask, clientKey) =>
      refusable("request", async () => {
        const reply = await wire.send<{ data: Row }>("POST", await data(), { values: { ...ask }, clientKey });
        return wire.shaped("leave_requests", reply.data);
      }),

    addNote: (requestId, body) =>
      refusable("addNote", async () => {
        const trimmed = body.trim();
        if (trimmed === "") return null;
        const path = `/api/v1/data/${await conn()}/${seg(wire.table("request_notes"))}`;
        const reply = await wire.send<{ data: Row }>("POST", path, { values: { request_id: requestId, body: trimmed } });
        return wire.shaped("request_notes", reply.data);
      }),

    cancel: (id, seen) => refusable("cancel", async () => card(await onRow(id, "cancel"), { seen })),
    changeAsk: (id, change, seen) => refusable("changeAsk", async () => card(await onRow(id, "change/ask"), { ...change, seen })),
    backEarlyAsk: (id, lastDay, seen) => refusable("backEarlyAsk", async () => card(await onRow(id, "back-early/ask"), { last_day: lastDay, seen })),
    askCancel: (id, seen, reason) => refusable("askCancel", async () => card(await onRow(id, "change/ask"), { cancel: true, seen, ...((reason?.trim() ?? "") === "" ? {} : { reason: reason!.trim() }) })),
    sick: (report) => refusable("sick", async () => card(await onTable("/sick"), { ...report })),
    sickExtend: (id, day, seen) => refusable("sickExtend", async () => card(await onRow(id, "sick/extend"), { day, seen })),
    sickEnd: (id, day, seen) => refusable("sickEnd", async () => card(await onRow(id, "sick/end"), { day, seen })),

    noticeRead: (id) => refusable("noticeRead", async () => (await wire.send<{ data: LeaveNoticeRead }>("POST", `${await base()}/notices/${seg(String(id))}/read`)).data),
    expirySeen: (id) => refusable("expirySeen", async () => (await wire.send<{ data: LeaveExpirySeen }>("POST", `${await base()}/expiry/${seg(String(id))}/seen`)).data),

    async away(from, to) {
      return (await wire.get<{ data: AwayAnswer }>(await onTable(`/away?from=${seg(from)}&to=${seg(to)}`))).data;
    },

    async feed() {
      try {
        return (await wire.get<{ data: LeaveFeedLink }>(`${await base()}/feed`)).data;
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null;
        throw error;
      }
    },

    renewFeed: () => refusable("renewFeed", async () => (await wire.send<{ data: LeaveFeedLink }>("POST", `${await base()}/feed/renew`, {})).data),

    async covers() {
      return (await wire.get<{ data: LeaveCoverLine[] }>(`${await base()}/covers`)).data;
    },
    coverSet: (cover) => refusable("coverSet", async () => (await wire.send<{ data: LeaveCover }>("POST", `${await base()}/covers`, { ...cover, cover: { employee: cover.cover.employee } })).data),
    coverRemove: (id) =>
      refusable("coverRemove", async () => {
        await wire.send("DELETE", `${await base()}/covers/${seg(String(id))}`);
        return null;
      }),

    async queue(cursor) {
      const query = cursor === undefined || cursor === null ? "" : `?cursor=${seg(cursor)}`;
      return await wire.get<LeaveQueuePage>(await onTable(`/queue${query}`));
    },
    async card(id) {
      try {
        return (await wire.get<{ data: LeaveDoorCard }>(await onTable(`/${seg(String(id))}/card`))).data;
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null;
        throw error;
      }
    },
    decide: (id, to, note, seen) => refusable("decide", async () => card(await onRow(id, "decide"), { to, ...noteOf(note), seen: { status: seen.status, updated_at: seen.updated_at ?? "" } })),
    changeDecide: (id, to, note, seen) => refusable("changeDecide", async () => card(await onRow(id, "change/decide"), { to, ...noteOf(note), seen })),
    backEarlyConfirm: (id, lastDay, note, seen) => refusable("backEarlyConfirm", async () => card(await onRow(id, "back-early/confirm"), { last_day: lastDay, ...noteOf(note), seen })),
    withdraw: (id, reason, seen) => refusable("withdraw", async () => card(await onRow(id, "withdraw"), { reason, seen })),
    confirmReturn: (id, dayIds, certificate) => refusable("confirmReturn", async () => card(await onRow(id, "sick/confirm-return"), { day_ids: [...dayIds], ...(certificate ? { certificate: true } : {}) })),
    async team(from, to, person) {
      const who = person === undefined ? "" : `&person=${seg(String(person))}`;
      return (await wire.get<{ data: LeaveTeamLine[] }>(await onTable(`/team?from=${seg(from)}&to=${seg(to)}${who}`))).data;
    },
    contested: (limitId, days) => refusable("contested", async () => (await wire.send<{ data: ContestedPreview }>("POST", await onTable("/contested/preview"), { limitId: String(limitId), days: [...days] })).data),
    contestedApply: (decisions) => refusable("contestedApply", async () => (await wire.send<{ data: ContestedApplied }>("POST", await onTable("/contested/apply"), { approve: decisions.approve, decline: decisions.decline, ...noteOf(decisions.note ?? null), seen: decisions.seen })).data),
  };
}

/** A note is sent only when there is one: the routes take none rather than an empty one. */
function noteOf(note: string | null): { note?: string } {
  const said = note?.trim() ?? "";
  return said === "" ? {} : { note: said };
}
