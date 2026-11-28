/**
 * Reports (comp D35), as pure answers: the periods the accountant's report
 * offers, who has not read each policy's newest version, and the engine's
 * annual leave taken by team, never for a group under five (Q-ruled, comp 1396).
 */
import type { TeamReport } from "../../../hr/door.ts";
import { num, same, text, type Row } from "../../../wire.ts";

/** The fewest people a team's figure is ever shown for. */
export const MIN_GROUP = 5;

export interface Period {
  key: string;
  from: string;
  to: string;
  /** A month ("2026-11") or a whole year ("2026"). */
  kind: "month" | "year";
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Last month, this month, and the whole year so far (comp 1390), newest month last. */
export function periodsFor(today: string): Period[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const monthOf = (y: number, m: number): Period => ({ key: `${String(y)}-${pad(m)}`, from: `${String(y)}-${pad(m)}-01`, to: `${String(y)}-${pad(m)}-${pad(lastDay(y, m))}`, kind: "month" });
  return [monthOf(prev.y, prev.m), monthOf(year, month), { key: String(year), from: `${String(year)}-01-01`, to: `${String(year)}-12-31`, kind: "year" }];
}

export interface Unread {
  id: string;
  title: string;
  version: number;
  unread: number;
  audience: number;
}

/** Each policy's newest published version, and how many of its audience have not read it (a receipt row each, AP-20). */
export function unreadOf(handbook: readonly Row[], versions: readonly Row[], receipts: readonly Row[]): Unread[] {
  return handbook
    .map((h) => {
      const latest = versions.filter((v) => same(v["handbook_id"], h.id) && v["state"] === "published").sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0))[0];
      if (latest === undefined) return null;
      const mine = receipts.filter((r) => same(r["version_id"], latest.id));
      return { id: String(h.id), title: text(h["title"]) ?? "", version: num(latest["version"]) ?? 1, unread: mine.filter((r) => r["state"] !== "read").length, audience: mine.length };
    })
    .filter((x): x is Unread => x !== null);
}

/** One team's line on Reports: its figure, or withheld (S53, D35). */
export interface TeamAbsence {
  key: string;
  team: string;
  people: number;
  /** Days of annual leave taken in the period; null when the engine withheld the team. */
  days: number | null;
  /** Why it is withheld: the team is under five, or it would let a group under five be worked out. */
  withheld: "under5" | "another" | null;
}

/** The teams' own order: numeric keys as numbers, the people in no team (`''`) last. */
function byKey(a: string, b: string): number {
  if (a === "" || b === "") return a === b ? 0 : a === "" ? 1 : -1;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The engine's answer as Reports' rows, in the engine's fixed order by team
 * (never by figure: nobody is ranked, comp 1399). A withheld team shows with
 * its people and no figure; the people in no team come last.
 */
export function teamRows(report: TeamReport): TeamAbsence[] {
  const rows: TeamAbsence[] = [
    ...report.teams.map((t) => ({ key: t.key, team: t.label, people: t.people, days: t.days, withheld: null })),
    ...report.withheld.map((t) => ({ key: t.key, team: t.label, people: t.people, days: null, withheld: t.people < MIN_GROUP ? ("under5" as const) : ("another" as const) })),
  ];
  return rows.sort((a, b) => byKey(a.key, b.key));
}

/** The period the card asks for: this year to today, in the company's zone. */
export const yearSoFar = (today: string): { from: string; to: string } => ({ from: `${today.slice(0, 4)}-01-01`, to: today });
