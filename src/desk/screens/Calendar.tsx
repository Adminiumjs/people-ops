/**
 * Calendar (comp E34, markup 638-686, script 1623-1657): who is away each day,
 * as the person may be told, and their own days by their real type and state.
 *
 * THE CLIENT DECIDES NOTHING. Colleagues are the `away` door's answer: a name,
 * "Away" and the days, inside the window it answers (a week back to 60 days
 * ahead). "My team" only narrows that answer to the person's department. Their
 * own days come from their own rows, so the arrows reach past the colleague
 * window for them (P1b-F23).
 */
import { Fragment, useState, type CSSProperties } from "react";

import { useI18n } from "../../i18n/index.tsx";
import { useEnv, useMe, useRead } from "../env.tsx";
import { useFmt, useZone } from "../format.ts";
import { useDeskT, type DeskKey } from "../i18n/index.ts";
import { useDesk } from "../store.ts";
import { dayIn, type Day } from "../time.ts";
import { DateFig, Fig, Icon, Latin, PersonTile, Skeleton, initials } from "../ui.tsx";
import type { Row } from "../wire.ts";
import { SectionFailed } from "./home/parts.tsx";
import { awayByDay, colleagueWindow, monthRange, teamIdOf, type OwnDay } from "./people/model.ts";
import { readMonth, type MonthFacts } from "./people/reads.ts";
import { monthCells, monthOf, shiftMonth } from "./request/model.ts";

const OWN: Record<OwnDay, DeskKey> = { booked: "people.cal.youBooked", waiting: "people.cal.youWait", sick: "people.cal.youSick", other: "people.cal.youOther" };

function MonthName({ month }: { month: string }) {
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

export function Calendar() {
  const { door } = useEnv();
  const me = useMe();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const [month, setShown] = useState(() => useDesk.getState().calMonth ?? monthOf(today));
  const setMonth = (next: string) => {
    setShown(next);
    useDesk.setState({ calMonth: next });
  };
  const facts = useRead((d) => readMonth(d, me, month, today), [me.employee.id, month, today, stamp]);
  return <CalendarView employee={me.employee} month={month} today={today} facts={facts.state === "ready" ? facts.value : null} failed={facts.state === "failed"} onRetry={facts.reload} onMonth={setMonth} />;
}

/** "Who's away in December" over the month shown. */
export function CalendarSub({ today }: { today: Day }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const month = useDesk((s) => s.calMonth) ?? monthOf(today);
  return <>{t("people.cal.sub", { month: new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: "long", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`)) })}</>;
}

export interface CalendarViewProps {
  /** The viewer's own `employees` row: "My team" is their department. */
  employee: Row;
  month: string;
  today: Day;
  facts: MonthFacts | null;
  failed: boolean;
  onRetry: () => void;
  onMonth: (month: string) => void;
  /** The day picked at first (tests and the preview). */
  day?: Day;
  scope?: "team" | "all";
}

export function CalendarView({ employee, month, today, facts, failed, onRetry, onMonth, day: startDay, scope: startScope = "team" }: CalendarViewProps) {
  const t = useDeskT();
  const fmt = useFmt();
  const [scope, setScope] = useState<"team" | "all">(startScope);
  const [picked, setPicked] = useState<Day | null>(startDay ?? null);
  const range = monthRange(today);
  const window = colleagueWindow(month, today);
  const head = t("request.cal.head").split(",");

  const myTeam = facts === null ? null : teamIdOf(employee, facts.dir);
  const byDay = awayByDay(facts?.away ?? null);
  const shown = (d: Day) => {
    const lines = byDay.get(d) ?? [];
    if (scope === "all" || facts === null) return lines;
    return lines.filter((line) => {
      const person = facts.dir.people.find((p) => String(p.id) === line.person);
      return person !== undefined && myTeam !== null && teamIdOf(person, facts.dir) === myTeam;
    });
  };
  const tintOf = (id: string) => facts?.dir.people.find((p) => String(p.id) === id)?.["tint"] as string | undefined;
  const inWindow = (d: Day) => window !== null && d >= window.from && d <= window.to;
  const selected = picked !== null && monthOf(picked) === month ? picked : month === monthOf(today) ? today : `${month}-01`;

  return (
    <div className="pd-cal">
      <div className="pd-cal-top">
        <div role="group" aria-label={t("shell.nav.calendar")} className="pd-seg">
          {(["team", "all"] as const).map((one) => (
            <button key={one} type="button" className={`pd-seg-btn${scope === one ? " pd-seg-btn--on" : ""}`} aria-pressed={scope === one} onClick={() => setScope(one)}>
              {t(one === "team" ? "people.cal.team" : "people.cal.all")}
            </button>
          ))}
        </div>
        <div className="pd-cal-nav">
          <button type="button" className="pd-cal-arrow" aria-label={t("people.cal.prev")} disabled={month <= range.first} onClick={() => onMonth(shiftMonth(month, -1))}>
            <Icon name="chevron-left" size={17} flip />
          </button>
          <span className="pd-cal-month">
            <MonthName month={month} />
          </span>
          <button type="button" className="pd-cal-arrow" aria-label={t("people.cal.next")} disabled={month >= range.last} onClick={() => onMonth(shiftMonth(month, 1))}>
            <Icon name="chevron-right" size={17} flip />
          </button>
        </div>
      </div>
      {failed ? (
        <SectionFailed onRetry={onRetry} />
      ) : facts === null ? (
        <Skeleton height={320} />
      ) : (
        <>
          <section className="pd-cal-card">
            <div className="pd-cal-grid">
              {head.map((label, index) => (
                <div key={index} aria-hidden="true" className="pd-cal-wd">
                  {label}
                </div>
              ))}
              {monthCells(month).map((d, index) => {
                if (d === null) return <div key={`blank-${String(index)}`} />;
                const away = inWindow(d) ? shown(d) : [];
                const mine = facts.own.get(d) ?? null;
                const hol = facts.marks(d).holiday;
                const weekend = new Date(`${d}T12:00:00Z`).getUTCDay() % 6 === 0;
                const aria = [fmt.date(d), inWindow(d) ? null : t("people.cal.out"), hol === null ? null : t("people.cal.holidayNamed", { name: hol }), away.length > 0 ? `${away.map((a) => a.name).join(", ")}: ${t("people.away")}` : null, mine === null ? null : t(OWN[mine])].filter((x) => x !== null).join(", ");
                const cls = ["pd-cal-day", d === selected ? "pd-cal-day--sel" : "", mine === null ? "" : `pd-cal-day--${mine}`, weekend ? "pd-cal-day--we" : "", inWindow(d) ? "" : "pd-cal-day--out"].filter((c) => c !== "").join(" ");
                return (
                  <button key={d} type="button" className={cls} aria-label={aria} aria-pressed={d === selected} onClick={() => setPicked(d)}>
                    <span className={`pd-cal-num${hol === null ? "" : " pd-cal-num--hol"}${d === today ? " pd-cal-num--today" : ""}`}>{Number(d.slice(8))}</span>
                    {away.length > 0 && (
                      <>
                        <span aria-hidden="true" className="pd-cal-tiles">
                          {away.slice(0, 3).map((a) => (
                            <span key={a.person} className="pd-cal-tile" style={{ "--pd-tint": tintOf(a.person) ?? "var(--fg-subtle)" } as CSSProperties}>
                              {initials(a.name)}
                            </span>
                          ))}
                          {away.length > 3 && <span className="pd-cal-more">+{away.length - 3}</span>}
                        </span>
                        <span aria-hidden="true" className="pd-cal-count">
                          {away.length}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pd-cal-legend">
              <span className="pd-cal-lg">
                <span aria-hidden="true" className="pd-cal-lg-away" />
                {t("people.away")}
              </span>
              <span className="pd-cal-lg">
                <span aria-hidden="true" className="pd-cal-lg-wait" />
                {t("people.cal.youWait")}
              </span>
              <span className="pd-cal-lg">
                <span aria-hidden="true" className="pd-cal-lg-booked" />
                {t("people.cal.youBooked")}
              </span>
              <span className="pd-cal-lg">
                <span aria-hidden="true" className="pd-cal-lg-num">
                  25
                </span>
                {t("people.cal.holiday")}
              </span>
            </div>
          </section>
          <section aria-live="polite" className="pd-cal-card pd-cal-panel">
            <h2 className="pd-cal-panel-day">
              <DateFig>{fmt.date(selected)}</DateFig>
            </h2>
            {facts.marks(selected).holiday !== null && <p className="pd-cal-panel-hol">{t("people.cal.holidayNamed", { name: facts.marks(selected).holiday ?? "" })}</p>}
            {facts.own.get(selected) !== undefined && <p className={`pd-cal-panel-mine pd-cal-panel-mine--${facts.own.get(selected)!}`}>{t(OWN[facts.own.get(selected)!])}</p>}
            {!inWindow(selected) ? (
              <p className="pd-cal-panel-none">{t("people.cal.out")}</p>
            ) : shown(selected).length === 0 ? (
              <p className="pd-cal-panel-none">{t("people.cal.nobody")}</p>
            ) : (
              <ul className="pd-cal-away">
                {shown(selected).map((a) => (
                  <li key={a.person} className="pd-cal-away-item">
                    <PersonTile name={a.name} tint={tintOf(a.person)} size={30} />
                    <span>
                      <span className="pd-cal-away-name">
                        <Latin>{a.name}</Latin>
                      </span>
                      <span className="pd-cal-away-label">{t("people.away")}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="pd-cal-note">
              <Icon name="eye-off" size={14} />
              {t("people.cal.note")}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
