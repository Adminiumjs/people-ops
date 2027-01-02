/**
 * Deciding from the card (comp D03, D04, D08, D09, D13; script 898-992,
 * 1050-1061): one request as the server fixed it for this person, and only
 * the moves its `may` names (S20).
 *
 * THE CLIENT DECIDES NOTHING. The name, days, balance either side, who else is
 * away and whether it still fits are the card's. A decision sends no state: the
 * server sets it, so a first step of two comes back `pending` at step 2 and is
 * said as such. HR stepping in (`noteNeeded`) must say why. A refusal is read
 * by its code; a request that moved since is read again.
 *
 * On a phone the clash comes before the buttons (P2a-F13): head, who else is
 * away, the path, then the pinned decision.
 */
import { useEffect, useId, useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../../i18n/index.ts";
import type { Decision, LeaveDoorCard, LeaveRefusal } from "../../leave.ts";
import { go, openDecide, say, toast, useDesk, wrote } from "../../store.ts";
import { dayIn, type Day } from "../../time.ts";
import { FieldError, Icon, Latin, PersonTile, Sheet, Skeleton } from "../../ui.tsx";
import { text, type Row } from "../../wire.ts";
import { Check } from "../../hr/parts.tsx";
import { Empty, SectionFailed } from "../home/parts.tsx";
import { cardView, daysUntil, firstOf, movesOf, outcomeOf, runsOf, stateKeyOf, type GiveBack, type Outcome } from "./model.ts";
import { TypeChip, useRange } from "./parts.tsx";
import { decideCard, giveBack, moveKindOf, nextInQueue, readCard, withdrawCard, type MoveKind } from "./reads.ts";

const DONE: Record<Outcome, DeskKey> = {
  approved: "mgr.done.approved",
  step: "mgr.done.step",
  declined: "mgr.done.declined",
  changeApproved: "mgr.done.changeApproved",
  changeDeclined: "mgr.done.changeDeclined",
  back: "mgr.done.back",
  cancelApproved: "mgr.done.cancelApproved",
  kept: "mgr.done.kept",
  withdrawn: "mgr.done.withdrawn",
  givenBack: "mgr.done.givenBack",
};

/** The two buttons of each kind of decision, and its banner. */
const KIND: Record<MoveKind, { approve: DeskKey; decline: DeskKey }> = {
  decide: { approve: "mgr.d.approve", decline: "mgr.d.decline" },
  change: { approve: "mgr.d.approveChange", decline: "mgr.d.declineChange" },
  back: { approve: "mgr.d.approveBack", decline: "mgr.d.declineBack" },
  cancel: { approve: "mgr.d.approveCancel", decline: "mgr.d.declineCancel" },
};

/** The screen: the request the store names, or back to Approvals when there is none (a reload). */
export function Decide() {
  const id = useDesk((s) => s.deciding);
  useEffect(() => {
    if (id === null) go("approvals");
  }, [id]);
  return id === null ? null : <DecideCard key={id} id={id} />;
}

type Sheet = { kind: "decline" | "note" | "why" | "withdraw" | "changeNote"; to: Decision } | null;
type Done = { outcome: Outcome; name: string } | null;

/** One card, decided here; also what a request's own address shows a decider (S31). */
export function DecideCard({ id }: { id: string }) {
  const { door } = useEnv();
  const t = useDeskT();
  const why = useWhy();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const read = useRead((d) => readCard(d, id), [id]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [done, setDone] = useState<Done>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState(false);
  const { busy, run } = useRun();

  if (read.state === "loading") return <Skeleton height={320} />;
  if (read.state === "failed") return <SectionFailed onRetry={read.reload} />;
  const { card, limits, blocked, types, back } = read.value;
  if (done !== null) return <DoneCard done={done} id={id} />;
  if (card === null) return <Gone />;

  const view = cardView(card);
  if (view === "own") return <Own />;

  const name = firstOf(card.name);
  const refused = (refusal: LeaveRefusal<string>) => {
    const field = (refusal.details["fields"] as Record<string, { code?: unknown }> | undefined) ?? {};
    if (refusal.code === "VALIDATION_FAILED" && (field["note"] !== undefined || field["reason"] !== undefined)) return setFieldErr(true);
    setSheet(null);
    if (refusal.code === "LEAVE_MOVED" || refusal.code === "WRITE_CONFLICT") {
      setProblem(t("mgr.d.moved"));
      read.reload();
    } else if (refusal.code === "LEAVE_NOT_DECIDER" || refusal.code === "NOT_FOUND" || refusal.code === "FORBIDDEN") {
      setProblem(t("mgr.d.notYours"));
      read.reload();
    } else if (refusal.code === "LEAVE_SAMPLE_PERSON") setProblem(t("home.refused.sample"));
    else setProblem(t("mgr.d.refused", { why: why(refusal) }));
  };

  const decide = async (to: Decision, note: string | null) => {
    setProblem(null);
    setFieldErr(false);
    const kind = moveKindOf(card, today);
    const result = await run((d) => decideCard(d, card, to, note, today));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal);
    const outcome = outcomeOf(kind, to, result.value);
    setSheet(null);
    say(t(DONE[outcome], { name }));
    setDone({ outcome, name });
    wrote();
  };

  const withdraw = async (reason: string) => {
    setProblem(null);
    setFieldErr(false);
    const result = await run((d) => withdrawCard(d, card, reason));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal);
    setSheet(null);
    say(t(DONE.withdrawn, { name }));
    setDone({ outcome: "withdrawn", name });
    wrote();
  };

  const returnDays = async (ids: GiveBack["ids"], certificate: boolean) => {
    setProblem(null);
    const result = await run((d) => giveBack(d, card, ids, certificate));
    if (result === undefined) return;
    if (!result.ok) {
      const fields = (result.refusal.details["fields"] as Record<string, unknown> | undefined) ?? {};
      if (result.refusal.code !== "VALIDATION_FAILED" || fields["day_ids"] === undefined) {
        refused(result.refusal);
        // The place's rules changed while this was open: read again, and the tick is there.
        if (result.refusal.code === "LEAVE_CERTIFICATE") read.reload();
        return;
      }
      setProblem(t("mgr.back.moved"));
      return read.reload();
    }
    say(t(DONE.givenBack, { name }));
    setDone({ outcome: "givenBack", name });
    wrote();
  };

  const kind = moveKindOf(card, today);
  const moves = movesOf(card);
  const stepIn = card.noteNeeded === true;
  const approve = () => (stepIn ? setSheet({ kind: "why", to: "approved" }) : void decide("approved", null));

  return (
    <div className="pd-dc">
      <Head card={card} types={types} today={today} />
      <div className="pd-dc-side">
        <AwayCard card={card} limits={limits} blocked={blocked} />
        {/* An away card (S51 M1) has no path to show: asked, reported or recorded would say which. */}
        {card.status !== "away" && <PathCard card={card} />}
      </div>
      <section className="pd-h-card pd-dc-act" aria-label={t("mgr.d.decision")}>
        <h2 className="pd-h-card-title pd-dc-act-title">{t("mgr.d.decision")}</h2>
        {stepIn && (
          <div className="pd-dc-ban pd-dc-ban--info" role="note">
            <Icon name="shield" size={16} />
            <span>
              <strong>{t("mgr.d.stepIn")}</strong> {t("mgr.d.stepInBody", { name })}
            </span>
          </div>
        )}
        {card.fits === false && (view === "decide" || view === "change") && (
          <div className="pd-dc-ban pd-dc-ban--warn" role="note">
            <Icon name="triangle-alert" size={16} />
            <span>
              <strong>{t("mgr.d.fitsNot")}</strong> {t("mgr.d.fitsNotBody")}
            </span>
          </div>
        )}
        {back !== null && <GiveBackPart back={back} name={name} busy={busy} onGive={(certificate) => void returnDays(back.ids, certificate)} />}
        {view === "decided" && back !== null ? null : view === "decided" ? (
          <Decided card={card} />
        ) : (
          <div className="pd-dc-btns">
            {view === "decide" && (
              <>
                <button type="button" className="pd-dc-btn pd-dc-btn--danger" disabled={busy || !card.may.includes("decline")} onClick={() => setSheet({ kind: "decline", to: "declined" })}>
                  <Icon name="x" size={16} />
                  {t("mgr.d.decline")}
                </button>
                {!stepIn && (
                  <button type="button" className="pd-dc-btn" disabled={busy || !card.may.includes("approve")} onClick={() => setSheet({ kind: "note", to: "approved" })}>
                    <Icon name="sticky-note" size={16} />
                    {t("mgr.d.approveNote")}
                  </button>
                )}
                <button type="button" className="pd-dc-btn pd-dc-btn--primary pd-dc-btn--tall" disabled={busy || !card.may.includes("approve") || card.fits === false} onClick={approve}>
                  <Icon name="check" size={16} />
                  {t("mgr.d.approve")}
                </button>
              </>
            )}
            {view === "change" && (
              <>
                <button type="button" className="pd-dc-btn" disabled={busy || !card.may.includes("decline-change")} onClick={() => setSheet({ kind: "changeNote", to: "declined" })}>
                  {t(KIND[kind].decline)}
                </button>
                <button
                  type="button"
                  className="pd-dc-btn pd-dc-btn--primary pd-dc-btn--tall"
                  disabled={busy || !card.may.includes("approve-change") || (kind === "change" && card.fits === false)}
                  onClick={() => (stepIn ? setSheet({ kind: "changeNote", to: "approved" }) : void decide("approved", null))}
                >
                  <Icon name="check" size={16} />
                  {t(KIND[kind].approve)}
                </button>
              </>
            )}
            {moves.withdraw && (
              <button type="button" className={`pd-dc-btn pd-dc-btn--danger${view === "withdraw" ? " pd-dc-btn--tall" : " pd-dc-btn--ghost"}`} disabled={busy} onClick={() => setSheet({ kind: "withdraw", to: "declined" })}>
                <Icon name="undo-2" size={16} />
                {t("mgr.w.btn")}
              </button>
            )}
          </div>
        )}
        {problem !== null && (
          <p role="alert" className="pd-to-err">
            {problem}
          </p>
        )}
      </section>
      {sheet !== null && (
        <DecisionSheet
          sheet={sheet}
          card={card}
          today={today}
          busy={busy}
          fieldErr={fieldErr}
          stepIn={stepIn}
          onClose={() => {
            setSheet(null);
            setFieldErr(false);
          }}
          onSubmit={(words) => void (sheet.kind === "withdraw" ? withdraw(words) : decide(sheet.to, words))}
        />
      )}
    </div>
  );
}

/** HR's move on a sick report (LV1): the booked days it fell on, given back once. */
function GiveBackPart({ back, name, busy, onGive }: { back: GiveBack; name: string; busy: boolean; onGive: (certificate: boolean) => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const range = useRange();
  const id = useId();
  const [ticked, setTicked] = useState(false);
  const [missing, setMissing] = useState(false);
  const said = (days: readonly Day[]) => fmt.list(runsOf(days).map((run) => range(run.from, run.to)));
  const give = () => {
    if (back.certificate && !ticked) {
      setMissing(true);
      document.getElementById(`${id}-cert`)?.focus();
      return;
    }
    onGive(ticked);
  };
  return (
    <div className="pd-dc-back">
      <h3 className="pd-dc-back-title">
        <Icon name="calendar-sync" size={18} />
        {t("mgr.back.title")}
      </h3>
      {back.given.length > 0 && <p className="pd-dc-line">{t("mgr.back.given", { days: said(back.given) })}</p>}
      {back.open.length > 0 && (
        <>
          <p className="pd-dc-line">{t("mgr.back.open", { name, days: said(back.open) })}</p>
          {back.certificate && (
            <Check
              id={`${id}-cert`}
              label={t("mgr.back.cert")}
              sub={t("mgr.back.certSub")}
              on={ticked}
              disabled={busy}
              onChange={() => {
                setTicked((was) => !was);
                setMissing(false);
              }}
            />
          )}
          {missing && <FieldError id={`${id}-err`}>{t("refusal.LEAVE_CERTIFICATE")}</FieldError>}
          <div className="pd-dc-btns">
            <button type="button" className="pd-dc-btn pd-dc-btn--primary pd-dc-btn--tall" disabled={busy} onClick={give}>
              <Icon name="undo-2" size={16} />
              {t(busy ? "mgr.back.busy" : "mgr.back.btn")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Head({ card, types, today }: { card: LeaveDoorCard; types: readonly Row[]; today: Day }) {
  const t = useDeskT();
  const fmt = useFmt();
  const range = useRange();
  const name = firstOf(card.name);
  const kind = moveKindOf(card, today);
  const proposal = card.proposal;
  return (
    <section className="pd-h-card pd-dc-head">
      <div className="pd-dc-who">
        <PersonTile name={card.name} size={44} />
        <span className="pd-h-grow">
          <span className="pd-dc-name">
            <Latin>{card.name}</Latin>
          </span>
          <span className="pd-ap-chips">
            <TypeChip type={card.type} types={types} />
            <span className={`pd-to-pill pd-to-pill--${card.status}`}>{t(stateKeyOf(card.status))}</span>
            {card.step === 2 && <span className="pd-ap-chip pd-ap-chip--info">{t("mgr.chip.step2")}</span>}
          </span>
        </span>
      </div>
      <dl className="pd-dc-kv">
        <div>
          <dt>{t("mgr.d.dates")}</dt>
          <dd>
            <bdi className="pd-fig">{range(card.first_day, card.last_day)}</bdi>
          </dd>
        </div>
        <div>
          <dt>{t("mgr.d.days")}</dt>
          <dd>
            <bdi className="pd-fig">{fmt.units(card.units)}</bdi>
          </dd>
        </div>
        {card.balance !== undefined && card.balance.length > 0 && (
          <div>
            <dt>{t("mgr.d.after")}</dt>
            <dd>
              {card.balance.map((one) => (
                // One line per year the request touches (P2a-F15).
                <bdi key={one.year} className="pd-fig pd-dc-year">
                  {card.balance!.length === 1 ? fmt.units(one.after) : t("mgr.d.afterYear", { year: one.year, after: fmt.units(one.after) })}
                </bdi>
              ))}
            </dd>
          </div>
        )}
      </dl>
      {card.balance !== undefined && card.balance.length === 1 && <p className="pd-dc-line">{t("mgr.d.afterLine", { name, after: fmt.units(card.balance[0]!.after), year: card.balance[0]!.year })}</p>}
      {card.note !== undefined && (
        <figure className="pd-to-wrote">
          <figcaption className="pd-to-wrote-by">{t("mgr.d.noteFrom", { name })}</figcaption>
          <blockquote className="pd-to-wrote-words" dir="auto">
            {card.note}
          </blockquote>
        </figure>
      )}
      {proposal !== undefined && (
        <div className="pd-dc-ban pd-dc-ban--info" role="note">
          <Icon name={kind === "cancel" ? "calendar-x" : "calendar-sync"} size={16} />
          <span>
            <strong>{t(kind === "cancel" ? "mgr.d.cancelTitle" : kind === "back" ? "mgr.d.backTitle" : "mgr.d.changeTitle")}</strong>{" "}
            {kind === "cancel"
              ? t("mgr.d.cancelBody", { name, from: range(card.first_day, card.last_day) })
              : kind === "back"
                ? t("mgr.d.backBody", { name, day: fmt.dayNear(proposal.last_day ?? "") })
                : t("mgr.d.changeBody", { name, from: range(card.first_day, card.last_day), to: range(proposal.first_day ?? null, proposal.last_day ?? null) })}
          </span>
        </div>
      )}
      {proposal?.reason !== undefined && proposal.reason !== "" && (
        <figure className="pd-to-wrote">
          <figcaption className="pd-to-wrote-by">{t("mgr.d.reasonFrom", { name })}</figcaption>
          <blockquote className="pd-to-wrote-words" dir="auto">
            {proposal.reason}
          </blockquote>
        </figure>
      )}
    </section>
  );
}

/**
 * Who else is away: names and "Away" only. The card's days for a colleague
 * outside this person's reach would give a return date away (P2a-F1).
 */
function AwayCard({ card, limits, blocked }: { card: LeaveDoorCard; limits: readonly Row[]; blocked: readonly Row[] }) {
  const t = useDeskT();
  const fmt = useFmt();
  const id = useId();
  const away = card.alsoAway ?? [];
  return (
    <section aria-labelledby={id} className="pd-h-card">
      <h2 id={id} className="pd-h-card-title">
        {t("mgr.d.away")}
      </h2>
      {away.length === 0 ? (
        <Empty icon="users" tone="muted" title={t("mgr.d.awayNone")} body="" inset />
      ) : (
        <ul className="pd-dc-away">
          {away.map((one, index) => (
            <li key={`${one.name}:${String(index)}`}>
              <PersonTile name={one.name} size={28} />
              <Latin>{one.name}</Latin>
              <span className="pd-ap-chip">{t("mgr.d.awayRow")}</span>
            </li>
          ))}
        </ul>
      )}
      {limits.map((limit) => (
        <div key={`l${String(limit.id)}`} className="pd-dc-ban pd-dc-ban--warn" role="note">
          <Icon name="users-round" size={16} />
          <span>
            <strong>{t("mgr.d.limit")}</strong> {t("mgr.d.limitBody", { rule: text(limit["rule"]) ?? "", from: fmt.dayNear(text(limit["first_day"])), to: fmt.dayNear(text(limit["last_day"])) })}
          </span>
        </div>
      ))}
      {blocked.map((one) => (
        <div key={`b${String(one.id)}`} className="pd-dc-ban pd-dc-ban--warn" role="note">
          <Icon name="ban" size={16} />
          <span>
            <strong>{t("mgr.d.blocked")}</strong> <bdi className="pd-fig">{t("mgr.q.range", { from: fmt.dayNear(text(one["first_day"])), to: fmt.dayNear(text(one["last_day"])) })}</bdi>
            {text(one["reason"]) !== null && <>: {text(one["reason"])}</>}
          </span>
        </div>
      ))}
      {limits.length === 0 && blocked.length === 0 && <p className="pd-dc-line pd-dc-line--small">{t("mgr.d.noLimits")}</p>}
    </section>
  );
}

/** The path as far as this person can know it: asked, a first step if signed, you, then booked. */
function PathCard({ card }: { card: LeaveDoorCard }) {
  const t = useDeskT();
  const id = useId();
  const name = firstOf(card.name);
  const steps: { key: string; kind: "done" | "now" | "next"; title: string; meta?: string }[] = [{ key: "asked", kind: "done", title: t("mgr.d.path.asked", { name }) }];
  if (card.step === 2) steps.push({ key: "s1", kind: "done", title: t("mgr.d.path.step1") });
  steps.push({ key: "you", kind: "now", title: t("mgr.d.path.you"), ...(card.step === 2 ? { meta: t("mgr.d.path.step2") } : {}) });
  steps.push({ key: "booked", kind: "next", title: t("mgr.d.path.booked", { name }) });
  return (
    <section aria-labelledby={id} className="pd-h-card">
      <h2 id={id} className="pd-h-card-title">
        {t("mgr.d.path")}
      </h2>
      <ol className="pd-sn-line pd-dc-path">
        {steps.map((step, index) => (
          <li key={step.key} className="pd-sn-event">
            {index < steps.length - 1 && <span aria-hidden="true" className={`pd-sn-rail${step.kind === "done" ? " pd-sn-rail--done" : ""}`} />}
            <span aria-hidden="true" className={`pd-sn-dot${step.kind === "done" ? " pd-sn-dot--done" : step.kind === "now" ? " pd-sn-dot--now" : ""}`} />
            <div className="pd-sn-event-title">{step.title}</div>
            {step.meta !== undefined && <div className="pd-sn-event-meta">{step.meta}</div>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function DecisionSheet({ sheet, card, today, busy, fieldErr, stepIn, onClose, onSubmit }: { sheet: NonNullable<Sheet>; card: LeaveDoorCard; today: Day; busy: boolean; fieldErr: boolean; stepIn: boolean; onClose: () => void; onSubmit: (words: string) => void }) {
  const t = useDeskT();
  const range = useRange();
  const titleId = useId();
  const fieldId = useId();
  const errId = useId();
  const [words, setWords] = useState("");
  const [empty, setEmpty] = useState(false);
  const name = firstOf(card.name);
  const kind = moveKindOf(card, today);
  const required = sheet.kind !== "changeNote" || stepIn;
  const title: DeskKey = sheet.kind === "decline" ? "mgr.s.declineTitle" : sheet.kind === "note" ? "mgr.s.noteTitle" : sheet.kind === "withdraw" ? "mgr.w.title" : stepIn ? "mgr.s.whyTitle" : sheet.to === "approved" ? KIND[kind].approve : KIND[kind].decline;
  const label: DeskKey = sheet.kind === "note" ? "mgr.s.note" : "mgr.s.reason";
  const errText = sheet.kind === "note" ? t("mgr.s.noteErr") : t("mgr.s.reasonErr", { name });
  const confirm: DeskKey = sheet.kind === "decline" ? "mgr.d.decline" : sheet.kind === "withdraw" ? "mgr.w.btn" : sheet.kind === "changeNote" ? (sheet.to === "approved" ? KIND[kind].approve : KIND[kind].decline) : "mgr.d.approve";
  const danger = sheet.kind === "decline" || sheet.kind === "withdraw";
  const until = card.first_day === null ? null : daysUntil(card.first_day, today);
  const showErr = empty || fieldErr;
  const submit = () => {
    if (required && words.trim() === "") {
      setEmpty(true);
      document.getElementById(fieldId)?.focus();
      return;
    }
    onSubmit(words);
  };
  return (
    <Sheet labelledBy={titleId} alert={danger} onClose={onClose}>
      <div className="pd-dc-sheet">
        <h2 id={titleId} className="pd-dc-sheet-title">
          {t(title)}
        </h2>
        <p className="pd-dc-sheet-sub">
          <Latin>{card.name}</Latin> · <bdi className="pd-fig">{range(card.first_day, card.last_day)}</bdi>
        </p>
        {sheet.kind === "withdraw" && until !== null && until <= 14 && (
          <div className="pd-dc-ban pd-dc-ban--warn" role="note">
            <Icon name="triangle-alert" size={16} />
            <span>
              <strong>{until < 0 ? t("mgr.w.started") : t("mgr.w.soon", {}, until)}</strong> {t("mgr.w.soonBody", { name })}
            </span>
          </div>
        )}
        <label htmlFor={fieldId} className="pd-dc-label">
          {t(label)}
          {required && <span aria-hidden="true"> *</span>}
        </label>
        <textarea
          id={fieldId}
          className="pd-dc-area"
          rows={4}
          maxLength={500}
          value={words}
          required={required}
          aria-invalid={showErr}
          aria-describedby={showErr ? errId : undefined}
          onChange={(e) => {
            setWords(e.target.value);
            setEmpty(false);
          }}
        />
        {showErr && <FieldError id={errId}>{errText}</FieldError>}
        <p className="pd-dc-line pd-dc-line--small">{sheet.kind === "withdraw" ? t("mgr.w.told", { name }) : required ? t("mgr.s.told", { name }) : t("mgr.s.optional", { name })}</p>
        <div className="pd-dc-sheet-btns">
          <button type="button" className="pd-dc-btn" onClick={onClose}>
            {t("mgr.s.cancel")}
          </button>
          <button type="button" className={`pd-dc-btn ${danger ? "pd-dc-btn--dangerPri" : "pd-dc-btn--primary"}`} disabled={busy} onClick={submit}>
            {t(confirm)}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function DoneCard({ done, id }: { done: NonNullable<Done>; id: string }) {
  const t = useDeskT();
  const { run, busy } = useRun();
  const [none, setNone] = useState(false);
  const next = async () => {
    const found = await run((d) => nextInQueue(d, id));
    if (found === undefined) return;
    if (found === null) {
      setNone(true);
      toast(t("mgr.q.clear"));
      return;
    }
    openDecide(found);
  };
  const negative = done.outcome === "declined" || done.outcome === "withdrawn" || done.outcome === "kept" || done.outcome === "changeDeclined";
  return (
    <section className="pd-h-card pd-dc-done">
      <div className={`pd-dc-ban ${negative ? "pd-dc-ban--neutral" : "pd-dc-ban--pos"}`} role="status">
        <Icon name={negative ? "circle-x" : "circle-check"} size={18} />
        <span>{t(DONE[done.outcome], { name: done.name })}</span>
      </div>
      <div className="pd-dc-btns">
        {!none && (
          <button type="button" className="pd-dc-btn pd-dc-btn--primary" disabled={busy} onClick={() => void next()}>
            {t("mgr.d.next")}
            <Icon name="arrow-right" size={16} flip />
          </button>
        )}
        <button type="button" className="pd-dc-btn" onClick={() => go("approvals")}>
          {t("mgr.d.backTo")}
        </button>
      </div>
    </section>
  );
}

function Decided({ card }: { card: LeaveDoorCard }) {
  const t = useDeskT();
  return (
    <div className="pd-dc-decided">
      <p className="pd-dc-decided-title">
        <Icon name="circle-check" size={18} />
        {t("mgr.d.decided")}
      </p>
      <p className="pd-dc-line">{t("mgr.d.decidedBody", { state: t(stateKeyOf(card.status)) })}</p>
      <button type="button" className="pd-dc-btn" onClick={() => go("approvals")}>
        {t("mgr.d.backTo")}
      </button>
    </div>
  );
}

function Own() {
  const t = useDeskT();
  return (
    <section className="pd-h-card pd-dc-big">
      <span className="pd-h-ic pd-h-ic--muted">
        <Icon name="shield-x" size={20} />
      </span>
      <h2 className="pd-dc-big-title">{t("mgr.d.own")}</h2>
      <p className="pd-dc-line">{t("mgr.d.ownBody")}</p>
      <div className="pd-dc-btns">
        <button type="button" className="pd-dc-btn pd-dc-btn--primary" onClick={() => go("timeoff")}>
          {t("mgr.d.ownOpen")}
        </button>
        <button type="button" className="pd-dc-btn" onClick={() => go("approvals")}>
          <Icon name="arrow-left" size={16} flip />
          {t("mgr.d.backTo")}
        </button>
      </div>
    </section>
  );
}

function Gone() {
  const t = useDeskT();
  return (
    <section className="pd-h-card pd-dc-big">
      <span className="pd-h-ic pd-h-ic--muted">
        <Icon name="inbox" size={20} />
      </span>
      <h2 className="pd-dc-big-title">{t("mgr.d.gone")}</h2>
      <p className="pd-dc-line">{t("mgr.d.goneBody")}</p>
      <button type="button" className="pd-dc-btn" onClick={() => go("approvals")}>
        {t("mgr.d.backTo")}
      </button>
    </section>
  );
}
