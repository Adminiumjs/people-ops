/**
 * Someone is leaving (comp D29-D32, 1340-1368; leave.md B11; D33).
 *
 * HR opens it from a person's sheet on People. The case (last day, reason) is
 * HR's alone; the side card is the live statement, the leaver run's preview,
 * worked out again on each open and posting nothing. Announcing is one way
 * (D33): the leaving list opens to its people, the case and their employment
 * say so, and the leaving is posted at once (the engine refuses to post a
 * leaving nobody announced, S33). A death in service is quiet: never
 * announced, posted with nobody told, and sign-in ends at once (P2b-F4).
 * After the last day HR marks them as left, and Bring back finds them.
 *
 * Departures: F-D37 onward in `progress-f.md`.
 */
import { useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy, type DeskT, type Refused } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { DateFig, Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, KV, P, Page, Pill, Ring, Row, Rows, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { firstOf } from "./checklists/model.ts";
import { caseProblems, isQuiet, REASON_KEY, REASONS, REQUEST_TO_KEY, stageOf, statementOrder, type CaseForm, type LeaverView, type StatementLine } from "./leaving/model.ts";
import { announce, closeCase, liveStatement, postLeaving, readLeaving, saveCase, startLeavingList, switchOff, undoLeaving, type LeavingRead } from "./leaving/reads.ts";
import { useHr } from "./store.ts";

interface Shown {
  read: LeavingRead;
  /** The live preview, or the posted line once posted. */
  line: LeaverView | null;
  sample: boolean;
  refused: string | null;
}

async function readAll(door: Parameters<typeof readLeaving>[0], id: string, why: (refused: Refused) => string): Promise<Shown | null> {
  const read = await readLeaving(door, id);
  if (read === null) return null;
  if (read.applied?.outcome === "done" || read.current?.lastDay === null || read.current?.lastDay === undefined) return { read, line: read.applied?.outcome === "done" ? read.applied : null, sample: read.access?.state === "sample", refused: null };
  const live = await liveStatement(door, id, read.current.lastDay);
  if (!live.ok) return { read, line: null, sample: read.access?.state === "sample", refused: why(live.refusal) };
  return { read, line: live.value.line, sample: live.value.line === null && (live.value.sampleSkipped ?? 0) > 0, refused: live.value.line?.outcome === "error" ? live.value.line.error : null };
}

const statusKey = (status: string) => (status === "approved" ? "leaving.state.approved" : "leaving.state.pending");

export function Leaving() {
  const t = useDeskT();
  const id = useHr((s) => s.leaving);
  if (id === null)
    return (
      <Page
        main={
          <Card>
            <Empty icon="door-open" title={t("leaving.title")} tone="neutral">
              {t("leaving.pick")}
            </Empty>
            <Btns layout="end">
              <Btn kind="pri" icon="users" onClick={() => go("people")}>
                {t("leaving.toPeople")}
              </Btn>
            </Btns>
          </Card>
        }
      />
    );
  return <LeavingCase id={id} />;
}

function LeavingCase({ id }: { id: string }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const me = useMe();
  const { door } = useEnv();
  const today = dayIn(door.now(), useZone());
  const read = useRead((d) => readAll(d, id, why), [id, why]);
  const { busy, run } = useRun();
  const [form, setForm] = useState<CaseForm | null>(null);
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState<"announce" | "off" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (read.state === "loading") return <Page main={<Skeleton height={420} />} side={<Skeleton height={200} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  if (read.value === null) return <Page main={<Card><Empty icon="user-x" title={t("leaving.pick")} tone="neutral" /></Card>} />;
  const { read: r, line, sample } = read.value;
  const current = r.current;
  const name = String(r.person["name"] ?? "");
  const first = firstOf(r.person);
  const shownForm: CaseForm = form ?? { lastDay: current?.lastDay ?? "", reason: current?.reason ?? "" };
  const problems = caseProblems(shownForm, r.started);
  const stage = stageOf(current, r.applied, today);
  const quiet = isQuiet(current?.reason ?? null);
  const lastDay = current?.lastDay ?? null;
  const posted = r.applied?.outcome === "done" ? r.applied : null;
  const signsIn = r.access !== null && (r.access.state === "active" || r.access.state === "invited");
  const fail = (message: string) => (setProblem(t("leaving.failed", { why: message })), say(t("leaving.failed", { why: message })));

  const save = () => {
    setTried(true);
    if (problems.length > 0) {
      document.getElementById(problems.includes("reason") ? "pd-lv-r" : "pd-lv-d")?.focus();
      return;
    }
    void run(async (d) => {
      setProblem(null);
      const out = await saveCase(d, id, current, shownForm);
      if (out !== null && !out.ok) return setProblem(why(out.refusal));
      setForm(null);
      setTried(false);
      toast(t("leaving.saved"));
      read.reload();
    });
  };

  const startList = () =>
    void run(async (d) => {
      if (lastDay === null) return;
      const out = await startLeavingList(d, r, lastDay, me.employee.id);
      if (!out.ok) return setProblem(why(out.refusal));
      toast(t("leaving.list.started"));
      read.reload();
    });

  const post = (q: boolean) =>
    void run(async (d) => {
      if (lastDay === null) return;
      const out = await postLeaving(d, id, lastDay, q);
      if (!out.ok) return fail(why(out.refusal));
      const failed = out.value.applied.failed[0];
      if (failed !== undefined) return fail(failed.message);
      if (q && signsIn) await switchOff(d, id);
      toast(q ? t("leaving.quiet.done") : t("leaving.announced", { first }));
      read.reload();
    });

  const doAnnounce = () =>
    void run(async (d) => {
      setConfirm(null);
      const out = await announce(d, r);
      if (!out.ok) return fail(why(out.refusal));
      if (lastDay === null) return read.reload();
      const posting = await postLeaving(d, id, lastDay, false);
      if (!posting.ok) return (fail(why(posting.refusal)), read.reload());
      const failed = posting.value.applied.failed[0];
      if (failed !== undefined) return (fail(failed.message), read.reload());
      toast(t("leaving.announced", { first }));
      read.reload();
    });

  const undo = () =>
    void run(async (d) => {
      if (posted === null) return;
      const out = await undoLeaving(d, posted);
      if (!out.ok) return setProblem(why(out.refusal));
      const refused = out.value.refused[0];
      if (refused !== undefined) return setProblem(refused.message);
      toast(t("leaving.undone"));
      read.reload();
    });

  const off = () =>
    void run(async (d) => {
      setConfirm(null);
      const out = await switchOff(d, id);
      if (!out.ok) return setProblem(why(out.refusal));
      toast(t("leaving.off.done"));
      read.reload();
    });

  const markLeft = () =>
    void run(async (d) => {
      const out = await closeCase(d, r);
      if (!out.ok) return setProblem(why(out.refusal));
      toast(t("leaving.closed.toast", { first }));
      read.reload();
    });

  const editable = stage === "none" || stage === "draft" || stage === "announced";
  const err = (p: "lastDay" | "reason") => {
    if (!tried) return undefined;
    if (p === "reason") return problems.includes("reason") ? t("leaving.err.reason") : undefined;
    if (problems.includes("lastDay")) return t("leaving.err.lastDay");
    if (problems.includes("beforeStart")) return t("leaving.err.beforeStart", { date: fmt.day(r.started) });
    return undefined;
  };
  const meta = [String(r.person["staff_ref"] ?? "") || null].filter((one) => one !== null).join(" · ");

  const main = (
    <>
      <Card>
        <Rows>
          <Row person={{ name }} title={<Latin>{name}</Latin>} meta={meta || undefined} chips={quiet || stage === "none" ? undefined : <Pill tone={stage === "closed" ? "neutral" : "warn"}>{stage === "closed" ? t("people.status.left") : t("people.status.leaving")}</Pill>} />
        </Rows>
        {lastDay !== null && (
          <KV
            items={[
              [t("leaving.lastDay"), <DateFig key="d">{fmt.date(lastDay)}</DateFig>],
              [t("leaving.accessEnds"), quiet ? t("leaving.atOnce") : <DateFig key="a">{t("leaving.endOfDay", { day: fmt.day(lastDay) })}</DateFig>],
            ]}
          />
        )}
        {editable && (
          <>
            <Field id="pd-lv-d" type="date" label={t("leaving.lastDay")} req dir="ltr" value={shownForm.lastDay} onChange={(v) => setForm({ ...shownForm, lastDay: v })} error={err("lastDay")} />
            <Field
              id="pd-lv-r"
              kind="select"
              label={t("leaving.reason")}
              req
              hint={t("leaving.reasonHint")}
              value={shownForm.reason}
              onChange={(v) => setForm({ ...shownForm, reason: v })}
              error={err("reason")}
              options={[["", t("leaving.reasonPick")], ...REASONS.map((one) => [one, t(REASON_KEY[one])] as [string, string])]}
            />
            <Btns layout="end">
              <Btn kind={current === null ? "pri" : "sec"} icon="save" busy={busy && form !== null} disabled={current !== null && form === null} onClick={save}>
                {t("leaving.save")}
              </Btn>
            </Btns>
          </>
        )}
        {!editable && current?.reason !== null && current?.reason !== undefined && (
          <KV items={[[t("leaving.reason"), REASONS.includes(current.reason as never) ? t(REASON_KEY[current.reason as (typeof REASONS)[number]]) : <Latin>{current.reason}</Latin>]]} />
        )}
      </Card>

      {problem !== null && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {problem}
        </Banner>
      )}
      {sample && (
        <Banner tone="neutral" icon="flask-conical">
          {t("leaving.sample", { first })}
        </Banner>
      )}
      {read.value.refused !== null && stage !== "applied" && stage !== "over" && stage !== "closed" && (
        <Banner tone="warn" icon="triangle-alert">
          {read.value.refused}
        </Banner>
      )}

      {stage === "draft" && !quiet && (
        <Card tone="soft" icon="eye-off" iconTone="warn" title={t("leaving.hrOnly.title")} sub={t("leaving.hrOnly.body", { first })}>
          {confirm === "announce" ? (
            <>
              <Banner tone="warn" icon="megaphone" title={t("leaving.announce.confirmTitle", { first })} role="alert">
                {t("leaving.announce.confirmBody", { first, day: fmt.day(lastDay) })}
              </Banner>
              <Btns layout="end">
                <Btn onClick={() => setConfirm(null)}>{t("hr.cancel")}</Btn>
                <Btn kind="pri" icon="megaphone" busy={busy} onClick={doAnnounce}>
                  {t("leaving.announce.confirm")}
                </Btn>
              </Btns>
            </>
          ) : (
            <>
              <P kind="small">{t("leaving.announce.sub")}</P>
              <Btns layout="end">
                <Btn kind="pri" icon="megaphone" disabled={sample || lastDay === null || read.value.refused !== null} onClick={() => setConfirm("announce")}>
                  {t("leaving.announce.title")}
                </Btn>
              </Btns>
            </>
          )}
        </Card>
      )}

      {stage === "announced" && !quiet && (
        <Card title={t("leaving.post.title")} sub={t("leaving.post.sub", { day: fmt.day(lastDay) })} icon="send" iconTone="warn">
          <Btns layout="end">
            <Btn kind="pri" icon="send" busy={busy} disabled={sample} onClick={() => post(false)}>
              {t("leaving.post.title")}
            </Btn>
          </Btns>
        </Card>
      )}

      {quiet && (stage === "draft" || stage === "announced") && (
        <Card tone="soft" title={t("leaving.quiet.title")}>
          <Rows>
            <Row compact icon="bell-off" iconTone="neutral" title={t("leaving.quiet.messages", { first })} />
            <Row compact icon="list-x" iconTone="neutral" title={t("leaving.quiet.tasks")} />
            <Row compact icon="lock" iconTone="neutral" title={t("leaving.quiet.statement")} />
            <Row compact icon="log-out" iconTone="neutral" title={t("leaving.quiet.access")} />
          </Rows>
          <Btns layout="end">
            <Btn kind="pri" icon="check" busy={busy} disabled={sample || lastDay === null || read.value.refused !== null} onClick={() => post(true)}>
              {t("leaving.quiet.btn")}
            </Btn>
          </Btns>
        </Card>
      )}

      {posted !== null && (stage === "applied" || stage === "over") && (
        <Card title={t("leaving.posted.title")} icon="circle-check" iconTone="pos" sub={posted.appliedAt === null ? undefined : t("leaving.st.posted", { when: fmt.dayTime(posted.appliedAt) })}>
          <P>{t(posted.quiet ? "leaving.posted.quietBody" : "leaving.posted.body", { day: fmt.day(lastDay) })}</P>
          <P kind="small">{t(posted.quiet ? "leaving.undo.quietSub" : "leaving.undo.sub")}</P>
          <Btns layout="end">
            <Btn kind="danger" icon="undo-2" busy={busy} onClick={undo}>
              {t("leaving.undo")}
            </Btn>
          </Btns>
        </Card>
      )}

      {stage === "over" && (
        <Banner tone="info" icon="calendar-check" title={t("leaving.over.title")} act={t("leaving.over.btn")} onAct={markLeft}>
          {t("leaving.over.body", { first })}
        </Banner>
      )}
      {stage === "closed" && (
        <Banner tone="neutral" icon="door-closed" title={t("leaving.closed.title", { first })} act={t("hr.nav.addPerson")} onAct={() => go("addperson")}>
          {t("leaving.closed.body")}
        </Banner>
      )}

      {!quiet && lastDay !== null && (
        <Card title={t("leaving.open.title")}>
          {line === null || line.requests.length === 0 ? (
            <P>{t("leaving.open.none")}</P>
          ) : (
            <>
              <Rows>
                {line.requests.map((req) => (
                  <Row key={req.id} compact icon="calendar-x" iconTone="neutral" title={<span dir="auto">{req.first === req.last ? fmt.day(req.first) : `${fmt.day(req.first)} – ${fmt.day(req.last)}`}</span>} meta={t(statusKey(req.status))} chips={<Pill tone="neutral">{t(REQUEST_TO_KEY[req.to])}</Pill>} />
                ))}
              </Rows>
              <P kind="small">{t(posted === null ? "leaving.open.told" : "leaving.open.toldPosted", { first })}</P>
            </>
          )}
        </Card>
      )}

      {!quiet && current !== null && <ListCard read={r} t={t} first={first} busy={busy} disabled={lastDay === null || sample} onStart={startList} />}
    </>
  );

  const annual = line === null ? null : (statementOrder(line.statement)[0] ?? null);
  const side = (
    <>
      <Card title={t("leaving.st.title")} sub={line === null ? undefined : posted !== null ? t("leaving.st.posted", { when: fmt.dayTime(posted.appliedAt) }) : t("leaving.st.live")}>
        {annual === null ? (
          <P>{t("leaving.st.none")}</P>
        ) : (
          <>
            <KV items={[[t("leaving.st.difference"), fmt.units(annual.difference), true]]} />
            <Btns>
              <Btn icon="arrow-right" onClick={() => go("statement")}>
                {t("leaving.st.open")}
              </Btn>
            </Btns>
          </>
        )}
      </Card>
      {!quiet && signsIn && lastDay !== null && stage !== "closed" && (
        <Card title={t("leaving.off.title")} sub={t("leaving.off.sub", { day: fmt.day(lastDay) })}>
          {confirm === "off" ? (
            <>
              <Banner tone="danger" icon="power" title={t("leaving.off.confirmTitle", { first })} role="alert">
                {t("leaving.off.confirmBody", { first })}
              </Banner>
              <Btns layout="end">
                <Btn onClick={() => setConfirm(null)}>{t("hr.cancel")}</Btn>
                <Btn kind="dangerPri" icon="power" busy={busy} onClick={off}>
                  {t("leaving.off.confirm")}
                </Btn>
              </Btns>
            </>
          ) : (
            <Btns>
              <Btn kind="danger" icon="power" onClick={() => setConfirm("off")}>
                {t("leaving.off.title")}
              </Btn>
            </Btns>
          )}
        </Card>
      )}
      {!quiet && r.access?.state === "suspended" && stage !== "closed" && <Banner tone="neutral" icon="log-out">{t("leaving.off.already", { first })}</Banner>}
      {!quiet && r.access?.state === "ended" && <Banner tone="neutral" icon="log-out">{t("leaving.off.ended", { first })}</Banner>}
    </>
  );

  return <Page main={main} side={side} />;
}

function ListCard({ read, t, first, busy, disabled, onStart }: { read: LeavingRead; t: DeskT; first: string; busy: boolean; disabled: boolean; onStart: () => void }) {
  const list = read.list;
  if (list === null)
    return (
      <Card title={t("leaving.list.title", { first })} sub={t("leaving.list.none")}>
        <P kind="small">{t("leaving.list.startSub", {}, read.template.tasks.length)}</P>
        <Btns layout="end">
          <Btn icon="list-plus" busy={busy} disabled={disabled || read.template.tasks.length === 0} onClick={onStart}>
            {t("leaving.list.start")}
          </Btn>
        </Btns>
      </Card>
    );
  return (
    <Card title={t("leaving.list.title", { first })} badge={list.announced ? undefined : t("checklists.hrOnly")} badgeTone="warn">
      <Ring done={list.done} total={list.total} title={t("leaving.list.done", { done: list.done, total: list.total })} label={t("leaving.list.done", { done: list.done, total: list.total })} />
      <Btns layout="end">
        <Btn icon="arrow-right" onClick={() => go("running")}>
          {t("leaving.list.see")}
        </Btn>
      </Btns>
    </Card>
  );
}

/** Days owed when you leave (comp D30, 1356-1363): on screen, or as a sheet to print. */
export function LeavingStatement() {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const id = useHr((s) => s.leaving);
  const [print, setPrint] = useState(false);
  const read = useRead(async (d) => (id === null ? null : readAll(d, id, why)), [id, why]);
  if (id === null) return <Leaving />;
  if (read.state === "loading") return <Page main={<Skeleton height={360} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const shown = read.value;
  const line = shown?.line ?? null;
  const name = String(shown?.read.person["name"] ?? "");
  const lines = line === null ? [] : statementOrder(line.statement);
  const types = new Map<string, string>();
  const label = (s: StatementLine) => types.get(s.typeId) ?? s.code;

  return (
    <Page
      main={
        <>
          <Card>
            <Seg label={t("leaving.st.view")} options={[{ label: t("leaving.st.screen"), on: !print, onClick: () => setPrint(false) }, { label: t("leaving.st.printView"), on: print, onClick: () => setPrint(true) }]} />
            {print && (
              <Btns>
                <Btn kind="pri" icon="printer" onClick={() => window.print()}>
                  {t("leaving.st.print")}
                </Btn>
              </Btns>
            )}
          </Card>
          <Card print={print} title={t("leaving.st.title")} sub={line === null ? undefined : t("leaving.st.sub", { name, date: fmt.date(line.lastDay) })}>
            {lines.length === 0 ? (
              <P>{t("leaving.st.none")}</P>
            ) : (
              lines.map((s) => (
                <div key={s.typeId}>
                  {lines.length > 1 && <P kind="strong">{s.code === "annual" ? t("leaving.st.title") : <Latin>{label(s)}</Latin>}</P>}
                  <KV
                    min={220}
                    items={[
                      [t("leaving.st.earned", { day: fmt.day(line!.lastDay) }), fmt.units(s.earned), true],
                      [t("leaving.st.carried", { year: s.year - 1 }), fmt.units(s.carried), true],
                      [t("leaving.st.taken"), fmt.units(s.taken), true],
                      s.pending > 0 ? [t("leaving.st.pending"), fmt.units(s.pending), true] : null,
                      [<strong key="d">{t("leaving.st.difference")}</strong>, <strong key="v">{fmt.units(s.difference)}</strong>, true],
                    ]}
                  />
                </div>
              ))
            )}
            <P kind="small">{t("leaving.st.foot")}</P>
          </Card>
        </>
      }
    />
  );
}

export function LeavingSub() {
  const id = useHr((s) => s.leaving);
  const read = useRead(async (d) => (id === null ? null : ((await d.rows("employees")).find((e) => String(e.id) === id) ?? null)), [id]);
  return read.state === "ready" && read.value !== null ? <Latin>{String(read.value["name"] ?? "")}</Latin> : null;
}
