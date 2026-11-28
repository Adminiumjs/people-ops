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
import type { PresetKey } from "../rules/model.ts";
import { GERMAN_STATES, type PlaceForm } from "./model.ts";

/** The countries with a starting set of rules (Q11). Another country goes through the nine steps. */
export const TEAM_COUNTRIES = ["GB", "DE", "US"] as const;
export type TeamCountry = (typeof TEAM_COUNTRIES)[number];

export const PRESET_OF: Record<TeamCountry, PresetKey> = { GB: "england-wales", DE: "germany", US: "us" };

/** The core's full-time allowance, public holidays on top, for the two presets that fix it. The US asks HR (S15g). */
export const FIXED_DAYS: Record<"GB" | "DE", { total: number; statutory: number | null }> = { GB: { total: 25, statutory: null }, DE: { total: 28, statutory: 20 } };

export interface TeamForm {
  company: string;
  country: TeamCountry | "";
  /** Germany's state (public holidays differ by state). */
  region: string;
  place: string;
  /** A US place's zone: the country spans six. */
  zone: string;
  /** The US allowance, full time. */
  days: string;
  reportsToMe: boolean;
}

export const EMPTY_TEAM: TeamForm = { company: "", country: "", region: "", place: "", zone: "", days: "", reportsToMe: true };

export type TeamProblem = "company" | "country" | "region" | "place" | "zone" | "days";

const ZONE: Record<"GB" | "DE", string> = { GB: "Europe/London", DE: "Europe/Berlin" };

/** A whole number of days, 1 or more: the same check as Leave rules' US figure (D42's floor; the US sets none). */
export const usDays = (value: string): number | null => (/^\d{1,3}$/.test(value.trim()) && Number(value.trim()) >= 1 ? Number(value.trim()) : null);

export function teamProblems(form: TeamForm, zones: readonly string[]): TeamProblem[] {
  const out: TeamProblem[] = [];
  if (form.company.trim() === "") out.push("company");
  if (form.country === "") out.push("country");
  if (form.country === "DE" && !(GERMAN_STATES as readonly string[]).includes(form.region)) out.push("region");
  if (form.place.trim() === "") out.push("place");
  if (form.country === "US" && !zones.includes(form.zone)) out.push("zone");
  if (form.country === "US" && usDays(form.days) === null) out.push("days");
  return out;
}

/** The place the form makes, as Get started's place form would. */
export function placeFormOf(form: TeamForm, groupId: string): PlaceForm {
  const country = form.country === "" ? "GB" : form.country;
  return { name: form.place, country, code: "", region: country === "DE" ? form.region : "", zone: country === "US" ? form.zone : ZONE[country], groupId };
}

/** What the tap found already there, and so leaves alone. */
export interface TeamHeld {
  company: string | null;
  /** A rule group of the country's preset, by id. */
  groupId: string | null;
  /** A place of the same name, by id. */
  placeId: string | null;
  patterns: number;
  positions: number;
}

export type TeamStep = "company" | "rules" | "usDays" | "place" | "holidays" | "week" | "team" | "managers";

/** The writes the tap makes, in order. */
export function teamPlan(form: TeamForm, held: TeamHeld): TeamStep[] {
  const out: TeamStep[] = [];
  if ((held.company ?? "").trim() !== form.company.trim()) out.push("company");
  if (held.groupId === null) out.push("rules");
  if (form.country === "US") out.push("usDays");
  if (held.placeId === null) out.push("place");
  out.push("holidays");
  if (held.patterns === 0) out.push("week");
  if (held.positions === 0) out.push("team");
  if (form.reportsToMe) out.push("managers");
  return out;
}
