/**
 * Import (comp D24-D26, 1263-1293), three steps.
 *
 * Step 1, people: HR picks a CSV, says which column is which (the desk guesses
 * from the headers), and sees every line as the people door judged it: new,
 * already here, waiting on a manager further down, or refused and why. "Bring
 * them in" runs it as a job; nobody is invited by it, and nothing is sent. The
 * comp's "Use <sign-in name>" fix per row is not offered: the file is HR's to
 * fix, and a sign-in name is given on invitation (F-D28).
 *
 * Steps 2 and 3, balances and leave already agreed: two more files, read here
 * only to say whose each row is, then the engine's `opening` run (B13) for
 * both together, since a person's leave is brought over once. Previewed with
 * each person's year before and after; "Finish import" applies it, asking
 * nobody and telling nobody; it can be taken back.
 */
import { useId, useState, type ReactNode } from "react";

import { useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { Latin } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, P, Page, Row, Rows, Seg, Stats, Table } from "../../hr/parts.tsx";
import { OpeningSteps } from "./ImportOpening.tsx";
import { useHr } from "./store.ts";
import { guessMapping, issuesOf, mappingProblems, runnable, TARGET_KEY, TARGETS, willMake, type Target } from "./importing/model.ts";
import { openImport, runImport, type Opened } from "./importing/reads.ts";

const OUTCOME_KEY = { new: "import.outcome.new", here: "import.outcome.here", refused: "import.outcome.refused", waiting: "import.outcome.waiting" } as const;
const OUTCOME_TONE = { new: "pos", here: "neutral", refused: "danger", waiting: "info" } as const;

export function Import() {
  const t = useDeskT();
  const step = useHr((x) => x.importStep);
  const go2 = (n: 1 | 2 | 3) => useHr.setState({ importStep: n });
  const steps = <Seg label={t("opening.steps")} options={([1, 2, 3] as const).map((n) => ({ label: t(n === 1 ? "opening.step.people" : n === 2 ? "opening.step.balances" : "opening.step.agreed"), on: step === n, onClick: () => go2(n) }))} />;
  return (
    <>
      <div hidden={step !== 1}>
        <PeopleStep steps={steps} onNext={() => go2(2)} />
      </div>
      {step !== 1 && <OpeningSteps steps={steps} step={step} onStep={go2} />}
    </>
  );
}

export function ImportSub() {
  const t = useDeskT();
  const step = useHr((x) => x.importStep);
  return <>{t(step === 1 ? "opening.sub1" : step === 2 ? "opening.sub2" : "opening.sub3")}</>;
}

function PeopleStep({ steps, onNext }: { steps: ReactNode; onNext: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const fileId = useId();
  const [text, setText] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, Target | null>>({});
  const [opened, setOpened] = useState<Opened | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [done, setDone] = useState<"ok" | "failed" | null>(null);
  const { busy, run } = useRun();
  const problems = mappingProblems(mapping);

  const pick = async (file: File | undefined) => {
    setRefused(null);
    setOpened(null);
    setDone(null);
    if (file === undefined) return;
    const body = await file.text();
    const first = body.split(/\r?\n/)[0] ?? "";
    const delimiter = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
    const cols = first.split(delimiter).map((h) => h.trim().replace(/^"|"$/g, "")).filter((h) => h !== "");
    setText(body);
    setName(file.name);
    setHeaders(cols);
    setMapping(guessMapping(cols));
  };

  const check = () =>
    void run(async (d) => {
      if (text === null || problems.length > 0) return;
      setRefused(null);
      const out = await openImport(d, text, () => mapping);
      if (!out.ok) return setRefused(out.refusal.status === 403 ? t("import.noAccess") : typeof out.refusal.details["header"] === "string" ? t("import.badHeader", { header: String(out.refusal.details["header"]), why: why(out.refusal) }) : why(out.refusal));
      setOpened(out.value);
      say(t("import.checked", {}, out.value.preview.total));
    });

  const bringIn = () =>
    void run(async (d) => {
      if (opened === null) return;
      const out = await runImport(d, opened.id);
      if (!out.ok) return setRefused(why(out.refusal));
      const ok = out.value.status === "succeeded";
      setDone(ok ? "ok" : "failed");
      if (ok) toast(t("import.done", {}, opened.preview.counts.new + opened.preview.counts.waiting));
      else setRefused(out.value.lastError ?? t("import.failed"));
    });

  const preview = opened?.preview ?? null;
  const issues = preview === null ? [] : issuesOf(preview);
  const making = preview === null ? null : willMake(preview);

  return (
    <Page
      wide
      main={
        <>
          <Card>
            {steps}
            {text === null ? (
              <Empty icon="file-up" title={t("import.noFile")} tone="neutral">
                {t("import.noFileBody")}
              </Empty>
            ) : (
              <Rows>
                <Row icon="file-spreadsheet" title={<Latin>{name}</Latin>} meta={t("import.columns", {}, headers.length)} />
              </Rows>
            )}
            <label className="pd-x-btn pd-x-btn--sec pd-x-file" htmlFor={fileId}>
              {text === null ? t("import.choose") : t("import.another")}
              <input id={fileId} type="file" accept=".csv,text/csv,text/plain" className="pd-x-visually-hidden" onChange={(e) => void pick(e.currentTarget.files?.[0])} />
            </label>
            {text === null && (
              <Btns layout="end">
                <Btn icon="arrow-right" onClick={onNext}>
                  {t("opening.toBalances")}
                </Btn>
              </Btns>
            )}
          </Card>

          {text !== null && headers.length > 0 && (
            <Card title={t("import.mapTitle")} sub={t("import.mapSub")}>
              {headers.map((h, i) => (
                <Field
                  key={h}
                  id={`pd-im-map-${String(i)}`}
                  kind="select"
                  label={<Latin>{h}</Latin>}
                  value={mapping[h] ?? ""}
                  onChange={(v) => (setOpened(null), setMapping({ ...mapping, [h]: v === "" ? null : (v as Target) }))}
                  options={[["", t("import.to.none")], ...TARGETS.map((to) => [to, t(TARGET_KEY[to])] as [string, string])]}
                />
              ))}
              {problems.includes("noKey") && (
                <Banner tone="warn" icon="key-round">
                  {t("import.needKey")}
                </Banner>
              )}
              {problems.includes("twice") && (
                <Banner tone="warn" icon="copy">
                  {t("import.twice")}
                </Banner>
              )}
              <Btns layout="end">
                <Btn kind="pri" icon="list-checks" busy={busy && opened === null} disabled={problems.length > 0} onClick={check}>
                  {t("import.check")}
                </Btn>
              </Btns>
            </Card>
          )}

          {refused !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused}
            </Banner>
          )}

          {preview !== null && making !== null && (
            <>
              <Card>
                <Stats
                  min={150}
                  items={[
                    { label: t("import.stat.new"), value: String(preview.counts.new + preview.counts.waiting), tone: "pos" },
                    { label: t("import.stat.here"), value: String(preview.counts.here) },
                    { label: t("import.stat.departments"), value: String(making.departments.length), sub: fmt.list(making.departments) || undefined },
                    { label: t("import.stat.fix"), value: String(preview.counts.refused), tone: preview.counts.refused > 0 ? "danger" : "neutral" },
                  ]}
                />
                {making.positions.length > 0 && <P kind="small">{t("import.newPositions", { names: fmt.list(making.positions) })}</P>}
              </Card>
              {issues.length > 0 && (
                <Card title={t("import.byRow")}>
                  {issues.map((x) => (
                    <Banner key={`${String(x.line)}-${x.key}`} tone={x.tone} icon={x.tone === "danger" ? "circle-alert" : x.tone === "pos" ? "circle-check" : "info"}>
                      {t(x.key, x.params)}
                    </Banner>
                  ))}
                </Card>
              )}
              <Card title={t("import.preview")} sub={t("import.firstRows", {}, Math.min(8, preview.lines.length))}>
                <Table
                  minWidth={560}
                  cols={[t("import.col.row"), t("import.col.key"), t("import.col.outcome")]}
                  rows={preview.lines.slice(0, 8).map((l) => ({ key: String(l.line), cells: [{ text: String(l.line + 1), mono: true }, { text: <Latin>{l.key ?? "—"}</Latin>, bold: true }, { text: t(OUTCOME_KEY[l.outcome]), tone: OUTCOME_TONE[l.outcome] }] }))}
                />
                {done === "ok" ? (
                  <>
                    <Banner tone="pos" icon="circle-check" role="status" title={t("import.doneTitle")} act={t("import.toPeople")} onAct={() => go("people")}>
                      {t("import.doneBody")}
                    </Banner>
                    <Btns layout="end">
                      <Btn kind="pri" icon="arrow-right" onClick={onNext}>
                        {t("opening.toBalances")}
                      </Btn>
                    </Btns>
                  </>
                ) : (
                  <>
                    <P kind="small">{t("import.nothingSent")}</P>
                    <Btns layout="end">
                      <Btn kind="pri" icon="check" busy={busy} disabled={!runnable(preview)} onClick={bringIn}>
                        {t("import.run", {}, preview.counts.new + preview.counts.waiting)}
                      </Btn>
                    </Btns>
                  </>
                )}
              </Card>
            </>
          )}
        </>
      }
    />
  );
}
