/** Get started's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, InviteResult, Made, SetupFacts } from "../../../hr/door.ts";
import { dayOf, num, same, text, type Row } from "../../../wire.ts";
import { slipOf, suggestSignInName, type HrPerson, type SlipCard } from "../people/model.ts";
import { hrOf, readPeople } from "../people/reads.ts";
import { placeRow, type PlaceForm, type StartFacts } from "./model.ts";

/** The setup read, or the server's refusal (404 to anyone but HR). */
export const readSetupFacts = (door: DeskDoor): Promise<HrResult<SetupFacts>> => hrOf(door).setup();

/** The newest opening run with a line still applied: its go-live day and how many people it brought over. */
export async function readOpening(door: DeskDoor): Promise<StartFacts["opening"]> {
  const runs = (await door.rows("period_runs", { where: { column: "kind", op: "eq", value: "opening" } })).sort((a, b) => (num(b.id) ?? 0) - (num(a.id) ?? 0));
  if (runs.length === 0) return null;
  const lines = await door.rows("period_run_lines", { where: { column: "run_id", op: "in", value: runs.map((r) => r.id) } });
  const live = lines.filter((l) => l["applied_at"] !== null && l["applied_at"] !== undefined && (l["undone_at"] === null || l["undone_at"] === undefined));
  if (live.length === 0) return null;
  const goLive = text(figuresOf(live[0]!)["goLive"]);
  return { goLive, applied: live.length };
}

/** A run line's figures. SQLite hands a JSON column back as its text; the other engines parse it. */
export function figuresOf(line: Row): Record<string, unknown> {
  let value = line["figures"];
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return {};
    }
  }
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export interface StartRead {
  facts: StartFacts;
  settings: Row | null;
  people: HrPerson[];
  groups: Row[];
}

/** Everything Get started judges its steps by. The setup read failing fails the whole page: its gaps are the check. */
export async function readStart(door: DeskDoor): Promise<HrResult<StartRead>> {
  const setup = await readSetupFacts(door);
  if (!setup.ok) return setup;
  const [settings, days, opening, read, groups] = await Promise.all([door.rows("settings", { limit: 1 }), door.rows("days", { where: { column: "kind", op: "eq", value: "holiday" } }), readOpening(door), readPeople(door), door.rows("policy_groups")]);
  const holidays: Record<string, number> = {};
  for (const d of days) {
    const key = `${String(d["location_id"])}:${(dayOf(d["day"]) ?? "").slice(0, 4)}`;
    holidays[key] = (holidays[key] ?? 0) + 1;
  }
  const row = settings[0] ?? null;
  const real = read.people.filter((p) => p.access?.state !== "sample");
  return { ok: true, value: { facts: { setup: setup.value, company: text(row?.["company_name"]), goLive: dayOf(row?.["go_live"]), holidays, opening, real }, settings: row, people: read.people, groups } };
}

/**
 * Step 7: the go-live day, on the one settings row (Found 27), so it lasts
 * across sessions and Import's step 2 opens on it. Nothing sent when it is
 * the day already saved.
 */
export async function saveGoLive(door: DeskDoor, row: Row, day: string): Promise<HrResult<Row> | null> {
  if (dayOf(row["go_live"]) === day) return null;
  return hrOf(door).save("settings", row.id, { go_live: day }, { go_live: row["go_live"] ?? null });
}

/** The go-live day saved on settings, for Import's step 2 (null when none is). */
export async function readGoLive(door: DeskDoor): Promise<{ row: Row | null; day: string | null }> {
  const row = (await door.rows("settings", { limit: 1 }))[0] ?? null;
  return { row, day: dayOf(row?.["go_live"]) };
}

/** Step 1: the company's name, on the one settings row. Nothing sent when nothing changed. */
export async function saveCompany(door: DeskDoor, row: Row, name: string): Promise<HrResult<Row> | null> {
  const value = name.trim();
  if (value === (text(row["company_name"]) ?? "")) return null;
  return hrOf(door).save("settings", row.id, { company_name: value }, { company_name: row["company_name"] ?? null });
}

/** Step 2: a new place. */
export const addPlace = (door: DeskDoor, form: PlaceForm): Promise<HrResult<Row>> => hrOf(door).create("locations", placeRow(form));

/** Step 3: a place's calendar for a year, confirmed by whoever taps it. A year already on file is confirmed in place. */
export async function confirmYear(door: DeskDoor, locationId: string, year: number): Promise<HrResult<Row>> {
  const hr = hrOf(door);
  const by = door.who().id;
  const at = new Date(door.now()).toISOString();
  const held = (await door.rows("calendar_years", { where: { column: "location_id", op: "eq", value: locationId } })).find((r) => num(r["year"]) === year);
  if (held !== undefined) return hr.save("calendar_years", held.id, { confirmed_by: by, confirmed_at: at });
  return hr.create("calendar_years", { location_id: locationId, year, confirmed_by: by, confirmed_at: at });
}

// ── D39: invites ────────────────────────────────────────────────────────────

export interface Sent {
  invited: number;
  refused: InviteResult[];
}

/** One batch by e-mail: each line judged on its own, a refused one never stops the rest. */
export async function inviteByMail(door: DeskDoor, people: readonly HrPerson[]): Promise<Sent> {
  if (people.length === 0) return { invited: 0, refused: [] };
  const out = await hrOf(door).invite(people.map((p) => ({ row: p.id, deliver: "mail" as const })));
  const refused = out.filter((r) => r.outcome === "refused");
  return { invited: out.length - refused.length, refused };
}

/**
 * Everyone with no mailbox, a slip each. Each gets the sign-in name made from
 * their name; one already taken is tried once more with the server's own
 * suggestion. The slips are handed back to print, never kept anywhere else.
 */
export async function inviteBySlip(door: DeskDoor, people: readonly HrPerson[]): Promise<{ slips: SlipCard[]; refused: InviteResult[] }> {
  const hr = hrOf(door);
  const nameOf = (p: HrPerson) => suggestSignInName(p.first, p.name.split(/\s+/).slice(1).join(" ")) || `person.${p.id}`;
  const slips: SlipCard[] = [];
  const refused: InviteResult[] = [];
  const first = people.length === 0 ? [] : await hr.invite(people.map((p) => ({ row: p.id, signInName: nameOf(p), deliver: "slip" as const })));
  for (const [i, result] of first.entries()) {
    const person = people[i]!;
    let line = result;
    let name = nameOf(person);
    if (line.outcome === "refused" && line.reason === "SIGN_IN_NAME_TAKEN" && line.suggestion !== undefined) {
      name = line.suggestion;
      line = (await hr.invite([{ row: person.id, signInName: name, deliver: "slip" }]))[0] ?? line;
    }
    const card = line.outcome === "refused" ? null : slipOf({ id: person.id, name: person.name }, name, line);
    if (card === null) refused.push(line);
    else slips.push(card);
  }
  return { slips, refused };
}

/** Whose name a refused line is, for the screen. */
export const nameOfRow = (people: readonly HrPerson[], row: string): string => people.find((p) => same(p.id, row))?.name ?? row;

export type { Made };
