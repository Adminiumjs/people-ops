/**
 * Company documents (comp D33, 1370-1378) and the confidential area (D34,
 * 1379-1386), as HR runs them.
 *
 * D33: every policy with its newest published version, the day it went out
 * and how many of the people asked have read it; who has not; and "Publish a
 * new version" in a sheet. The comp's one button publishes the Time off
 * policy; here the sheet asks which policy, or makes a new one (F-D29), and
 * takes the file (F-D30). A row shows its own waiting list (F-D31). People
 * at work who hold no receipt for a version (they started since, or a
 * publish stopped half way) are named, and asked in one tap (F-D32).
 *
 * D34: the confidential documents, the soonest to expire first. Opening one
 * goes through Adminium's file door, which logs who and when before a byte
 * leaves; the list itself is logged too. Someone without the Confidential
 * role reads "Not for you" and nothing is asked of the server. "Add a
 * document" is the comp's missing way in (F-D33).
 */
import { useId, useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { FieldError, Latin, Sheet, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, MonoChip, P, Page, Pill, Row, Rows } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { CONFIDENTIAL_KINDS, confidentialProblems, NEW_POLICY, publishProblems, type Confidential, type ConfidentialForm, type ConfidentialKind, type Policy, type PublishForm } from "./documents/model.ts";
import { addConfidential, askToRead, publishVersion, readConfidential, readHandbook, type HandbookRead } from "./documents/reads.ts";
import { useHr } from "./store.ts";

const KIND_KEY: Record<ConfidentialKind, DeskKey> = { "right-to-work": "docs.kind.rightToWork", "medical-letter": "docs.kind.medical" };
/** Every file kind the version's and the document's `file` column takes (`FILE_RULE`). */
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.odt,.xls,.xlsx,.ods,.ppt,.pptx,.odp,.txt,.md,.csv,application/pdf,image/png,image/jpeg,image/webp,text/plain";

function useToday(): string {
  const { door } = useEnv();
  return dayIn(door.now(), useZone());
}

export function DocumentsSub() {
  const t = useDeskT();
  const count = useHr((s) => s.docs);
  return <>{count === null ? null : t("docs.sub", {}, count)}</>;
}

export function CompanyDocuments() {
  const t = useDeskT();
  const today = useToday();
  const read = useRead(async (d) => {
    const out = await readHandbook(d, today);
    useHr.setState({ docs: out.policies.length });
    return out;
  }, [today]);
  const [pick, setPick] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  if (read.state === "loading") return <Page main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const { policies, first } = read.value;
  const shown = policies.find((p) => String(p.id) === pick) ?? first;
  return (
    <>
      <Page
        main={
          <>
            <Card label={t("docs.title")}>
              {policies.length === 0 ? (
                <Empty icon="book-open" tone="neutral" title={t("docs.none")}>
                  {t("docs.noneBody")}
                </Empty>
              ) : (
                <Rows label={t("docs.title")}>
                  {policies.map((p) => (
                    <PolicyRow key={String(p.id)} policy={p} on={shown !== null && String(shown.id) === String(p.id)} onPick={() => setPick(String(p.id))} />
                  ))}
                </Rows>
              )}
              <Btns>
                <Btn kind="pri" icon="upload" onClick={() => setPublishing(shown === null ? NEW_POLICY : String(shown.id))}>
                  {t("docs.publish")}
                </Btn>
              </Btns>
            </Card>
            {shown !== null && shown.latest !== null && <WaitingCard policy={shown} read={read.value} onAsked={read.reload} />}
          </>
        }
        side={
          <Card tone="soft" icon="lock" iconTone="neutral" title={t("docs.conf.title")} sub={t("docs.conf.sub")}>
            <Btns>
              <Btn icon="arrow-right" onClick={() => go("confidential")}>
                {t("docs.open")}
              </Btn>
            </Btns>
          </Card>
        }
      />
      {publishing !== null && (
        <PublishSheet
          read={read.value}
          start={publishing}
          onClose={() => setPublishing(null)}
          onDone={(policyId) => {
            setPublishing(null);
            setPick(policyId);
            read.reload();
          }}
        />
      )}
    </>
  );
}

function PolicyRow({ policy, on, onPick }: { policy: Policy; on: boolean; onPick: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const latest = policy.latest;
  const all = latest !== null && policy.audience > 0 && policy.read === policy.audience;
  return (
    <Row
      icon="book-open"
      iconTone={on ? "accent" : "neutral"}
      title={<Latin>{policy.title}</Latin>}
      meta={latest === null ? t("docs.notPublished") : latest.summary === null ? undefined : <span dir="auto">{latest.summary}</span>}
      chips={
        <>
          {latest !== null && <MonoChip dir="auto">{t("docs.version", { v: latest.version })}</MonoChip>}
          {latest?.publishedOn != null && <MonoChip dir="auto">{fmt.day(latest.publishedOn)}</MonoChip>}
          {latest !== null && <Pill tone={all ? "pos" : "neutral"}>{policy.audience === 0 ? t("docs.nobodyAsked") : t("docs.readBy", { r: policy.read, a: policy.audience })}</Pill>}
          {policy.draft !== null && <Pill tone="warn">{t("docs.draft", { v: policy.draft.version })}</Pill>}
        </>
      }
      onClick={onPick}
    />
  );
}

function WaitingCard({ policy, read, onAsked }: { policy: Policy; read: HandbookRead; onAsked: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const latest = policy.latest!;
  const missing = read.notAsked[String(policy.id)] ?? [];
  const { busy, run } = useRun();
  const [refused, setRefused] = useState(false);
  const ask = () =>
    void run(async (d) => {
      setRefused(false);
      const out = await askToRead(d, latest.id, missing);
      if (!out.ok || out.value.refused > 0) setRefused(true);
      if (out.ok && out.value.asked > 0) toast(t("docs.askedToast", {}, out.value.asked));
      onAsked();
    });
  return (
    <Card title={t("docs.waiting", { n: policy.waiting.length })} sub={t("docs.waitingSub", { title: policy.title, v: latest.version })}>
      {missing.length > 0 && (
        <Banner tone="info" icon="info" title={t("docs.notAsked", {}, missing.length)} act={busy ? undefined : t("docs.askThem")} onAct={ask}>
          {fmt.list(
            missing
              .map((id) => read.readers.get(id)?.name ?? "")
              .filter((n) => n !== "")
              .slice(0, 6),
          )}
        </Banner>
      )}
      {refused && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {t("docs.askRefused")}
        </Banner>
      )}
      {policy.waiting.length === 0 ? (
        <Empty icon="circle-check" title={policy.audience === 0 ? t("docs.nobodyAsked") : t("docs.allRead")} tone={policy.audience === 0 ? "neutral" : "pos"} />
      ) : (
        <Rows label={t("docs.waiting", { n: policy.waiting.length })}>
          {policy.waiting.map((p) => (
            <Row key={p.employeeId} compact person={{ name: p.name, tint: p.tint }} title={<Latin>{p.name}</Latin>} meta={p.team === null ? undefined : <Latin>{p.team}</Latin>} />
          ))}
        </Rows>
      )}
    </Card>
  );
}

function PublishSheet({ read, start, onClose, onDone }: { read: HandbookRead; start: string; onClose: () => void; onDone: (policyId: string) => void }) {
  const t = useDeskT();
  const titleId = useId();
  const fileId = useId();
  const [form, setForm] = useState<PublishForm>({ policy: start, title: "", summary: "", file: null });
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const problems = publishProblems(form);
  const policy = read.policies.find((p) => String(p.id) === form.policy) ?? null;
  const next = policy === null ? 1 : (policy.draft?.version ?? policy.next);
  const set = (patch: Partial<PublishForm>) => (setRefused(null), setForm({ ...form, ...patch }));
  const publish = () => {
    if (problems.length > 0) {
      setShown(true);
      document.getElementById(problems[0] === "title" ? "pd-dc-title" : "pd-dc-summary")?.focus();
      return;
    }
    void run(async (d) => {
      const out = await publishVersion(d, read, form);
      if (!out.ok) {
        if (out.stage === "file") return setRefused(out.code === "PAYLOAD_TOO_LARGE" || out.fields.includes("size") ? t("docs.fileTooBig") : t("docs.fileRefused"));
        return setRefused(out.fields.includes("title") || out.fields.includes("slug") ? t("docs.titleRefused") : t("docs.refused"));
      }
      toast(out.notAsked > 0 ? t("docs.publishedSome", { v: out.version, n: out.notAsked }, out.notAsked) : t("docs.published", {}, out.asked));
      onDone(String(out.policyId));
    });
  };
  const options: [string, string][] = [...read.policies.map((p) => [String(p.id), p.title] as [string, string]), [NEW_POLICY, t("docs.newPolicy")]];
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t("docs.publish")}</span>} sub={policy === null ? t("docs.newPolicySub") : t("docs.publishSub", { title: policy.title, v: next })} onClose={onClose} tone="flat">
        <Field id="pd-dc-policy" kind="select" label={t("docs.field.policy")} value={form.policy} onChange={(v) => set({ policy: v })} options={options} />
        {form.policy === NEW_POLICY && <Field id="pd-dc-title" label={t("docs.field.title")} req value={form.title} onChange={(v) => set({ title: v })} error={shown && problems.includes("title") ? t("docs.field.titleErr") : undefined} />}
        <Field id="pd-dc-summary" kind="area" label={t("docs.field.summary")} req value={form.summary} onChange={(v) => set({ summary: v })} error={shown && problems.includes("summary") ? t("docs.field.summaryErr") : undefined} dir="auto" />
        <div className="pd-x-field">
          <span className="pd-x-label">{t("docs.field.file")}</span>
          <p id={`${fileId}-h`} className="pd-x-hint">
            {form.file === null ? t("docs.field.fileHint") : <Latin>{form.file.name}</Latin>}
          </p>
          <label className="pd-x-btn pd-x-btn--sec pd-x-file" htmlFor={fileId}>
            {form.file === null ? t("docs.field.choose") : t("docs.field.another")}
            <input id={fileId} type="file" accept={ACCEPT} aria-describedby={`${fileId}-h`} className="pd-x-visually-hidden" onChange={(e) => set({ file: e.currentTarget.files?.[0] ?? null })} />
          </label>
        </div>
        <P kind="small">{t("docs.everyone")}</P>
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={publish}>
            {t("docs.publishBtn")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}

// ── D34: the confidential area ──────────────────────────────────────────────

export function ConfidentialSub() {
  const t = useDeskT();
  const count = useHr((s) => s.confidential);
  return <>{count === null ? null : t("docs.sub", {}, count)}</>;
}

export function ConfidentialArea() {
  const t = useDeskT();
  const { door } = useEnv();
  const holds = door.who().roles.includes("confidential");
  if (!holds)
    return (
      <Page
        main={
          <Card>
            <Empty icon="lock" tone="neutral" title={t("docs.conf.notYou")}>
              {t("docs.conf.notYouBody")}
            </Empty>
          </Card>
        }
      />
    );
  return <ConfidentialList />;
}

function ConfidentialList() {
  const t = useDeskT();
  const today = useToday();
  const read = useRead(async (d) => {
    const out = await readConfidential(d, today);
    useHr.setState({ confidential: out.rows.length });
    return out;
  }, [today]);
  const [adding, setAdding] = useState(false);
  if (read.state === "loading") return <Page main={<Skeleton height={320} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return (
    <>
      <Page
        main={
          <>
            <Card label={t("docs.conf.logged")}>
              <Banner tone="neutral" icon="scroll-text">
                {t("docs.conf.logged")}
              </Banner>
            </Card>
            <Card label={t("docs.conf.title")}>
              {read.value.rows.length === 0 ? (
                <Empty icon="lock" tone="neutral" title={t("docs.conf.none")} />
              ) : (
                <Rows label={t("docs.conf.title")}>
                  {read.value.rows.map((doc) => (
                    <ConfidentialRow key={String(doc.id)} doc={doc} />
                  ))}
                </Rows>
              )}
              <Btns>
                <Btn icon="plus" onClick={() => setAdding(true)}>
                  {t("docs.conf.add")}
                </Btn>
              </Btns>
            </Card>
          </>
        }
      />
      {adding && (
        <AddSheet
          people={read.value.people}
          today={today}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            read.reload();
          }}
        />
      )}
    </>
  );
}

function ConfidentialRow({ doc }: { doc: Confidential }) {
  const t = useDeskT();
  const fmt = useFmt();
  const open = () => {
    if (doc.href === null) return;
    window.open(doc.href, "_blank", "noopener");
    say(t("docs.conf.opened"));
  };
  const kind = (CONFIDENTIAL_KINDS as readonly string[]).includes(doc.kind) ? t(KIND_KEY[doc.kind as ConfidentialKind]) : doc.kind;
  return (
    <Row
      icon="file-lock"
      iconTone={doc.soon ? "warn" : "neutral"}
      title={
        <>
          <Latin>{doc.title}</Latin> · <Latin>{doc.person}</Latin>
        </>
      }
      meta={doc.href === null ? `${kind} · ${t("docs.conf.noFile")}` : kind}
      chips={doc.expiresOn === null ? undefined : <Pill tone={doc.soon ? "warn" : "neutral"}>{t("docs.conf.expires", { d: fmt.date(doc.expiresOn) })}</Pill>}
      btn={doc.href === null ? undefined : t("docs.open")}
      onBtn={open}
    />
  );
}

function AddSheet({ people, today, onClose, onDone }: { people: readonly { employeeId: string; name: string }[]; today: string; onClose: () => void; onDone: () => void }) {
  const t = useDeskT();
  const titleId = useId();
  const fileId = useId();
  const [form, setForm] = useState<ConfidentialForm>({ employeeId: "", kind: "right-to-work", title: t("docs.kind.rightToWork"), expiresOn: "", file: null });
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const problems = confidentialProblems(form);
  const set = (patch: Partial<ConfidentialForm>) => (setRefused(null), setForm({ ...form, ...patch }));
  const add = () => {
    if (problems.length > 0) {
      setShown(true);
      document.getElementById(problems[0] === "person" ? "pd-cf-person" : problems[0] === "title" ? "pd-cf-title" : fileId)?.focus();
      return;
    }
    void run(async (d) => {
      const out = await addConfidential(d, form, today);
      if (!out.ok) return setRefused(out.stage === "file" ? t("docs.fileRefused") : t("docs.refused"));
      toast(t("docs.conf.added"));
      onDone();
    });
  };
  const kindTitle = (k: ConfidentialKind) => t(KIND_KEY[k]);
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <Card title={<span id={titleId}>{t("docs.conf.add")}</span>} sub={t("docs.conf.addSub")} onClose={onClose} tone="flat">
        <Field
          id="pd-cf-person"
          kind="select"
          label={t("docs.field.person")}
          req
          value={form.employeeId}
          onChange={(v) => set({ employeeId: v })}
          options={[["", t("docs.field.personPick")], ...people.map((p) => [p.employeeId, p.name] as [string, string])]}
          error={shown && problems.includes("person") ? t("docs.field.personErr") : undefined}
        />
        <Field id="pd-cf-kind" kind="select" label={t("docs.field.kind")} value={form.kind} onChange={(v) => set({ kind: v as ConfidentialKind, title: form.title === kindTitle(form.kind) ? kindTitle(v as ConfidentialKind) : form.title })} options={CONFIDENTIAL_KINDS.map((k) => [k, kindTitle(k)] as [string, string])} />
        <Field id="pd-cf-title" label={t("docs.field.title")} req value={form.title} onChange={(v) => set({ title: v })} error={shown && problems.includes("title") ? t("docs.field.titleErr") : undefined} />
        <Field id="pd-cf-expires" type="date" label={t("docs.field.expires")} hint={t("docs.field.expiresHint")} value={form.expiresOn} onChange={(v) => set({ expiresOn: v })} dir="ltr" />
        <div className="pd-x-field">
          <span className="pd-x-label">
            {t("docs.field.file")}
            <span className="pd-x-req"> · {t("hr.required")}</span>
          </span>
          <p id={`${fileId}-h`} className="pd-x-hint">
            {form.file === null ? t("docs.field.fileHint") : <Latin>{form.file.name}</Latin>}
          </p>
          <label className="pd-x-btn pd-x-btn--sec pd-x-file" htmlFor={fileId}>
            {form.file === null ? t("docs.field.choose") : t("docs.field.another")}
            <input id={fileId} type="file" accept={ACCEPT} aria-describedby={shown && problems.includes("file") ? `${fileId}-h ${fileId}-e` : `${fileId}-h`} aria-invalid={(shown && problems.includes("file")) || undefined} className="pd-x-visually-hidden" onChange={(e) => set({ file: e.currentTarget.files?.[0] ?? null })} />
          </label>
          {shown && problems.includes("file") && <FieldError id={`${fileId}-e`}>{t("docs.field.fileErr")}</FieldError>}
        </div>
        {refused !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refused}
          </Banner>
        )}
        <Btns layout="end">
          <Btn onClick={onClose}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} onClick={add}>
            {t("docs.conf.addBtn")}
          </Btn>
        </Btns>
      </Card>
    </Sheet>
  );
}
