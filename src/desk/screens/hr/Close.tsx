/**
 * Close the year (comp D48-D49, 1570-1588) and its notices log (D50,
 * 1589-1597).
 *
 * The preview is the engine's `close` run: four groups, the people HR must act
 * on first (P2b-D1), each line as the server worked it out. Apply goes a few
 * people at a time and can stop between them; it opens only once the year has
 * ended everywhere, which the server judges (P2b-F10). Lines that moved since
 * the preview are named from the run's own answer (P2b-F16).
 *
 * Once lines are posted, each can be taken back, or the whole close at once
 * (newest first, as the server goes); a refusal says why for that person
 * (F-D20). A person whose days the close held gets "Send a fresh notice" for
 * those days (B7), and a line whose notice is not proved says why (B6). How
 * many sample people the preview left out is said when the engine says it
 * (S27 d), so a demo install is never silently empty.
 */
import { useEffect, useId, useRef, useState } from "react";

import type { DeskDoor } from "../../door.ts";
import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, MonoChip, P, Page, Pill, Row, Rows, Stats, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { GROUP_KEY, GROUP_ORDER, GROUP_TONE, groupsOf, heldLots, isMissing, MISSING_KEY, NOTICE_KEY, NOTICE_TONE, TILE_ORDER, toApply, toUndo, UNDO_KEY, type CloseView, type NoticeView } from "./close/model.ts";
import { applyClose, freshNotices, previewClose, readLatestClose, readNotices, undoClose, type ApplyProgress, type CloseRead } from "./close/reads.ts";
import { hrOf } from "./people/reads.ts";
import { useHr } from "./store.ts";

/** The year to close: last year until October, this year from then (when its preview starts to matter). */
const defaultYear = (today: string): number => (Number(today.slice(5, 7)) >= 10 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1);

function useCloseYear(): [number, (y: number) => void, string] {
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const year = useHr((s) => s.closeYear) ?? defaultYear(today);
  return [year, (y) => useHr.setState({ closeYear: y }), today];
}

export function CloseYear() {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const [year, setYear, today] = useCloseYear();
  const read = useRead((d) => readLatestClose(d, year), [year]);
  const [fresh, setFresh] = useState<CloseRead | null>(null);
  /** The fresh notices sent from this page, by line: the last day each person can take the days. */
  const [sentTo, setSentTo] = useState<Readonly<Record<string, string>>>({});
  const [progress, setProgress] = useState<ApplyProgress | null>(null);
  const [state, setState] = useState<"ready" | "running" | "stopped" | "finished">("ready");
  const [refused, setRefused] = useState<string | null>(null);
  const [notUndone, setNotUndone] = useState<{ name: string; why: string }[]>([]);
  // After a preview the screen draws a new layout: focus goes on to its "Preview again", never back to the page.
  const againId = useId();
  const [refocus, setRefocus] = useState(false);
  useEffect(() => {
    if (!refocus) return;
    setRefocus(false);
    document.getElementById(againId)?.focus();
  }, [refocus, againId]);
  const stop = useRef(false);
  const { busy, run } = useRun();

  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={360} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const shown = fresh !== null && fresh.run.year === year ? fresh : read.value;
  const over = today > `${String(year)}-12-31`;
  const years = [Number(today.slice(0, 4)) - 1, Number(today.slice(0, 4))];

  const preview = () =>
    void run(async (d) => {
      setRefused(null);
      const out = await previewClose(d, year);
      if (!out.ok) return setRefused(why(out.refusal));
      setFresh(out.value);
      setProgress(null);
      setState("ready");
      setRefocus(true);
      say(t("close.previewed", { year }));
    });

  const apply = () => {
    if (shown === null) return;
    const lines = toApply(shown.lines);
    stop.current = false;
    setState("running");
    setRefused(null);
    void run(async (d) => {
      const out = await applyClose(d, shown.run.id, lines, (p) => {
        setProgress(p);
        say(t("close.progress", { done: p.done, of: p.of }));
      }, () => stop.current);
      if (!out.ok) {
        setState("ready");
        return setRefused(out.refusal.code === "LEAVE_YEAR_NOT_OVER" ? t("close.notOver", { year }) : why(out.refusal));
      }
      setProgress(out.value);
      const finished = out.value.done >= out.value.of;
      setState(finished ? "finished" : "stopped");
      toast(finished ? t("close.finished", { year }) : t("close.stopped"));
      await reread(d);
    });
  };

  const reread = async (d: DeskDoor) => setFresh((await readLatestClose(d, year)) ?? null);

  const undo = (lines: readonly CloseView[]) => {
    if (shown === null || lines.length === 0) return;
    void run(async (d) => {
      setRefused(null);
      const out = await undoClose(d, shown.run.id, lines);
      if (!out.ok) return setRefused(why(out.refusal));
      const names = new Map(lines.map((l) => [l.id, l.name]));
      setNotUndone(
        out.value.refused.map((r) => {
          const key = UNDO_KEY[r.code];
          const short = Number((r.details as { shortBy?: unknown } | undefined)?.shortBy ?? 0);
          return { name: names.get(r.id) ?? "", why: key === undefined ? r.message : t(key, { days: fmt.units(short) }) };
        }),
      );
      setProgress(null);
      setState("ready");
      toast(t("close.undo.done", {}, out.value.undone.length));
      await reread(d);
    });
  };

  const sendFresh = (line: CloseView) =>
    void run(async (d) => {
      setRefused(null);
      const out = await freshNotices(d, heldLots(line));
      if (!out.ok) return setRefused(out.refusal.code === "LEAVE_SAMPLE_PERSON" ? t("close.notice.sample") : out.refusal.code === "LEAVE_NOT_HELD" ? t("close.fresh.notHeld", { name: line.name }) : why(out.refusal));
      const last = out.value.map((n) => n.take_by).sort().at(-1);
      toast(t("close.fresh.sent", { name: line.name, date: last === undefined ? "" : fmt.day(last) }));
      if (last !== undefined) setSentTo((was) => ({ ...was, [line.id]: last }));
      await reread(d);
    });

  const yearPick = (
    <Field id="pd-yc-year" kind="select" label={t("close.year")} value={String(year)} onChange={(v) => (setFresh(null), setProgress(null), setState("ready"), setYear(Number(v)))} options={years.map((y) => [String(y), String(y)] as [string, string])} />
  );

  if (shown === null)
    return (
      <Page
        wide
        desktopOnly
        main={
          <Card>
            {yearPick}
            <Empty icon="calendar-check" title={t("close.none", { year })} tone="neutral">
              {t("close.noneBody")}
            </Empty>
            {refused !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {refused}
              </Banner>
            )}
            <Btns layout="end">
              <Btn icon="mail" onClick={() => go("notices")}>
                {t("close.log")}
              </Btn>
              <Btn kind="pri" icon="eye" busy={busy} onClick={preview}>
                {t("close.preview", { year })}
              </Btn>
            </Btns>
          </Card>
        }
      />
    );

  const groups = groupsOf(shown.lines);
  const left = toApply(shown.lines);
  const done = shown.lines.filter((l) => l.outcome === "done").length;
  const changed = shown.lines.filter((l) => l.outcome === "changed" || (progress?.changed.includes(l.id) ?? false));
  const errors = shown.lines.filter((l) => l.outcome === "error");
  const posted = toUndo(shown.lines);
  const held = shown.lines.filter((l) => heldLots(l).length > 0);
  const skipped = shown.sampleSkipped;
  const chips = (l: CloseView) => (
    <>
      <MonoChip>{t("close.left", { days: fmt.units(l.left) })}</MonoChip>
      {l.carry > 0 && l.until !== null && <Pill tone="pos">{t("close.carryTo", { days: fmt.units(l.carry), date: fmt.day(l.until) })}</Pill>}
      {l.lapse > 0 && <Pill tone="warn">{t("close.wouldLapse", { days: fmt.units(l.lapse) })}</Pill>}
      {l.held > 0 && <Pill tone={l.group === "away" ? "neutral" : "info"}>{t("close.stayUsable", { days: fmt.units(l.held) })}</Pill>}
      {l.noticeDueBy !== null && l.group === "noNotice" && <Pill tone="info">{t(l.noticeDueBy < today ? "close.noticeWasDue" : "close.noticeDue", { date: fmt.day(l.noticeDueBy) })}</Pill>}
      {l.group === "noNotice" && isMissing(l.noticeMissing) && <Pill tone="neutral">{t(MISSING_KEY[l.noticeMissing])}</Pill>}
      {l.atHoldLimit && <Pill tone="danger">{t("close.atLimit")}</Pill>}
      {l.outcome === "done" && <Pill tone="pos">{t("close.done")}</Pill>}
      {l.outcome === "undone" && <Pill tone="neutral">{t("close.undo.undone")}</Pill>}
    </>
  );

  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          <Card>
            {yearPick}
            <Stats min={170} items={TILE_ORDER.map((g) => ({ label: t(GROUP_KEY[g]), value: String(groups[g].lines.length), sub: fmt.units(groups[g].units), tone: GROUP_TONE[g] }))} />
            <P>{t("close.rule")}</P>
            <P kind="small">{t("close.asOf", { when: fmt.dayTime(shown.run.at) })}</P>
            {skipped !== null && skipped > 0 && (
              <Banner tone="neutral" icon="users">
                {t("close.sampleSkipped", {}, skipped)}
              </Banner>
            )}
            {!over && (
              <Banner tone="info" icon="calendar-clock">
                {t("close.notOver", { year })}
              </Banner>
            )}
            {refused !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {refused}
              </Banner>
            )}
            {progress !== null && (
              <div className="pd-x-progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.of} aria-valuenow={progress.done} aria-label={t("close.progress", { done: progress.done, of: progress.of })}>
                <span style={{ inlineSize: `${String(progress.of === 0 ? 100 : (100 * progress.done) / progress.of)}%` }} />
              </div>
            )}
            {progress !== null && <P kind="strong">{t("close.progressLine", { done: progress.done, of: progress.of }, progress.of)}</P>}
            {state === "finished" && (
              <Banner tone="pos" icon="circle-check" title={t("close.finishedTitle")} role="status">
                {t("close.finished", { year })}
              </Banner>
            )}
            {state === "stopped" && (
              <Banner tone="neutral" icon="circle-stop" role="status">
                {t("close.stopped")}
              </Banner>
            )}
            <Btns layout="end">
              <Btn icon="mail" onClick={() => go("notices")}>
                {t("close.log")}
              </Btn>
              <Btn id={againId} icon="eye" busy={busy && state !== "running"} disabled={state === "running"} onClick={preview}>
                {t("close.again")}
              </Btn>
              {state !== "running" && posted.length > 0 && (
                <Btn kind="danger" icon="undo-2" disabled={busy} onClick={() => undo(posted)}>
                  {t("close.undo.all", {}, posted.length)}
                </Btn>
              )}
              {state === "running" ? (
                <Btn icon="circle-stop" onClick={() => (stop.current = true)}>
                  {t("close.stop")}
                </Btn>
              ) : (
                left.length > 0 && (
                  <Btn kind="pri" icon="play" disabled={!over} onClick={apply}>
                    {done > 0 ? t("close.continue") : t("close.apply")}
                  </Btn>
                )
              )}
            </Btns>
          </Card>
          {changed.length > 0 && (
            <Card title={t("close.changed")} sub={t("close.changedSub")}>
              <Rows>
                {changed.map((l) => (
                  <Row key={l.id} compact title={<Latin>{l.name}</Latin>} chips={chips(l)} />
                ))}
              </Rows>
            </Card>
          )}
          {notUndone.length > 0 && (
            <Card title={t("close.undo.refused")} sub={t("close.undo.refusedSub")}>
              <Rows>
                {notUndone.map((r, i) => (
                  <Row key={`${r.name}-${String(i)}`} compact icon="circle-alert" iconTone="warn" title={<Latin>{r.name}</Latin>} meta={r.why} />
                ))}
              </Rows>
            </Card>
          )}
          {held.length > 0 && (
            <Card title={t("close.fresh.title")} sub={t("close.fresh.sub")} icon="mail" iconTone="info">
              <Rows>
                {held.map((l) => (
                  <Row
                    key={l.id}
                    compact
                    person={{ name: l.name }}
                    title={<Latin>{l.name}</Latin>}
                    chips={
                      <>
                        <Pill tone="info">{t("close.stayUsable", { days: fmt.units(l.held) })}</Pill>
                        {sentTo[l.id] !== undefined && <Pill tone="pos">{t("close.fresh.sentPill", { date: fmt.day(sentTo[l.id]) })}</Pill>}
                      </>
                    }
                    btn={sentTo[l.id] === undefined ? t("close.fresh.send") : undefined}
                    onBtn={() => sendFresh(l)}
                  />
                ))}
              </Rows>
            </Card>
          )}
          {errors.length > 0 && (
            <Card title={t("close.errors")}>
              <Rows>
                {errors.map((l) => (
                  <Row key={l.id} compact icon="circle-alert" iconTone="danger" title={<Latin>{l.name}</Latin>} meta={l.error ?? undefined} />
                ))}
              </Rows>
            </Card>
          )}
          {GROUP_ORDER.map((g) =>
            groups[g].lines.length === 0 ? null : (
              <Card key={g} title={t(GROUP_KEY[g])} badge={`${String(groups[g].lines.length)} · ${fmt.units(groups[g].units)}`} badgeTone={GROUP_TONE[g]}>
                <Rows>
                  {groups[g].lines.map((l) => (
                    <Row key={l.id} compact person={{ name: l.name }} title={<Latin>{l.name}</Latin>} chips={chips(l)} {...(l.outcome === "done" && state !== "running" ? { btn: t("close.undo.one"), onBtn: () => undo([l]) } : {})} />
                  ))}
                </Rows>
              </Card>
            ),
          )}
          {shown.lines.length === 0 && (
            <Card>
              <Empty icon="circle-check" title={t("close.empty", { year })} tone="neutral" />
            </Card>
          )}
        </>
      }
    />
  );
}

/** "2026 · preview as of …", or the year alone before a preview. */
export function CloseSub() {
  const t = useDeskT();
  const [year] = useCloseYear();
  return <>{t("close.sub", { year })}</>;
}

/** The notices log (D50): every yearly notice of the year, the text as sent, and when it was seen (P2b-F17). */
export function NoticesLog() {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const [year] = useCloseYear();
  const read = useRead((d) => readNotices(d, year), [year]);
  const [open, setOpen] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={360} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const notices = read.value;
  const sel: NoticeView | null = notices.find((n) => n.id === open) ?? notices.find((n) => n.state === "failed") ?? notices[0] ?? null;
  const count = (s: NoticeView["state"]) => notices.filter((n) => n.state === s).length;
  const send = (n: NoticeView) =>
    void run(async (d) => {
      const out = await hrOf(d).sendNotice(n.id);
      if (!out.ok) return setRefused(out.refusal.code === "LEAVE_SAMPLE_PERSON" ? t("close.notice.sample") : why(out.refusal));
      setRefused(null);
      toast(t("close.notice.sentNow", { name: n.name }));
      read.reload();
    });
  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          <Card>
            <Stats min={110} items={(["seen", "sent", "failed", "due"] as const).map((s) => ({ label: t(NOTICE_KEY[s]), value: String(count(s)), tone: NOTICE_TONE[s] === "info" ? "info" : NOTICE_TONE[s] }))} />
          </Card>
          <Card>
            {notices.length === 0 ? (
              <Empty icon="mail" title={t("close.notice.none", { year })} tone="neutral" />
            ) : (
              <Table
                minWidth={520}
                cols={[t("close.notice.to"), t("close.notice.days"), t("close.notice.sentCol"), t("close.notice.state"), ""]}
                rows={notices.map((n) => ({
                  key: n.id,
                  cells: [
                    { text: <Latin>{n.name}</Latin>, bold: true, person: { name: n.name }, ...(n.kind === "fresh" ? { sub: t("close.notice.fresh") } : {}) },
                    { text: fmt.units(n.atRisk), mono: true },
                    { text: n.sentAt === null ? "—" : fmt.day(n.sentAt), mono: true },
                    { text: t(NOTICE_KEY[n.state]), tone: NOTICE_TONE[n.state] },
                    { text: "", btn: t("close.notice.text"), onBtn: () => setOpen(n.id), end: true },
                  ],
                }))}
              />
            )}
          </Card>
        </>
      }
      side={
        sel === null ? undefined : (
          <Card title={sel.state === "due" ? t("close.notice.toSend") : t("close.notice.asSent")} sub={<Latin>{sel.name}</Latin>}>
            {sel.text !== null && <blockquote className="pd-x-quote">{sel.text}</blockquote>}
            <P kind="small">
              {sel.sentAt === null ? t("close.notice.notSent") : t("close.notice.sentAt", { when: fmt.dayTime(sel.sentAt) })}
              {sel.seenAt !== null && ` · ${t("close.notice.seenAt", { when: fmt.dayTime(sel.seenAt) })}`}
            </P>
            {sel.state === "failed" && (
              <Banner tone="danger" icon="circle-alert">
                {t("close.notice.bounced", { name: sel.name })}
              </Banner>
            )}
            {refused !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {refused}
              </Banner>
            )}
            {sel.state === "due" && (
              <Btns layout="end">
                <Btn kind="pri" icon="send" busy={busy} onClick={() => send(sel)}>
                  {t("close.notice.sendNow")}
                </Btn>
              </Btns>
            )}
          </Card>
        )
      }
    />
  );
}

export function NoticesSub() {
  const t = useDeskT();
  const [year] = useCloseYear();
  return <>{t("close.notice.sub", { year })}</>;
}
