/**
 * My team (comp D16, the Gantt 1106-1125, and D18's "8 report to you"): a
 * manager's direct reports, two weeks at a time, from `GET …/team`. HR reads
 * anyone through the same route.
 *
 * THE CLIENT DECIDES NOTHING. Each day is the server's: a type and its state,
 * or "Away" for a day of discreet leave from before `manager_since`. A waiting
 * day is dashed. Every change of month is labelled (P2a-F19).
 */
import { useId, useState } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useEnv, useRead } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskT } from "../../i18n/index.ts";
import type { LeaveTeamLine } from "../../leave.ts";
import { addDays, dayIn, type Day } from "../../time.ts";
import { Icon, Latin, PersonTile, Skeleton } from "../../ui.tsx";
import { same, text, type Row } from "../../wire.ts";
import { Empty, SectionFailed } from "../home/parts.tsx";
import { tintOf } from "../timeoff/model.ts";
import { cellOf, monthBand, runsOf, teamWindow, type TeamCell } from "./model.ts";
import { TypeChip, useRange } from "./parts.tsx";
import { readTeam, typeName } from "./reads.ts";

export function Team() {
  const { door } = useEnv();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const [start, setStart] = useState<Day>(today);
  const window = teamWindow(start);
  const read = useRead((d) => readTeam(d, window.from, window.to), [window.from]);
  const range = useRange();
  const id = useId();
  const hr = door.who().roles.includes("hr");

  return (
    <div className="pd-tm">
      <div className="pd-tm-top">
        <button type="button" className="pd-cal-arrow" aria-label={t("mgr.t.prev")} onClick={() => setStart(addDays(window.from, -14))}>
          <Icon name="chevron-left" size={18} flip />
        </button>
        <h2 id={id} className="pd-tm-range">
          <bdi className="pd-fig">{range(window.from, window.to)}</bdi>
        </h2>
        <button type="button" className="pd-cal-arrow" aria-label={t("mgr.t.next")} onClick={() => setStart(addDays(window.from, 14))}>
          <Icon name="chevron-right" size={18} flip />
        </button>
        {window.from !== teamWindow(today).from && (
          <button type="button" className="pd-to-btn" onClick={() => setStart(today)}>
            {t("mgr.t.now")}
          </button>
        )}
      </div>
      {read.state === "loading" ? (
        <Skeleton height={260} />
      ) : read.state === "failed" ? (
        <SectionFailed onRetry={read.reload} />
      ) : read.value.lines.length === 0 ? (
        <section className="pd-h-card">
          <Empty icon="users" tone="muted" title={t("mgr.t.none")} body={t("mgr.t.noneBody")} />
        </section>
      ) : (
        <section aria-labelledby={id} className="pd-h-card pd-tm-card">
          <Grid lines={read.value.lines} days={window.days} today={today} types={read.value.types} people={read.value.reports} />
          <List lines={read.value.lines} types={read.value.types} people={read.value.reports} />
          <Legend lines={read.value.lines} types={read.value.types} />
          <p className="pd-dc-line pd-dc-line--small">{t(hr ? "mgr.t.hr" : "mgr.t.rule")}</p>
        </section>
      )}
    </div>
  );
}

const tintOfPerson = (people: readonly Row[], id: string): string | null => text(people.find((p) => same(p.id, id))?.["tint"]);

/** The desktop Gantt: a month band, then one row a person, one column a day. */
function Grid({ lines, days, today, types, people }: { lines: LeaveTeamLine[]; days: Day[]; today: Day; types: readonly Row[]; people: readonly Row[] }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const monthF = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: "short", year: "numeric", timeZone: "UTC" });
  const wdF = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "narrow", timeZone: "UTC" });
  const cols = { gridTemplateColumns: `minmax(140px, 1.4fr) repeat(${String(days.length)}, minmax(26px, 1fr))` };
  return (
    <div className="pd-tm-grid" role="table" aria-label={t("mgr.t.title")} style={cols}>
      <div role="row" className="pd-tm-band">
        <span role="cell" className="pd-tm-corner" />
        {monthBand(days).map((band) => (
          <span key={band.month} role="columnheader" className="pd-tm-month" style={{ gridColumn: `${String(band.start + 2)} / span ${String(band.span)}` }}>
            {monthF.format(new Date(`${band.month}-15T12:00:00Z`))}
          </span>
        ))}
      </div>
      <div role="row" className="pd-tm-heads">
        <span role="cell" className="pd-tm-corner" />
        {days.map((day) => {
          const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
          return (
            <span key={day} role="columnheader" aria-label={fmt.dayNear(day)} className={`pd-tm-head${weekend ? " pd-tm-head--wk" : ""}${day === today ? " pd-tm-head--today" : ""}`}>
              <span>{wdF.format(new Date(`${day}T12:00:00Z`))}</span>
              <bdi className="pd-fig">
                {Number(day.slice(8, 10))}
              </bdi>
            </span>
          );
        })}
      </div>
      {lines.map((line) => (
        <div key={line.person} role="row" className="pd-tm-row">
          <span role="rowheader" className="pd-tm-who">
            <PersonTile name={line.name} tint={tintOfPerson(people, line.person)} size={28} />
            <Latin>{line.name}</Latin>
          </span>
          {days.map((day) => (
            <Cell key={day} cell={cellOf(line, day)} day={day} name={typeNameOf(types, cellOf(line, day), t)} weekend={[0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())} />
          ))}
        </div>
      ))}
    </div>
  );
}

const typeNameOf = (types: readonly Row[], cell: TeamCell, t: DeskT): string | null => (cell.kind === "type" ? typeName(types, { id: cell.id, code: cell.code }, t) : null);

function Cell({ cell, day, name, weekend }: { cell: TeamCell; day: Day; name: string | null; weekend: boolean }) {
  const t = useDeskT();
  const fmt = useFmt();
  if (cell.kind === "off") return <span role="cell" aria-label={`${fmt.dayNear(day)}: ${t("mgr.t.nothing")}`} className={`pd-tm-cell${weekend ? " pd-tm-cell--wk" : ""}`} />;
  const label = cell.kind === "away" ? t("mgr.t.away") : `${name ?? cell.code}${cell.waiting ? ` · ${t("mgr.t.waiting")}` : ""}`;
  const half = cell.half ? ` · ${t("mgr.t.half")}` : "";
  const style = cell.kind === "type" ? ({ "--pd-bar": tintOf(cell.code) } as React.CSSProperties) : undefined;
  return (
    <span role="cell" aria-label={`${fmt.dayNear(day)}: ${label}${half}`} className={`pd-tm-cell${weekend ? " pd-tm-cell--wk" : ""}`}>
      <span aria-hidden="true" className={`pd-tm-bar${cell.kind === "away" ? " pd-tm-bar--away" : ""}${cell.kind === "type" && cell.waiting ? " pd-tm-bar--wait" : ""}${cell.half ? " pd-tm-bar--half" : ""}`} data-code={cell.kind === "type" && !cell.waiting ? cell.code : undefined} style={style} />
    </span>
  );
}

/** The phone: one row a person, with their runs of days and what each is. */
function List({ lines, types, people }: { lines: LeaveTeamLine[]; types: readonly Row[]; people: readonly Row[] }) {
  const t = useDeskT();
  const fmt = useFmt();
  const range = useRange();
  return (
    <ul className="pd-tm-list">
      {lines.map((line) => {
        const byKind = new Map<string, { type?: { id: string; code: string }; waiting: boolean; days: Day[] }>();
        for (const one of line.days) {
          const key = one.type === undefined ? "away" : `${one.type.id}:${one.state === "pending" ? "w" : ""}`;
          const held = byKind.get(key) ?? { ...(one.type === undefined ? {} : { type: one.type }), waiting: one.state === "pending", days: [] };
          held.days.push(one.day);
          byKind.set(key, held);
        }
        return (
          <li key={line.person} className="pd-tm-item">
            <PersonTile name={line.name} tint={tintOfPerson(people, line.person)} size={32} />
            <span className="pd-h-grow">
              <span className="pd-h-row-title">
                <Latin>{line.name}</Latin>
              </span>
              {byKind.size === 0 ? (
                <span className="pd-h-row-meta">{t("mgr.t.free")}</span>
              ) : (
                [...byKind.entries()].map(([key, held]) => (
                  <span key={key} className="pd-ap-chips">
                    {held.type === undefined ? <span className="pd-ap-chip">{t("mgr.t.away")}</span> : <TypeChip type={held.type} types={types} />}
                    {held.waiting && <span className="pd-ap-chip pd-ap-chip--info">{t("mgr.t.waiting")}</span>}
                    <span className={`pd-ap-chip pd-ap-chip--dates${held.waiting ? " pd-ap-chip--waiting" : ""}`}>
                      <bdi className="pd-fig">{fmt.list(runsOf(held.days).map((run) => range(run.from, run.to)))}</bdi>
                    </span>
                  </span>
                ))
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Legend({ lines, types }: { lines: LeaveTeamLine[]; types: readonly Row[] }) {
  const t = useDeskT();
  const seen = new Map<string, { id: string; code: string }>();
  let away = false;
  let waiting = false;
  for (const line of lines)
    for (const day of line.days) {
      if (day.type === undefined) away = true;
      else seen.set(day.type.id, day.type);
      if (day.state === "pending") waiting = true;
    }
  return (
    <div className="pd-tm-legend">
      {/* Each type's bar has its own pattern as well as its colour, and the key shows both (WCAG 1.4.1). */}
      {[...seen.values()].map((type) => (
        <span key={type.id} className="pd-tm-key">
          <span aria-hidden="true" className="pd-tm-bar pd-tm-swatch" data-code={type.code} style={{ "--pd-bar": tintOf(type.code) } as React.CSSProperties} />
          <TypeChip type={type} types={types} />
        </span>
      ))}
      {away && <span className="pd-ap-chip">{t("mgr.t.away")}</span>}
      {waiting && <span className="pd-ap-chip pd-ap-chip--waiting">{t("mgr.t.waiting")}</span>}
    </div>
  );
}
