/**
 * Home (comp E09-E12, E14; markup 255-373, script 1370-1417) and the joiner's
 * page before day one (E13, 375-397).
 *
 * THE CLIENT DECIDES NOTHING. Balances are `GET …/state`, who is away is the
 * door's `away`, and each section reads for itself: one that fails says so in
 * its own card, and never reads as "nothing booked" or "full house".
 */
import { useId, useState } from "react";

import { useEnv, useMe, useOff, useRead, useRun } from "../env.tsx";
import { greetingKey, useFmt, useZone } from "../format.ts";
import { useDeskT, type DeskKey } from "../i18n/index.ts";
import type { LeaveStanding } from "../leave.ts";
import { go, openOverlay, say, toast, useDesk } from "../store.ts";
import { dayIn } from "../time.ts";
import { DateFig, Icon, PersonTile, Skeleton } from "../ui.tsx";
import { text, type Id, type Row } from "../wire.ts";
import { backTodayDay, balanceCards, hasDueNotice, nextTimeOff, noticesToShow, seenOf } from "./home/model.ts";
import { AwayBody, BalanceCard, firstNameOf, NeedsSection, NextBody, Rich, SectionFailed, SickCard, SignInIssued } from "./home/parts.tsx";
import { readAway, readJoiner, readMine, readNeeds, readPattern, readWeekly, type HomeNeeds } from "./home/reads.ts";
import type { WeeklyNote } from "./home/model.ts";
import { WeeklyNotes } from "./home/Weekly.tsx";
import { openReport, toldBy } from "./sick/model.ts";
import { YearNotClosed } from "./hr/close/YearBanner.tsx";
import { QueueRow } from "./manager/parts.tsx";
import { readQueue, type QueueRead } from "./manager/reads.ts";
import { typeWord } from "../typeWord.ts";

/** How many of a decider's waiting requests Home lists before "Open Approvals" (comp D01). */
const HOME_QUEUE = 4;

/** A read that only adds words: failing, it adds none. */
const d0 = (read: () => Promise<Row[]>): Promise<Row[]> => read().catch(() => [] as Row[]);

/** The request form (E15). */
const toRequest = () => go("request");

/** The row moved on (both stale-`seen` codes arrive as `LEAVE_MOVED`), or someone held it this moment: read it again. */
const looksAgain = (code: string): boolean => code === "LEAVE_MOVED" || code === "WRITE_CONFLICT";

function refusalKey(code: string): DeskKey {
  if (code === "LEAVE_SAMPLE_PERSON") return "home.refused.sample";
  return looksAgain(code) ? "home.refused.moved" : "shell.failed";
}

export function Home() {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const employeeId = me.employee.id;
  const dismissed = useDesk((s) => s.dismissed);
  // A sheet that wrote (a sick report) bumps this, and Home reads again (P1b-F16).
  const stamp = useDesk((s) => s.stamp);
  const [firstDayKept, setFirstDayKept] = useState(false);
  const { busy, run } = useRun();
  const nextId = useId();
  const awayId = useId();

  const standing = useRead((d) => d.leave.state(), [stamp]);
  const mine = useRead((d) => readMine(d, employeeId, today), [employeeId, today, stamp]);
  const needs = useRead((d) => readNeeds(d, employeeId), [employeeId]);
  const pattern = useRead((d) => readPattern(d, employeeId, today).catch(() => null), [employeeId, today]);
  const types = useRead((d) => d.rows("leave_types").catch(() => [] as Row[]), []);
  const away = useRead((d) => readAway(d, today), [today]);
  const decides = door.who().roles.includes("manager") || door.who().roles.includes("hr");
  // A decider's queue opens "Needs you" (D01). Failing, it adds nothing, and never reads as "Queue clear".
  const queue = useRead((d) => (decides ? readQueue(d, 1).catch(() => null) : Promise.resolve(null)), [decides, stamp]);
  // S54: the weekly team note, kept for a manager whether or not a mail went. Failing, it adds nothing.
  const weekly = useRead((d) => readWeekly(d, employeeId, zone).catch(() => [] as WeeklyNote[]), [employeeId, zone, stamp]);

  const sick = mine.state === "ready" ? mine.value.sick : null;
  const open = mine.state === "ready" ? openReport(mine.value.requests, today) : null;

  const backToday = async (report: Row) => {
    const day = backTodayDay(report, today);
    const result = await run((d) => d.leave.sickEnd(report.id, day, seenOf(report)));
    if (result === undefined) return;
    if (!result.ok) {
      toast(t(refusalKey(result.refusal.code)), "danger");
      if (looksAgain(result.refusal.code)) mine.reload();
      return;
    }
    // Who was told is the server's (S22 b). Without its word, nobody is named (P1a-F21).
    const told = toldBy(await d0(() => door.rows("request_events", { where: { column: "request_id", op: "eq", value: report.id } })), "sick-ended");
    toast(t(told === "manager" ? "sick.back.manager" : told === "hr" ? "sick.back.hr" : "home.sick.backDone"));
    // S15z: a report's first day stays a sick day, and Home says so where it stays.
    if (day === today) {
      setFirstDayKept(true);
      say(t("sick.back.firstDay"));
    }
    mine.reload();
    standing.reload();
  };

  const figures = standing.state === "ready" ? standing.value : null;
  const typeName = (typeId: string): string | null => {
    const row = types.state === "ready" ? types.value.find((one) => String(one.id) === typeId) : undefined;
    return row === undefined ? null : typeWord(t, row["code"], row["name"]);
  };
  const patternNow = pattern.state === "ready" ? pattern.value : null;

  return (
    <div className="pd-home">
      <IssuedNotice />
      {/* D51: HR's alone, once the year has ended and its close has not run. */}
      <YearNotClosed />
      {firstDayKept && (
        <p className="pd-h-kept" role="status">
          <Icon name="info" size={16} />
          <span>{t("sick.back.firstDay")}</span>
        </p>
      )}
      {sick !== null && mine.state === "ready" && <SickCard reportedAt={sick["asked_at"]} told={mine.value.told} busy={busy} onBack={() => void backToday(sick)} />}
      <h2 className="pd-h-greet">{t(greetingKey(door.now(), zone), { first: firstNameOf(me.employee) })}</h2>
      <div className="pd-h-big">
        <button type="button" className="pd-h-bigbtn pd-h-bigbtn--primary" onClick={toRequest}>
          <Icon name="calendar-plus" size={19} />
          {t("home.btn.request")}
        </button>
        <button type="button" className="pd-h-bigbtn" onClick={() => openOverlay({ kind: "sick", reportId: open?.id ?? null })}>
          <span className="pd-h-sick-ic">
            <Icon name="thermometer" size={19} />
          </span>
          {t("home.btn.sick")}
        </button>
      </div>

      {needs.state === "loading" || standing.state === "loading" ? (
        <Skeleton height={60} />
      ) : needs.state === "failed" ? (
        <SectionFailed onRetry={needs.reload} />
      ) : (
        <NeedsView needs={needs.value} figures={figures} dismissed={dismissed} unknownDue={standing.state === "failed" && hasDueNotice(needs.value.notices)} queue={queue.state === "ready" ? queue.value : decides ? null : undefined} onQueueRetry={queue.reload} weekly={weekly.state === "ready" ? weekly.value : []} managerId={employeeId} types={types.state === "ready" ? types.value : []} today={today} />
      )}

      {standing.state === "loading" ? (
        <Skeleton height={190} />
      ) : standing.state === "failed" ? (
        <SectionFailed onRetry={standing.reload} />
      ) : (
        figures !== null && (
          <div className="pd-h-grid">
            {balanceCards(figures).map((b) => (
              <BalanceCard key={b.key} b={b} typeName={typeName(b.typeId)} pattern={patternNow} onWhy={() => {
                  go("timeoff");
                  openOverlay({ kind: "balance" });
                }} />
            ))}
          </div>
        )
      )}

      <div className="pd-h-grid">
        <section aria-labelledby={nextId} className="pd-h-card">
          <h3 id={nextId} className="pd-h-card-title">
            {t("home.next.title")}
          </h3>
          {mine.state === "loading" ? <Skeleton height={80} /> : mine.state === "failed" ? <SectionFailed onRetry={mine.reload} /> : <NextBody row={nextTimeOff(mine.value.requests, today)} />}
        </section>
        <section aria-labelledby={awayId} className="pd-h-card">
          <h3 id={awayId} className="pd-h-card-title">
            {t("home.away.title")}
          </h3>
          {away.state === "loading" ? <Skeleton height={60} /> : away.state === "failed" ? <SectionFailed onRetry={away.reload} /> : <AwayBody refused={away.value.refused} tiles={away.value.tiles} />}
        </section>
      </div>
    </div>
  );
}

/**
 * S51 M3: "HR issued a sign-in for you on <date>", until the person dismisses
 * it. A read that fails, or an engine before it, shows nothing.
 */
function IssuedNotice() {
  const { door } = useEnv();
  const read = useRead((d) => (d.signInIssued === undefined ? Promise.resolve(null) : d.signInIssued().catch(() => null)), []);
  if (read.state !== "ready" || read.value === null) return null;
  return (
    <SignInIssued
      at={read.value.at}
      onDismiss={async () => {
        await door.dismissSignInIssued?.();
        read.reload();
      }}
    />
  );
}

/** `queue`: a decider's first page; null while unread or failed (nothing is claimed); undefined for someone who decides nothing. */
function NeedsView({ needs, figures, dismissed, unknownDue, queue, onQueueRetry, weekly, managerId, types, today }: { needs: HomeNeeds; figures: LeaveStanding | null; dismissed: readonly string[]; unknownDue: boolean; queue: QueueRead | null | undefined; onQueueRetry: () => void; weekly: readonly WeeklyNote[]; managerId: Id; types: readonly Row[]; today: string }) {
  const t = useDeskT();
  const notices = noticesToShow(needs.notices, figures, dismissed);
  // Policies to read live in Documents: with Documents switched off (S45) none is shown here either.
  const off = useOff();
  const policies = off.includes("docs") ? [] : needs.policies;
  const lines = queue?.lines ?? [];
  const empty = policies.length === 0 && notices.length === 0 && lines.length === 0 && weekly.length === 0 && queue !== null;
  const waiting =
    lines.length === 0 ? null : (
      <>
        {lines.slice(0, HOME_QUEUE).map((line) => (
          <QueueRow key={line.id} line={line} types={types} today={today} />
        ))}
        {(lines.length > HOME_QUEUE || queue?.nextCursor != null) && (
          <button type="button" className="pd-to-btn pd-ap-more" onClick={() => go("approvals")}>
            {t("mgr.q.open")}
          </button>
        )}
      </>
    );
  // With the balance unread, a due reminder can't be drawn, and "nothing needs you" could be untrue.
  const notes = weekly.length === 0 ? null : <WeeklyNotes notes={weekly} managerId={managerId} queue={queue ?? null} onQueueRetry={onQueueRetry} today={today} />;
  return <NeedsSection policies={policies} notices={notices} clear={empty && !unknownDue} onPolicy={() => go("docs")} onBook={toRequest} queue={waiting} weekly={notes} />;
}

/**
 * E13, before the first day: three cards and nothing else. The ring is never
 * drawn complete, because most of their tasks aren't visible yet (P1a-F14).
 */
export function JoinerHome() {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const fmt = useFmt();
  const employeeId = me.employee.id;
  const facts = useRead((d) => readJoiner(d, employeeId), [employeeId]);
  const off = useOff();
  const name = text(me.employee["name"]) ?? door.who().name;
  const company = me.company ?? door.facts().appName ?? t("shell.product");
  const start = text(me.employment?.["start_date"]);
  const known = facts.state === "ready" ? facts.value : null;
  return (
    <div className="pd-home pd-home--joiner">
      <IssuedNotice />
      <h2 className="pd-h-greet">{t("home.joiner.title", { company, first: firstNameOf(me.employee) })}</h2>
      <p className="pd-h-joiner-sub">{start === null ? t("home.joiner.subNoDate") : <Rich words={t("home.joiner.sub")} fill={{ date: <DateFig>{fmt.dayNear(start)}</DateFig> }} />}</p>
      <div className="pd-h-joiner-grid">
        {!off.includes("first") && (
          <button type="button" className="pd-h-joiner-card" onClick={() => go("first")}>
            <span className="pd-h-ring">
              <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
                <circle cx="26" cy="26" r="21" fill="none" stroke="var(--surface-3)" strokeWidth="6" />
              </svg>
            </span>
            <span className="pd-h-grow">
              <span className="pd-h-joiner-name">{t("shell.nav.first")}</span>
              {known !== null && known.total > 0 && <span className="pd-h-joiner-count">{t("home.joiner.done", { done: known.done, total: known.total })}</span>}
              {known?.buddy != null && <span className="pd-h-joiner-note">{t("home.joiner.buddy", { name: known.buddy })}</span>}
            </span>
          </button>
        )}
        {!off.includes("docs") && (
          <button type="button" className="pd-h-joiner-card" onClick={() => go("docs")}>
            <span className="pd-h-ic44">
              <Icon name="folder-open" size={20} />
            </span>
            <span>
              <span className="pd-h-joiner-name">{t("shell.nav.docs")}</span>
              <span className="pd-h-joiner-note pd-h-joiner-note--first">{t("home.joiner.docs")}</span>
            </span>
          </button>
        )}
        <button type="button" className="pd-h-joiner-card" onClick={() => go("me")}>
          <PersonTile name={name} tint={text(me.employee["tint"])} size={44} />
          <span>
            <span className="pd-h-joiner-name">{t("shell.nav.me")}</span>
            <span className="pd-h-joiner-note pd-h-joiner-note--first">{t("home.joiner.me")}</span>
          </span>
        </button>
      </div>
      <p className="pd-h-joiner-more">
        <Icon name="calendar-check" size={15} />
        {t("home.joiner.more")}
      </p>
    </div>
  );
}
