/**
 * Calendar, People and a person, as plain functions over what Adminium
 * answered. A colleague is a name, "Away" and the days the `away` door sent:
 * nothing here reads a type, a reason or a return date of anyone but the
 * person themselves (D5, R1). Filters only narrow what the server sent.
 */
import { AWAY_DAYS_AHEAD, AWAY_DAYS_BACK, type AwayAnswer, type AwayLine } from "../../../leave-core/away.ts";
import { addDays, type Day } from "../../time.ts";
import { dayOf, same, text, type Id, type Row } from "../../wire.ts";

// ── the month ───────────────────────────────────────────────────────────────

export const firstOfMonth = (month: string): Day => `${month}-01`;
export function lastOfMonth(month: string): Day {
  const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** The part of a month a colleague's days can be asked for: a week back to 60 days ahead (D2, P1b-D2). */
export function colleagueWindow(month: string, today: Day): { from: Day; to: Day } | null {
  const from = [firstOfMonth(month), addDays(today, -AWAY_DAYS_BACK)].sort().at(-1)!;
  const to = [lastOfMonth(month), addDays(today, AWAY_DAYS_AHEAD)].sort()[0]!;
  return from > to ? null : { from, to };
}

/** The months the arrows reach: from the colleague window's first, a year on for the person's own days (P1b-F23). */
export function monthRange(today: Day): { first: string; last: string } {
  return { first: addDays(today, -AWAY_DAYS_BACK).slice(0, 7), last: addDays(today, 365).slice(0, 7) };
}

/** Who is away on each day, from the server's answer. */
export function awayByDay(answer: AwayAnswer | null): Map<Day, AwayLine[]> {
  const out = new Map<Day, AwayLine[]>();
  if (answer === null || answer.refused === true) return out;
  for (const line of answer.rows) for (const one of line.days) out.set(one.day, [...(out.get(one.day) ?? []), line]);
  return out;
}

export type OwnDay = "booked" | "waiting" | "sick" | "other";

/**
 * The person's own days, by their real type and state (P1b-F22): their own
 * `leave_days`, holding a slot, with the request and type they belong to.
 */
export function ownDays(days: readonly Row[], requests: readonly Row[], types: readonly Row[]): Map<Day, OwnDay> {
  const out = new Map<Day, OwnDay>();
  for (const row of days) {
    const live = row["live"] === true || row["live"] === 1 || row["live"] === "1";
    if (!live && row["state"] !== "pending") continue;
    const day = dayOf(row["day"]);
    if (day === null) continue;
    const request = requests.find((r) => same(r.id, row["request_id"]));
    if (request === undefined) continue;
    const code = text(types.find((t) => same(t.id, row["leave_type_id"] ?? request["leave_type_id"]))?.["code"]);
    const kind: OwnDay = request["status"] === "pending" ? "waiting" : code === "sick" ? "sick" : code === "annual" || code === "toil" ? "booked" : "other";
    out.set(day, kind);
  }
  return out;
}

// ── the directory ───────────────────────────────────────────────────────────

export interface Directory {
  people: Row[];
  positions: Row[];
  departments: Row[];
  locations: Row[];
}

export const positionOf = (person: Row, dir: Directory): Row | null => dir.positions.find((p) => same(p.id, person["position_id"])) ?? null;
export const teamIdOf = (person: Row, dir: Directory): string | null => {
  const team = positionOf(person, dir)?.["department_id"];
  return team === null || team === undefined ? null : String(team);
};
export const teamNameOf = (person: Row, dir: Directory): string | null => text(dir.departments.find((d) => String(d.id) === teamIdOf(person, dir))?.["name"]);
export const placeOf = (person: Row, dir: Directory): string | null => text(dir.locations.find((l) => same(l.id, person["location_id"]))?.["name"]);
export const jobOf = (person: Row, dir: Directory): string | null => text(positionOf(person, dir)?.["name"]);
export const nameOf = (person: Row): string => text(person["name"]) ?? "";

/** The people a viewer is shown: listed ones, by search and team. The server already left out who they may not read. */
export function filterPeople(dir: Directory, query: string, team: string): Row[] {
  const q = query.trim().toLowerCase();
  return dir.people
    .filter((p) => p["listed"] === true || p["listed"] === 1)
    .filter((p) => team === "all" || teamIdOf(p, dir) === team)
    .filter((p) => q === "" || nameOf(p).toLowerCase().includes(q) || (jobOf(p, dir) ?? "").toLowerCase().includes(q))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

/** A person's managers, nearest first, as far as the directory reaches. */
export function chainOf(person: Row, dir: Directory): Row[] {
  const out: Row[] = [];
  let at = person["manager_id"];
  for (let guard = 0; at !== null && at !== undefined && guard < 20; guard += 1) {
    const next = dir.people.find((p) => same(p.id, at));
    if (next === undefined || out.includes(next)) break;
    out.push(next);
    at = next["manager_id"];
  }
  return out;
}

export interface OrgRow {
  person: Row;
  depth: number;
  kids: number;
  open: boolean;
}

/** The org tree from the top, opened along the viewer's own chain (comp 1670-1683). No one is left as an orphan. */
export function orgRows(dir: Directory, open: ReadonlySet<string>): OrgRow[] {
  const listed = dir.people.filter((p) => p["listed"] === true || p["listed"] === 1);
  const ids = new Set(listed.map((p) => String(p.id)));
  const kidsOf = (id: Id) => listed.filter((p) => same(p["manager_id"], id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const roots = listed.filter((p) => p["manager_id"] === null || p["manager_id"] === undefined || !ids.has(String(p["manager_id"]))).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const out: OrgRow[] = [];
  const walk = (person: Row, depth: number) => {
    const kids = kidsOf(person.id);
    const isOpen = open.has(String(person.id));
    out.push({ person, depth, kids: kids.length, open: isOpen });
    if (isOpen && depth < 20) for (const kid of kids) walk(kid, depth + 1);
  };
  for (const root of roots) walk(root, 0);
  return out;
}

/** Who is away today, by person id. */
export const awayToday = (answer: AwayAnswer | null): Set<string> => new Set(answer === null || answer.refused === true ? [] : answer.rows.map((r) => r.person));
