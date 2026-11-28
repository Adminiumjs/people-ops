/**
 * "I'm off sick" (comp E26-E29, markup 939-976, script 1606-1622): two taps to
 * report today, today's report as it was sent, "Still off?" from the morning
 * after, and a report that landed on booked time off.
 *
 * THE CLIENT DECIDES NOTHING. Who was told is the event the server wrote
 * (`told`, S22 a/b); without it no one is named. A day that landed on booked
 * time off is a `displaced` day the server stored. Whether the policy wants a
 * doctor's note is the policy group's preset. No reason, note or diagnosis is
 * asked for, anywhere (plan §4.2).
 */
import { useId, useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { closeOverlay, say, toast, wrote } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { DateFig, Icon, Latin, Sheet } from "../../ui.tsx";
import type { Row } from "../../wire.ts";
import { Rich } from "../home/parts.tsx";
import { mintKey } from "../request/model.ts";
import { extendCode, sheetMode, type Told } from "./model.ts";
import { endReport, extendReport, readSickOpening, sendReport, type SickSent } from "./reads.ts";

const SENT: Record<Exclude<Told, null> | "none", DeskKey> = { manager: "sick.sent.manager", hr: "sick.sent.hr", other: "sick.sent.other", none: "sick.sent.none" };
const STILL_BODY: Record<"manager" | "hr" | "none", DeskKey> = { manager: "sick.still.manager", hr: "sick.still.hr", none: "sick.still.none" };
const STILL_DONE: Record<"manager" | "hr" | "none", DeskKey> = { manager: "sick.still.doneManager", hr: "sick.still.doneHr", none: "sick.still.doneNone" };
const BACK: Record<"manager" | "hr", DeskKey> = { manager: "sick.back.manager", hr: "sick.back.hr" };

const looksAgain = (code: string): boolean => code === "LEAVE_MOVED" || code === "WRITE_CONFLICT";

export function SickSheet() {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const titleId = useId();
  const errId = useId();
  const { busy, run } = useRun();
  const employeeId = me.employee.id;
  const [clientKey] = useState(mintKey);
  const [picked, setPicked] = useState(false);
  const [pickErr, setPickErr] = useState(false);
  const [sent, setSent] = useState<SickSent | null>(null);
  const [stillDone, setStillDone] = useState<Told | "done" | null>(null);
  const [problem, setProblem] = useState<DeskKey | null>(null);

  const opening = useRead((d) => readSickOpening(d, me, today), [employeeId, today]);

  const refused = (code: string) => {
    if (code === "LEAVE_SAMPLE_PERSON") return setProblem("home.refused.sample");
    if (code === "LEAVE_OVERLAP") return setProblem("sick.already");
    if (looksAgain(code)) {
      setProblem("home.refused.moved");
      opening.reload();
      return;
    }
    setProblem("shell.failed");
  };

  const report = async () => {
    if (!picked) {
      setPickErr(true);
      return;
    }
    setProblem(null);
    const result = await run((d) => sendReport(d, me, today, clientKey));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal.code);
    setSent(result.value);
    say(t("sick.sent"));
    wrote();
  };

  const backToday = async (row: Row) => {
    setProblem(null);
    const result = await run((d) => endReport(d, row));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal.code);
    const { told } = result.value;
    closeOverlay();
    toast(t(told === "manager" || told === "hr" ? BACK[told] : "home.sick.backDone"));
    wrote();
  };

  const stillOff = async (row: Row) => {
    setProblem(null);
    const result = await run((d) => extendReport(d, row, today));
    if (result === undefined) return;
    if (!result.ok) {
      if (result.refusal.code === "VALIDATION_FAILED" && extendCode(result.refusal.details) === "one-at-a-time") return setProblem("sick.still.gap");
      return refused(result.refusal.code);
    }
    const { told } = result.value;
    setStillDone(told ?? "done");
    say(t(STILL_DONE[twoWho(told)]));
    wrote();
  };

  const mode = opening.state === "ready" ? sheetMode(opening.value.report, today) : null;
  const known = opening.state === "ready" ? opening.value : null;
  let view: SickView;
  if (opening.state === "loading") view = { kind: "loading" };
  else if (opening.state === "failed" || known === null || mode === null) view = { kind: "failed" };
  else if (sent !== null && sent.displaced !== null) view = { kind: "onleave", told: sent.told, german: known.german, day: sent.displaced };
  else if (sent !== null) view = { kind: "sent", told: sent.told, german: known.german, place: known.place };
  else if (mode.kind === "today") view = { kind: "today", told: known.told, german: known.german, place: known.place };
  else if (mode.kind === "still") view = { kind: "still", told: known.told, done: stillDone };
  else view = { kind: "report", picked, pickErr };
  const row = mode !== null && mode.kind !== "report" ? mode.report : null;

  const on: SickHandlers = {
    pick: () => {
      setPicked((was) => !was);
      setPickErr(false);
    },
    send: () => void report(),
    back: () => row !== null && void backToday(row),
    still: () => row !== null && void stillOff(row),
    retry: opening.reload,
  };

  return (
    <Sheet labelledBy={titleId} onClose={closeOverlay}>
      <div className="pd-sk-head">
        <h2 id={titleId} className="pd-sk-title">
          {t(sickTitle(view))}
        </h2>
        <button type="button" className="pd-sk-close" aria-label={t("shell.close")} onClick={closeOverlay}>
          <Icon name="x" size={17} />
        </button>
      </div>
      <SickBody view={view} busy={busy} errId={errId} on={on} />
      {problem !== null && (
        <p role="alert" className="pd-sk-err">
          {t(problem)}
        </p>
      )}
    </Sheet>
  );
}

/** What the sheet shows, from what it knows. */
export type SickView =
  | { kind: "loading" }
  | { kind: "failed" }
  /** E26. */
  | { kind: "report"; picked: boolean; pickErr: boolean }
  /** E27, just sent. */
  | { kind: "sent"; told: Told; german: boolean; place: string | null }
  /** E29: it landed on a booked day. */
  | { kind: "onleave"; told: Told; german: boolean; day: string }
  /** Opened again on the report's day (P1b-F16). */
  | { kind: "today"; told: Told; german: boolean; place: string | null }
  /** E28, the morning after. `done`: "Still off" went through, with who it told. */
  | { kind: "still"; told: Told; done: Told | "done" | null };

export interface SickHandlers {
  pick: () => void;
  send: () => void;
  back: () => void;
  still: () => void;
  retry: () => void;
}

export function sickTitle(view: SickView): DeskKey {
  switch (view.kind) {
    case "sent":
      return "sick.sent";
    case "onleave":
      return "sick.onleave.title";
    case "today":
      return "home.sick.today";
    case "still":
      return "sick.still.title";
    default:
      return "sick.title";
  }
}

const twoWho = (told: Told | "done" | null): "manager" | "hr" | "none" => (told === "manager" || told === "hr" ? told : "none");

export function SickBody({ view, busy, errId, on }: { view: SickView; busy: boolean; errId: string; on: SickHandlers }) {
  const t = useDeskT();
  const fmt = useFmt();

  const deLine = (german: boolean, place: string | null) =>
    german && (
      <p className="pd-sk-de">
        <Icon name="file-heart" size={16} />
        <span>
          {place !== null && (
            <span className="pd-sk-de-place">
              <Latin>{place}</Latin>
            </span>
          )}
          {t("sick.de")}
        </span>
      </p>
    );
  const doneButton = (
    <button type="button" className="pd-sk-done" onClick={closeOverlay}>
      {t("sick.done")}
    </button>
  );

  switch (view.kind) {
    case "loading":
      return <div className="pd-skel" style={{ blockSize: 120 }} />;
    case "failed":
      return (
        <div className="pd-sk-col">
          <p className="pd-sk-body" role="alert">
            {t("status.offline")}
          </p>
          <button type="button" className="pd-sk-done" onClick={on.retry}>
            {t("status.tryAgain")}
          </button>
        </div>
      );
    case "onleave":
      // A success, never an error (comp 970-976).
      return (
        <div className="pd-sk-col">
          <p className="pd-sk-pos">
            <Icon name="check" size={16} />
            <span>
              <Rich words={t(view.german ? "sick.onleaveDe" : "sick.onleave")} fill={{ date: <DateFig>{fmt.dayNear(view.day)}</DateFig> }} />
            </span>
          </p>
          <p className="pd-sk-muted">
            {t("sick.sent")} {t(SENT[view.told ?? "none"])}
          </p>
          {doneButton}
        </div>
      );
    case "sent":
    case "today":
      return (
        <div className="pd-sk-col">
          <p className="pd-sk-body">{t(SENT[view.told ?? "none"])}</p>
          {deLine(view.german, view.place)}
          {doneButton}
        </div>
      );
    case "still":
      return (
        <div className="pd-sk-col">
          <p className="pd-sk-body">{t(STILL_BODY[twoWho(view.told)])}</p>
          {view.done !== null && (
            <p role="status" className="pd-sk-still-done">
              {t(STILL_DONE[twoWho(view.done)])}
            </p>
          )}
          <div className="pd-sk-pair">
            <button type="button" className="pd-sk-secondary" disabled={busy} onClick={on.back}>
              {t("home.sick.back")}
            </button>
            {view.done === null ? (
              <button type="button" className="pd-sk-primary" disabled={busy} onClick={on.still} data-autofocus="">
                {t("sick.still")}
              </button>
            ) : (
              <button type="button" className="pd-sk-primary" onClick={closeOverlay}>
                {t("sick.done")}
              </button>
            )}
          </div>
        </div>
      );
    case "report":
      // E26: two taps, and nothing to fill in.
      return (
        <div className="pd-sk-col pd-sk-col--report">
          <button type="button" className={`pd-sk-pick${view.picked ? " pd-sk-pick--on" : ""}`} aria-pressed={view.picked} data-autofocus="" onClick={on.pick}>
            <span className="pd-sk-pick-ic">
              <Icon name="thermometer" size={20} />
            </span>
            <span className="pd-sk-grow">{t("sick.opt")}</span>
            {view.picked && (
              <span className="pd-sk-pick-check">
                <Icon name="check" size={18} />
              </span>
            )}
          </button>
          <p className="pd-sk-told">
            <Icon name="user-check" size={15} />
            {t("sick.toldBefore")}
          </p>
          <button type="button" className="pd-sk-send" disabled={busy} aria-describedby={view.pickErr ? errId : undefined} onClick={on.send}>
            {t("sick.send")}
          </button>
          {view.pickErr && (
            <p id={errId} role="alert" className="pd-sk-err">
              {t("sick.pick")}
            </p>
          )}
        </div>
      );
  }
}
