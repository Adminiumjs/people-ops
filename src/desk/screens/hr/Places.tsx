/**
 * Places and days (comp D44, D45; 1519-1537; P2b-F12, F13).
 *
 * Each place's calendar for a year: its public and company days, where each
 * came from, the years it confirmed, and the blocked days and limits that
 * touch the year. December is drawn side by side for every place. With
 * Holiday Calendars attached, a place's year is filled from its country's and
 * region's official days in one tap, each day naming the holiday it came from
 * (`days.holiday_id`); HR types a company day or a missing public holiday
 * either way. Confirming a year (D45) lists the year's days first, and offers
 * to keep each company day HR typed in the year before.
 *
 * Every count reads the app's own `days` rows: a day added or removed changes
 * what leave already booked counts, so the screen offers Recount (D52).
 */
import { Fragment, useEffect, useId, useState } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Fig, Latin, Sheet, Skeleton } from "../../ui.tsx";
import { dayOf, num, same, text, type Row } from "../../wire.ts";
import { Banner, Btn, Btns, Card, Check, Empty, Field, KV, MonoChip, P, Page, Pill, Row as Line, Rows, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { closuresOf } from "./closure/model.ts";
import { confirmYear } from "./start/reads.ts";
import { carriedDays, confirmedYears, daysOf, dayProblems, EMPTY_DAY, holidaysFor, missingHolidays, namesASet, setOfPlace, setsForCountry, setsOf, sourceOf, touching, yearOf, yearsShown, type DayForm, type DayProblem } from "./places/model.ts";
import { addDay, fillYear, readPlaces, removeDay, useCalendar, type PlacesRead } from "./places/reads.ts";
import { monthCells } from "../request/model.ts";
import { useHr } from "./store.ts";

const rng = (fmt: { day(value: unknown): string }, from: string, to: string): string => (from === to ? fmt.day(from) : `${fmt.day(from)} – ${fmt.day(to)}`);

type Panel = { kind: "add"; placeId: string } | { kind: "confirm"; placeId: string } | null;

const DAY_ERR: Record<DayProblem, DeskKey> = { name: "places.err.name", day: "places.err.day", year: "places.err.year", taken: "places.err.taken" };

export function PlacesSub() {
  const t = useDeskT();
  const n = useHr((s) => s.places);
  return <>{n === null ? null : t("places.sub", {}, n)}</>;
}

export function Places() {
  const read = useRead((d) => readPlaces(d), []);
  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={520} />} side={<Skeleton height={280} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return <PlacesBody r={read.value} onChanged={read.reload} />;
}

function PlacesBody({ r, onChanged }: { r: PlacesRead; onChanged: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { door } = useEnv();
  const today = dayIn(door.now(), useZone());
  const years = yearsShown(today);
  const [year, setYear] = useState(years[0]!);
  const [panel, setPanel] = useState<Panel>(null);
  const [changed, setChanged] = useState<string | null>(null);
  const { busy, run } = useRun();
  const count = r.places.length;
  useEffect(() => useHr.setState({ places: count }), [count]);

  const teamName = (id: unknown) => text(r.departments.find((d) => same(d.id, id))?.["name"]) ?? t("places.everyone");
  const after = (reason: string) => {
    setChanged(reason);
    onChanged();
  };
  const fill = (place: Row) =>
    void run(async (d) => {
      if (r.holidays === null) return;
      const out = await fillYear(d, place, r.holidays, r.days, year);
      if (!out.ok) return toast(why(out.refusal), "danger");
      const made = out.value.filter((m) => m.ok).length;
      say(t("places.filled", { place: String(place["name"] ?? ""), year: String(year) }, made));
      toast(t("places.filled", { place: String(place["name"] ?? ""), year: String(year) }, made));
      after(t("places.reason.filled", { place: String(place["name"] ?? ""), year: String(year) }));
    });
  const remove = (place: Row, day: Row) =>
    void run(async (d) => {
      const out = await removeDay(d, day.id);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("places.removed", { name: String(day["name"] ?? "") }));
      after(t("places.reason.removed", { name: String(day["name"] ?? ""), day: fmt.day(dayOf(day["day"]) ?? ""), place: String(place["name"] ?? "") }));
    });

  const blocked = touching(r.blocked, year);
  const limits = touching(r.limits, year);
  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          {changed !== null && (
            <Banner tone="info" icon="refresh-cw" title={t("places.recount.title")} act={t("places.recount.act")} onAct={() => (useHr.setState({ recountAsk: { kind: "recount", reason: changed } }), go("recount"))} role="status">
              {t("places.recount.body")}
            </Banner>
          )}
          <Card title={t("places.dec")} icon="calendar-days">
            <Seg label={t("places.year")} options={years.map((y) => ({ label: <Fig>{String(y)}</Fig>, on: y === year, onClick: () => (setYear(y), setPanel(null)) }))} />
            {r.places.length === 0 ? (
              <Empty icon="map-pin" title={t("places.none")} tone="neutral">
                {t("places.noneBody")}
              </Empty>
            ) : (
              <div className="pd-pl-cals">
                {r.places.map((p) => (
                  <MonthCal key={String(p.id)} place={p} days={r.days} month={`${String(year)}-12`} today={today} />
                ))}
              </div>
            )}
            <div className="pd-rq-legend">
              <span className="pd-rq-lg">
                <span aria-hidden="true" className="pd-rq-lg-num">
                  25
                </span>
                {t("places.lg.holiday")}
              </span>
              <span className="pd-rq-lg">
                <span aria-hidden="true" className="pd-pl-lg-company" />
                {t("places.kind.company")}
              </span>
            </div>
          </Card>
          <Card title={t("places.limits")} icon="ban">
            {blocked.length + limits.length === 0 ? (
              <Empty icon="calendar-check" title={t("places.limitsNone", { year: String(year) })} tone="neutral" />
            ) : (
              <Rows>
                {blocked.map((b) => (
                  <Line key={`b${String(b.id)}`} compact icon="ban" iconTone="warn" title={text(b["reason"]) ?? t("places.blocked")} meta={teamName(b["department_id"])} chips={<MonoChip dir="auto">{rng(fmt, dayOf(b["first_day"]) ?? "", dayOf(b["last_day"]) ?? "")}</MonoChip>} />
                ))}
                {limits.map((l) => (
                  <Line
                    key={`l${String(l.id)}`}
                    compact
                    icon="users-round"
                    iconTone="warn"
                    title={t("places.limit", { n: String(num(l["places"]) ?? 0) })}
                    meta={teamName(l["department_id"])}
                    chips={
                      <>
                        <MonoChip dir="auto">{rng(fmt, dayOf(l["first_day"]) ?? "", dayOf(l["last_day"]) ?? "")}</MonoChip>
                        {dayOf(l["requests_close_on"]) !== null && <Pill tone="warn">{t("places.closes", { day: fmt.day(dayOf(l["requests_close_on"])!) })}</Pill>}
                      </>
                    }
                  />
                ))}
              </Rows>
            )}
            <Btns>
              <Btn icon="plus" onClick={() => go("closure")}>
                {t("places.addClosure")}
              </Btn>
            </Btns>
          </Card>
          {panel !== null && panel.kind === "add" && (
            <AddDay key={`a${panel.placeId}${String(year)}`} place={r.places.find((p) => same(p.id, panel.placeId))!} r={r} year={year} onClose={() => setPanel(null)} onAdded={(reason) => (setPanel(null), after(reason))} />
          )}
          {panel !== null && panel.kind === "confirm" && (
            <ConfirmYear key={`c${panel.placeId}${String(year)}`} place={r.places.find((p) => same(p.id, panel.placeId))!} r={r} year={year} onClose={() => setPanel(null)} onDone={(reason) => (setPanel(null), reason === null ? onChanged() : after(reason))} />
          )}
          {r.places.map((p) => (
            <PlaceCard key={String(p.id)} place={p} r={r} year={year} busy={busy} onChanged={onChanged} onFill={() => fill(p)} onRemove={(day) => remove(p, day)} onAdd={() => setPanel({ kind: "add", placeId: String(p.id) })} onConfirm={() => setPanel({ kind: "confirm", placeId: String(p.id) })} />
          ))}
        </>
      }
    />
  );
}

/** One place's month, read only: public holidays struck through, company days filled (comp `monthCal`, 1518). */
function MonthCal({ place, days, month, today }: { place: Row; days: readonly Row[]; month: string; today: string }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const head = t("request.cal.head").split(",");
  const held = new Map(days.filter((d) => same(d["location_id"], place.id)).map((d) => [dayOf(d["day"]) ?? "", d] as const));
  const label = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));
  return (
    <section className="pd-pl-cal" aria-label={`${String(place["name"] ?? "")} · ${label}`}>
      <h3 className="pd-pl-cal-h">
        <Latin>{String(place["name"] ?? "")}</Latin> · {label}
      </h3>
      <div className="pd-rq-cal" role="list">
        {head.map((h, i) => (
          <div key={`h${String(i)}`} aria-hidden="true" className="pd-rq-wd">
            {h}
          </div>
        ))}
        {monthCells(month).map((d, i) => {
          if (d === null) return <div key={`x${String(i)}`} aria-hidden="true" />;
          const row = held.get(d);
          const kind = row?.["kind"];
          const cls = ["pd-pl-day", kind === "holiday" ? "pd-rq-day--struck" : "", kind === "company" ? "pd-pl-day--company" : "", d === today ? "pd-rq-day--today" : ""].filter((c) => c !== "").join(" ");
          const name = text(row?.["name"]);
          return (
            <div key={d} role="listitem" className={cls} title={name ?? undefined} aria-label={[fmt.date(d), name].filter((v) => v !== null).join(" · ")}>
              {Number(d.slice(8))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PlaceCard({ place, r, year, busy, onChanged, onFill, onRemove, onAdd, onConfirm }: { place: Row; r: PlacesRead; year: number; busy: boolean; onChanged: () => void; onFill: () => void; onRemove: (day: Row) => void; onAdd: () => void; onConfirm: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { run } = useRun();
  // The place must name one of the add-on's day sets exactly (S43 d); one that names none reads no official days.
  const sets = r.holidays === null ? [] : setsOf(r.holidays);
  const named = r.holidays === null || namesASet(place, sets);
  const choices = setsForCountry(setOfPlace(place).country, sets);
  const [pick, setPick] = useState("");
  const chosen = choices[Number(pick === "" ? 0 : pick)] ?? null;
  const setLabel = (region: string | null) => (region === null ? t("start.pl.cal.national") : t(`start.pl.cal.${region}` as DeskKey));
  const use = () =>
    void run(async (d) => {
      if (chosen === null) return;
      const out = await useCalendar(d, place, chosen);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("places.calUsed", { place: String(place["name"] ?? ""), cal: setLabel(chosen.region) }));
      onChanged();
    });
  const name = String(place["name"] ?? "");
  const days = daysOf(r.days, place.id, year);
  const state = yearOf(r.years, place.id, year);
  const confirmed = confirmedYears(r.years, place.id);
  const closures = closuresOf(r.days.filter((d) => same(d["location_id"], place.id))).filter((c) => c.first.startsWith(`${String(year)}-`));
  const missing = r.holidays === null ? [] : missingHolidays(place, r.holidays, r.days, year);
  const official = r.holidays === null ? 0 : holidaysFor(place, r.holidays, year).length;
  return (
    <Card title={<Latin>{name}</Latin>} sub={text(place["kind"]) ?? undefined} icon="map-pin" badge={<Fig>{String(year)}</Fig>} badgeMono>
      <KV
        items={[
          [t("start.pl.zone"), <bdi key="z" dir="ltr">{String(place["time_zone"] ?? "")}</bdi>, true],
          [t("places.closures"), closures.length === 0 ? t("places.noneWord") : fmt.list(closures.map((c) => `${c.name} (${rng(fmt, c.first, c.last)})`))],
          [t("places.confirmed"), confirmed.length === 0 ? t("places.noneWord") : <Fig key="y">{fmt.list(confirmed.map(String))}</Fig>, true],
        ]}
      />
      {!state.confirmed && (
        <Banner tone="warn" icon="calendar-x" title={t("places.notConfirmed", { year: String(year), place: name })} act={t("places.confirm", { year: String(year) })} onAct={onConfirm}>
          {t("places.notConfirmedBody", { year: String(year), place: name })}
        </Banner>
      )}
      {!named && (
        <Banner tone="warn" icon="calendar-x" title={t("places.noSet", { place: name })} role="note">
          {choices.length === 0 ? t("places.noSetCountry", { country: setOfPlace(place).country }) : t("places.noSetBody", { region: text(place["region"]) ?? "—" })}
        </Banner>
      )}
      {!named && choices.length > 0 && (
        <>
          <Field id={`pd-pl-cal-${String(place.id)}`} kind="select" label={t("start.pl.calendar")} value={pick === "" ? "0" : pick} onChange={setPick} options={choices.map((c, i) => [String(i), setLabel(c.region)] as [string, string])} />
          <Btns>
            <Btn icon="check" busy={busy} onClick={use}>
              {t("places.useCal")}
            </Btn>
          </Btns>
        </>
      )}
      {r.holidays === null ? (
        <P kind="small">{t("places.noCalendar")}</P>
      ) : !named ? null : missing.length > 0 ? (
        <Banner tone="info" icon="calendar-plus" title={t("places.missing", { year: String(year) }, missing.length)} act={t("places.fill")} onAct={busy ? undefined : onFill}>
          {fmt.list(missing.slice(0, 4).map((h) => `${h.name} (${fmt.day(h.day)})`))}
          {missing.length > 4 ? ` ${t("start.ck.more", {}, missing.length - 4)}` : ""}
        </Banner>
      ) : official === 0 ? (
        <P kind="small">{t("places.noOfficial", { year: String(year) })}</P>
      ) : null}
      {days.length === 0 ? (
        <Empty icon="calendar-x" title={t("places.noDays", { year: String(year) })} tone="neutral" />
      ) : (
        <Rows label={t("places.daysOf", { place: name, year: String(year) })}>
          {days.map((d) => {
            const source = sourceOf(d);
            const company = d["kind"] === "company";
            return (
              <Line
                key={String(d.id)}
                compact
                icon={company ? "building-2" : "flag"}
                iconTone={company ? "pos" : "neutral"}
                title={<Latin>{String(d["name"] ?? "")}</Latin>}
                meta={source === "calendar" ? t("places.src.calendar") : source === "typed" ? t("places.src.typed") : <Latin>{String(d["source"] ?? "")}</Latin>}
                chips={
                  <>
                    <MonoChip dir="auto">{fmt.day(dayOf(d["day"]) ?? "")}</MonoChip>
                    <Pill tone={company ? "pos" : "neutral"}>{t(company ? "places.kind.company" : "places.kind.holiday")}</Pill>
                  </>
                }
                btn={t("places.remove")}
                onBtn={busy ? undefined : () => onRemove(d)}
              />
            );
          })}
        </Rows>
      )}
      <Btns>
        <Btn icon="plus" onClick={onAdd}>
          {t("places.addDay")}
        </Btn>
        {state.confirmed ? <Pill tone="pos">{t("places.isConfirmed", { year: String(year) })}</Pill> : null}
      </Btns>
    </Card>
  );
}

function AddDay({ place, r, year, onClose, onAdded }: { place: Row; r: PlacesRead; year: number; onClose: () => void; onAdded: (reason: string) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const [form, setForm] = useState<DayForm>(EMPTY_DAY);
  const [tried, setTried] = useState(false);
  const name = String(place["name"] ?? "");
  const problems = dayProblems(form, daysOf(r.days, place.id, year), year);
  const err = (k: "name" | "day") => {
    if (!tried) return undefined;
    if (k === "name" && problems.includes("name")) return t(DAY_ERR.name);
    const p = problems.find((x) => x !== "name");
    return k === "day" && p !== undefined ? t(DAY_ERR[p], { year: String(year) }) : undefined;
  };
  const save = () => {
    setTried(true);
    if (problems.length > 0) return document.getElementById(problems[0] === "name" ? "pd-pl-n" : "pd-pl-d")?.focus();
    void run(async (d) => {
      const out = await addDay(d, place.id, form);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("places.added", { name: form.name.trim(), place: name }));
      onAdded(t("places.reason.added", { name: form.name.trim(), day: fmt.day(form.day), place: name }));
    });
  };
  const titleId = useId();
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t("places.addTo", { place: name })}</span>} sub={<Fig>{String(year)}</Fig>} icon="calendar-plus" onClose={onClose} tone="flat">
        <Field id="pd-pl-n" label={t("places.dayName")} req value={form.name} onChange={(v) => setForm({ ...form, name: v })} error={err("name")} />
        <Field id="pd-pl-d" type="date" label={t("places.day")} req dir="ltr" value={form.day} onChange={(v) => setForm({ ...form, day: v })} error={err("day")} />
        <Field
          id="pd-pl-k"
          kind="select"
          label={t("places.kind")}
          value={form.kind}
          onChange={(v) => setForm({ ...form, kind: v === "holiday" ? "holiday" : "company" })}
          options={[
            ["company", t("places.kind.company")],
            ["holiday", t("places.kind.holiday")],
          ]}
          hint={t(form.kind === "company" ? "places.kindHint.company" : "places.kindHint.holiday")}
        />
        <Btns layout="end">
          <Btn onClick={onClose}>{t("places.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t("places.add")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

/** D45: confirm a year, its days listed first (P2b-F13), each company day HR typed the year before offered to keep. */
function ConfirmYear({ place, r, year, onClose, onDone }: { place: Row; r: PlacesRead; year: number; onClose: () => void; onDone: (reason: string | null) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const name = String(place["name"] ?? "");
  const days = daysOf(r.days, place.id, year);
  const carried = carriedDays(r.days, place.id, year);
  // Ticked to begin with: a setup default, never a consent (P2b-D6). Nothing saves until Confirm.
  const [keep, setKeep] = useState<Record<string, boolean>>(() => Object.fromEntries(carried.map((c) => [c.day, true])));
  const missing = r.holidays === null ? [] : missingHolidays(place, r.holidays, r.days, year);
  const confirm = () =>
    void run(async (d) => {
      let added = 0;
      for (const c of carried.filter((one) => keep[one.day] === true)) {
        const out = await addDay(d, place.id, { name: c.name, day: c.day, kind: "company" });
        if (!out.ok) return toast(why(out.refusal), "danger");
        added += 1;
      }
      const out = await confirmYear(d, String(place.id), year);
      if (!out.ok) return toast(why(out.refusal), "danger");
      say(t("places.confirmedSaid", { year: String(year), place: name }));
      toast(t("places.confirmedSaid", { year: String(year), place: name }));
      onDone(added > 0 ? t("places.reason.kept", { year: String(year), place: name }) : null);
    });
  const titleId = useId();
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t("places.confirm", { year: String(year) })}</span>} sub={<Latin>{name}</Latin>} icon="calendar-check" onClose={onClose} tone="flat">
        <P>{t("places.confirmBody", { year: String(year), place: name })}</P>
        {missing.length > 0 && (
          <Banner tone="warn" icon="calendar-plus" role="note">
            {t("places.confirmMissing", {}, missing.length)}
          </Banner>
        )}
        {days.length === 0 ? (
          <Empty icon="calendar-x" title={t("places.noDays", { year: String(year) })} tone="warn" />
        ) : (
          <Rows label={t("places.daysOf", { place: name, year: String(year) })}>
            {days.map((d) => (
              <Line key={String(d.id)} compact icon={d["kind"] === "company" ? "building-2" : "flag"} iconTone="neutral" title={<Latin>{String(d["name"] ?? "")}</Latin>} chips={<MonoChip dir="auto">{fmt.day(dayOf(d["day"]) ?? "")}</MonoChip>} />
            ))}
          </Rows>
        )}
        {carried.length > 0 && (
          <fieldset className="pd-x-fieldset">
            <legend className="pd-x-legend">{t("places.regional")}</legend>
            <P kind="small">{t("places.regionalBody", { place: name })}</P>
            {carried.map((c) => (
              <Fragment key={c.day}>
                <Check id={`pd-pl-keep-${c.day}`} label={<Latin>{c.name}</Latin>} sub={t("places.keepSub", { day: fmt.day(c.day), was: fmt.day(c.was) })} on={keep[c.day] === true} onChange={() => setKeep({ ...keep, [c.day]: keep[c.day] !== true })} />
              </Fragment>
            ))}
          </fieldset>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("places.cancel")}</Btn>
          <Btn kind="pri" icon="check" busy={busy} onClick={confirm}>
            {t("places.confirm", { year: String(year) })}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}
