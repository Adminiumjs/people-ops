/**
 * A company closure (comp D46, 1539-1550; leave.md B12; R4).
 *
 * HR puts the closure's days on a place's calendar (company days), then
 * previews the engine's `closure` run for the year: each person's half days on
 * them, booked from annual leave, and who would go short. Nobody goes silently
 * negative: for each person short of days HR chooses to take the rest from
 * next year (lent, and the person is told) or to leave them out of the
 * closure. Never "record as unpaid" (R4). Each booked line can be taken back.
 *
 * Departures: the closure's days are saved before the preview (the engine
 * previews from the calendar), with a name; the comp's range calendar is two
 * date fields (as F-D4); see `progress-f.md`.
 */
import { useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { DateFig, Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, KV, P, Page, Pill, Row, Rows, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { UNDO_KEY } from "./close/model.ts";
import { chosen, failed, formProblems, newDays, open, posted, short, toApply, type ClosureForm, type ShortChoice } from "./closure/model.ts";
import { addClosure, bookClosure, previewClosure, readLatestClosure, readSetup, removeClosure, undoClosure, type Booked, type ClosureRead } from "./closure/reads.ts";

export function Closure() {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { door } = useEnv();
  const today = dayIn(door.now(), useZone());
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const setup = useRead((d) => readSetup(d), []);
  const latest = useRead((d) => readLatestClosure(d, year), [year]);
  const { busy, run } = useRun();
  const [form, setForm] = useState<ClosureForm>({ locationId: "", first: "", last: "", name: t("closure.defaultName") });
  const [tried, setTried] = useState(false);
  const [fresh, setFresh] = useState<ClosureRead | null>(null);
  const [choices, setChoices] = useState<Record<string, ShortChoice>>({});
  const [progress, setProgress] = useState<Booked | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [notUndone, setNotUndone] = useState<{ name: string; why: string }[]>([]);

  if (setup.state === "loading" || latest.state === "loading") return <Page wide desktopOnly main={<Skeleton height={360} />} side={<Skeleton height={240} />} />;
  if (setup.state === "failed") return <CantReach onRetry={setup.reload} />;
  if (latest.state === "failed") return <CantReach onRetry={latest.reload} />;
  const s = setup.value;
  const shown = fresh !== null && fresh.run.year === year ? fresh : latest.value;
  const locationId = form.locationId !== "" ? form.locationId : String(s.locations[0]?.id ?? "");
  const f = { ...form, locationId };
  const problems = formProblems(f, s.days);
  const adding = newDays(s.days, f);
  const placeName = (id: unknown) => String(s.locations.find((l) => String(l.id) === String(id))?.["name"] ?? "");
  const closures = s.closures.filter((c) => c.first.slice(0, 4) === String(year) || c.last.slice(0, 4) === String(year));
  const lines = shown?.lines ?? [];
  const using = open(lines);
  const shortLines = short(lines);
  const done = posted(lines);
  const errors = failed(lines);
  const unconfirmed = [...new Set(closures.map((c) => String(c.locationId)))].filter((id) => !s.confirmed.has(`${id}:${String(year)}`));
  const err = (p: "place" | "first" | "last" | "name") => {
    if (!tried) return undefined;
    if (p === "place" && problems.includes("place")) return t("closure.err.place");
    if (p === "first" && problems.includes("first")) return t("closure.err.first");
    if (p === "last" && (problems.includes("last") || problems.includes("order"))) return t(problems.includes("order") ? "closure.err.order" : "closure.err.last");
    if (p === "last" && problems.includes("year")) return t("closure.err.year");
    if (p === "name" && problems.includes("name")) return t("closure.err.name");
    return undefined;
  };
  const reset = () => (setFresh(null), setProgress(null), setChoices({}), setRefused(null), setNotUndone([]));

  const preview = () =>
    void run(async (d) => {
      setRefused(null);
      const out = await previewClosure(d, year);
      if (!out.ok) return setRefused(why(out.refusal));
      setFresh(out.value);
      setChoices({});
      setProgress(null);
      say(t("closure.previewed", { n: open(out.value.lines).length, s: short(out.value.lines).length }));
    });

  const add = () => {
    setTried(true);
    if (problems.length > 0) {
      document.getElementById(problems.includes("place") ? "pd-cl-l" : problems.includes("first") ? "pd-cl-f" : problems.includes("name") ? "pd-cl-n" : "pd-cl-t")?.focus();
      return;
    }
    void run(async (d) => {
      setRefused(null);
      const out = await addClosure(d, s.days, f);
      if (!out.ok) return setRefused(why(out.refusal));
      const bad = out.value.filter((m) => !m.ok).length;
      if (bad > 0) setRefused(t("closure.someNotAdded", {}, bad));
      setTried(false);
      setForm({ locationId, first: "", last: "", name: t("closure.defaultName") });
      setYear(Number(f.first.slice(0, 4)));
      toast(t("closure.added", {}, out.value.filter((m) => m.ok).length));
      setup.reload();
      const next = await previewClosure(d, Number(f.first.slice(0, 4)));
      if (next.ok) (setFresh(next.value), setChoices({}), setProgress(null));
      else setRefused(why(next.refusal));
    });
  };

  const book = () =>
    void run(async (d) => {
      if (shown === null) return;
      setRefused(null);
      const out = await bookClosure(d, shown.run.id, toApply(lines, choices), (p) => {
        setProgress(p);
        say(t("close.progress", { done: p.done, of: p.of }));
      });
      if (!out.ok) return setRefused(why(out.refusal));
      setProgress(out.value);
      toast(t("closure.booked", {}, out.value.done - out.value.failed.length - out.value.changed.length));
      setFresh((await readLatestClosure(d, year)) ?? null);
    });

  const undo = (which: readonly { id: string; name: string }[]) =>
    void run(async (d) => {
      if (shown === null || which.length === 0) return;
      const out = await undoClosure(d, shown.run.id, which);
      if (!out.ok) return setRefused(why(out.refusal));
      const names = new Map(which.map((l) => [l.id, l.name]));
      setNotUndone(out.value.refused.map((r) => ({ name: names.get(r.id) ?? "", why: UNDO_KEY[r.code] === undefined ? why(r) : t(UNDO_KEY[r.code]!, { days: fmt.units(Number((r.details as { shortBy?: unknown } | undefined)?.shortBy ?? 0)) }) })));
      toast(t("close.undo.done", {}, out.value.undone.length));
      setFresh((await readLatestClosure(d, year)) ?? null);
    });

  const remove = (index: number) =>
    void run(async (d) => {
      const closure = closures[index];
      if (closure === undefined) return;
      const out = await removeClosure(d, closure);
      if (!out.ok) return setRefused(why(out.refusal));
      toast(t("closure.removed"));
      setup.reload();
      reset();
    });

  const years = [thisYear, thisYear + 1];
  const main = (
    <>
      <Card title={t("closure.formTitle")} sub={t("closure.formSub")}>
        <Field id="pd-cl-l" kind="select" label={t("closure.place")} req value={locationId} onChange={(v) => setForm({ ...f, locationId: v })} error={err("place")} options={s.locations.map((l) => [String(l.id), String(l["name"] ?? "")] as [string, string])} />
        <Field id="pd-cl-f" type="date" label={t("closure.first")} req dir="ltr" value={f.first} onChange={(v) => setForm({ ...f, first: v, last: f.last === "" || f.last < v ? v : f.last })} error={err("first")} />
        <Field id="pd-cl-t" type="date" label={t("closure.last")} req dir="ltr" value={f.last} onChange={(v) => setForm({ ...f, last: v })} error={err("last")} />
        <Field id="pd-cl-n" label={t("closure.name")} req hint={t("closure.nameHint")} value={f.name} onChange={(v) => setForm({ ...f, name: v })} error={err("name")} />
        {f.first !== "" && f.last !== "" && !problems.includes("order") && (
          <KV
            items={[
              [t("closure.first"), <DateFig key="f">{fmt.day(f.first)}</DateFig>],
              [t("closure.last"), <DateFig key="l">{fmt.day(f.last)}</DateFig>],
              [t("closure.newDays"), String(adding.length), true],
            ]}
          />
        )}
        {tried && problems.includes("taken") && (
          <Banner tone="warn" icon="calendar-x">
            {t("closure.err.taken")}
          </Banner>
        )}
        <Btns layout="end">
          <Btn kind="pri" icon="calendar-plus" busy={busy} onClick={add}>
            {t("closure.add")}
          </Btn>
        </Btns>
      </Card>

      <Card title={t("closure.listTitle", { year })}>
        {closures.length === 0 ? (
          <P>{t("closure.listNone")}</P>
        ) : (
          <Rows>
            {closures.map((c, i) => (
              <Row
                key={`${String(c.locationId)}-${c.first}`}
                icon="calendar-off"
                iconTone="neutral"
                title={<Latin>{c.name}</Latin>}
                meta={`${placeName(c.locationId)} · ${c.first === c.last ? fmt.day(c.first) : `${fmt.day(c.first)} – ${fmt.day(c.last)}`}`}
                btn={done.length === 0 ? t("closure.remove") : undefined}
                onBtn={done.length === 0 ? () => remove(i) : undefined}
              />
            ))}
          </Rows>
        )}
        {done.length > 0 && closures.length > 0 && <P kind="small">{t("closure.removeAfterUndo")}</P>}
        {unconfirmed.length > 0 && (
          <Banner tone="warn" icon="calendar-clock" title={t("closure.unconfirmedTitle", { year })}>
            {t("closure.unconfirmed", { places: fmt.list(unconfirmed.map(placeName)) })}
          </Banner>
        )}
      </Card>
    </>
  );

  const side = (
    <Card title={t("closure.preview")} sub={shown === null ? t("closure.previewSub") : t("closure.counts", { n: using.length + done.length, s: shortLines.length })}>
      <Field id="pd-cl-y" kind="select" label={t("close.year")} value={String(year)} onChange={(v) => (reset(), setYear(Number(v)))} options={years.map((y) => [String(y), String(y)] as [string, string])} />
      {shown !== null && <P kind="small">{t("close.asOf", { when: fmt.dayTime(shown.run.at) })}</P>}
      {shown?.sampleSkipped !== null && shown?.sampleSkipped !== undefined && shown.sampleSkipped > 0 && (
        <Banner tone="neutral" icon="users">
          {t("close.sampleSkipped", {}, shown.sampleSkipped)}
        </Banner>
      )}
      {refused !== null && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {refused}
        </Banner>
      )}
      {shown !== null && using.length === 0 && done.length === 0 && errors.length === 0 && <Empty icon="calendar-check" title={t("closure.nobody", { year })} tone="neutral" />}
      {shortLines.length > 0 ? (
        <Banner tone="warn" icon="triangle-alert" title={t("closure.shortTitle")}>
          {t("closure.shortBody", { next: year + 1 })}
        </Banner>
      ) : (
        using.length > 0 && (
          <Banner tone="pos" icon="circle-check">
            {t("closure.enough")}
          </Banner>
        )
      )}
      {shortLines.length > 0 && (
        <Rows>
          {shortLines.map((l) => (
            <div key={l.id} className="pd-x-stack">
              <Row compact person={{ name: l.name }} title={<Latin>{l.name}</Latin>} meta={t("closure.needs", { n: fmt.units(l.units), l: fmt.units(l.units - l.shortBy) })} chips={<Pill tone="warn">{t("closure.shortBy", { n: fmt.units(l.shortBy) })}</Pill>} />
              <Seg
                label={t("closure.choiceFor", { name: l.name })}
                options={[
                  { label: t("closure.lend", { next: l.nextYear ?? year + 1 }), on: choices[l.id] === "lend", onClick: () => setChoices({ ...choices, [l.id]: "lend" }) },
                  { label: t("closure.out"), on: choices[l.id] === "out", onClick: () => setChoices({ ...choices, [l.id]: "out" }) },
                ]}
              />
            </div>
          ))}
        </Rows>
      )}
      {errors.length > 0 && (
        <Rows>
          {errors.map((l) => (
            <Row key={l.id} compact icon="circle-alert" iconTone="warn" title={<Latin>{l.name}</Latin>} meta={l.error ?? undefined} />
          ))}
        </Rows>
      )}
      {progress !== null && <P kind="strong">{t("close.progressLine", { done: progress.done, of: progress.of }, progress.of)}</P>}
      {progress !== null && progress.failed.length > 0 && (
        <Banner tone="warn" icon="circle-alert">
          {progress.failed.map((x) => why(x)).join(" ")}
        </Banner>
      )}
      <Btns layout="end">
        <Btn kind={using.length > 0 ? "sec" : "pri"} icon="eye" busy={busy && using.length === 0} onClick={preview}>
          {shown === null ? t("closure.previewBtn", { year }) : t("close.again")}
        </Btn>
        {using.length > 0 && (
          <Btn kind="pri" icon="check" busy={busy} disabled={!chosen(lines, choices) || toApply(lines, choices).length === 0} onClick={book}>
            {t("closure.book", {}, toApply(lines, choices).length)}
          </Btn>
        )}
      </Btns>
      {using.length > 0 && !chosen(lines, choices) && <P kind="small">{t("closure.chooseFirst")}</P>}
      {done.length > 0 && (
        <>
          <P kind="strong">{t("closure.bookedFor", {}, done.length)}</P>
          <Rows>
            {done.map((l) => (
              <Row key={l.id} compact title={<Latin>{l.name}</Latin>} meta={l.shortBy > 0 ? t("closure.lent", { n: fmt.units(l.shortBy), next: l.nextYear ?? year + 1 }) : fmt.units(l.units)} btn={t("close.undo.one")} onBtn={() => undo([l])} />
            ))}
          </Rows>
          <Btns layout="end">
            <Btn kind="danger" icon="undo-2" disabled={busy} onClick={() => undo(done)}>
              {t("close.undo.all", {}, done.length)}
            </Btn>
          </Btns>
        </>
      )}
      {notUndone.length > 0 && (
        <Rows>
          {notUndone.map((r, i) => (
            <Row key={`${r.name}-${String(i)}`} compact icon="circle-alert" iconTone="warn" title={<Latin>{r.name}</Latin>} meta={r.why} />
          ))}
        </Rows>
      )}
    </Card>
  );

  return <Page wide desktopOnly main={main} side={side} />;
}

export function ClosureSub() {
  const t = useDeskT();
  return <>{t("closure.sub")}</>;
}
