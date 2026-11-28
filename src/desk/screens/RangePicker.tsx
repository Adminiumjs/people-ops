/**
 * The range calendar and its live count (comp 413-437, 473-501), shared with
 * "change the days" and "back early" (BN-16).
 *
 * - `RangePicker`: the month, its marks, and a tap that makes a range.
 * - `useLiveQuote`: a dry-run kept in step with what is picked; an older answer
 *   arriving late is dropped.
 * - `RangeCount`: the count, the days and each day not counted, from a quote.
 *
 * NOTHING HERE COUNTS. Marks are a hint for the eye, read from the location's
 * days and the person's pattern; the figures are whatever the quote says (D6).
 */
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { useI18n } from "../../i18n/index.tsx";
import { weekdayOf } from "../../leave-core/civil.ts";
import { useFmt } from "../format.ts";
import { useDeskT, type DeskKey } from "../i18n/index.ts";
import type { LeaveQuote } from "../leave.ts";
import type { Day } from "../time.ts";
import { DateFig, Fig, Icon } from "../ui.tsx";
import { num } from "../wire.ts";
import { chipPart, countedDays, monthCells, monthOf, shiftMonth, tapDay, type DayMarks, type DayParts, type DayPick } from "./request/model.ts";

export interface RangePickerProps {
  value: DayPick;
  onChange: (next: DayPick) => void;
  /** Today on the person's clock: it gets the ring. */
  today: Day;
  marks: DayMarks;
  /** The first day that can be picked. Default: today. */
  min?: Day;
  /** The last day that can be picked. Default: none. */
  max?: Day;
  /** `day` picks a single day (back early). Default: `range`. */
  mode?: "range" | "day";
  /** The line under the heading. Default: the comp's "Tap a day, then the last day". */
  hint?: string;
}

function MonthLabel({ month }: { month: string }) {
  const { locale } = useI18n();
  const parts = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: "long", year: "numeric", timeZone: "UTC" }).formatToParts(new Date(`${month}-15T12:00:00Z`));
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>{part.type === "year" ? <Fig>{part.value}</Fig> : part.value}</Fragment>
      ))}
    </>
  );
}

export function RangePicker({ value, onChange, today, marks, min = today, max, mode = "range", hint }: RangePickerProps) {
  const t = useDeskT();
  const fmt = useFmt();
  const [month, setMonth] = useState(() => monthOf(value.from ?? today));
  // A range set from outside ("Book from …") brings its month into view.
  const shownFrom = value.from;
  useEffect(() => {
    if (shownFrom !== null) setMonth(monthOf(shownFrom));
  }, [shownFrom]);

  const head = t("request.cal.head").split(",");
  const inRange = (day: Day) => value.from !== null && value.to !== null && day >= value.from && day <= value.to;
  const isEnd = (day: Day) => day === value.from || day === value.to;

  return (
    <section aria-labelledby="pd-rq-month" className="pd-rq-card">
      <div className="pd-rq-cal-top">
        <div className="pd-h-grow">
          <h2 id="pd-rq-month" className="pd-rq-h">
            {t("request.days.title")} · <MonthLabel month={month} />
          </h2>
          <p className="pd-rq-sub">{hint ?? t("request.cal.hint")}</p>
        </div>
        <button type="button" className="pd-rq-nav" aria-label={t("request.cal.prev")} disabled={month <= monthOf(min)} onClick={() => setMonth(shiftMonth(month, -1))}>
          <Icon name="chevron-left" size={17} flip />
        </button>
        <button type="button" className="pd-rq-nav" aria-label={t("request.cal.next")} disabled={max !== undefined && month >= monthOf(max)} onClick={() => setMonth(shiftMonth(month, 1))}>
          <Icon name="chevron-right" size={17} flip />
        </button>
      </div>
      <div className="pd-rq-cal">
        {head.map((label, index) => (
          <div key={index} aria-hidden="true" className="pd-rq-wd">
            {label}
          </div>
        ))}
        {monthCells(month).map((day, index) => {
          if (day === null) return <div key={`blank-${String(index)}`} />;
          const mark = marks(day);
          const shut = day < min || (max !== undefined && day > max);
          const selected = inRange(day);
          const end = selected && isEnd(day);
          // A selected day we don't count keeps its strike (P1a-F12).
          const struck = mark.holiday !== null || mark.off;
          const cls = ["pd-rq-day", selected ? "pd-rq-day--in" : "", end ? "pd-rq-day--end" : "", struck ? "pd-rq-day--struck" : "", day === today ? "pd-rq-day--today" : ""].filter((c) => c !== "").join(" ");
          const aria = [fmt.date(day), mark.holiday !== null ? t("request.skip.holiday", { name: mark.holiday }) : null, mark.off ? t("request.lg.off") : null, day === today ? t("request.lg.today") : null].filter((part) => part !== null).join(", ");
          return (
            <button key={day} type="button" className={cls} disabled={shut} aria-label={aria} aria-pressed={selected} onClick={() => onChange(tapDay(value, day, mode))}>
              <span>{Number(day.slice(8))}</span>
              {mark.holiday !== null && <span aria-hidden="true" className="pd-rq-day-dot" />}
            </button>
          );
        })}
      </div>
      <div className="pd-rq-legend">
        <span className="pd-rq-lg">
          <span aria-hidden="true" className="pd-rq-lg-num">
            25
          </span>
          <span aria-hidden="true" className="pd-rq-lg-dot" />
          {t("request.lg.holiday")}
        </span>
        <span className="pd-rq-lg">
          <span aria-hidden="true" className="pd-rq-lg-num">
            26
          </span>
          {t("request.lg.off")}
        </span>
        <span className="pd-rq-lg">
          <span aria-hidden="true" className="pd-rq-lg-ring" />
          {t("request.lg.today")}
        </span>
      </div>
    </section>
  );
}

// ── the live quote ──────────────────────────────────────────────────────────

export type LiveQuote<Q> = { state: "idle" } | { state: "loading"; last: Q | null } | { state: "failed" } | { state: "ready"; value: Q };

const QUOTE_DELAY_MS = 160;

/**
 * A dry-run in step with what is picked. `key` names the ask (null: nothing
 * picked yet); a new key reads again, shortly after the last tap, and an older
 * answer arriving late is dropped. While it reads, `last` is the answer before.
 */
export function useLiveQuote<Q>(key: string | null, read: () => Promise<Q>): LiveQuote<Q> & { reload: () => void } {
  const [live, setLive] = useState<LiveQuote<Q>>({ state: "idle" });
  const [answeredFor, setAnsweredFor] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const turn = useRef(0);
  const reader = useRef(read);
  reader.current = read;

  useEffect(() => {
    turn.current += 1;
    const mine = turn.current;
    if (key === null) {
      setLive({ state: "idle" });
      return;
    }
    setLive((was) => ({ state: "loading", last: was.state === "ready" ? was.value : was.state === "loading" ? was.last : null }));
    const timer = setTimeout(() => {
      reader.current().then(
        (value) => {
          if (mine !== turn.current) return;
          setAnsweredFor(key);
          setLive({ state: "ready", value });
        },
        () => mine === turn.current && setLive({ state: "failed" }),
      );
    }, QUOTE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  // In the render before the effect runs, an answer for the last pick must not read as this pick's.
  if (live.state === "ready" && answeredFor !== key) return { state: "loading", last: live.value, reload };
  return { ...live, reload };
}

// ── the count ───────────────────────────────────────────────────────────────

const WEEKDAY_KEYS: Readonly<Record<string, { skip: DeskKey; nothing: DeskKey }>> = {
  mon: { skip: "request.skip.mon", nothing: "request.nothing.mon" },
  tue: { skip: "request.skip.tue", nothing: "request.nothing.tue" },
  wed: { skip: "request.skip.wed", nothing: "request.nothing.wed" },
  thu: { skip: "request.skip.thu", nothing: "request.nothing.thu" },
  fri: { skip: "request.skip.fri", nothing: "request.nothing.fri" },
};

/** Why a day isn't counted, in the words of the server's reason. */
export function skipWords(t: ReturnType<typeof useDeskT>, one: LeaveQuote["skipped"][number]): string {
  switch (one.why) {
    case "weekend":
      return t("request.skip.weekend");
    case "not-working": {
      const keys = WEEKDAY_KEYS[weekdayOf(one.day)];
      return keys === undefined ? t("request.lg.off") : t(keys.skip);
    }
    case "company":
      return t("request.skip.company", { name: one.name ?? "" });
    case "holiday":
      // S22 g: a part-timer's holiday already inside their allowance says so (E-D31), when the server says it.
      return one.inAllowance === true ? t("request.skip.holidayWithin", { name: one.name ?? "" }) : t("request.skip.holiday", { name: one.name ?? "" });
    default:
      return t("request.skip.notEmployed");
  }
}

/** The sentence for a range that takes nothing (E20): by weekday when it is one day they don't work. */
export function nothingKey(from: Day, to: Day, skipped: LeaveQuote["skipped"]): DeskKey {
  const only = skipped[0];
  if (from === to && only?.why === "not-working") return WEEKDAY_KEYS[weekdayOf(from)]?.nothing ?? "request.nothing.any";
  return "request.nothing.any";
}

export interface RangeCountProps {
  /** The quote's `days`, as it spelled them. */
  days: string;
  /** The quote's `skipped`. */
  skipped: LeaveQuote["skipped"];
  from: Day;
  to: Day;
  parts: DayParts;
  /** The quote counted nothing for this range. */
  nothing: boolean;
  /** Drawn between the days and the "Not counted" list: a balance line, a shortfall. */
  children?: ReactNode;
}

/** The big figure, a chip per day taken, and each day not counted with its reason. */
export function RangeCount({ days, skipped, from, to, parts, nothing, children }: RangeCountProps) {
  const t = useDeskT();
  const fmt = useFmt();
  const taken = nothing ? [] : countedDays(from, to, skipped);
  return (
    <div>
      <div className="pd-rq-units">
        <bdi className="pd-rq-units-n">
          {fmt.days(days)}
        </bdi>
        <span className="pd-rq-units-l">{t("request.sum.countedAfter", {}, num(days) ?? 0)}</span>
      </div>
      {taken.length > 0 && (
        <div className="pd-rq-chips">
          {taken.map((day) => {
            const part = chipPart(day, from, to, parts);
            return (
              <span key={day} className="pd-rq-chip">
                {fmt.dayNear(day)}
                {part !== null && ` · ${t(part === "am" ? "request.part.am" : "request.part.pm")}`}
              </span>
            );
          })}
        </div>
      )}
      {nothing && <p className="pd-rq-nothing">{t(nothingKey(from, to, skipped))}</p>}
      {children}
      {skipped.length > 0 && (
        <div className="pd-rq-skipped">
          <h3 className="pd-rq-eyebrow">{t("request.sum.notCounted")}</h3>
          <ul className="pd-rq-skip-list">
            {skipped.map((one) => (
              <li key={one.day} className="pd-rq-skip">
                <span className="pd-rq-skip-day">
                  <DateFig>{fmt.dayNear(one.day)}</DateFig>
                </span>
                <span className="pd-rq-skip-why">{skipWords(t, one)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
