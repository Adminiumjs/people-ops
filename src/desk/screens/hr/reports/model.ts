/**
 * Reports (comp D35), as pure answers: the periods the accountant's report
 * offers, who has not read each policy's newest version, and annual leave taken
 * by team, never for a group under five (Q-ruled, comp 1396).
 */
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

export interface TeamAbsence {
  team: string;
  people: number;
  /** Days of annual leave taken in the year, in thousandths; null when the team is under five. */
  taken: number | null;
}

/**
 * Annual leave taken by team in a year: days that happened (up to today),
 * approved or recorded, of the annual type. A team is a department, by each
 * person's position. Sickness is never counted here.
 */
export function absenceByTeam(input: { people: readonly Row[]; positions: readonly Row[]; departments: readonly Row[]; days: readonly Row[]; annualTypeId: unknown; year: number; today: string }): TeamAbsence[] {
  const deptOf = new Map(input.positions.map((p) => [String(p.id), String(p["department_id"] ?? "")]));
  const teamOf = new Map(input.people.map((p) => [String(p.id), deptOf.get(String(p["position_id"] ?? "")) ?? ""]));
  return input.departments
    .map((d) => {
      const members = new Set(input.people.filter((p) => teamOf.get(String(p.id)) === String(d.id)).map((p) => String(p.id)));
      const taken = input.days
        .filter((x) => members.has(String(x["employee_id"])) && same(x["leave_type_id"], input.annualTypeId) && (x["kind"] ?? "leave") === "leave" && x["live"] !== null && x["live"] !== false && x["live"] !== 0 && ["approved", "recorded", "reported"].includes(String(x["state"])))
        .filter((x) => String(x["day"] ?? "").startsWith(String(input.year)) && String(x["day"]) <= input.today)
        .reduce((s, x) => s + (num(x["units"]) ?? 0), 0);
      return { team: text(d["name"]) ?? "", people: members.size, taken: members.size < MIN_GROUP ? null : taken };
    })
    .filter((t) => t.people > 0)
    .sort((a, b) => a.team.localeCompare(b.team));
}
