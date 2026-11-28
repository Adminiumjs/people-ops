/**
 * Get started (comp D36, D37, D39; P2b-F8, F9), as pure answers. Every step is
 * judged from what the server holds: the setup read's gaps, places, years and
 * rules (A10), the settings row, the people and their accounts, and the
 * opening run. Nothing passes because HR tapped it: "Start from the
 * allowance" saves the go-live day on settings (`settings.go_live`), and the
 * step reads it back from there.
 */
import type { SetupFacts, SetupGap } from "../../../hr/door.ts";
import type { HrPerson } from "../people/model.ts";
import { KNOWN_SETS, setsForCountry } from "../places/model.ts";

export const STEPS = ["you", "places", "hol", "week", "rules", "people", "bal", "check", "invite"] as const;
export type StepKey = (typeof STEPS)[number];

/** Which steps each waits for (comp 1404-1412). */
export const NEEDS: Record<StepKey, readonly StepKey[]> = {
  you: [],
  places: ["you"],
  hol: ["places"],
  week: ["you"],
  rules: ["places"],
  people: ["you"],
  bal: ["rules", "people"],
  check: ["hol", "week", "bal"],
  invite: ["check"],
};

export type StepState = "done" | "next" | "waiting" | "open";

/** What Get started reads, worked out once. */
export interface StartFacts {
  setup: SetupFacts;
  company: string | null;
  /** Each place's public holidays on its calendar, by `<place>:<year>`. */
  holidays: Record<string, number>;
  /** The go-live day on settings (`settings.go_live`): the day the company starts keeping its leave here. */
  goLive: string | null;
  /** The opening run HR applied, if any: its go-live day and how many people it brought over. */
  opening: { goLive: string | null; applied: number } | null;
  /** Real people (not the sample's) at work or joining, with where their account stands. */
  real: HrPerson[];
}

/** Someone with no manager is right only for the top of the company: one such person passes (comp 1453). */
export const TOP_OF_COMPANY = 1;

export const checkPasses = (gaps: SetupFacts["gaps"]): boolean => gaps.noPattern.count === 0 && gaps.noLocation.count === 0 && gaps.noSignIn.count === 0 && gaps.noManager.count <= TOP_OF_COMPANY;

/** People still to invite: real, on the books, with no account yet. */
export const toInvite = (real: readonly HrPerson[]): HrPerson[] => real.filter((p) => p.access?.state === "none" && p.status !== "left" && p.status !== "leaving");

/**
 * Whether each step is done, as the server's facts say. Balances is done once
 * an opening run brought someone over, or once a go-live day is saved: with
 * nothing brought over, everyone starts from their allowance on that day.
 */
export function doneOf(f: StartFacts): Record<StepKey, boolean> {
  const s = f.setup;
  const realPeople = s.people - s.sample;
  return {
    you: (f.company ?? "").trim() !== "",
    places: s.places.length > 0,
    hol: s.places.length > 0 && s.places.every((p) => p.years[0]?.confirmed === true),
    week: s.patterns > 0 && s.gaps.noPattern.count === 0,
    rules: s.policyGroups.length > 0 && s.policyGroups.every((g) => g.policies > 0 && !g.defaultUnconfirmed) && s.places.every((p) => p.policyGroup !== null),
    people: realPeople > 0,
    bal: (f.opening?.applied ?? 0) > 0 || f.goLive !== null,
    check: realPeople > 0 && checkPasses(s.gaps),
    invite: realPeople > 0 && toInvite(f.real).length === 0,
  };
}

/** Each step's chip: done; the first open one whose steps before it are done is "Next"; one waiting on an earlier step; or open. */
export function statesOf(done: Record<StepKey, boolean>): Record<StepKey, StepState> {
  const ready = (k: StepKey) => NEEDS[k].every((n) => done[n]);
  const next = STEPS.find((k) => !done[k] && ready(k)) ?? null;
  return Object.fromEntries(STEPS.map((k) => [k, done[k] ? "done" : k === next ? "next" : ready(k) ? "open" : "waiting"])) as Record<StepKey, StepState>;
}

/** The steps an open one still waits for. */
export const missingFor = (k: StepKey, done: Record<StepKey, boolean>): StepKey[] => NEEDS[k].filter((n) => !done[n]);

/** The step the side panel opens on: the one HR picked, or the next. Null once all are done. */
export function currentOf(picked: StepKey | null, states: Record<StepKey, StepState>): StepKey | null {
  if (picked !== null && states[picked] !== "waiting") return picked;
  return STEPS.find((k) => states[k] === "next") ?? null;
}

export const doneCount = (done: Record<StepKey, boolean>): number => STEPS.filter((k) => done[k]).length;

/** The four checks of step 8 (D37), in the comp's order, with "no place" added (P2b-F9). */
export type GapKey = "noManager" | "noPattern" | "noLocation" | "noSignIn";
export const GAPS: readonly GapKey[] = ["noManager", "noPattern", "noLocation", "noSignIn"];

/** Whether a gap holds the check back: a single person with no manager is the top of the company. */
export const gapBlocks = (key: GapKey, gap: SetupGap): boolean => (key === "noManager" ? gap.count > TOP_OF_COMPANY : gap.count > 0);

// ── places (step 2) ─────────────────────────────────────────────────────────

/** Q11's starting points: England & Wales, Germany, the US; release 2's France, Denmark, Czechia; and any other country with a blank policy (P2b-F8). */
export type Country = "GB" | "DE" | "US" | "FR" | "DK" | "CZ" | "other";
export const COUNTRIES: readonly Country[] = ["GB", "DE", "US", "FR", "DK", "CZ", "other"];


const ZONE_OF: Record<Exclude<Country, "other">, string> = { GB: "Europe/London", DE: "Europe/Berlin", US: "America/New_York", FR: "Europe/Paris", DK: "Europe/Copenhagen", CZ: "Europe/Prague" };
export const zoneFor = (country: Country): string => (country === "other" ? "" : ZONE_OF[country]);

/**
 * The calendars a place of the form's country may name, when Holiday Calendars
 * has more than one for it (France: nationwide or Alsace-Moselle). England and
 * Wales is always its own set, so it offers none.
 */
export function calendarsFor(form: Pick<PlaceForm, "country" | "code">): ReturnType<typeof setsForCountry> {
  if (form.country === "" || form.country === "GB") return [];
  const sets = setsForCountry(form.country === "other" ? form.code.trim() : form.country, KNOWN_SETS);
  return sets.length > 1 ? sets : [];
}

export interface PlaceForm {
  name: string;
  country: Country | "";
  /** Another country's two letters, when `country` is "other". */
  code: string;
  /** Another country's calendar: Holiday Calendars' own key for an area of it, or "" for the national set. */
  region: string;
  zone: string;
  groupId: string;
}

export const EMPTY_PLACE: PlaceForm = { name: "", country: "", code: "", region: "", zone: "", groupId: "" };

export type PlaceProblem = "name" | "taken" | "country" | "code" | "region" | "zone";

export function placeProblems(form: PlaceForm, taken: readonly string[], zones: readonly string[]): PlaceProblem[] {
  const out: PlaceProblem[] = [];
  const name = form.name.trim();
  if (name === "") out.push("name");
  else if (taken.some((t) => t.trim().toLowerCase() === name.toLowerCase())) out.push("taken");
  if (form.country === "") out.push("country");
  if (form.country === "other" && !/^[A-Za-z]{2}$/.test(form.code.trim())) out.push("code");
  if (form.region !== "" && !calendarsFor(form).some((c) => c.region === form.region)) out.push("region");
  if (!zones.includes(form.zone)) out.push("zone");
  return out;
}

/**
 * The `locations` row a place form makes. Its country and region are exactly
 * one of Holiday Calendars' day sets (S43 d): England & Wales is `GB` with the
 * set's key `england-and-wales` (Scotland and Northern Ireland differ);
 * Germany and the US are their national sets (no region); another country is
 * its national set or one of its regional sets, by the set's own key.
 */
export function placeRow(form: PlaceForm): Record<string, unknown> {
  const country = form.country === "other" ? form.code.trim().toUpperCase() : form.country;
  const region = form.country === "GB" ? "england-and-wales" : form.region !== "" && calendarsFor(form).some((c) => c.region === form.region) ? form.region : null;
  return { name: form.name.trim(), country, region, time_zone: form.zone, ...(form.groupId === "" ? {} : { policy_group_id: form.groupId }) };
}

// ── the go-live day (step 7) ────────────────────────────────────────────────

/** Balances done with nothing brought over: everyone starts from their allowance on the go-live day. */
export const fromAllowance = (f: StartFacts): boolean => f.goLive !== null && (f.opening?.applied ?? 0) === 0;

/** The day the go-live field opens on: the one saved, else the opening run's, else today. */
export const goLiveShown = (f: StartFacts, today: string): string => f.goLive ?? f.opening?.goLive ?? today;

/** Today or later: the opening run refuses a day already gone where a person is. */
export const goLiveOk = (day: string, today: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today;

// ── invites (D39) ───────────────────────────────────────────────────────────

export type BatchBy = "dept" | "loc" | "all";

export interface Batch {
  key: string;
  name: string | null;
  /** People invited by e-mail in this batch. */
  mail: HrPerson[];
}

/** The people to mail, by team, by place, or all at once. A person with no team or place has a batch of their own (named null). */
export function batchesOf(people: readonly HrPerson[], by: BatchBy): Batch[] {
  const mail = people.filter((p) => p.email !== null);
  if (by === "all") return mail.length === 0 ? [] : [{ key: "all", name: null, mail }];
  const groups = new Map<string, Batch>();
  for (const p of mail) {
    const id = by === "dept" ? p.departmentId : p.locationId;
    const key = id ?? "-";
    const batch = groups.get(key) ?? { key, name: id === null ? null : by === "dept" ? p.department : p.location, mail: [] };
    batch.mail.push(p);
    groups.set(key, batch);
  }
  return [...groups.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name)));
}

/** People with no company mailbox: they get a printed slip, each with a sign-in name. */
export const slipPeople = (people: readonly HrPerson[]): HrPerson[] => people.filter((p) => p.email === null);
