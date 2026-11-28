/**
 * My time off (comp E30, E31, E33; markup 570-636, script 1536-1586): every
 * request of the person's own, upcoming first, each opening on its story and
 * the moves still open to it.
 *
 * THE CLIENT DECIDES NOTHING. The pill is the stored state, the story is the
 * events the server wrote, and who acted is the part they acted in (the server
 * stores no name a person may read). A move is offered from the stored state
 * as the verb judges it, and its answer, or refusal, is the server's.
 */
import { useId, useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../env.tsx";
import { useFmt, useZone } from "../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../i18n/index.ts";
import type { LeaveQuote } from "../leave.ts";
import { go, openOverlay, say, toast, useDesk, wrote } from "../store.ts";
import { dayIn, addDays, type Day } from "../time.ts";
import { Icon, Skeleton } from "../ui.tsx";
import { dayOf, type Row } from "../wire.ts";
import { requestCode } from "./home/model.ts";
import { SectionFailed } from "./home/parts.tsx";
import { RangeCount, RangePicker, useLiveQuote } from "./RangePicker.tsx";
import { NO_PICK, NO_MARKS, summaryOf, type DayPick } from "./request/model.ts";
import { readDayMarks } from "./request/reads.ts";
import { groupsOf, movesOf, pillOf, storyOf, tintOf, waitingOf, wroteOf, type Pill, type StoryItem, type Who } from "./timeoff/model.ts";
import { askBackEarly, askChange, askGiveUp, cancelRequest, overlapsItself, quoteChange, readMyTimeOff, typeCodeOf, type MyTimeOff } from "./timeoff/reads.ts";
import { typeWord } from "../typeWord.ts";

const PILL: Record<Pill, DeskKey> = {
  pending: "timeoff.s.pending",
  approved: "timeoff.s.approved",
  taken: "timeoff.s.taken",
  cancelled: "timeoff.s.cancelled",
  declined: "timeoff.s.declined",
  withdrawn: "timeoff.s.withdrawn",
  change: "timeoff.s.change",
  giveUp: "timeoff.s.giveUp",
  reported: "timeoff.s.reported",
  recorded: "timeoff.s.recorded",
};
const WHO: Record<Who, DeskKey> = { manager: "timeoff.who.manager", hr: "timeoff.who.hr", cover: "timeoff.who.cover", next: "timeoff.who.next", decider: "timeoff.who.decider" };
const WROTE: Record<Who, DeskKey> = { manager: "timeoff.wrote.manager", hr: "timeoff.wrote.hr", cover: "timeoff.wrote.other", next: "timeoff.wrote.other", decider: "timeoff.wrote.other" };

/** The request moved on since it was read: a stale `seen`, or a move its card no longer offers (S20). */
const looksAgain = (code: string): boolean => code === "LEAVE_MOVED" || code === "WRITE_CONFLICT" || code === "LEAVE_NOT_DECIDER";

export function TimeOff() {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const mine = useRead((d) => readMyTimeOff(d, me), [me.employee.id, stamp]);

  return (
    <div className="pd-to">
      <div className="pd-to-top">
        <button type="button" className="pd-to-primary" onClick={() => go("request")}>
          <Icon name="calendar-plus" size={16} />
          {t("home.btn.request")}
        </button>
        <button type="button" className="pd-to-secondary" onClick={() => openOverlay({ kind: "balance" })}>
          <Icon name="info" size={16} />
          {t("home.bal.why")}
        </button>
      </div>
      {mine.state === "loading" ? (
        <Skeleton height={180} />
      ) : mine.state === "failed" ? (
        <SectionFailed onRetry={mine.reload} />
      ) : (
        <Lists mine={mine.value} today={today} onMoved={mine.reload} />
      )}
    </div>
  );
}

function Lists({ mine, today, onMoved }: { mine: MyTimeOff; today: Day; onMoved: () => void }) {
  const t = useDeskT();
  const { upcoming, past } = groupsOf(mine.requests, today);
  if (upcoming.length === 0 && past.length === 0)
    return (
      <div className="pd-h-empty">
        <span className="pd-h-ic pd-h-ic--muted">
          <Icon name="tent-tree" size={17} />
        </span>
        <span>
          <span className="pd-h-empty-title">{t("timeoff.empty")}</span>
          <span className="pd-h-empty-body">{t("timeoff.emptyBody")}</span>
        </span>
      </div>
    );
  const section = (key: DeskKey, rows: Row[]) =>
    rows.length > 0 && (
      <section className="pd-to-group">
        <h2 className="pd-to-eyebrow">{t(key)}</h2>
        {rows.map((row) => (
          <RequestRow key={String(row.id)} row={row} mine={mine} today={today} onMoved={onMoved} />
        ))}
      </section>
    );
  return (
    <>
      {section("timeoff.upcoming", upcoming)}
      {section("timeoff.past", past)}
    </>
  );
}

function StoryList({ items }: { items: readonly StoryItem[] }) {
  const t = useDeskT();
  const fmt = useFmt();
  return (
    <ol className="pd-sn-line pd-to-story">
      {items.map((item, index) => (
        <li key={index} className="pd-sn-event">
          {index < items.length - 1 && <span aria-hidden="true" className={`pd-sn-rail${item.kind === "done" ? " pd-sn-rail--done" : ""}`} />}
          <span aria-hidden="true" className={`pd-sn-dot${item.kind === "done" ? " pd-sn-dot--done" : item.kind === "now" ? " pd-sn-dot--now" : ""}`} />
          <div className="pd-sn-event-title">{t(item.key, { who: item.who === undefined ? "" : t(WHO[item.who]), n: item.step ?? 1 })}</div>
          {item.at != null && <div className="pd-sn-event-meta">{fmt.dayNear(item.at)}</div>}
        </li>
      ))}
    </ol>
  );
}

export interface RequestRowProps {
  row: Row;
  mine: MyTimeOff;
  today: Day;
  onMoved: () => void;
  /** Open from the start (tests and the preview). */
  open?: boolean;
}

export function RequestRow({ row, mine, today, onMoved, open: startOpen = false }: RequestRowProps) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const panelId = useId();
  const [open, setOpen] = useState(startOpen);
  const [form, setForm] = useState<"cancel" | "change" | "back" | "giveUp" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, run } = useRun();

  const code = typeCodeOf(row, mine.types);
  const typeRow = mine.types.find((ty) => String(ty.id) === String(row["leave_type_id"]));
  const typeName = typeRow === undefined ? "" : (typeWord(t, typeRow["code"], typeRow["name"]) ?? "");
  const pill = pillOf(row, today);
  const first = dayOf(row["first_day"]) ?? "";
  const last = dayOf(row["last_day"]) ?? "";
  const story = storyOf(row, mine.events, today);
  const wroteBy = wroteOf(row, mine.events);
  const moves = movesOf(row, today, code);
  const waiting = waitingOf(row);

  const refused = (code: string, message: string) => {
    if (code === "LEAVE_SAMPLE_PERSON") setProblem(t("home.refused.sample"));
    else if (looksAgain(code)) {
      setProblem(t("home.refused.moved"));
      onMoved();
    } else setProblem(message);
  };

  const cancel = async () => {
    setProblem(null);
    const result = await run((d) => cancelRequest(d, row));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal.code, why(result.refusal));
    setForm(null);
    toast(t("timeoff.cancel.done"));
    wrote();
  };

  return (
    <div className="pd-to-row">
      <button type="button" className="pd-to-head" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((was) => !was)}>
        <span aria-hidden="true" className="pd-to-dot" style={{ background: tintOf(code) }} />
        <span className="pd-to-what">
          <span className="pd-to-range">{first === last ? fmt.dayNear(first) : t("home.next.range", { from: fmt.dayNear(first), to: fmt.dayNear(last) })}</span>
          <span className="pd-to-type">{typeName}</span>
        </span>
        <span className="pd-to-units">{fmt.units(row["units"])}</span>
        <span dir="ltr" className="pd-to-code">
          {requestCode(row)}
        </span>
        <span className={`pd-to-pill pd-to-pill--${pill}`}>{t(PILL[pill])}</span>
        <span className={`pd-to-chev${open ? " pd-to-chev--open" : ""}`}>
          <Icon name="chevron-down" size={16} />
        </span>
      </button>
      {open && (
        <div id={panelId} className="pd-to-panel">
          <StoryList items={story} />
          {wroteBy !== null && (
            <figure className="pd-to-wrote">
              <figcaption className="pd-to-wrote-by">{t(WROTE[wroteBy.who])}</figcaption>
              <blockquote className="pd-to-wrote-words" dir="auto">
                {wroteBy.words}
              </blockquote>
            </figure>
          )}
          {waiting !== null && (
            <p role="status" className="pd-to-waiting">
              <Icon name="clock-4" size={15} />
              {t(waiting === "giveUp" ? "timeoff.giveUp.waiting" : waiting === "back" ? "timeoff.back.waiting" : "timeoff.change.waiting")}
            </p>
          )}
          {moves.length > 0 && form === null && (
            <div className="pd-to-actions">
              {moves.includes("cancel") && (
                <button type="button" className="pd-to-btn" onClick={() => setForm("cancel")}>
                  {t("timeoff.cancel")}
                </button>
              )}
              {moves.includes("change") && (
                <button type="button" className="pd-to-btn" aria-expanded={false} onClick={() => setForm("change")}>
                  {t("timeoff.change")}
                </button>
              )}
              {moves.includes("giveUp") && (
                <button type="button" className="pd-to-btn" aria-expanded={false} onClick={() => setForm("giveUp")}>
                  {t("timeoff.giveUp")}
                </button>
              )}
              {moves.includes("back") && (
                <button type="button" className="pd-to-btn" aria-expanded={false} onClick={() => setForm("back")}>
                  {t("timeoff.back")}
                </button>
              )}
            </div>
          )}
          {form === "cancel" && (
            // One mis-tap must not lose the request: it asks once (P1b-F13).
            <div className="pd-to-form" role="group" aria-label={t("timeoff.cancel")}>
              <p className="pd-to-ask">{t("timeoff.cancel.ask")}</p>
              <div className="pd-to-actions">
                <button type="button" className="pd-to-btn pd-to-btn--primary" disabled={busy} onClick={() => void cancel()} data-autofocus="">
                  {t("timeoff.cancel.yes")}
                </button>
                <button type="button" className="pd-to-btn" onClick={() => setForm(null)}>
                  {t("timeoff.cancel.no")}
                </button>
              </div>
            </div>
          )}
          {form === "giveUp" && <GiveUpForm row={row} onClose={() => setForm(null)} onRefused={refused} />}
          {form === "change" && <ChangeForm row={row} today={today} onClose={() => setForm(null)} onRefused={refused} />}
          {form === "back" && <BackForm row={row} today={today} onClose={() => setForm(null)} onRefused={refused} />}
          {problem !== null && (
            <p role="alert" className="pd-to-err">
              {problem}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * "Ask to cancel" on approved leave that hasn't started (S23): a proposal the
 * person who decides it answers. The days stay booked until then, and the
 * reason is optional (S24 a, at most 500 characters).
 */
function GiveUpForm({ row, onClose, onRefused }: { row: Row; onClose: () => void; onRefused: (code: string, message: string) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const { busy, run } = useRun();

  const send = async () => {
    const result = await run((d) => askGiveUp(d, row, reason));
    if (result === undefined) return;
    if (!result.ok) return onRefused(result.refusal.code, why(result.refusal));
    say(t("timeoff.giveUp.done"));
    toast(t("timeoff.giveUp.done"));
    onClose();
    wrote();
  };

  return (
    <div className="pd-to-form" role="group" aria-label={t("timeoff.giveUp")}>
      <p className="pd-to-ask">{t("timeoff.giveUp.ask")}</p>
      <label className="pd-to-label" htmlFor={reasonId}>
        {t("timeoff.giveUp.reason")}
      </label>
      <textarea id={reasonId} className="pd-to-reason" rows={2} maxLength={500} dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="pd-to-actions">
        <button type="button" className="pd-to-btn pd-to-btn--primary" disabled={busy} onClick={() => void send()}>
          {t("timeoff.giveUp.send")}
        </button>
        <button type="button" className="pd-to-btn" onClick={onClose}>
          {t("timeoff.cancel.no")}
        </button>
      </div>
    </div>
  );
}

/** "Change the days" collects the new days, on E15's calendar and live count (P1b-F11, BN-16). */
function ChangeForm({ row, today, onClose, onRefused }: { row: Row; today: Day; onClose: () => void; onRefused: (code: string, message: string) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const me = useMe();
  const { door } = useEnv();
  const [pick, setPick] = useState<DayPick>(NO_PICK);
  const [err, setErr] = useState<string | null>(null);
  const errId = useId();
  const { busy, run } = useRun();
  const marks = useRead((d) => readDayMarks(d, me), [me.employee.id]);
  const picked = pick.from !== null && pick.to !== null && !pick.picking ? { from: pick.from, to: pick.to } : null;
  const live = useLiveQuote<LeaveQuote>(picked === null ? null : `${picked.from}:${picked.to}`, () => quoteChange(door, row, picked!.from, picked!.to));

  const send = async () => {
    if (picked === null) {
      setErr(t("timeoff.pickFirst"));
      return;
    }
    setErr(null);
    const result = await run((d) => askChange(d, row, picked.from, picked.to));
    if (result === undefined) return;
    if (!result.ok) {
      const field = (result.refusal.details["fields"] as Record<string, { code?: unknown }> | undefined)?.["first_day"]?.code;
      if (field === "unchanged") return setErr(t("timeoff.change.unchanged"));
      return onRefused(result.refusal.code, why(result.refusal));
    }
    say(t("timeoff.change.waiting"));
    onClose();
    wrote();
  };

  return (
    <div className="pd-to-form">
      <RangePicker value={pick} onChange={setPick} today={today} marks={marks.state === "ready" ? marks.value : NO_MARKS} min={addDays(today, 1)} hint={t("timeoff.change.hint")} />
      {picked !== null && <ChangeCount live={live} row={row} from={picked.from} to={picked.to} />}
      <div className="pd-to-actions">
        <button type="button" className="pd-to-btn pd-to-btn--primary" disabled={busy} aria-describedby={err === null ? undefined : errId} onClick={() => void send()}>
          {t("timeoff.change.send")}
        </button>
        <button type="button" className="pd-to-btn" onClick={onClose}>
          {t("timeoff.form.close")}
        </button>
      </div>
      {err !== null && (
        <p id={errId} role="alert" className="pd-to-err">
          {err}
        </p>
      )}
    </div>
  );
}

function ChangeCount({ live, row, from, to }: { live: ReturnType<typeof useLiveQuote<LeaveQuote>>; row: Row; from: Day; to: Day }) {
  const t = useDeskT();
  const why = useWhy();
  if (live.state === "idle" || live.state === "loading") return <Skeleton height={36} width={120} />;
  if (live.state === "failed") return <p className="pd-to-note">{t("request.sum.counting")}</p>;
  const quote = live.value;
  // An engine that doesn't let the request's own days go answers them as an overlap: say so, and draw no figure (E-D45).
  if (overlapsItself(quote, row)) return <p className="pd-to-note">{t("timeoff.change.overlap")}</p>;
  const summary = summaryOf(quote);
  if (summary.refused !== null) return <p className="pd-to-note">{(quote.refusal === undefined || quote.refusal === null ? "" : why(quote.refusal))}</p>;
  return <RangeCount days={summary.days} skipped={summary.skipped} from={from} to={to} parts={{ first: "full", last: "full" }} nothing={summary.nothing} />;
}

/** "I'm back early", on leave that has begun (P1b-F14): one day, the last one off. */
function BackForm({ row, today, onClose, onRefused }: { row: Row; today: Day; onClose: () => void; onRefused: (code: string, message: string) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const me = useMe();
  const [pick, setPick] = useState<DayPick>(NO_PICK);
  const [err, setErr] = useState<string | null>(null);
  const errId = useId();
  const { busy, run } = useRun();
  const marks = useRead((d) => readDayMarks(d, me), [me.employee.id]);
  const first = dayOf(row["first_day"]) ?? today;
  const last = dayOf(row["last_day"]) ?? today;

  const send = async () => {
    if (pick.from === null) {
      setErr(t("timeoff.pickFirst"));
      return;
    }
    setErr(null);
    const result = await run((d) => askBackEarly(d, row, pick.from!));
    if (result === undefined) return;
    if (!result.ok) return onRefused(result.refusal.code, why(result.refusal));
    say(t("timeoff.back.waiting"));
    onClose();
    wrote();
  };

  return (
    <div className="pd-to-form">
      <RangePicker value={pick} onChange={setPick} today={today} marks={marks.state === "ready" ? marks.value : NO_MARKS} min={first} max={addDays(last, -1)} mode="day" hint={t("timeoff.back.hint")} />
      <div className="pd-to-actions">
        <button type="button" className="pd-to-btn pd-to-btn--primary" disabled={busy} aria-describedby={err === null ? undefined : errId} onClick={() => void send()}>
          {t("timeoff.back.send")}
        </button>
        <button type="button" className="pd-to-btn" onClick={onClose}>
          {t("timeoff.form.close")}
        </button>
      </div>
      {err !== null && (
        <p id={errId} role="alert" className="pd-to-err">
          {err}
        </p>
      )}
    </div>
  );
}
