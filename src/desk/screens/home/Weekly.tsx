/**
 * The weekly team note on the desk (M18, S53, S54). The engine keeps it as a
 * `notices` row of kind `weekly` whether or not a mail went, so a manager with
 * no mailbox gets it here. The row holds no words: opening it reads the note's
 * two halves again, the way the mail puts them. What waits for the manager is
 * the queue Home already read (the same queue and badge the note counted); who
 * of their team is away is My team's answer for the note's week, booked days
 * only, every one "Away", never a type. "Mark as read" is the notices route.
 */
import { useId, useState } from "react";

import { useRead, useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import type { Id } from "../../wire.ts";
import { Icon, Latin } from "../../ui.tsx";
import { useRange } from "../manager/parts.tsx";
import type { QueueRead } from "../manager/reads.ts";
import { weeklyWaiting, type WeeklyNote, type WeeklyRun } from "./model.ts";
import { NeedRow, Rich, SectionFailed } from "./parts.tsx";
import { markWeeklyRead, readWeeklyAway } from "./reads.ts";

/** Each unread note as a row of "Needs you"; pressed, it opens in place, as a sent notice does. */
export function WeeklyNotes({ notes, managerId, queue, onQueueRetry, today }: { notes: readonly WeeklyNote[]; managerId: Id; queue: QueueRead | null; onQueueRetry: () => void; today: string }) {
  const t = useDeskT();
  const range = useRange();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const [opened, setOpened] = useState<readonly Id[]>([]);
  const [read, setRead] = useState<Readonly<Record<string, number>>>({});
  const onRead = async (note: WeeklyNote) => {
    const done = await run((d) => markWeeklyRead(d, note));
    if (done === undefined) return;
    if (done === null) {
      toast(t("home.weekly.notSaved"), "danger");
      return;
    }
    setRead((held) => ({ ...held, [String(note.id)]: done.at }));
    say(t("home.weekly.readDone", { date: fmt.dayNear(done.at) }));
  };
  return (
    <>
      {notes.map((note) =>
        opened.includes(note.id) ? (
          <WeeklyCard key={String(note.id)} note={note} managerId={managerId} queue={queue} onQueueRetry={onQueueRetry} today={today} readOn={read[String(note.id)] ?? null} busy={busy} onRead={() => void onRead(note)} />
        ) : (
          <NeedRow
            key={String(note.id)}
            icon="users"
            title={t("home.weekly.title")}
            meta={<Rich words={t("home.weekly.meta")} fill={{ range: <bdi className="pd-fig">{range(note.from, note.to)}</bdi> }} />}
            onClick={() => setOpened((held) => [...held, note.id])}
          />
        ),
      )}
    </>
  );
}

/** `queue`: the manager's first page, null when it could not be read. `readOn`: when it was marked read here. */
export function WeeklyCard({ note, managerId, queue, onQueueRetry, today, readOn, busy, onRead }: { note: WeeklyNote; managerId: Id; queue: QueueRead | null; onQueueRetry: () => void; today: string; readOn: number | null; busy: boolean; onRead: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const range = useRange();
  const ids = useId();
  const away = useRead((d) => readWeeklyAway(d, note, managerId), [note.id, managerId]);
  const waiting = queue === null ? null : weeklyWaiting(queue);
  const week = range(note.from, note.to);
  const ahead = today < note.from;
  const run = (one: WeeklyRun): string => {
    if (one.part === "am") return t("home.weekly.morning", { day: fmt.day(one.first) });
    if (one.part === "pm") return t("home.weekly.afternoon", { day: fmt.day(one.first) });
    return one.first === one.last ? fmt.day(one.first) : t("mgr.q.range", { from: fmt.day(one.first), to: fmt.day(one.last) });
  };

  return (
    <section aria-labelledby={`${ids}-h`} className="pd-h-card pd-h-stack pd-h-weekly">
      <div className="pd-h-head">
        <span className="pd-h-ic pd-h-ic--accent">
          <Icon name="users" size={17} />
        </span>
        <div className="pd-h-grow">
          <h3 id={`${ids}-h`} className="pd-h-notice-title">
            {t("home.weekly.title")}
          </h3>
          <p className="pd-h-notice-sent">
            <Rich words={t("home.weekly.meta")} fill={{ range: <bdi className="pd-fig">{week}</bdi> }} />
          </p>
        </div>
      </div>

      <div className="pd-h-weekly-half">
        {waiting === null ? (
          <SectionFailed onRetry={onQueueRetry} />
        ) : waiting.lines.length === 0 ? (
          <p className="pd-h-weekly-h">{t("home.weekly.queueClear")}</p>
        ) : (
          <>
            <h4 className="pd-h-weekly-h">{t("home.weekly.decisions", { count: waiting.count })}</h4>
            <ul className="pd-h-weekly-list">
              {waiting.lines.map((line) => (
                <li key={line.id}>
                  <Rich words={t("home.weekly.decision")} fill={{ dates: <bdi className="pd-fig">{range(line.first, line.last)}</bdi>, days: <bdi className="pd-fig">{fmt.units(line.units)}</bdi> }} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="pd-h-weekly-half">
        {away.state === "loading" ? (
          <p className="pd-h-weekly-h" aria-busy="true">
            <Rich words={t(ahead ? "home.weekly.awayNext" : "home.weekly.away")} fill={{ range: <bdi className="pd-fig">{week}</bdi> }} />
          </p>
        ) : away.state === "failed" ? (
          <SectionFailed onRetry={away.reload} />
        ) : away.value.length === 0 ? (
          <p className="pd-h-weekly-h">{t(ahead ? "home.weekly.fullHouse" : "home.weekly.fullHouseThen")}</p>
        ) : (
          <>
            <h4 className="pd-h-weekly-h">
              <Rich words={t(ahead ? "home.weekly.awayNext" : "home.weekly.away")} fill={{ range: <bdi className="pd-fig">{week}</bdi> }} />
            </h4>
            <ul className="pd-h-weekly-list">
              {away.value.map((line) => (
                <li key={line.id}>
                  <Rich words={t("home.weekly.line")} fill={{ name: <Latin>{line.name}</Latin>, days: <bdi className="pd-fig">{fmt.list(line.runs.map(run))}</bdi> }} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <p className="pd-h-notice-sent">{t("home.weekly.why")}</p>

      {readOn !== null && (
        <p className="pd-h-seen" role="status">
          <Icon name="check" size={14} />
          <span>{t("home.weekly.readDone", { date: fmt.dayNear(readOn) })}</span>
        </p>
      )}
      <div className="pd-h-actions">
        {waiting !== null && waiting.lines.length > 0 && (
          <button type="button" className="pd-h-btn pd-h-btn--primary" onClick={() => go("approvals")}>
            {t("home.weekly.openQueue")}
          </button>
        )}
        {readOn === null && (
          <button type="button" className="pd-h-btn" disabled={busy} onClick={onRead}>
            {t("home.weekly.read")}
          </button>
        )}
      </div>
    </section>
  );
}
