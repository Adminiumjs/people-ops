/**
 * Organisation (comp D47, 1552-1563; P2b-F14).
 *
 * The departments with their lead, their people and their positions, and
 * each department's positions with who holds them. HR adds and renames both,
 * and removes them where HR's role holds the delete (Found 30): a
 * position anyone holds is never removed, nor a department with a position
 * left in it (the card says why instead); one the engine still finds named
 * (a blocked period, a limit) is refused, and the toast says it stays. A department's
 * lead is offered first as the manager of everyone added to it (Add a person).
 */
import { useEffect, useId, useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useDeskT, useWhy, type DeskKey } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { Fig, Latin, Sheet, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, Page, Row as Line, Rows, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { departmentProblems, leadChoices, mayRemoveDepartment, mayRemovePosition, positionProblems, type DepartmentForm, type DepartmentProblem, type OrgDepartment, type OrgPosition } from "./org/model.ts";
import { addPosition, readOrganisation, removeDepartment, removePosition, renamePosition, saveDepartment, type OrgRead } from "./org/reads.ts";
import { useHr } from "./store.ts";

const DEPT_ERR: Record<DepartmentProblem, DeskKey> = { name: "org.err.name", taken: "org.err.taken", lead: "org.err.lead" };

export function OrganisationSub() {
  const t = useDeskT();
  const n = useHr((s) => s.org);
  return <>{n === null ? null : t("org.sub", { d: String(n.departments), p: String(n.positions) })}</>;
}

export function Organisation() {
  const read = useRead((d) => readOrganisation(d), []);
  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={480} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return <OrgBody r={read.value} onChanged={read.reload} />;
}

function OrgBody({ r, onChanged }: { r: OrgRead; onChanged: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const { busy, run } = useRun();
  const [editing, setEditing] = useState<DepartmentForm | null>(null);
  const positions = r.departments.reduce((n, d) => n + d.positions.length, 0);
  const count = r.departments.length;
  useEffect(() => useHr.setState({ org: { departments: count, positions } }), [count, positions]);

  const removeDept = (d: OrgDepartment) =>
    void run(async (door) => {
      const out = await removeDepartment(door, d);
      if (!out.ok) return toast(out.refusal.status === 409 ? t("org.inUse") : why(out.refusal), "danger");
      toast(t("org.removed", { name: d.name }));
      onChanged();
    });

  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          <Card title={t("org.departments")} icon="building-2">
            {r.departments.length === 0 ? (
              <Empty icon="building-2" title={t("org.none")} tone="neutral">
                {t("org.noneBody")}
              </Empty>
            ) : (
              <Table
                cols={[t("org.col.department"), t("org.col.lead"), t("org.col.people"), t("org.col.positions"), ""]}
                minWidth={620}
                rows={r.departments.map((d) => ({
                  key: d.id,
                  cells: [
                    { text: <Latin>{d.name}</Latin>, bold: true },
                    { text: d.leadName === null ? t(d.lead === null ? "org.noLead" : "org.leadGone") : <Latin>{d.leadName}</Latin> },
                    { text: <Fig>{String(d.people)}</Fig>, mono: true },
                    { text: <Fig>{String(d.positions.length)}</Fig>, mono: true },
                    { text: "", btn: t("org.edit"), onBtn: () => setEditing({ id: d.id, name: d.name, lead: d.lead ?? "" }) },
                  ],
                }))}
              />
            )}
            <Btns>
              <Btn icon="plus" onClick={() => setEditing({ id: null, name: "", lead: "" })}>
                {t("org.add")}
              </Btn>
            </Btns>
          </Card>
          {editing !== null && <DepartmentSheet key={editing.id ?? "new"} r={r} start={editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), onChanged())} />}
          {r.departments.map((d) => (
            <PositionsCard key={d.id} d={d} busy={busy} onChanged={onChanged} onRemoveDept={() => removeDept(d)} />
          ))}
        </>
      }
    />
  );
}

function DepartmentSheet({ r, start, onClose, onSaved }: { r: OrgRead; start: DepartmentForm; onClose: () => void; onSaved: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const { busy, run } = useRun();
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const before = r.departments.find((d) => d.id === start.id) ?? null;
  const problems = departmentProblems(form, r.departments);
  const err = (k: "name" | "lead") => {
    if (!tried) return undefined;
    if (k === "name") return problems.includes("name") ? t(DEPT_ERR.name) : problems.includes("taken") ? t(DEPT_ERR.taken) : undefined;
    return problems.includes("lead") ? t(DEPT_ERR.lead) : undefined;
  };
  // A lead who is not offered (a sample person, someone who left) stays chosen under their own name until HR picks another.
  const choices = leadChoices(r.people);
  const save = () => {
    setTried(true);
    if (problems.length > 0) return document.getElementById(problems[0] === "lead" ? "pd-or-l" : "pd-or-n")?.focus();
    void run(async (d) => {
      const out = await saveDepartment(d, before, form);
      if (out !== null && !out.ok) return toast(why(out.refusal), "danger");
      const said = t(before === null ? "org.added" : "org.saved", { name: form.name.trim() });
      say(said);
      toast(said);
      onSaved();
    });
  };
  const titleId = useId();
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t(before === null ? "org.add" : "org.editTitle")}</span>} icon={before === null ? "plus" : "building-2"} onClose={onClose} tone="flat">
        <Field id="pd-or-n" label={t("org.name")} req value={form.name} onChange={(v) => setForm({ ...form, name: v })} error={err("name")} />
        <Field
          id="pd-or-l"
          kind="select"
          label={t("org.col.lead")}
          req
          value={form.lead}
          onChange={(v) => setForm({ ...form, lead: v })}
          options={[["", t("add.choose")], ...choices.map((c) => [c.userId, c.name] as [string, string]), ...(form.lead !== "" && !choices.some((c) => c.userId === form.lead) ? [[form.lead, before?.lead === form.lead && before.leadName !== null ? before.leadName : t("org.leadGone")] as [string, string]] : [])]}
          hint={t("org.leadHint")}
          error={err("lead")}
        />
        <Btns layout="end">
          <Btn onClick={onClose}>{t("places.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={save}>
            {t(before === null ? "places.add" : "org.save")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

function PositionsCard({ d, busy, onChanged, onRemoveDept }: { d: OrgDepartment; busy: boolean; onChanged: () => void; onRemoveDept: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const { door } = useEnv();
  const { run } = useRun();
  // Remove shows only where HR's role holds the delete (Found 30: lane D's grant on both tables).
  const deletes = { positions: door.who().can("positions", "delete"), departments: door.who().can("departments", "delete") };
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const [renaming, setRenaming] = useState<{ p: OrgPosition; name: string; tried: boolean } | null>(null);
  const problems = positionProblems(name, d);
  const add = () => {
    setTried(true);
    if (problems.length > 0) return document.getElementById(`pd-or-p-${d.id}`)?.focus();
    void run(async (door) => {
      const out = await addPosition(door, d, name);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("org.posAdded", { name: name.trim(), dept: d.name }));
      setName("");
      setTried(false);
      onChanged();
    });
  };
  const rename = () => {
    if (renaming === null) return;
    const wrong = positionProblems(renaming.name, d, renaming.p.id);
    if (wrong.length > 0) return (setRenaming({ ...renaming, tried: true }), document.getElementById(`pd-or-r-${renaming.p.id}`)?.focus());
    if (renaming.name.trim() === renaming.p.name) return setRenaming(null);
    void run(async (door) => {
      const out = await renamePosition(door, renaming.p.id, renaming.p.name, renaming.name);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("org.saved", { name: renaming.name.trim() }));
      setRenaming(null);
      onChanged();
    });
  };
  const remove = (p: OrgPosition) =>
    void run(async (door) => {
      const out = await removePosition(door, p.id);
      if (!out.ok) return toast(out.refusal.status === 409 ? t("org.inUse") : why(out.refusal), "danger");
      toast(t("org.removed", { name: p.name }));
      onChanged();
    });
  const renameWrong = renaming === null ? [] : positionProblems(renaming.name, d, renaming.p.id);
  return (
    <Card title={t("org.positionsIn", { dept: d.name })} icon="briefcase">
      {d.positions.length === 0 ? (
        <Empty icon="briefcase" title={t("org.noPositions")} tone="neutral" />
      ) : (
        <Rows>
          {d.positions.map((p) =>
            renaming?.p.id === p.id ? (
              <li key={p.id} className="pd-x-stack">
                <Field id={`pd-or-r-${p.id}`} label={t("org.posName")} req value={renaming.name} onChange={(v) => setRenaming({ ...renaming, name: v })} error={renaming.tried && renameWrong.length > 0 ? t(renameWrong[0] === "name" ? "org.err.posName" : "org.err.posTaken") : undefined} />
                <Btns layout="end">
                  <Btn onClick={() => setRenaming(null)}>{t("places.cancel")}</Btn>
                  <Btn kind="pri" busy={busy} onClick={rename}>
                    {t("org.save")}
                  </Btn>
                </Btns>
              </li>
            ) : (
              <Line
                key={p.id}
                compact
                icon="briefcase"
                iconTone="neutral"
                title={<Latin>{p.name}</Latin>}
                meta={mayRemovePosition(p) ? t("org.heldNone") : t("org.held", {}, p.held)}
                value={<Fig>{String(p.held)}</Fig>}
                btn={t("org.rename")}
                onBtn={() => setRenaming({ p, name: p.name, tried: false })}
              />
            ),
          )}
        </Rows>
      )}
      <Field id={`pd-or-p-${d.id}`} label={t("org.newPosition")} value={name} onChange={(v) => (setTried(false), setName(v))} error={tried && problems.length > 0 ? t(problems[0] === "name" ? "org.err.posName" : "org.err.posTaken") : undefined} />
      <Btns>
        <Btn icon="plus" busy={busy} onClick={add}>
          {t("org.addPosition")}
        </Btn>
        {(deletes.positions ? d.positions.filter(mayRemovePosition) : []).map((p) => (
          <Btn key={p.id} kind="ghost" icon="trash-2" busy={busy} onClick={() => remove(p)}>
            {t("org.removeNamed", { name: p.name })}
          </Btn>
        ))}
        {deletes.departments && mayRemoveDepartment(d) && (
          <Btn kind="danger" icon="trash-2" busy={busy} onClick={onRemoveDept}>
            {t("org.removeDept")}
          </Btn>
        )}
      </Btns>
      {(deletes.positions || deletes.departments) && !mayRemoveDepartment(d) && <Banner tone="neutral" icon="info">{t("org.removeWhy")}</Banner>}
    </Card>
  );
}
