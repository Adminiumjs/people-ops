/**
 * How the desk writes days, times and counts: in the reader's language, on the
 * person's own clock (their location's zone, never the device's: P1a-F15).
 * Every value is one Adminium stored or worked out.
 *
 * English, German and Arabic follow the comp's own date shape ("Tue 17 Nov 2026",
 * "Di. 17. Nov. 2026", Arabic words with Western digits). The other languages
 * take their own CLDR order with a named month, so no date is ever all numbers.
 */
import { useMemo } from "react";

import { useI18n, type LocaleTag } from "../i18n/index.tsx";
import { useEnv } from "./env.tsx";
import { makeDeskT, type DeskKey } from "./i18n/index.ts";
import { useDesk } from "./store.ts";
import { dayIn, hourIn } from "./time.ts";
import { num, text } from "./wire.ts";

export interface Fmt {
  /** "Tue 17 Nov 2026". */
  date(value: unknown): string;
  /** "Tue 17 Nov". */
  day(value: unknown): string;
  /** The day alone inside the current year, with its year outside it (P1a-F4). */
  dayNear(value: unknown): string;
  /** "09:40" (en-US "9:40 AM"), on the person's clock, in their locale's own way (S15z). */
  time(value: unknown): string;
  /** "Tue 17 Nov, 09:40". */
  dayTime(value: unknown): string;
  number(value: number): string;
  /** Names, places or days in a row, with the language's own separator ("、", "، "); each keeps its own direction. */
  list(items: readonly string[]): string;
  /** "3 days", "0.5 days", from a count of days as the server spells it. */
  days(value: unknown): string;
  /** "3 days", from whole thousandths of a day (a balance's unit). */
  units(value: unknown): string;
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The locale for `Intl`, always with Western digits: the comp draws them in every language. */
const latn = (locale: LocaleTag): string => `${locale}-u-nu-latn`;

export function makeFmt(locale: LocaleTag, zone: string, now: () => number): Fmt {
  const tag = latn(locale);
  const t = makeDeskT(locale);
  const numF = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 });
  const lang = locale.slice(0, 2);
  const separator = lang === "ar" ? "، " : lang === "zh" ? "、" : ", ";
  // A day and its time: Arabic takes its own comma, Chinese none ("11月17日周二 09:40").
  const dayTimeJoin = lang === "ar" ? "، " : lang === "zh" ? " " : ", ";
  // In a right-to-left page each item is isolated, so a Latin name never pulls its neighbours' order round.
  const item = lang === "ar" ? (one: string) => `\u2068${one}\u2069` : (one: string) => one;
  // Czech has no short month name of its own: `short` falls back to digits.
  const month = lang === "cs" ? "long" : "short";
  const dayParts = (timeZone: string, withYear: boolean) =>
    new Intl.DateTimeFormat(tag, { weekday: "short", day: "numeric", month, ...(withYear ? { year: "numeric" as const } : {}), timeZone });
  // S15z: the person's locale picks its own clock (en-US "9:40 AM"); a 24-hour one keeps two digits ("09:40").
  const ownClock = new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", timeZone: zone });
  const cycle = ownClock.resolvedOptions().hourCycle;
  const hourF = cycle === "h23" || cycle === "h24" ? new Intl.DateTimeFormat(tag, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }) : ownClock;

  const spell = (date: Date, timeZone: string, withYear: boolean): string => {
    const f = dayParts(timeZone, withYear);
    if (lang !== "en" && lang !== "de" && lang !== "ar") return f.format(date);
    const parts = f.formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const year = withYear ? ` ${get("year")}` : "";
    if (lang === "de") return `${get("weekday").replace(/\.$/, "")}. ${get("day")}. ${get("month")}${year}`;
    return `${get("weekday")} ${get("day")} ${get("month")}${year}`;
  };

  /** A calendar day is that day everywhere; a moment is the day it was on the person's clock. */
  const located = (value: unknown): { at: Date; timeZone: string } | null => {
    if (typeof value === "number") return { at: new Date(value), timeZone: zone };
    const s = text(value);
    if (s === null) return null;
    if (DAY_ONLY.test(s)) return { at: new Date(`${s}T12:00:00Z`), timeZone: "UTC" };
    const at = Date.parse(s);
    return Number.isNaN(at) ? null : { at: new Date(at), timeZone: zone };
  };

  const onDay = (value: unknown, withYear: boolean): string => {
    const found = located(value);
    return found === null ? "" : spell(found.at, found.timeZone, withYear);
  };

  const days = (value: unknown): string => {
    const n = num(value);
    if (n === null) return "";
    const shown = numF.format(n);
    // Czech counts a fraction in the genitive singular ("0,5 dne"), a form CLDR files under `many`.
    if (locale === "cs-CZ" && !Number.isInteger(n)) return `${shown} dne`;
    return t("shell.days", { count: shown }, n);
  };

  return {
    date: (value) => onDay(value, true),
    day: (value) => onDay(value, false),
    dayNear(value) {
      const found = located(value);
      if (found === null) return "";
      const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: found.timeZone }).format(found.at);
      return spell(found.at, found.timeZone, year !== dayIn(now(), zone).slice(0, 4));
    },
    time(value) {
      const found = located(value);
      return found === null ? "" : hourF.format(found.at);
    },
    dayTime(value) {
      const found = located(value);
      return found === null ? "" : `${spell(found.at, zone, false)}${dayTimeJoin}${hourF.format(found.at)}`;
    },
    number: (value) => numF.format(value),
    list: (items) => items.map(item).join(separator),
    days,
    units(value) {
      const n = num(value);
      return n === null ? "" : days(n / 1000);
    },
  };
}

/** The greeting for this moment on the person's clock. */
export function greetingKey(now: number, zone: string): DeskKey {
  const hour = hourIn(now, zone);
  return hour < 12 ? "shell.greet.morning" : hour < 18 ? "shell.greet.afternoon" : "shell.greet.evening";
}

/** The person's zone once they are known; the connection's before that. */
export function useZone(): string {
  const { door } = useEnv();
  const session = useDesk((s) => s.session);
  return session.kind === "ready" ? session.me.zone : door.facts().zone;
}

export function useFmt(): Fmt {
  const { locale } = useI18n();
  const { door } = useEnv();
  const zone = useZone();
  return useMemo(() => makeFmt(locale, zone, () => door.now()), [locale, zone, door]);
}
