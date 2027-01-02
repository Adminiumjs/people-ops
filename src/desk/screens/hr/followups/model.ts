/**
 * What the morning job did (leave.md §3.5, B14-B16), as HR follows it up: the
 * requests that waited too long and went up (`waited`), the sick reports past
 * their last day whose person was asked "still off?" (`still-off`), the covers
 * starting or running (`covering`), and the leavers told what they are owed on
 * their last day (`days-owed`). Pure: every row here is one the door read.
 *
 * No leave type and no reason reaches these lines beyond what HR already
 * reads; a sick report is "a sick report", never why.
 */
import { addDays } from "../../../time.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

/** The notice kinds the daily job writes. */
export const DAILY_KINDS = ["waited", "still-off", "covering", "days-owed"] as const;
export type DailyKind = (typeof DAILY_KINDS)[number];

/** How far ahead a cover is shown before it starts. */
export const COVER_AHEAD_DAYS = 7;

export interface People {
  /** Each person's name by their `employees` row. */
  byRow: Map<string, string>;
  /** Each person's row by their account. */
  rowOfUser: Map<string, string>;
}

export function peopleOf(employees: readonly Row[]): People {
  const byRow = new Map<string, string>();
  const rowOfUser = new Map<string, string>();
  for (const e of employees) {
    byRow.set(String(e.id), text(e["name"]) ?? "");
    const user = text(e["user_id"]);
    if (user !== null) rowOfUser.set(user, String(e.id));
  }
  return { byRow, rowOfUser };
}

const nameOfUser = (p: People, user: unknown): string | null => {
  const row = p.rowOfUser.get(String(user ?? ""));
  return row === undefined ? null : (p.byRow.get(row) ?? null);
};

const at = (row: Row): string => String(row["at"] ?? "");

/** A request that waited past its wait and went up to whoever is next (M03). Only those still waiting. */
export interface Waited {
  requestId: string;
  person: string;
  first: string;
  last: string;
  askedAt: string | null;
  /** When the job first told someone it had waited. */
  wentUpAt: string;
  /** Who was told it waited, by name; an account nobody's row names is left out. */
  told: string[];
}

export function waitedOf(notices: readonly Row[], requests: readonly Row[], p: People): Waited[] {
  const out = new Map<string, Waited>();
  for (const n of notices.filter((x) => x["kind"] === "waited").sort((a, b) => at(a).localeCompare(at(b)))) {
    const req = requests.find((r) => same(r.id, n["request_id"]));
    if (req === undefined || req["status"] !== "pending") continue;
    const key = String(req.id);
    const line = out.get(key) ?? {
      requestId: key,
      person: p.byRow.get(String(req["employee_id"])) ?? "",
      first: dayOf(req["first_day"]) ?? "",
      last: dayOf(req["last_day"]) ?? "",
      askedAt: text(req["asked_at"]),
      wentUpAt: at(n),
      told: [],
    };
    const who = nameOfUser(p, n["person_user_id"]);
    if (who !== null && !line.told.includes(who)) line.told.push(who);
    out.set(key, line);
  }
  return [...out.values()].sort((a, b) => a.wentUpAt.localeCompare(b.wentUpAt));
}

export type StillOffState = "unanswered" | "extended" | "back";

/** A sick report past its last day, its person asked "still off?" (M11). */
export interface StillOff {
  requestId: string;
  person: string;
  first: string;
  /** The last day the person was asked about. */
  askedAbout: string;
  askedAt: string;
  /** The report as it stands now: no answer yet (still on that last day), moved on, or over. */
  state: StillOffState;
  lastNow: string;
}

/** `still-off:<request>@<last day>:…`: the day a notice asked about is in its key. */
export const askedDayOf = (postKey: unknown): string | null => /@(\d{4}-\d{2}-\d{2})/.exec(String(postKey ?? ""))?.[1] ?? null;

export function stillOffOf(notices: readonly Row[], requests: readonly Row[], p: People): StillOff[] {
  const newest = new Map<string, Row>();
  for (const n of notices.filter((x) => x["kind"] === "still-off")) {
    const key = String(n["request_id"]);
    const held = newest.get(key);
    if (held === undefined || at(n) > at(held)) newest.set(key, n);
  }
  const out: StillOff[] = [];
  for (const [key, n] of newest) {
    const req = requests.find((r) => same(r.id, key));
    if (req === undefined) continue;
    const askedAbout = askedDayOf(n["post_key"]) ?? "";
    const lastNow = dayOf(req["last_day"]) ?? "";
    const state: StillOffState = req["status"] !== "reported" ? "back" : lastNow === askedAbout ? "unanswered" : "extended";
    out.push({ requestId: key, person: p.byRow.get(String(req["employee_id"])) ?? "", first: dayOf(req["first_day"]) ?? "", askedAbout, askedAt: at(n), state, lastNow });
  }
  const order: Record<StillOffState, number> = { unanswered: 0, extended: 1, back: 2 };
  return out.sort((a, b) => order[a.state] - order[b.state] || b.askedAt.localeCompare(a.askedAt));
}

export type CoverWhen = "today" | "running" | "soon";

/** Someone deciding for a person who is away (M12): running, starting today, or within the week. */
export interface Covering {
  id: string;
  cover: string;
  forName: string;
  from: string;
  to: string;
  when: CoverWhen;
  /** When the job told the cover; null before it starts. */
  toldAt: string | null;
}

/** `covering:cover-<id>:…`: the cover row a notice is about. */
export const coverIdOf = (postKey: unknown): string | null => /^covering:cover-([^:]+):/.exec(String(postKey ?? ""))?.[1] ?? null;

export function coveringOf(covers: readonly Row[], notices: readonly Row[], p: People, today: string): Covering[] {
  const ahead = addDays(today, COVER_AHEAD_DAYS);
  const told = new Map<string, string>();
  for (const n of notices.filter((x) => x["kind"] === "covering")) {
    const id = coverIdOf(n["post_key"]);
    const held = id === null ? undefined : told.get(id);
    if (id !== null && (held === undefined || at(n) < held)) told.set(id, at(n));
  }
  return covers
    .map((c) => ({ c, from: dayOf(c["from_day"]) ?? "", to: dayOf(c["to_day"]) ?? "" }))
    .filter(({ from, to }) => from !== "" && to >= today && from <= ahead)
    .map(({ c, from, to }) => ({
      id: String(c.id),
      cover: nameOfUser(p, c["cover_user_id"]) ?? "",
      forName: nameOfUser(p, c["for_user_id"]) ?? "",
      from,
      to,
      when: (from === today ? "today" : from < today ? "running" : "soon") as CoverWhen,
      toldAt: told.get(String(c.id)) ?? null,
    }))
    .sort((a, b) => a.from.localeCompare(b.from) || a.cover.localeCompare(b.cover));
}

export type MailState = "sent" | "failed" | "going" | "none";

/** A leaver told what they are owed on their last day (M17), with the run line's figure. */
export interface Owed {
  noticeId: string;
  person: string;
  lastDay: string | null;
  /** Annual leave's difference at the last day, in thousandths of a day: above 0 is owed to them, below is taken ahead. */
  difference: number | null;
  toldAt: string;
  mail: MailState;
}

/** `days-owed:leaving-<line>:…`: the leaver run line a notice is about. */
export const lineIdOf = (postKey: unknown): string | null => /^days-owed:leaving-([^:]+):/.exec(String(postKey ?? ""))?.[1] ?? null;

const mailOf = (row: Row | undefined): MailState => (row === undefined ? "none" : row["status"] === "sent" ? "sent" : row["status"] === "failed" ? "failed" : row["status"] === "queued" ? "going" : "none");

export function owedOf(notices: readonly Row[], lines: readonly Row[], outbox: readonly Row[], p: People, figuresOf: (line: Row) => Record<string, unknown>): Owed[] {
  return notices
    .filter((n) => n["kind"] === "days-owed")
    .map((n) => {
      const line = lines.find((l) => same(l.id, lineIdOf(n["post_key"])));
      const f = line === undefined ? {} : figuresOf(line);
      const statement = Array.isArray(f["statement"]) ? (f["statement"] as Record<string, unknown>[]) : [];
      const annual = statement.find((s) => s["code"] === "annual") ?? statement[0];
      return {
        noticeId: String(n.id),
        person: p.byRow.get(String(n["employee_id"])) ?? "",
        lastDay: text(f["lastDay"]),
        difference: annual === undefined ? null : num(annual["difference"]),
        toldAt: at(n),
        mail: mailOf(outbox.find((o) => same(o["notice_id"], n.id) || same(o.id, n["outbox_id"]))),
      };
    })
    .sort((a, b) => b.toldAt.localeCompare(a.toldAt));
}

/** A sick report that fell on booked days nobody gave back yet (LV1): HR opens it to do so. */
export interface LostLeave {
  requestId: string;
  person: string;
  days: string[];
}

/** The states the server takes days back in. */
const RETURNABLE: readonly unknown[] = ["reported", "closed", "recorded"];

/** `reports` are the sick reports of the people `days` belong to; the reader's own is left out, as they can't give back their own. */
export function lostLeaveOf(days: readonly Row[], reports: readonly Row[], p: People, me: string | null): LostLeave[] {
  const open = days.filter((d) => d["state"] === "displaced" && text(d["returned_at"]) === null);
  return reports
    .filter((r) => RETURNABLE.includes(r["status"]) && (me === null || !same(r["employee_id"], p.rowOfUser.get(me))))
    .map((r) => {
      const [first, last] = [dayOf(r["first_day"]) ?? "", dayOf(r["last_day"]) ?? ""];
      const hit = open.filter((d) => same(d["employee_id"], r["employee_id"]) && (dayOf(d["day"]) ?? "") >= first && (dayOf(d["day"]) ?? "") <= last);
      return { requestId: String(r.id), person: p.byRow.get(String(r["employee_id"])) ?? "", days: [...new Set(hit.map((d) => dayOf(d["day"]) ?? ""))].sort() };
    })
    .filter((one) => one.days.length > 0)
    .sort((a, b) => b.days[0]!.localeCompare(a.days[0]!));
}

export interface FollowUps {
  waited: Waited[];
  stillOff: StillOff[];
  lost: LostLeave[];
  covering: Covering[];
  owed: Owed[];
}

/** How many lines want HR's eye: the waits, the unanswered "still off?", covers starting today. */
export const needsLook = (f: FollowUps): number => f.waited.length + f.stillOff.filter((s) => s.state === "unanswered").length + f.covering.filter((c) => c.when === "today").length + f.owed.filter((o) => o.mail === "failed").length;

export type { Id };
