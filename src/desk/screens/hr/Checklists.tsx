/**
 * Checklists (comp D27, D28, 1296-1339).
 *
 * D27, the two templates: Joining or Leaving, each task with who does it (by
 * role) and when (days from the list's date), edited in a sheet (P2b-F19),
 * added last and removed. A change applies to the next copy only.
 *
 * D28, the lists running now: each with its ring, its tasks grouped, who does
 * each and its due day, ticked here. HR changes one task's date through its
 * offset, and moves a list's date, which carries every task not done (S15v).
 * A joining list starts here from the template (F-D14): no rule seeds one yet
 * (S25, progress-d 2026-11-28).
 */
import { useEffect, useId, useState } from "react";

import { useMe, useRead, useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskKey, type DeskT } from "../../i18n/index.ts";
import { go, toast } from "../../store.ts";
import { Latin, Sheet, Skeleton } from "../../ui.tsx";
import { same, text, type Id, type Row as DataRow } from "../../wire.ts";
import type { HrResult } from "../../hr/door.ts";
import { Banner, Btn, Btns, Card, Check, Empty, Field, H, MonoChip, P, Page, Ring, Row, Rows, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { dueFor, formOf, formProblems, hrOnly, NEW_GROUP, offsetsFor, offsetTo, startOf, whoChoices, type ListKind, type RunningList, type RunningTask, type TaskForm, type Template, type WhoKey } from "./checklists/model.ts";
import { changeTask, moveList, readRunning, readTemplates, removeTemplateTask, saveTemplateTask, setDone, startList, type ListsRead } from "./checklists/reads.ts";

// ── words ───────────────────────────────────────────────────────────────────

const KIND_KEY: Record<ListKind, DeskKey> = { joining: "checklists.kind.joining", leaving: "checklists.kind.leaving" };

export function whoLabel(t: DeskT, kind: ListKind, who: WhoKey | null): string {
  if (who === null) return t("checklists.who.none");
  if (who === "self") return t(kind === "joining" ? "checklists.who.self.joining" : "checklists.who.self.leaving");
  return t(who === "manager" ? "checklists.who.manager" : who === "buddy" ? "checklists.who.buddy" : "checklists.who.hr");
}

export function whenLabel(t: DeskT, kind: ListKind, offset: number): string {
  if (offset === 0) return t(kind === "joining" ? "checklists.when.day1" : "checklists.when.lastDay");
  return offset < 0 ? t("checklists.when.before", {}, -offset) : t("checklists.when.after", {}, offset);
}

/** A save the server refused because the row moved on since the screen read it. */
const isMoved = (r: HrResult<unknown>): boolean => !r.ok && (r.refusal.status === 409 || r.refusal.code === "ROW_CHANGED");

export function ChecklistsSub() {
  const t = useDeskT();
  return <>{t("checklists.sub")}</>;
}

// ── D27: the templates ──────────────────────────────────────────────────────

export function Checklists() {
  const t = useDeskT();
  const fmt = useFmt();
  const [kind, setKind] = useState<ListKind>("joining");
  const [form, setForm] = useState<TaskForm | null>(null);
  const read = useRead((d) => readTemplates(d), []);
  if (read.state === "loading") return <Page main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const template = read.value[kind];
  const { running, finished } = read.value.lists;
  return (
    <>
      <Page
        main={
          <>
            <Card>
              <Seg label={t("checklists.list")} options={(["joining", "leaving"] as const).map((k) => ({ label: t(KIND_KEY[k]), on: kind === k, onClick: () => (setKind(k), setForm(null)) }))} />
              <P kind="small">{t("checklists.copyRule")}</P>
            </Card>
            <Card title={t("checklists.tasks", {}, template.tasks.length)}>
              {template.tasks.length === 0 ? (
                <Empty icon="list-todo" tone="neutral" title={t("checklists.empty.title")}>
                  {t("checklists.empty.body")}
                </Empty>
              ) : (
                <Rows label={t(KIND_KEY[kind])}>
                  {template.tasks.map((task) => (
                    <Row
                      key={String(task.id)}
                      icon="list-todo"
                      iconTone="neutral"
                      title={<Latin>{task.title === "" ? t("checklists.untitled") : task.title}</Latin>}
                      meta={`${whoLabel(t, kind, task.who)} · ${whenLabel(t, kind, task.offset)}`}
                      chips={task.group === "" ? undefined : <MonoChip>{task.group}</MonoChip>}
                      btn={t("checklists.edit")}
                      onBtn={() => setForm(formOf(template, task))}
                    />
                  ))}
                </Rows>
              )}
              <Btns>
                <Btn icon="plus" onClick={() => setForm(formOf(template, null))}>
                  {t("checklists.add")}
                </Btn>
              </Btns>
            </Card>
          </>
        }
        side={
          <Card title={t("checklists.running")} icon="list-checks" badge={running.length === 0 ? undefined : String(running.length)} badgeMono>
            {running.length === 0 ? (
              <P kind="small">{t("checklists.runningNone")}</P>
            ) : (
              <Rows label={t("checklists.running")}>
                {running.map((list) => (
                  <Row
                    key={String(list.id)}
                    compact
                    person={{ name: list.name }}
                    title={<Latin>{list.name}</Latin>}
                    meta={`${t("checklists.doneOf", { done: list.done, total: list.total })} · ${t(list.kind === "joining" ? "checklists.starts" : "checklists.lastDay", { date: fmt.day(list.anchor) })}`}
                    onClick={() => go("running")}
                  />
                ))}
              </Rows>
            )}
            {finished > 0 && <P kind="small">{t("checklists.finished", {}, finished)}</P>}
            <Btns>
              <Btn icon="list-checks" onClick={() => go("running")}>
                {t("checklists.seeLists")}
              </Btn>
            </Btns>
          </Card>
        }
      />
      {form !== null && (
        <TaskSheet
          key={String(form.id)}
          template={template}
          start={form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            read.reload();
          }}
        />
      )}
    </>
  );
}

function TaskSheet({ template, start, onClose, onSaved }: { template: Template; start: TaskForm; onClose: () => void; onSaved: () => void }) {
  const t = useDeskT();
  const titleId = useId();
  const [form, setForm] = useState<TaskForm>(start);
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const kind = template.kind;
  const problems = formProblems(form);
  const set = (patch: Partial<TaskForm>) => (setRefused(null), setForm({ ...form, ...patch }));
  const save = () => {
    if (problems.length > 0) {
      setShown(true);
      document.getElementById(problems[0] === "title" ? "pd-ck-title" : "pd-ck-newgroup")?.focus();
      return;
    }
    void run(async (d) => {
      const out = await saveTemplateTask(d, template, form, t(KIND_KEY[kind]));
      if (out === null) return toast(t("checklists.nothing"));
      if (!out.ok) return setRefused(isMoved(out) ? t("checklists.moved") : t("checklists.refused"));
      toast(t(kind === "joining" ? "checklists.saved.joining" : "checklists.saved.leaving"));
      onSaved();
    });
  };
  const remove = () =>
    void run(async (d) => {
      if (form.id === null) return;
      const out = await removeTemplateTask(d, form.id);
      if (!out.ok) return setRefused(t("checklists.refused"));
      toast(t("checklists.removed"));
      onSaved();
    });
  const whoOptions: [string, string][] = [...(form.who === "" ? [["", whoLabel(t, kind, null)] as [string, string]] : []), ...whoChoices(kind).map((k) => [k, whoLabel(t, kind, k)] as [string, string])];
  const groupOptions: [string, string][] = [...template.groups.map((g) => [g, g] as [string, string]), [NEW_GROUP, t("checklists.field.newGroup")]];
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{form.id === null ? t("checklists.untitled") : t("checklists.editTask")}</span>} icon={form.id === null ? "plus" : "pencil"} onClose={onClose} tone="flat">
        <Field id="pd-ck-title" label={t("checklists.field.task")} req value={form.title} onChange={(v) => set({ title: v })} error={shown && problems.includes("title") ? t("checklists.field.taskErr") : undefined} />
        <Field id="pd-ck-who" kind="select" label={t("checklists.field.who")} value={form.who} onChange={(v) => set({ who: v as WhoKey | "" })} options={whoOptions} />
        <Field id="pd-ck-when" kind="select" label={t("checklists.field.when")} value={String(form.offset)} onChange={(v) => set({ offset: Number(v) })} options={offsetsFor(form.offset).map((n) => [String(n), whenLabel(t, kind, n)] as [string, string])} />
        <Field id="pd-ck-group" kind="select" label={t("checklists.field.group")} value={form.group} onChange={(v) => set({ group: v })} options={groupOptions} />
        {form.group === NEW_GROUP && (
          <Field id="pd-ck-newgroup" label={t("checklists.field.groupName")} req value={form.newGroup} onChange={(v) => set({ newGroup: v })} error={shown && problems.includes("group") ? t("checklists.field.groupErr") : undefined} />
        )}
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          {form.id !== null && (
            <Btn kind="danger" icon="trash-2" busy={busy} onClick={remove}>
              {t("checklists.remove")}
            </Btn>
          )}
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t("checklists.save")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

// ── D28: the lists running now ──────────────────────────────────────────────

type Open = { kind: "task"; list: RunningList; task: RunningTask } | { kind: "move"; list: RunningList } | null;

export function Running() {
  const t = useDeskT();
  const read = useRead((d) => readRunning(d), []);
  const [open, setOpen] = useState<Open>(null);
  const [said, setSaid] = useState<string | null>(null);
  // A tick shows at once, while its write is on; the server's row replaces it when the list is read again.
  const [ticks, setTicks] = useState<Readonly<Record<string, boolean>>>({});
  const { busy, run } = useRun();
  const fresh = read.state === "ready" ? read.value : null;
  useEffect(() => setTicks({}), [fresh]);
  if (read.state === "loading") return <Page main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const { running, finished } = read.value;
  const tick = (task: RunningTask) =>
    void run(async (d) => {
      setSaid(null);
      const key = String(task.id);
      setTicks((held) => ({ ...held, [key]: !task.done }));
      const out = await setDone(d, task, !task.done);
      if (!out.ok) {
        setTicks(({ [key]: _gone, ...rest }) => rest);
        setSaid(isMoved(out) ? t("checklists.moved") : t("checklists.refused"));
      } else toast(t(task.done ? "checklists.undoneToast" : "checklists.doneToast"));
      read.reload();
    });
  const shown = (list: RunningList): RunningList => {
    const tasks = list.tasks.map((task) => (ticks[String(task.id)] === undefined || ticks[String(task.id)] === task.done ? task : { ...task, done: ticks[String(task.id)]! }));
    return { ...list, tasks, done: tasks.filter((task) => task.done).length };
  };
  return (
    <>
      <Page
        main={
          <>
            {said !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {said}
              </Banner>
            )}
            {running.length === 0 && (
              <Card>
                <Empty icon="list-checks" tone="neutral" title={t("checklists.runningNone")} />
              </Card>
            )}
            {running.map((list) => (
              <ListCard key={String(list.id)} list={shown(list)} busy={busy} onTick={tick} onTask={(task) => setOpen({ kind: "task", list, task })} onMove={() => setOpen({ kind: "move", list })} />
            ))}
            {finished > 0 && <P kind="small">{t("checklists.finished", {}, finished)}</P>}
          </>
        }
        side={<StartCard read={read.value} onStarted={read.reload} />}
      />
      {open?.kind === "task" && (
        <ChangeTaskSheet
          list={open.list}
          task={open.task}
          people={read.value.employees}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            read.reload();
          }}
        />
      )}
      {open?.kind === "move" && (
        <MoveSheet
          list={open.list}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            read.reload();
          }}
        />
      )}
    </>
  );
}

function ListCard({ list, busy, onTick, onTask, onMove }: { list: RunningList; busy: boolean; onTick: (task: RunningTask) => void; onTask: (task: RunningTask) => void; onMove: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const sub = (task: RunningTask) => {
    const parts = [task.assignee ?? t("checklists.nobody"), fmt.day(task.due)];
    if (task.done && task.doneAt !== null) parts.push(t("checklists.doneOn", { date: fmt.day(task.doneAt) }));
    if (hrOnly(list, task)) parts.push(t("checklists.hrOnly"));
    return parts.join(" · ");
  };
  return (
    <Card title={t("checklists.listOf", { name: list.first })} sub={t(KIND_KEY[list.kind])}>
      <Ring
        done={list.done}
        total={list.total}
        label={t("checklists.doneOf", { done: list.done, total: list.total })}
        title={t("checklists.doneOf", { done: list.done, total: list.total })}
        sub={t(list.kind === "joining" ? "checklists.starts" : "checklists.lastDay", { date: fmt.day(list.anchor) })}
      />
      <Btns>
        <Btn icon="calendar-days" onClick={onMove}>
          {t("checklists.moveDate")}
        </Btn>
      </Btns>
      {list.groups.map((group) => (
        <div key={group} className="pd-x-checks" role="group" aria-label={group}>
          <H>{group}</H>
          {list.tasks
            .filter((task) => task.group === group)
            .map((task) => (
              <Check
                key={String(task.id)}
                id={`pd-ck-${String(task.id)}`}
                label={<Latin>{task.title}</Latin>}
                sub={sub(task)}
                subTone={hrOnly(list, task) ? "warn" : undefined}
                on={task.done}
                disabled={busy}
                onChange={() => onTick(task)}
                act={task.done ? undefined : t("checklists.change")}
                onAct={() => onTask(task)}
              />
            ))}
        </div>
      ))}
    </Card>
  );
}

function ChangeTaskSheet({ list, task, people, onClose, onSaved }: { list: RunningList; task: RunningTask; people: readonly DataRow[]; onClose: () => void; onSaved: () => void }) {
  const t = useDeskT();
  const titleId = useId();
  const anchor = list.anchor ?? task.due ?? "";
  const [due, setDue] = useState(task.due ?? dueFor(anchor, task.offset));
  const [assignee, setAssignee] = useState(task.assigneeId === null ? "" : String(task.assigneeId));
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const bad = due === "" || anchor === "";
  const save = () =>
    void run(async (d) => {
      if (bad) return document.getElementById("pd-ck-due")?.focus();
      const picked: Id | null = assignee === "" ? null : (people.find((p) => String(p.id) === assignee)?.id ?? assignee);
      const out = changeTask(d, task, { offset: offsetTo(anchor, due), assigneeId: picked });
      if (out === null) return toast(t("checklists.nothing"));
      const answer = await out;
      if (!answer.ok) return setRefused(isMoved(answer) ? t("checklists.moved") : t("checklists.refused"));
      toast(t("checklists.task.saved"));
      onSaved();
    });
  const options: [string, string][] = [["", t("checklists.nobody")], ...[...people].sort((a, b) => (text(a["name"]) ?? "").localeCompare(text(b["name"]) ?? "")).map((p) => [String(p.id), text(p["preferred_name"]) ?? text(p["name"]) ?? ""] as [string, string])];
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t("checklists.task.title")}</span>} sub={<Latin>{task.title}</Latin>} icon="pencil" onClose={onClose} tone="flat">
        <Field id="pd-ck-due" type="date" label={t("checklists.task.due")} hint={t("checklists.task.dueHint")} req value={due} onChange={(v) => (setRefused(null), setDue(v))} dir="ltr" error={bad ? t("checklists.move.dateErr") : undefined} />
        <Field id="pd-ck-assignee" kind="select" label={t("checklists.field.who")} value={assignee} onChange={(v) => (setRefused(null), setAssignee(v))} options={options} />
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t("checklists.save")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

function MoveSheet({ list, onClose, onSaved }: { list: RunningList; onClose: () => void; onSaved: () => void }) {
  const t = useDeskT();
  const titleId = useId();
  const bodyId = useId();
  const [day, setDay] = useState(list.anchor ?? "");
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const joining = list.kind === "joining";
  const save = () =>
    void run(async (d) => {
      if (day === "") return document.getElementById("pd-ck-anchor")?.focus();
      const out = moveList(d, list, day);
      if (out === null) return toast(t("checklists.nothing"));
      const answer = await out;
      if (!answer.ok) return setRefused(isMoved(answer) ? t("checklists.moved") : t("checklists.refused"));
      toast(t("checklists.move.done"));
      onSaved();
    });
  return (
    <Sheet labelledBy={titleId} describedBy={bodyId} onClose={onClose}>
      <Card title={<span id={titleId}>{t(joining ? "checklists.move.title.joining" : "checklists.move.title.leaving")}</span>} sub={<Latin>{list.name}</Latin>} icon="calendar-days" onClose={onClose} tone="flat">
        <Field id="pd-ck-anchor" type="date" label={t(joining ? "checklists.move.field.joining" : "checklists.move.field.leaving")} req value={day} onChange={(v) => (setRefused(null), setDay(v))} dir="ltr" error={day === "" ? t("checklists.move.dateErr") : undefined} />
        <P kind="small" id={bodyId}>
          {t("checklists.move.body")}
        </P>
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t("checklists.save")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

/** Start a joining list from the template (F-D14): the person, their first day, and a buddy. */
function StartCard({ read, onStarted }: { read: ListsRead; onStarted: () => void }) {
  const t = useDeskT();
  const me = useMe();
  const [person, setPerson] = useState("");
  const [day, setDay] = useState("");
  const [buddy, setBuddy] = useState("");
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const template = read.joining;
  const name = (row: DataRow | undefined) => text(row?.["preferred_name"]) ?? text(row?.["name"]) ?? "";
  const pick = (id: string) => {
    setRefused(null);
    setPerson(id);
    const first = id === "" ? null : startOf(read.employment, id);
    if (first !== null) setDay(first);
  };
  const start = () => {
    if (person === "" || day === "") {
      setShown(true);
      document.getElementById(person === "" ? "pd-ck-person" : "pd-ck-start")?.focus();
      return;
    }
    void run(async (d) => {
      const employee = read.canStart.find((e) => String(e.id) === person);
      if (employee === undefined) return;
      const buddyRow = read.employees.find((e) => String(e.id) === buddy);
      const out = await startList(d, template, { kind: "joining", employee, anchor: day, buddyId: buddyRow?.id ?? null, hrId: me.employee.id });
      if (!out.ok) return setRefused(t("checklists.refused"));
      toast(t("checklists.start.started", { name: name(employee) }));
      setPerson("");
      setDay("");
      setBuddy("");
      setShown(false);
      onStarted();
    });
  };
  return (
    <Card title={t("checklists.start.title")} icon="user-plus">
      {template.tasks.length === 0 ? (
        <P kind="small">{t("checklists.start.noTasks")}</P>
      ) : read.canStart.length === 0 ? (
        <P kind="small">{t("checklists.start.none")}</P>
      ) : (
        <>
          <P kind="small">{t("checklists.start.body", {}, template.tasks.length)}</P>
          <Field
            id="pd-ck-person"
            kind="select"
            label={t("checklists.start.person")}
            req
            value={person}
            onChange={pick}
            options={[["", t("checklists.start.choose")], ...read.canStart.map((e) => [String(e.id), name(e)] as [string, string])]}
            error={shown && person === "" ? t("checklists.start.personErr") : undefined}
          />
          <Field id="pd-ck-start" type="date" label={t("checklists.move.field.joining")} req value={day} onChange={(v) => (setRefused(null), setDay(v))} dir="ltr" error={shown && day === "" ? t("checklists.move.dateErr") : undefined} />
          <Field
            id="pd-ck-buddy"
            kind="select"
            label={t("checklists.start.buddy")}
            value={buddy}
            onChange={(v) => (setRefused(null), setBuddy(v))}
            options={[["", t("checklists.start.noBuddy")], ...read.employees.filter((e) => !same(e.id, person)).sort((a, b) => name(a).localeCompare(name(b))).map((e) => [String(e.id), name(e)] as [string, string])]}
          />
          {refused !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused}
            </Banner>
          )}
          <Btns layout="end">
            <Btn kind="pri" icon="play" busy={busy} onClick={start}>
              {t("checklists.start.go")}
            </Btn>
          </Btns>
        </>
      )}
    </Card>
  );
}
