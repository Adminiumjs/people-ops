/**
 * D38, "Set up in one go" for a small team (comp 1455-1466; P2b-F8, F9), as
 * pure answers: what the form still needs, and the plan of writes it makes.
 *
 * One tap does Get started's first five steps the way a company of a few
 * people would: the company's name, one place, its public holidays (from
 * Holiday Calendars when it is attached), a Monday-to-Friday week, and the
 * country's starting rules. "Everyone reports to me" makes the person setting
 * up everyone's manager, so they decide every request; their own are recorded
 * (Q15). Each write is skipped when what it makes is already there, so the
 * tap can be made again after a refusal without doubling anything.
 */
import { daysFigure, type PresetKey } from "../rules/model.ts";
import type { PlaceForm } from "./model.ts";

/** The countries with a starting set of rules (Q11, and release 2's three). Another country goes through the nine steps. */
export const TEAM_COUNTRIES = ["GB", "DE", "US", "FR", "DK", "CZ"] as const;
export type TeamCountry = (typeof TEAM_COUNTRIES)[number];

export const PRESET_OF: Record<TeamCountry, PresetKey> = { GB: "england-wales", DE: "germany", US: "us", FR: "france", DK: "denmark", CZ: "czechia" };


export interface TeamForm {
  company: string;
  country: TeamCountry | "";
  place: string;
  /** A US place's zone: the country spans six. */
  zone: string;
  /** The days a year, full time, in every country (S44): England and Wales with the bank holidays, never below the law's least. */
  days: string;
  reportsToMe: boolean;
}

export const EMPTY_TEAM: TeamForm = { company: "", country: "", place: "", zone: "", days: "", reportsToMe: true };

export type TeamProblem = "company" | "country" | "place" | "zone" | "days";

const ZONE: Record<Exclude<TeamCountry, "US">, string> = { GB: "Europe/London", DE: "Europe/Berlin", FR: "Europe/Paris", DK: "Europe/Copenhagen", CZ: "Europe/Prague" };

/** The form's days a year: Leave rules' own check, a whole number at least the country's floor (S44; the US sets none, so 1). */
export const teamDays = (form: TeamForm): number | null => (form.country === "" ? null : daysFigure(PRESET_OF[form.country], form.days));

export function teamProblems(form: TeamForm, zones: readonly string[]): TeamProblem[] {
  const out: TeamProblem[] = [];
  if (form.company.trim() === "") out.push("company");
  if (form.country === "") out.push("country");
  if (form.place.trim() === "") out.push("place");
  if (form.country === "US" && !zones.includes(form.zone)) out.push("zone");
  if (form.country !== "" && teamDays(form) === null) out.push("days");
  return out;
}

/** The place the form makes, as Get started's place form would. */
export function placeFormOf(form: TeamForm, groupId: string): PlaceForm {
  const country = form.country === "" ? "GB" : form.country;
  return { name: form.place, country, code: "", region: "", zone: country === "US" ? form.zone : ZONE[country], groupId };
}

/** What the tap found already there, and so leaves alone. */
export interface TeamHeld {
  company: string | null;
  /** The go-live day on settings: a small team starts from the allowance on it (D38 leaves Balances out). */
  goLive: string | null;
  /** A rule group of the country's preset, by id. */
  groupId: string | null;
  /** A place of the same name, by id. */
  placeId: string | null;
  patterns: number;
  positions: number;
}

export type TeamStep = "company" | "goLive" | "rules" | "days" | "place" | "holidays" | "week" | "team" | "managers";

/** The writes the tap makes, in order. */
export function teamPlan(form: TeamForm, held: TeamHeld): TeamStep[] {
  const out: TeamStep[] = [];
  if ((held.company ?? "").trim() !== form.company.trim()) out.push("company");
  if (held.goLive === null) out.push("goLive");
  if (held.groupId === null) out.push("rules");
  out.push("days");
  if (held.placeId === null) out.push("place");
  out.push("holidays");
  if (held.patterns === 0) out.push("week");
  if (held.positions === 0) out.push("team");
  if (form.reportsToMe) out.push("managers");
  return out;
}
