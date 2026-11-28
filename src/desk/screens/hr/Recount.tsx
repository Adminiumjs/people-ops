/**
 * Recount and change of terms (comp D52, 1603-1611; leave.md B9, B10).
 *
 * A recount shows each person's booked days as they were counted and as they
 * count now (after a day or a pattern changed); a change of terms shows each
 * person's allowance for the year before and after their terms changed. Both
 * are the engine's runs: the preview posts nothing, "Apply and tell each
 * person" posts each line with the reason HR wrote, which each person is
 * told, and each posted line can be taken back.
 *
 * The comp's banner names the day just added; this screen is reached from any
 * change, so the banner says what a recount does instead (F-D24). A day now
 * worked inside booked leave is listed for HR and never booked (B9).
 */
import { useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, P, Page, Pill, Row, Rows, Seg, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { UNDO_KEY } from "./close/model.ts";
import { KIND_KEY, KINDS, moving, reasonProblem, toApply, toUndo, unbookedOf, type RecountKind, type RecountView } from "./recount/model.ts";
import { apply, preview, readLatest, undo, type Applied, type RecountRead } from "./recount/reads.ts";
import { useHr } from "./store.ts";

export function Recount() {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const asked = useHr((s) => s.recountAsk);
  const [kind, setKind] = useState<RecountKind>(asked?.kind ?? "recount");
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [reason, setReason] = useState(asked?.reason ?? "");
  const [shownErr, setShownErr] = useState(false);
  const [fresh, setFresh] = useState<RecountRead | null>(null);
  const [progress, setProgress] = useState<Applied | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [notUndone, setNotUndone] = useState<{ name: string; why: string }[]>([]);
  const { busy, run } = useRun();
  const read = useRead((d) => readLatest(d, kind, year), [kind, year]);

  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={360} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const shown = fresh !== null && fresh.kind === kind && fresh.run.year === year ? fresh : read.value;
  const problem = reasonProblem(reason);
  const years = [Number(today.slice(0, 4)) - 1, Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1];
  const reset = () => (setFresh(null), setProgress(null), setRefused(null), setNotUndone([]));

  const doPreview = () =>
    void run(async (d) => {
      setRefused(null);
      const out = await preview(d, kind, year, reason);
      if (!out.ok) return setRefused(why(out.refusal));
      setFresh(out.value);
      setProgress(null);
      say(t("recount.previewed", { year }));
    });

  const doApply = () => {
    if (problem !== null) {
      setShownErr(true);
      document.getElementById("pd-rc-reason")?.focus();
      return;
    }
    void run(async (d) => {
      setRefused(null);
      const out = await apply(d, kind, year, reason, (p) => {
        setProgress(p);
        say(t("close.progress", { done: p.done, of: p.of }));
      });
      if (!out.ok) return setRefused(why(out.refusal));
      setFresh(out.value.read);
      setProgress(out.value.applied);
      useHr.setState({ recountAsk: null });
      toast(t("recount.applied", {}, out.value.applied.done));
    });
  };

  const doUndo = (lines: readonly RecountView[]) => {
    if (shown === null || lines.length === 0) return;
    void run(async (d) => {
      const out = await undo(d, shown.run.id, lines);
      if (!out.ok) return setRefused(why(out.refusal));
      const names = new Map(lines.map((l) => [l.id, l.name]));
      setNotUndone(out.value.refused.map((r) => ({ name: names.get(r.id) ?? "", why: UNDO_KEY[r.code] === undefined ? why(r) : t(UNDO_KEY[r.code]!, { days: fmt.units(Number((r.details as { shortBy?: unknown } | undefined)?.shortBy ?? 0)) }) })));
      toast(t("close.undo.done", {}, out.value.undone.length));
      setFresh((await readLatest(d, kind, year)) ?? null);
    });
  };

  const lines = shown === null ? [] : moving(shown.lines);
  const unbooked = shown === null ? [] : unbookedOf(shown.lines);
  const posted = shown === null ? [] : toUndo(shown.lines);
  const open = shown === null ? [] : toApply(shown.lines);
  const skipped = shown?.sampleSkipped ?? null;
  const fig = (units: number) => fmt.units(units);

  const cols = kind === "recount" ? [t("recount.col.name"), t("recount.col.days"), t("recount.col.before"), t("recount.col.after"), ""] : [t("recount.col.name"), t("recount.col.tier"), t("recount.col.before"), t("recount.col.after"), ""];
  const rows = lines.map((l) => ({
    key: l.id,
    cells: [
      { text: <Latin>{l.name}</Latin>, bold: true, person: { name: l.name }, ...(l.outcome === "done" ? { sub: t("close.done") } : l.outcome === "undone" ? { sub: t("close.undo.undone") } : l.outcome === "changed" ? { sub: t("close.changed") } : {}) },
      kind === "recount"
        ? { text: l.changes.length === 0 ? "—" : fmt.list(wholeDays(l.changes).map((c) => (c.part === null ? fmt.day(c.day) : `${fmt.day(c.day)} ${c.part === "am" ? t("recount.am") : t("recount.pm")}`))) }
        : { text: fmt.list(l.tiers.map((tier) => t(tier.tier === "statutory" ? "recount.tier.statutory" : tier.tier === "extra" ? "recount.tier.extra" : "recount.tier.all"))), ...(l.closed && l.into !== null ? { sub: t("recount.into", { year: l.into }) } : {}) },
      { text: fig(l.before), mono: true },
      { text: fig(l.after), mono: true, bold: true, ...(l.shortBy > 0 ? { sub: t("recount.short", { days: fig(l.shortBy) }), tone: "warn" as const } : {}) },
      l.outcome === "done" ? { text: "", btn: t("close.undo.one"), onBtn: () => doUndo([l]), end: true } : { text: "" },
    ],
  }));

  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          <Card>
            <Seg label={t("recount.what")} options={KINDS.map((k) => ({ label: t(KIND_KEY[k]), on: kind === k, onClick: () => (reset(), setKind(k)) }))} />
            <Banner tone="info" icon={kind === "recount" ? "calendar-plus" : "file-pen"} title={t(kind === "recount" ? "recount.about.recountTitle" : "recount.about.termsTitle")}>
              {t(kind === "recount" ? "recount.about.recount" : "recount.about.terms")}
            </Banner>
            <Field id="pd-rc-year" kind="select" label={t("close.year")} value={String(year)} onChange={(v) => (reset(), setYear(Number(v)))} options={years.map((y) => [String(y), String(y)] as [string, string])} />
            {shown !== null && <P kind="small">{t("close.asOf", { when: fmt.dayTime(shown.run.at) })}</P>}
            {skipped !== null && skipped > 0 && (
              <Banner tone="neutral" icon="users">
                {t("close.sampleSkipped", {}, skipped)}
              </Banner>
            )}
            <Btns layout="end">
              <Btn kind={shown === null ? "pri" : "sec"} icon="eye" busy={busy} onClick={doPreview}>
                {shown === null ? t("recount.preview", { year }) : t("close.again")}
              </Btn>
            </Btns>
          </Card>
          {refused !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused}
            </Banner>
          )}
          {shown !== null && (
            <Card title={t("recount.affected", {}, lines.length)} sub={shown.reason === null ? undefined : t("recount.reasonWas", { reason: shown.reason })}>
              {lines.length === 0 ? (
                <Empty icon="circle-check" title={t("recount.none", { year })} tone="neutral" />
              ) : (
                <Table minWidth={600} cols={cols} rows={rows} />
              )}
              {progress !== null && <P kind="strong">{t("close.progressLine", { done: progress.done, of: progress.of }, progress.of)}</P>}
              {progress !== null && progress.changed.length > 0 && <Banner tone="warn" icon="refresh-cw">{t("recount.changedSince", {}, progress.changed.length)}</Banner>}
              {open.length > 0 && (
                <>
                  <Field id="pd-rc-reason" kind="area" label={t("recount.reason")} req value={reason} onChange={(v) => (setShownErr(false), setReason(v))} hint={t("recount.reasonHint")} error={shownErr && problem !== null ? t(problem === "long" ? "recount.reasonLong" : "recount.reasonErr") : undefined} />
                  <Btns layout="end">
                    <Btn kind="pri" icon="send" busy={busy} onClick={doApply}>
                      {t("recount.apply")}
                    </Btn>
                  </Btns>
                </>
              )}
              {posted.length > 0 && (
                <Btns layout="end">
                  <Btn kind="danger" icon="undo-2" disabled={busy} onClick={() => doUndo(posted)}>
                    {t("close.undo.all", {}, posted.length)}
                  </Btn>
                </Btns>
              )}
            </Card>
          )}
          {notUndone.length > 0 && (
            <Card title={t("close.undo.refused")}>
              <Rows>
                {notUndone.map((r, i) => (
                  <Row key={`${r.name}-${String(i)}`} compact icon="circle-alert" iconTone="warn" title={<Latin>{r.name}</Latin>} meta={r.why} />
                ))}
              </Rows>
            </Card>
          )}
          {unbooked.length > 0 && (
            <Card title={t("recount.unbooked")} sub={t("recount.unbookedSub")} icon="calendar-x" iconTone="warn">
              <Rows>
                {unbooked.map((u) => (
                  <Row key={u.name} compact title={<Latin>{u.name}</Latin>} chips={u.days.map((d) => <Pill key={d} tone="warn">{fmt.day(d)}</Pill>)} />
                ))}
              </Rows>
            </Card>
          )}
        </>
      }
    />
  );
}

/** Both halves of a day become the day alone. */
function wholeDays(changes: readonly { day: string; part: "am" | "pm" }[]): { day: string; part: "am" | "pm" | null }[] {
  const out: { day: string; part: "am" | "pm" | null }[] = [];
  for (const c of changes) {
    const twin = out.find((o) => o.day === c.day && o.part !== null && o.part !== c.part);
    if (twin !== undefined) twin.part = null;
    else if (!out.some((o) => o.day === c.day && o.part === null)) out.push({ day: c.day, part: c.part });
  }
  return out;
}

export function RecountSub() {
  const t = useDeskT();
  return <>{t("recount.sub")}</>;
}
