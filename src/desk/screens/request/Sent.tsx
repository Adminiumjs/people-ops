/**
 * E25, Sent (comp 535-568, script 1527-1534): THE SERVER'S REPLY. The type,
 * range, count and state are the row the create answered, read as S15q says: a
 * first approval of two stays `pending` at `step: 2`. A sole owner's request
 * starts `recorded` and a no-approver type `approved`, and both read as such.
 * Who waits to decide is what the dry-run named when it was sent.
 */
import { useEffect, useId, useState } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, say, useDesk } from "../../store.ts";
import { DateFig, Icon } from "../../ui.tsx";
import { dayOf } from "../../wire.ts";
import { requestCode } from "../home/model.ts";
import { sentState, stepName, timelineOf, waitingStep, type SentRecord, type SentState, type TimelineEntry, type TypeCode } from "./model.ts";
import { addNoteAgain } from "./reads.ts";

const TITLE: Readonly<Record<SentState, DeskKey>> = {
  waiting: "request.sent.title",
  booked: "request.sent.titleBooked",
  recorded: "request.sent.titleRecorded",
  moved: "request.sent.title",
};

/** The top bar's title for the request on this screen. */
export const sentTitleKey = (): DeskKey => TITLE[sentState(useDesk.getState().sent?.row["status"])];

const TYPE_WORD: Readonly<Record<TypeCode, DeskKey>> = {
  annual: "request.type.annual",
  parental: "request.type.parental",
  unpaid: "request.type.unpaid",
  toil: "request.type.toil",
};

export function Sent() {
  const sent = useDesk((s) => s.sent);
  // Opened with nothing just sent (a reload, an old link): the person's list is where it lives.
  useEffect(() => {
    if (sent === null) go("timeoff");
  }, [sent]);
  return sent === null ? null : <SentCard sent={sent} />;
}

export function SentCard({ sent }: { sent: SentRecord }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const { row, steps, names, discreet } = sent;
  const state = sentState(row["status"]);
  const words = { hr: t("request.path.hr"), someone: t("request.path.someone") };
  const nameOf = (step: (typeof steps)[number]) => stepName(step, names, words, locale);
  const waiting = waitingStep(row, steps);
  const first = dayOf(row["first_day"]);
  const last = dayOf(row["last_day"]);

  const sub = state === "booked" ? t("request.sent.subBooked") : state === "recorded" ? t("request.sent.subRecorded") : state === "moved" ? t("request.sent.subMoved") : waiting === null ? t("request.sent.subAny") : t("request.sent.sub", { name: nameOf(waiting) });

  const titleOf = (entry: TimelineEntry): string => {
    switch (entry.what) {
      case "sent":
        return t("request.tl.sent");
      case "booked":
        return t("request.tl.booked");
      case "recorded":
        return t("request.tl.recorded");
      case "stepDone":
        return t("request.tl.stepDone", { n: entry.step.step });
      case "waiting":
        return t("request.tl.waiting", { name: nameOf(entry.step) });
      case "waitingAny":
        return t("request.tl.waitingAny");
      default:
        return entry.step.hr && entry.step.userIds.length === 0 ? t("request.tl.hr") : t("request.tl.then", { name: nameOf(entry.step) });
    }
  };
  const metaOf = (entry: TimelineEntry): string => {
    if (entry.what === "sent") return fmt.dayTime(row["asked_at"]);
    return entry.what === "booked" && entry.kind === "future" ? t("request.tl.bookedMeta") : "";
  };
  const timeline = timelineOf(row, steps);

  const next: string[] =
    state === "waiting"
      ? [waiting === null ? t("request.next.holdAny") : t("request.next.hold", { name: nameOf(waiting) }), t(discreet ? "request.next.approveDiscreet" : "request.next.approve"), t("request.next.cancel")]
      : state === "moved"
        ? []
        : [t(discreet ? "request.next.teamDiscreet" : "request.next.team"), t("request.next.change")];

  return (
    <section className="pd-sn">
      <div className="pd-sn-head">
        <span className="pd-sn-ic">
          <Icon name="send" size={20} flip />
        </span>
        <div className="pd-sn-headtext">
          <h2 className="pd-sn-title">{t(TITLE[state])}</h2>
          <p className="pd-sn-sub">{sub}</p>
        </div>
        <span dir="ltr" className="pd-sn-code">
          {requestCode(row)}
        </span>
      </div>
      <div className="pd-sn-tiles">
        <div className="pd-sn-tile">
          <div className="pd-rq-eyebrow">{t("request.days.title")}</div>
          <div className="pd-sn-range">
            <DateFig>{first === last ? fmt.date(first) : t("home.next.range", { from: fmt.date(first), to: fmt.date(last) })}</DateFig>
          </div>
        </div>
        <div className="pd-sn-tile">
          <div className="pd-rq-eyebrow">{t("request.sum.counted")}</div>
          <div className="pd-sn-units">
            <bdi className="pd-fig pd-fig--strong">{fmt.units(row["units"])}</bdi>
          </div>
        </div>
        {sent.code !== null && (
          <div className="pd-sn-tile">
            <div className="pd-rq-eyebrow">{t("request.type.title")}</div>
            <div className="pd-sn-type">
              <span aria-hidden="true" className={`pd-rq-type-dot pd-rq-type-dot--sm pd-rq-tint--${sent.code}`} />
              {t(TYPE_WORD[sent.code])}
            </div>
          </div>
        )}
      </div>
      {sent.noteSaved === false && <NoteRetry sent={sent} />}
      <ol className="pd-sn-line">
        {timeline.map((entry, index) => (
          <li key={index} className="pd-sn-event">
            {index < timeline.length - 1 && <span aria-hidden="true" className={`pd-sn-rail pd-sn-rail--${entry.kind}`} />}
            <span aria-hidden="true" className={`pd-sn-dot pd-sn-dot--${entry.kind}`} />
            <div className="pd-sn-event-title">{titleOf(entry)}</div>
            {metaOf(entry) !== "" && <div className="pd-sn-event-meta">{metaOf(entry)}</div>}
          </li>
        ))}
      </ol>
      {next.length > 0 && (
        <div className="pd-sn-next">
          <h3 className="pd-rq-h">{t("request.next.title")}</h3>
          <ul className="pd-sn-steps">
            {next.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="pd-sn-actions">
        <button type="button" className="pd-sn-primary" onClick={() => go("timeoff")}>
          {t("request.sent.seeTimeoff")}
        </button>
        <button type="button" className="pd-sn-secondary" onClick={() => go("home")}>
          {t("status.backHome")}
        </button>
      </div>
    </section>
  );
}

/** The request stands. Only the note goes again, from here (Found 13). */
function NoteRetry({ sent }: { sent: SentRecord }) {
  const t = useDeskT();
  const id = useId();
  const { busy, run } = useRun();
  const [note, setNote] = useState(sent.note);
  const [failed, setFailed] = useState(false);
  const add = async () => {
    const saved = await run((d) => addNoteAgain(d, sent.row.id, note));
    if (saved === true) {
      useDesk.setState({ sent: { ...sent, noteSaved: true, note } });
      say(t("request.note.saved"));
      return;
    }
    setFailed(true);
  };
  return (
    <div className="pd-rq-short pd-sn-note" role="alert">
      <label htmlFor={id} className="pd-rq-short-why">
        {t("request.note.failed")}
      </label>
      <textarea id={id} className="pd-rq-textarea" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      {failed && <p className="pd-rq-short-why">{t("shell.failed")}</p>}
      <button type="button" className="pd-rq-bookfrom" disabled={busy || note.trim() === ""} onClick={() => void add()}>
        {t("request.note.add")}
      </button>
    </div>
  );
}
