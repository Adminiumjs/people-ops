/**
 * Work patterns (comp D43, 1496-1517): every pattern with its working days,
 * week by week, its hours a day and how many people work it today; a sheet to
 * add one or change one.
 *
 * The comp's drafts nobody uses are real rows here: a pattern nobody works
 * reads "Not used yet" (F-D22). Saving a pattern people work changes how their
 * booked days count; the engine recounts only when HR runs a recount (B9), so
 * the save says so and offers the recount, with the reason filled in
 * (F-D23). Nothing is recounted behind HR's back.
 */
import { useId, useMemo, useState } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT } from "../../i18n/index.ts";
import { go, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Sheet, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Check, Empty, Field, Pill, Page, Row, Rows, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { changesDays, formOf, formProblems, HOURS, newForm, setWeeks, toggleDay, WEEKDAYS, type Pattern, type PatternForm, type Weekday } from "./patterns/model.ts";
import { readPatterns, savePattern } from "./patterns/reads.ts";
import { useHr } from "./store.ts";

/** Each weekday's short and long name in the person's language: 1 January 2024 was a Monday. */
function useWeekdays(): Record<Weekday, { short: string; long: string }> {
  const { locale } = useI18n();
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "short", timeZone: "UTC" });
    const long = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "long", timeZone: "UTC" });
    return Object.fromEntries(WEEKDAYS.map((d, i) => { const at = Date.UTC(2024, 0, 1 + i); return [d, { short: short.format(at), long: long.format(at) }]; })) as Record<Weekday, { short: string; long: string }>;
  }, [locale]);
}

export function Patterns() {
  const t = useDeskT();
  const fmt = useFmt();
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const names = useWeekdays();
  const read = useRead((d) => readPatterns(d, today), [today]);
  const [editing, setEditing] = useState<{ pattern: Pattern | null; form: PatternForm } | null>(null);
  if (read.state === "loading") return <Page desktopOnly main={<Skeleton height={360} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const patterns = read.value;
  const chips = (days: readonly Weekday[]) => WEEKDAYS.map((d) => <Pill key={d} tone={days.includes(d) ? "accent" : "neutral"}>{names[d].short}</Pill>);
  return (
    <Page
      desktopOnly
      main={
        <Card>
          {patterns.length === 0 ? (
            <Empty icon="calendar-clock" title={t("patterns.none")} tone="neutral" />
          ) : (
            <Rows>
              {patterns.map((p) => (
                <Row
                  key={String(p.id)}
                  icon={p.weeks.length > 1 ? "repeat" : "calendar-clock"}
                  iconTone={p.used > 0 ? "accent" : "neutral"}
                  title={<Latin>{p.name}</Latin>}
                  meta={`${p.used > 0 ? t("patterns.people", {}, p.used) : t("patterns.unused")} · ${t("patterns.hours", { hours: fmt.number(p.hours) }, p.hours)}`}
                  chips={p.weeks.length > 1 ? p.weeks.flatMap((w, i) => [<Pill key={`w${String(i)}`} tone="neutral">{t("patterns.week", { k: i === 0 ? "A" : "B" })}</Pill>, ...chips(w)]) : chips(p.weeks[0] ?? [])}
                  btn={t("patterns.edit")}
                  onBtn={() => setEditing({ pattern: p, form: formOf(p) })}
                />
              ))}
            </Rows>
          )}
          <Btns>
            <Btn icon="plus" onClick={() => setEditing({ pattern: null, form: newForm() })}>
              {t("patterns.add")}
            </Btn>
          </Btns>
          {editing !== null && (
            <PatternSheet
              pattern={editing.pattern}
              start={editing.form}
              names={names}
              onClose={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                read.reload();
              }}
            />
          )}
        </Card>
      }
    />
  );
}

export function PatternsSub() {
  const t = useDeskT();
  const { door } = useEnv();
  const zone = useZone();
  const read = useRead((d) => readPatterns(d, dayIn(door.now(), zone)), []);
  if (read.state !== "ready") return null;
  return <>{t("patterns.sub", {}, read.value.filter((p) => p.used > 0).length)}</>;
}

function PatternSheet({ pattern, start, names, onClose, onSaved }: { pattern: Pattern | null; start: PatternForm; names: Record<Weekday, { short: string; long: string }>; onClose: () => void; onSaved: () => void }) {
  const t = useDeskT();
  const titleId = useId();
  const [form, setForm] = useState<PatternForm>(start);
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const problems = formProblems(form);
  const set = (next: PatternForm) => (setRefused(null), setForm(next));
  const save = () => {
    if (problems.length > 0) {
      setShown(true);
      document.getElementById(problems[0] === "name" ? "pd-pt-name" : "pd-pt-w0-mon")?.focus();
      return;
    }
    void run(async (d) => {
      const out = await savePattern(d, pattern, form);
      if (out === null) return toast(t("patterns.nothing"));
      if (!out.out.ok) {
        const fields = Object.keys((out.out.refusal.details["fields"] as Record<string, unknown> | undefined) ?? {});
        return setRefused(out.out.refusal.code === "CONFLICT" || fields.includes("name") ? t("patterns.taken") : t("rules.refused"));
      }
      if (pattern !== null && pattern.used > 0 && changesDays(out.plan)) {
        useHr.setState({ recountAsk: { kind: "recount", reason: t("patterns.reason", { name: form.name.trim() }) } });
        toast(t("patterns.savedRecount"));
        onSaved();
        return go("recount");
      }
      toast(t("patterns.saved"));
      onSaved();
    });
  };
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{pattern === null ? t("patterns.new") : t("patterns.editTitle")}</span>} icon={pattern === null ? "plus" : "pencil"} onClose={onClose} tone="flat">
        <Field id="pd-pt-name" label={t("patterns.name")} req value={form.name} onChange={(v) => set({ ...form, name: v })} error={shown && problems.includes("name") ? t("patterns.nameErr") : undefined} />
        <Seg
          label={t("patterns.weeks")}
          options={[
            { label: t("patterns.same"), on: form.weeks.length === 1, onClick: () => set(setWeeks(form, 1)) },
            { label: t("patterns.alternating"), on: form.weeks.length === 2, onClick: () => set(setWeeks(form, 2)) },
          ]}
        />
        {form.weeks.map((w, i) => (
          <fieldset key={i} className="pd-x-fieldset">
            <legend className="pd-x-legend">{form.weeks.length > 1 ? t("patterns.week", { k: i === 0 ? "A" : "B" }) : t("patterns.working")}</legend>
            <div className="pd-x-checks-grid">
              {WEEKDAYS.map((d) => (
                <Check key={d} id={`pd-pt-w${String(i)}-${d}`} label={names[d].long} on={w.includes(d)} onChange={() => set(toggleDay(form, i, d))} />
              ))}
            </div>
          </fieldset>
        ))}
        {shown && problems.includes("days") && (
          <p className="pd-x-err" role="alert">
            {t("patterns.daysErr")}
          </p>
        )}
        <Field id="pd-pt-hours" kind="select" label={t("patterns.hoursField")} value={String(form.hours)} onChange={(v) => set({ ...form, hours: Number(v) })} options={[...new Set([...HOURS, form.hours])].sort((a, b) => a - b).map((h) => [String(h), String(h)] as [string, string])} />
        {pattern !== null && pattern.used > 0 && (
          <Banner tone="warn" icon="users">
            {t("patterns.inUse", {}, pattern.used)}
          </Banner>
        )}
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t("patterns.save")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}
