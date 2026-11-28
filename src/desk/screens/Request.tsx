/**
 * Request time off (comp E15-E24; markup 399-533, script 1432-1516).
 *
 * THE CLIENT DECIDES NOTHING (D6). The live summary is the dry-run's: days
 * counted, each day not counted and why, the balance either side, who decides,
 * and a refusal as data. Sending mints one retry key for the form, and a note is
 * its own write after the request (`sendRequest`).
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { useI18n } from "../../i18n/index.tsx";
import { CantReach } from "./Status.tsx";
import { useEnv, useMe, useRead, useRun } from "../env.tsx";
import { useFmt, useZone } from "../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../i18n/index.ts";
import type { LeaveAsk, LeavePart } from "../leave.ts";
import { go, say, toast, useDesk } from "../store.ts";
import { dayIn, type Day } from "../time.ts";
import { DateFig, Fig, Icon, Latin, PersonTile, Skeleton } from "../ui.tsx";
import { num, text } from "../wire.ts";
import { Rich, SectionFailed } from "./home/parts.tsx";
import { RangeCount, RangePicker, useLiveQuote } from "./RangePicker.tsx";
import { mintKey, NO_MARKS, NO_PICK, partOff, radioStep, settleParts, stepName, stepsOf, summaryOf, WHOLE_DAYS, type DayMarks, type DayParts, type DayPick, type Refused, type Summary, type TypeOption } from "./request/model.ts";
import { readDayMarks, readFormFacts, readFormQuote, sendRequest, type FormFacts, type FormQuote } from "./request/reads.ts";

const TYPE_WORD: Readonly<Record<TypeOption["code"], DeskKey>> = {
  annual: "request.type.annual",
  parental: "request.type.parental",
  unpaid: "request.type.unpaid",
  toil: "request.type.toil",
};

export interface RequestProps {
  /** What the form starts on. Only the dev preview passes this. */
  initial?: { code?: TypeOption["code"]; pick?: DayPick; parts?: DayParts };
}

export function Request({ initial }: RequestProps) {
  const me = useMe();
  const facts = useRead((d) => readFormFacts(d, me), [me.employee.id]);
  const marks = useRead((d) => readDayMarks(d, me), [me.employee.id]);
  if (facts.state === "loading") return <Skeleton height={320} />;
  if (facts.state === "failed") return <CantReach onRetry={facts.reload} />;
  return <RequestForm facts={facts.value} marks={marks.state === "ready" ? marks.value : NO_MARKS} initial={initial} />;
}

function RequestForm({ facts, marks, initial }: { facts: FormFacts; marks: DayMarks; initial: RequestProps["initial"] }) {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const whyRefused = useWhy();
  const fmt = useFmt();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const { busy, run } = useRun();
  const options = facts.types;
  const [typeAt, setTypeAt] = useState(() => Math.max(0, options.findIndex((o) => o.code === (initial?.code ?? "annual"))));
  const [pick, setPick] = useState<DayPick>(initial?.pick ?? NO_PICK);
  const [parts, setParts] = useState<DayParts>(initial?.parts ?? WHOLE_DAYS);
  const [note, setNote] = useState("");
  const [sendRefusal, setSendRefusal] = useState<Refused | null>(null);
  // One retry key for this form: a press that got no answer sends the same one again.
  const [clientKey] = useState(mintKey);
  // Two quick presses are one: the second would write the note twice.
  const sending = useRef(false);
  const type = options[typeAt];

  const ask: LeaveAsk | null = useMemo(
    () => (type === undefined || pick.from === null || pick.to === null ? null : { employee_id: me.employee.id, leave_type_id: type.id, first_day: pick.from, last_day: pick.to, first_part: parts.first, last_part: parts.last }),
    [type, pick.from, pick.to, parts.first, parts.last, me.employee.id],
  );
  const live = useLiveQuote<FormQuote>(ask === null ? null : JSON.stringify(ask), () => readFormQuote(door, me, ask!));
  const answer = live.state === "ready" ? live.value : null;
  const summary = answer === null ? null : summaryOf(answer.quote);
  const refused = sendRefusal ?? summary?.refused ?? null;

  const onPick = (next: DayPick) => {
    setSendRefusal(null);
    setPick(next);
    if (next.from !== null && next.to !== null) setParts((was) => settleParts(next.picking ? WHOLE_DAYS : was, next.from!, next.to!));
  };
  /** Comp 1499: a later first day, the last day's part kept. */
  const onBookFrom = (day: Day) => {
    if (pick.to === null) return;
    setSendRefusal(null);
    setPick({ from: day, to: pick.to, picking: false });
    setParts((was) => settleParts({ first: "full", last: was.last }, day, pick.to!));
  };
  const onType = (at: number) => {
    setSendRefusal(null);
    setTypeAt(at);
  };

  // F19: only the changed result is said, once. A refusal box speaks for itself.
  const spoken = summary === null || refused !== null ? null : summary.nothing ? t("request.send.none") : summary.short !== null ? t("request.short", { units: fmt.days(summary.short.by) }) : `${fmt.days(summary.days)} ${t("request.sum.countedAfter", {}, num(summary.days) ?? 0)}`;
  useEffect(() => {
    if (spoken !== null) say(spoken);
  }, [spoken]);

  const canSend = summary?.canSend === true && sendRefusal === null && live.state === "ready" && !busy;
  const place = text(me.location?.["name"]);
  const why = sendWhy({ t, pick, live: live.state, summary, refused, place, fmtDays: fmt.days });

  const onSend = async () => {
    if (!canSend || ask === null || answer === null || type === undefined) {
      if (why !== null) say(why);
      return;
    }
    if (sending.current) return;
    sending.current = true;
    const body = type.note ? note : "";
    const result = await run((d) => sendRequest(d, ask, clientKey, body));
    sending.current = false;
    if (result === undefined) return;
    if (result.outcome === "refused") {
      const { code } = result.refusal;
      if (code === "LEAVE_MOVED" || code === "WRITE_CONFLICT") {
        toast(t("home.refused.moved"), "warn");
      } else if (code === "OTHER" || code === "VALIDATION_FAILED" || code === "FORBIDDEN" || code === "NOT_FOUND" || code === "LEAVE_DOOR_ONLY") {
        setSendRefusal({ kind: "other", message: whyRefused(result.refusal) });
      }
      // Every other refusal is a judged one: the fresh quote below says it, in its own words.
      live.reload();
      return;
    }
    useDesk.setState({ sent: { row: result.row, code: type.code, discreet: type.discreet, steps: stepsOf(answer.quote.deciders), names: answer.names, noteSaved: result.noteSaved, note: body.trim() } });
    say(t("request.sent.title"));
    go("sent");
  };

  return (
    <div className="pd-rq">
      <div className="pd-rq-col">
        <TypePicker options={options} at={typeAt} onPick={onType} />
        <RangePicker value={pick} onChange={onPick} today={today} marks={marks} />
        {pick.from !== null && pick.to !== null && <PartsCard from={pick.from} to={pick.to} parts={parts} onChange={setParts} />}
        {type?.note === true && <NoteCard value={note} onChange={setNote} />}
      </div>
      <div className="pd-rq-col">
        <SummaryCard pick={pick} parts={parts} live={live} answer={answer} summary={summary} refused={refused} team={facts.team} place={place} discreet={type?.discreet === true} onBookFrom={onBookFrom} />
        <PathCard answer={answer} summary={summary} needsApproval={type?.needsApproval !== false} />
        <div className="pd-rq-send-wrap">
          <button type="button" className={`pd-rq-send${canSend ? "" : " pd-rq-send--off"}`} aria-disabled={!canSend} aria-describedby={why === null ? undefined : "pd-rq-why"} aria-busy={busy} onClick={() => void onSend()}>
            <Icon name="send" size={17} flip />
            {t("request.send")}
          </button>
          {why !== null && (
            <p id="pd-rq-why" className="pd-rq-why">
              {why}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function sendWhy({ t, pick, live, summary, refused, place, fmtDays }: { t: ReturnType<typeof useDeskT>; pick: DayPick; live: string; summary: Summary | null; refused: Refused | null; place: string | null; fmtDays: (v: unknown) => string }): string | null {
  if (pick.from === null) return t("request.send.pickFirst");
  if (live === "loading" || live === "idle") return t("request.sum.counting");
  if (live === "failed") return t("request.send.cantCount");
  if (refused !== null) {
    if (refused.kind === "calendar") return place === null ? t("request.refused.calendarNoPlace", { year: refused.year }) : t("request.refused.calendar", { year: refused.year, place });
    if (refused.kind === "sample") return t("home.refused.sample");
    return refused.kind === "other" ? refused.message : t("request.refused.pick");
  }
  if (summary?.nothing === true) return t("request.send.none");
  if (summary?.short != null) return t("request.send.short", { units: fmtDays(summary.short.by) });
  return null;
}

// ── the type picker (comp 402-412) ──────────────────────────────────────────

function TypePicker({ options, at, onPick }: { options: readonly TypeOption[]; at: number; onPick: (index: number) => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const onKey = (event: KeyboardEvent) => {
    const next = radioStep(at, event.key, options.length, locale.startsWith("ar"));
    if (next === null) return;
    event.preventDefault();
    onPick(next);
    box.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  };
  return (
    <section aria-labelledby={id} className="pd-rq-card">
      <h2 id={id} className="pd-rq-h">
        {t("request.type.title")}
      </h2>
      <div ref={box} role="radiogroup" aria-labelledby={id} className="pd-rq-types" onKeyDown={onKey}>
        {options.map((option, index) => (
          <button key={option.code} type="button" role="radio" aria-checked={index === at} tabIndex={index === at ? 0 : -1} className={`pd-rq-type${index === at ? " pd-rq-type--on" : ""}`} onClick={() => onPick(index)}>
            <span aria-hidden="true" className={`pd-rq-type-dot pd-rq-tint--${option.code}`} />
            <span className="pd-h-grow">
              <span className="pd-rq-type-name">{t(TYPE_WORD[option.code])}</span>
              <span className="pd-rq-type-sub">
                {!option.hasBalance
                  ? t("request.type.noBalance")
                  : option.years.map((y, i) => (
                      <span key={y.year}>
                        {i > 0 && " · "}
                        <Rich words={t("request.type.leftIn")} fill={{ n: <DateFig>{fmt.units(y.left)}</DateFig>, year: <Fig>{y.year}</Fig> }} />
                      </span>
                    ))}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ── half days (comp 439-449) ────────────────────────────────────────────────

function PartsCard({ from, to, parts, onChange }: { from: Day; to: Day; parts: DayParts; onChange: (next: DayParts) => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const CHOICES: readonly LeavePart[] = ["full", "am", "pm"];
  const word = (p: LeavePart) => t(p === "full" ? "request.part.full" : p === "am" ? "request.part.am" : "request.part.pm");
  const row = (which: "one" | "first" | "last", label: ReactNode, aria: string, current: LeavePart, set: (p: LeavePart) => void) => (
    <div role="group" aria-label={aria}>
      <div className="pd-rq-part-label">{label}</div>
      <div className="pd-rq-part-opts">
        {CHOICES.map((part) => {
          const off = partOff(which, part);
          return (
            <button key={part} type="button" disabled={off} aria-pressed={current === part} className={`pd-rq-chipbtn${current === part ? " pd-rq-chipbtn--on" : ""}`} onClick={() => set(part)}>
              {word(part)}
            </button>
          );
        })}
      </div>
    </div>
  );
  const dated = (key: "request.part.first" | "request.part.last", day: Day) => <Rich words={t(key)} fill={{ date: <DateFig>{fmt.dayNear(day)}</DateFig> }} />;
  return (
    <section className="pd-rq-card pd-rq-parts">
      {from === to ? (
        row("one", <DateFig>{fmt.date(from)}</DateFig>, fmt.date(from), parts.first, (p) => onChange({ first: p, last: "full" }))
      ) : (
        <>
          {row("first", dated("request.part.first", from), t("request.part.first", { date: fmt.dayNear(from) }), parts.first, (p) => onChange({ ...parts, first: p }))}
          {row("last", dated("request.part.last", to), t("request.part.last", { date: fmt.dayNear(to) }), parts.last, (p) => onChange({ ...parts, last: p }))}
          <p className="pd-rq-sub pd-rq-sub--flat">{t("request.part.rule")}</p>
        </>
      )}
    </section>
  );
}

// ── the note (comp 452-456) ─────────────────────────────────────────────────

function NoteCard({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const t = useDeskT();
  const id = useId();
  return (
    <section className="pd-rq-card">
      <label htmlFor={`${id}-note`} className="pd-rq-h">
        {t("request.note.label")}
      </label>
      <p id={`${id}-hint`} className="pd-rq-note-hint">
        <Icon name="lock" size={13} />
        {t("request.note.hint")}
      </p>
      <textarea id={`${id}-note`} className="pd-rq-textarea" rows={3} maxLength={1000} value={value} aria-describedby={`${id}-hint`} onChange={(e) => onChange(e.target.value)} />
    </section>
  );
}

// ── the summary (comp 461-508) ──────────────────────────────────────────────

function RefusalBox({ refused, team, place }: { refused: Refused; team: string | null; place: string | null }) {
  const t = useDeskT();
  const fmt = useFmt();
  const pick = t("request.refused.pick");
  const who = team ?? t("request.refused.yourTeam");
  let body: ReactNode;
  switch (refused.kind) {
    case "calendar":
      body = place === null ? t("request.refused.calendarNoPlace", { year: refused.year }) : <Rich words={t("request.refused.calendar")} fill={{ year: <Fig>{refused.year}</Fig>, place: <Latin>{place}</Latin> }} />;
      break;
    case "blocked":
      body = (
        <>
          {refused.first === refused.last ? <Rich words={t("request.refused.blockedOne")} fill={{ team: <Latin>{who}</Latin>, day: <DateFig>{fmt.dayNear(refused.first)}</DateFig> }} /> : <Rich words={t("request.refused.blockedRange")} fill={{ team: <Latin>{who}</Latin>, from: <DateFig>{fmt.dayNear(refused.first)}</DateFig>, to: <DateFig>{fmt.dayNear(refused.last)}</DateFig> }} />}
          {refused.reason !== null && <> {t("request.refused.why", { why: refused.reason })}</>}
          {` ${pick}`}
        </>
      );
      break;
    case "overlap":
      body = (
        <>
          {refused.day === null ? t("request.refused.overlapAny") : <Rich words={t("request.refused.overlap")} fill={{ day: <DateFig>{fmt.dayNear(refused.day)}</DateFig> }} />}
          {` ${pick}`}
        </>
      );
      break;
    case "limit":
      body = (
        <>
          {refused.day === null ? t("request.refused.limitAny") : <Rich words={t("request.refused.limit")} fill={{ day: <DateFig>{fmt.dayNear(refused.day)}</DateFig> }} />}
          {` ${pick}`}
        </>
      );
      break;
    case "sample":
      body = t("home.refused.sample");
      break;
    default:
      body = refused.message;
  }
  return (
    <div role="alert" className="pd-rq-refused">
      <div className="pd-rq-refused-title">
        <Icon name="calendar-x" size={16} />
        {t("request.refused.title")}
      </div>
      <p className="pd-rq-refused-body">{body}</p>
    </div>
  );
}

interface SummaryProps {
  pick: DayPick;
  parts: DayParts;
  live: ReturnType<typeof useLiveQuote<FormQuote>>;
  answer: FormQuote | null;
  summary: Summary | null;
  refused: Refused | null;
  team: string | null;
  place: string | null;
  discreet: boolean;
  onBookFrom: (day: Day) => void;
}

function SummaryCard({ pick, parts, live, answer, summary, refused, team, place, discreet, onBookFrom }: SummaryProps) {
  const t = useDeskT();
  const fmt = useFmt();
  const id = useId();
  const { from, to } = pick;
  return (
    <section aria-labelledby={id} className="pd-rq-card pd-rq-sum">
      <h2 id={id} className="pd-rq-h">
        {t("request.sum.title")}
      </h2>
      {from === null || to === null ? (
        <p className="pd-rq-empty">{t("request.sum.empty")}</p>
      ) : (
        <>
          <div className="pd-rq-range">{from === to ? fmt.date(from) : t("home.next.range", { from: fmt.date(from), to: fmt.date(to) })}</div>
          {live.state === "failed" && <SectionFailed onRetry={live.reload} />}
          {(live.state === "loading" || live.state === "idle") && (
            <div className="pd-rq-loading">
              <Skeleton height={36} width={120} />
            </div>
          )}
          {refused !== null && <RefusalBox refused={refused} team={team} place={place} />}
          {refused === null && summary !== null && answer !== null && (
            <RangeCount days={summary.days} skipped={summary.skipped} from={from} to={to} parts={parts} nothing={summary.nothing}>
              {summary.leaves !== null && (
                <div className="pd-rq-leaves">
                  <Rich words={t("request.sum.leaves")} fill={{ left: <DateFig>{fmt.days(summary.leaves.after)}</DateFig>, year: <Fig>{summary.leaves.year}</Fig> }} />
                </div>
              )}
              {answer.twoYears && !summary.nothing && <SplitLine answer={answer} />}
              {summary.short !== null && <ShortBox short={summary.short} days={summary.days} twoYears={answer.twoYears} bookFrom={answer.bookFrom} onBookFrom={onBookFrom} />}
            </RangeCount>
          )}
          {refused === null && summary !== null && answer !== null && !summary.nothing && <DecidedLines answer={answer} discreet={discreet} />}
        </>
      )}
    </section>
  );
}

function SplitLine({ answer }: { answer: FormQuote }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { split } = answer;
  if (split === null) return <p className="pd-rq-split">{t("request.split.plain")}</p>;
  return (
    <p className="pd-rq-split">
      <Rich words={t("request.split")} fill={{ a: <DateFig>{fmt.days(split.a.days)}</DateFig>, y1: <Fig>{split.a.year}</Fig>, b: <DateFig>{fmt.days(split.b.days)}</DateFig>, y2: <Fig>{split.b.year}</Fig> }} />
    </p>
  );
}

function ShortBox({ short, days, twoYears, bookFrom, onBookFrom }: { short: NonNullable<Summary["short"]>; days: string; twoYears: boolean; bookFrom: Day | null; onBookFrom: (day: Day) => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const needs = <DateFig>{fmt.days(days)}</DateFig>;
  return (
    <div className="pd-rq-short">
      <div className="pd-rq-short-n">{t("request.short", { units: fmt.days(short.by) })}</div>
      <p className="pd-rq-short-why">{twoYears || short.left === null || short.year === null ? <Rich words={t("request.short.whyAcross")} fill={{ units: needs }} /> : <Rich words={t("request.short.why")} fill={{ left: <DateFig>{fmt.days(short.left)}</DateFig>, year: <Fig>{short.year}</Fig>, units: needs }} />}</p>
      {bookFrom !== null && (
        <button type="button" className="pd-rq-bookfrom" onClick={() => onBookFrom(bookFrom)}>
          <Rich words={t("request.bookFrom")} fill={{ date: <DateFig>{fmt.dayNear(bookFrom)}</DateFig> }} />
        </button>
      )}
    </div>
  );
}

/** "Decided by" and "Your team will see". Neither is drawn for a request that takes no days (F12). */
function DecidedLines({ answer, discreet }: { answer: FormQuote; discreet: boolean }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const words = { hr: t("request.path.hr"), someone: t("request.path.someone") };
  const steps = stepsOf(answer.quote.deciders);
  const labels = steps.map((step) => stepName(step, answer.names, words, locale));
  const decided = labels.length === 0 ? null : labels.length === 1 ? t("request.sum.decided", { name: labels[0]! }) : t("request.sum.decided2", { a: labels[0]!, b: fmt.list(labels.slice(1)) });
  return (
    <div className="pd-rq-lines">
      {decided !== null && (
        <div className="pd-rq-line">
          <Icon name="user-check" size={15} />
          {decided}
        </div>
      )}
      <div className="pd-rq-line">
        <Icon name="eye" size={15} />
        {t(discreet ? "request.sum.teamDiscreet" : "request.sum.team")}
      </div>
    </div>
  );
}

// ── who decides (comp 510-525) ──────────────────────────────────────────────

function PathCard({ answer, summary, needsApproval }: { answer: FormQuote | null; summary: Summary | null; needsApproval: boolean }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const id = useId();
  const steps = answer === null ? [] : stepsOf(answer.quote.deciders);
  const names = answer?.names ?? new Map();
  const words = { hr: t("request.path.hr"), someone: t("request.path.someone") };
  const first = steps[0];
  const firstName = first === undefined ? "" : stepName(first, names, words, locale);
  const soleManager = first !== undefined && first.userIds.length === 1 && names.get(first.userIds[0]!)?.isManager === true;
  const counted = summary?.canSend === true;
  const note = !needsApproval ? t("request.path.noDecision") : !counted ? t("request.path.noteNone") : steps.length === 0 ? t("request.path.noOne") : steps.length > 1 ? t("request.path.noteTwo", { name: soleManager ? t("request.path.manager") : firstName }) : soleManager ? t("request.path.noteManager") : t("request.path.noteNamed", { name: firstName });
  return (
    <section aria-labelledby={id} className="pd-rq-card">
      <h2 id={id} className="pd-rq-h">
        {t("request.path.title")}
      </h2>
      <p className="pd-rq-sub">{note}</p>
      {counted && steps.length > 0 && (
        <ol className="pd-rq-path">
          {steps.map((step, index) => {
            const name = stepName(step, names, words, locale);
            const known = step.userIds.length === 1 ? names.get(step.userIds[0]!) : undefined;
            const role = step.hr ? null : known?.isManager === true ? t("request.path.manager") : null;
            return (
              <li key={step.step} className="pd-rq-path-item">
                {index > 0 && (
                  <span className="pd-rq-path-arrow">
                    <Icon name="arrow-right" size={15} flip />
                  </span>
                )}
                <span className="pd-rq-path-chip">
                  <span className="pd-rq-path-n">{index + 1}</span>
                  <PersonTile name={name} tint={known?.tint ?? null} size={30} />
                  <span>
                    <span className="pd-rq-path-name">
                      <Latin>{name}</Latin>
                    </span>
                    {role !== null && <span className="pd-rq-path-role">{role}</span>}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
