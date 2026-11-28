/**
 * What Home draws, as plain functions over what Adminium answered. Nothing here
 * works out a balance, a state or who decides: a figure is one the server sent,
 * and these only pick which of its rows belongs on the screen.
 */
import type { LeaveQueueLine, LeaveSeen, LeaveStanding, LeaveTeamLine } from "../../leave.ts";
import { addDays, dayIn, type Day } from "../../time.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../wire.ts";

// ── balances ────────────────────────────────────────────────────────────────

export interface BalanceView {
  key: string;
  typeId: string;
  code: string;
  year: number;
  left: number;
  /** What the year holds: the three figures the server sends for it, side by side (E-D15). */
  total: number;
  taken: number;
  booked: number;
  pending: number;
}

/** One card per balance type and year, from this year on. Annual leave first, as the comp lists them. */
export function balanceCards(standing: LeaveStanding): BalanceView[] {
  const thisYear = Number(standing.asOf.slice(0, 4));
  const ordered = [...standing.types].sort((a, b) => Number(b.code === "annual") - Number(a.code === "annual"));
  return ordered.flatMap((type) =>
    type.years
      .filter((y) => y.year >= thisYear && (y.granted + y.carried + y.restored > 0 || y.left !== 0))
      .sort((a, b) => a.year - b.year)
      .map((y) => ({ key: `${type.typeId}:${String(y.year)}`, typeId: type.typeId, code: type.code, year: y.year, left: y.left, total: y.granted + y.carried + y.restored, taken: y.taken, booked: y.booked, pending: y.pending })),
  );
}

/** Which of the comp's three sentences explains this card (comp 1372-1374). */
export function balanceLine(b: Pick<BalanceView, "taken" | "booked" | "pending">): "taken" | "booked" | "all" {
  if (b.booked === 0 && b.pending === 0) return "taken";
  if (b.taken === 0 && b.pending === 0) return "booked";
  return "all";
}

// ── notices ─────────────────────────────────────────────────────────────────

/**
 * A sent notice is shown as it was sent: its stored text, language and date
 * (BN-07, P1a-F2). A due one has never been sent, so it is a plain reminder in
 * today's server figure, and pressing "seen" on it writes nothing (P1a-F3).
 */
export type NoticeView =
  | { sent: true; id: Id; year: number; text: string; language: string | null; sentAt: string }
  | { sent: false; id: Id; year: number; left: number; until: string | null };

const isSent = (row: Row): boolean => text(row["sent_at"]) !== null;

/** Of two unseen rows for one type and year: a sent one over a due one, then the newest generation. */
const outranks = (a: Row, b: Row): boolean => {
  if (isSent(a) !== isSent(b)) return isSent(a);
  return (num(a["generation"]) ?? 0) > (num(b["generation"]) ?? 0);
};

export function noticesToShow(rows: readonly Row[], standing: LeaveStanding | null, dismissed: readonly string[]): NoticeView[] {
  const best = new Map<string, Row>();
  for (const row of rows) {
    if (text(row["seen_at"]) !== null) continue;
    const key = `${String(row["leave_type_id"])}:${String(row["source_year"])}`;
    const held = best.get(key);
    if (held === undefined || outranks(row, held)) best.set(key, row);
  }
  const out: NoticeView[] = [];
  for (const row of best.values()) {
    const year = num(row["source_year"]);
    if (year === null) continue;
    if (isSent(row)) {
      out.push({ sent: true, id: row.id, year, text: text(row["text"]) ?? "", language: text(row["language"]), sentAt: text(row["sent_at"])! });
      continue;
    }
    if (dismissed.includes(String(row.id))) continue;
    const type = standing?.types.find((one) => same(one.typeId, row["leave_type_id"]));
    const figures = type?.years.find((y) => y.year === year);
    if (type === undefined || figures === undefined || !(figures.left > 0)) continue;
    // A lot with no date of its own cannot lapse, so no date is promised for it (BN-08).
    const canLapse = type.lots.some((lot) => lot.left > 0 && lot.until !== null && lot.from.slice(0, 4) === String(year));
    out.push({ sent: false, id: row.id, year, left: figures.left, until: canLapse ? dayOf(row["carry_until"]) : null });
  }
  return out.sort((a, b) => a.year - b.year);
}

/** Whether a row is unseen and unsent: a reminder that needs today's balance before it can be shown. */
export const hasDueNotice = (rows: readonly Row[]): boolean => rows.some((row) => text(row["seen_at"]) === null && !isSent(row));

// ── the weekly team note (M18, S53, S54) ────────────────────────────────────

/**
 * A weekly team note the engine kept for this manager (`notices`, kind
 * `weekly`): the row holds no words, only the week it is about, in its key
 * (`weekly:week-<Monday>:…`). Opening it reads that week's two halves again,
 * as the mail put them: what waits for the manager, and who of their team is away.
 */
export interface WeeklyNote {
  id: Id;
  /** Monday and Sunday of the week the note is about. */
  from: Day;
  to: Day;
}

const WEEK_KEY = /(?:^|:)week-(\d{4}-\d{2}-\d{2})(?::|$)/;

/** The Monday after the week this day is in: the week a note written that day is about. */
export function nextMondayOf(day: Day): Day {
  const back = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, 7 - back);
}

/** The unread weekly notes, newest week first. Without its key, a note's week is the one after the day it was written. */
export function weeklyNotes(rows: readonly Row[], zone: string): WeeklyNote[] {
  const out: WeeklyNote[] = [];
  for (const row of rows) {
    if (row["kind"] !== "weekly" || text(row["read_at"]) !== null) continue;
    const keyed = WEEK_KEY.exec(text(row["post_key"]) ?? "")?.[1];
    const at = text(row["at"]);
    const from = keyed ?? (at === null ? null : nextMondayOf(dayIn(at, zone)));
    if (from === null) continue;
    out.push({ id: row.id, from, to: addDays(from, 6) });
  }
  return out.sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
}

/** Days in a row, each taken whole, are one run; a half day, or a gap, starts another (the engine's `runsOf`). */
export type WeeklyRun = { first: Day; last: Day; part: "am" | "pm" | null };

export interface WeeklyAwayLine {
  id: string;
  name: string;
  runs: WeeklyRun[];
}

/**
 * Who of this manager's direct reports is away in the week, as the note says
 * it: booked days only (a request still waiting is not that yet), every type
 * alike, no sample person, by name. `reports` holds the direct reports' ids:
 * HR's team view holds everyone, the note only their own team.
 */
export function weeklyAway(lines: readonly LeaveTeamLine[], reports: ReadonlySet<string>): WeeklyAwayLine[] {
  const out: WeeklyAwayLine[] = [];
  for (const line of lines) {
    if (line.sample === true || !reports.has(String(line.person))) continue;
    const parts = new Map<Day, Set<string>>();
    for (const one of line.days) {
      if (one.state === "pending") continue;
      const held = parts.get(one.day) ?? new Set<string>();
      for (const part of one.parts) held.add(part === "pm" ? "pm" : "am");
      parts.set(one.day, held);
    }
    if (parts.size === 0) continue;
    const runs: WeeklyRun[] = [];
    for (const [day, held] of [...parts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const part = held.has("am") && held.has("pm") ? null : held.has("pm") ? "pm" : "am";
      const last = runs.at(-1);
      if (last !== undefined && part === null && last.part === null && addDays(last.last, 1) === day) last.last = day;
      else runs.push({ first: day, last: day, part });
    }
    out.push({ id: String(line.person), name: line.name, runs });
  }
  const byId = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0);
  return out.sort((a, b) => a.name.localeCompare(b.name) || byId(a.id, b.id));
}

/** What waits for the manager, as the note counts it: the badge the queue's first page counted, and each request by its days alone. */
export function weeklyWaiting(queue: { lines: readonly LeaveQueueLine[]; badge: string | null }): { count: string; lines: { id: string; first: Day | null; last: Day | null; units: number }[] } {
  return { count: queue.badge ?? String(queue.lines.length), lines: queue.lines.map((line) => ({ id: line.id, first: line.first_day, last: line.last_day, units: line.units })) };
}

// ── policies ────────────────────────────────────────────────────────────────

export interface PolicyToRead {
  versionId: Id;
  title: string;
  version: number;
  publishedOn: string | null;
}

/** The newest published version of each policy this person has a receipt for, if that receipt is unread. */
export function policiesToRead(receipts: readonly Row[], versions: readonly Row[], books: readonly Row[]): PolicyToRead[] {
  const newest = new Map<string, { receipt: Row; version: Row }>();
  for (const receipt of receipts) {
    const version = versions.find((v) => same(v.id, receipt["version_id"]));
    if (version === undefined || version["state"] !== "published") continue;
    const book = String(version["handbook_id"]);
    const held = newest.get(book);
    if (held === undefined || (num(version["version"]) ?? 0) > (num(held.version["version"]) ?? 0)) newest.set(book, { receipt, version });
  }
  const out: PolicyToRead[] = [];
  for (const [book, { receipt, version }] of newest) {
    if (receipt["state"] !== "unread") continue;
    const title = text(books.find((b) => String(b.id) === book)?.["title"]);
    if (title === null) continue;
    out.push({ versionId: version.id, title, version: num(version["version"]) ?? 0, publishedOn: dayOf(version["published_on"]) });
  }
  return out;
}

// ── requests ────────────────────────────────────────────────────────────────

/** The soonest request still ahead. Sickness is `reported` or `recorded`, so it is never one of these. */
export function nextTimeOff(requests: readonly Row[], today: Day): Row | null {
  const ahead = requests.filter((r) => (r["status"] === "approved" || r["status"] === "pending") && (dayOf(r["first_day"]) ?? "") > today);
  return [...ahead].sort((a, b) => (dayOf(a["first_day"]) ?? "").localeCompare(dayOf(b["first_day"]) ?? ""))[0] ?? null;
}

/** The state pill: only what the row says. Who it waits for is the server's, so a waiting row just waits. */
export function nextStatus(row: Row): "approved" | "pending" | "change" {
  if (row["status"] === "pending") return "pending";
  return text(row["proposal_first_day"]) !== null ? "change" : "approved";
}

/** The request's number as the comp writes it. */
export const requestCode = (row: Row): string => `LR-${String(row["number"] ?? row.id)}`;

/** The sick report covering today, if there is one. */
export function openSickToday(requests: readonly Row[], today: Day): Row | null {
  return requests.find((r) => r["status"] === "reported" && (dayOf(r["first_day"]) ?? "9999") <= today && today <= (dayOf(r["last_day"]) ?? "")) ?? null;
}

/**
 * "Back today" ends the report on its last sick day: yesterday, or today when
 * it began today, because the server refuses a day before the report's first.
 */
export function backTodayDay(report: Row, today: Day): Day {
  const first = dayOf(report["first_day"]) ?? today;
  const yesterday = addDays(today, -1);
  return yesterday < first ? first : yesterday;
}

export const seenOf = (row: Row): LeaveSeen => ({ status: String(row["status"]), updated_at: text(row["updated_at"]) });

/** Who was told of a sick report. Only the server knows (it depends on who is away); with no answer, no claim is made (P1a-F21). */
export type ToldWho = "manager" | "hr" | null;

export function toldOf(events: readonly Row[]): ToldWho {
  const event = events.find((e) => e["kind"] === "sick-reported");
  if (event === undefined) return null;
  const raw = event["data"];
  let data: unknown = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const told = (data as { told?: unknown } | null)?.told;
  if (!Array.isArray(told)) return null;
  return told.includes("manager") ? "manager" : told.includes("hr") ? "hr" : null;
}

// ── the working pattern ─────────────────────────────────────────────────────

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type PatternView = { days: string[] } | { name: string };

/** The terms in force today, if they are part-time. Someone on full hours has no line. */
export function partTimeTermOn(terms: readonly Row[], today: Day): Row | null {
  const term = terms.find((r) => (dayOf(r["valid_from"]) ?? "9999") <= today && (dayOf(r["valid_to"]) ?? "9999") >= today);
  if (term === undefined) return null;
  const share = num(term["share"]);
  return share === null || share >= 1000 ? null : term;
}

/** A part-timer's working days (E12). A rotating pattern goes by its name. */
export function patternLine(term: Row, patterns: readonly Row[], days: readonly Row[]): PatternView | null {
  const pattern = patterns.find((p) => same(p.id, term["pattern_id"]));
  if (pattern === undefined) return null;
  if ((num(pattern["weeks"]) ?? 1) > 1) {
    const name = text(pattern["name"]);
    return name === null ? null : { name };
  }
  const worked = new Set(days.filter((d) => same(d["pattern_id"], pattern.id)).map((d) => String(d["weekday"])));
  const ordered = WEEK.filter((day) => worked.has(day));
  return ordered.length === 0 ? null : { days: ordered };
}

/** A weekday's full name in the reader's language. 1 January 2024 was a Monday. */
export function weekdayName(day: string, locale: string): string {
  const at = WEEK.indexOf(day as (typeof WEEK)[number]);
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + at)));
}

export const listSeparator = (locale: string): string => (locale.startsWith("ar") ? "، " : locale.startsWith("zh") ? "、" : ", ");

// ── the joiner ──────────────────────────────────────────────────────────────

/** How many of the tasks already shown to them are done. The server decides which are shown. */
export function joinerCount(tasks: readonly Row[]): { done: number; total: number } {
  const shown = tasks.filter((task) => task["shown"] === true || num(task["shown"]) === 1);
  return { done: shown.filter((task) => task["done"] === true || num(task["done"]) === 1).length, total: shown.length };
}
