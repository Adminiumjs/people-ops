/**
 * The sick sheet's facts, as plain functions over what Adminium answered. The
 * engine keeps a report open (`reported`) until it is ended, running to today
 * and extended a day at a time; ending it closes it (`closed`). Nothing here
 * decides who is told, nor whether a day comes back: those are the server's.
 */
import type { Day } from "../../time.ts";
import { dayOf, text, type Row } from "../../wire.ts";

/** Who was told, as the server's event says it (`whoIsTold`'s reasons). Absent: no claim is made (P1a-F21, P1b-F9). */
export type Told = "manager" | "hr" | "other" | null;

const dataOf = (event: Row): unknown => {
  const raw = event["data"];
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

/**
 * Who an event of this kind told (S22 a and b: `told: ToldReason[]` on
 * `sick-reported` and `sick-ended`). The manager first, then HR, then anyone
 * else the server named; with no `told`, null.
 */
export function toldBy(events: readonly Row[], kind: string): Told {
  const event = [...events].reverse().find((e) => e["kind"] === kind);
  if (event === undefined) return null;
  const told = (dataOf(event) as { told?: unknown } | null)?.told;
  if (!Array.isArray(told) || told.length === 0) return null;
  if (told.includes("manager")) return "manager";
  if (told.includes("hr")) return "hr";
  return "other";
}

/** The person's open report: a `reported` request that has begun. The newest, if somehow two are. */
export function openReport(requests: readonly Row[], today: Day): Row | null {
  const open = requests.filter((r) => r["status"] === "reported" && (dayOf(r["first_day"]) ?? "9999") <= today);
  return [...open].sort((a, b) => (dayOf(b["first_day"]) ?? "").localeCompare(dayOf(a["first_day"]) ?? ""))[0] ?? null;
}

/**
 * What the sheet asks. No open report: report today (E26). A report that
 * covers today: today's report, as sent (F16). One that stops before today:
 * "Still off?" (E28), from the morning after.
 */
export type SheetMode = { kind: "report" } | { kind: "today"; report: Row } | { kind: "still"; report: Row };

export function sheetMode(report: Row | null, today: Day): SheetMode {
  if (report === null) return { kind: "report" };
  return (dayOf(report["last_day"]) ?? "") >= today ? { kind: "today", report } : { kind: "still", report };
}

/** Today's own days that a sick report displaced: booked time off it landed on (E29). */
export function displacedOn(days: readonly Row[], day: Day): Row[] {
  return days.filter((d) => dayOf(d["day"]) === day && d["state"] === "displaced" && text(d["returned_at"]) === null);
}

/** A German policy names the doctor's certificate (comp 956; plan 305). The policy group's preset says so, never the country. */
export const isGermanPolicy = (group: Row | null): boolean => group?.["preset"] === "germany";

/** Why `sick/extend` refused: a field code, when it is one. */
export const extendCode = (details: Readonly<Record<string, unknown>>): string | null => {
  const fields = details["fields"] as Record<string, { code?: unknown }> | undefined;
  const code = fields?.["day"]?.code;
  return typeof code === "string" ? code : null;
};
