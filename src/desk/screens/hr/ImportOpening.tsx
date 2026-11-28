/**
 * Import, steps 2 and 3 (comp D25, 1280-1286; D26, 1287-1293; leave.md B13).
 *
 * Step 2: a go-live day and a file of each person's annual leave days left on
 * it; "Check" previews the engine's `opening` run and shows each person's
 * year before and after. Step 3: a file of leave already agreed from go-live
 * on; "Check" previews both files together, and "Finish import" applies that
 * run, one person at a time, asking nobody and telling nobody (P2a-F33). Both
 * files go in one run because a person's leave is brought over once: a second
 * run for someone already kept here is refused.
 *
 * Departures (F-D41 to F-D45 in `progress-f.md`): no "Carried" column (what was
 * carried is in what was left), the go-live day is asked here until Get
 * started (A10) asks it, the files' columns are matched with selects as in
 * step 1, rows that can't be read are named before anything is sent, and the
 * import can be taken back.
 */
import { useId, useState, type ReactNode } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, P, Page, Row, Rows, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { agreedFrom, applied, balancesFrom, guessColumns, parseCsv, refused, toApply, type Agreed, type AgreedTarget, type Balance, type BalanceTarget, type OpeningLine, type RowProblem } from "./importing/opening.ts";
import { applyOpening, previewOpening, undoOpening, type OpeningRead } from "./importing/reads.ts";
import { readGoLive, saveGoLive } from "./start/reads.ts";
import { useHr } from "./store.ts";
import { typeWord } from "../../typeWord.ts";

const BALANCE_TARGETS = ["person", "left"] as const satisfies readonly BalanceTarget[];
const AGREED_TARGETS = ["person", "type", "first", "last", "firstPart", "lastPart"] as const satisfies readonly AgreedTarget[];
const COL_KEY = { person: "opening.col.person", left: "opening.col.left", type: "opening.col.type", first: "opening.col.first", last: "opening.col.last", firstPart: "opening.col.firstPart", lastPart: "opening.col.lastPart" } as const;
const SHOWN = 10;

interface File {
  name: string;
  headers: string[];
  rows: string[][];
}

function FilePick({ id, file, hint, onPick }: { id: string; file: File | null; hint: string; onPick: (file: File | null) => void }) {
  const t = useDeskT();
  const pick = async (one: globalThis.File | undefined) => {
    if (one === undefined) return onPick(null);
    const { headers, rows } = parseCsv(await one.text());
    onPick({ name: one.name, headers, rows });
  };
  return (
    <>
      {file === null ? (
        <Empty icon="file-up" title={t("opening.noFile")} tone="neutral">
          {hint}
        </Empty>
      ) : (
        <Rows>
          <Row icon="file-spreadsheet" title={<Latin>{file.name}</Latin>} meta={t("import.columns", {}, file.headers.length)} />
        </Rows>
      )}
      <label className="pd-x-btn pd-x-btn--sec pd-x-file" htmlFor={id}>
        {file === null ? t("import.choose") : t("import.another")}
        <input id={id} type="file" accept=".csv,text/csv,text/plain" className="pd-x-visually-hidden" onChange={(e) => void pick(e.currentTarget.files?.[0])} />
      </label>
    </>
  );
}

function Mapping<T extends string>({ prefix, file, targets, columns, onChange }: { prefix: string; file: File; targets: readonly T[]; columns: Record<T, string | null>; onChange: (next: Record<T, string | null>) => void }) {
  const t = useDeskT();
  return (
    <>
      {targets.map((target) => (
        <Field
          key={target}
          id={`${prefix}-${target}`}
          kind="select"
          label={t(COL_KEY[target as keyof typeof COL_KEY])}
          value={columns[target] ?? ""}
          onChange={(v) => onChange({ ...columns, [target]: v === "" ? null : v })}
          options={[["", t("import.to.none")], ...file.headers.map((h) => [h, h] as [string, string])]}
        />
      ))}
    </>
  );
}

function Problems({ problems }: { problems: readonly RowProblem[] }) {
  const t = useDeskT();
  if (problems.length === 0) return null;
  return (
    <Card title={t("import.byRow")}>
      {problems.map((p) => (
        <Banner key={`${String(p.row)}-${p.key}`} tone="danger" icon="circle-alert">
          {t(p.key, p.params)}
        </Banner>
      ))}
    </Card>
  );
}

export function OpeningSteps({ steps, step, onStep }: { steps: ReactNode; step: 2 | 3; onStep: (n: 1 | 2 | 3) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { door } = useEnv();
  const today = dayIn(door.now(), useZone());
  const ids = { balances: useId(), agreed: useId() };
  const facts = useRead(async (d) => ({ employees: await d.rows("employees"), types: await d.rows("leave_types"), saved: await readGoLive(d) }), []);
  const { busy, run } = useRun();
  // The go-live day HR types here; until then the one Get started saved (step 7, `settings.go_live`), else today.
  const [typed, setGoLive] = useState<string | null>(() => useHr.getState().goLive);
  const [balanceFile, setBalanceFile] = useState<File | null>(null);
  const [balanceCols, setBalanceCols] = useState<Record<BalanceTarget, string | null>>({ person: null, left: null });
  const [agreedFile, setAgreedFile] = useState<File | null>(null);
  const [agreedCols, setAgreedCols] = useState<Record<AgreedTarget, string | null>>({ person: null, type: null, first: null, last: null, firstPart: null, lastPart: null });
  const [preview, setPreview] = useState<{ read: OpeningRead; withAgreed: boolean } | null>(null);
  const [refusedWhy, setRefusedWhy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [finished, setFinished] = useState<number | null>(null);
  const [tried, setTried] = useState(false);

  if (facts.state === "loading") return <Page wide main={<Skeleton height={360} />} />;
  if (facts.state === "failed") return <CantReach onRetry={facts.reload} />;
  const { employees, types, saved } = facts.value;
  const goLive = typed ?? saved.day ?? today;
  const goLiveBad = !/^\d{4}-\d{2}-\d{2}$/.test(goLive) || goLive < today;
  const balances: { balances: Balance[]; problems: RowProblem[] } = balanceFile === null || balanceCols.person === null || balanceCols.left === null ? { balances: [], problems: [] } : balancesFrom(balanceFile.rows, balanceFile.headers, balanceCols, employees);
  const agreed: { agreed: Agreed[]; problems: RowProblem[] } = agreedFile === null || agreedCols.person === null || agreedCols.first === null || agreedCols.last === null ? { agreed: [], problems: [] } : agreedFrom(agreedFile.rows, agreedFile.headers, agreedCols, employees, types);
  const files = [balanceFile?.name, step === 3 ? agreedFile?.name : undefined].filter((n): n is string => n !== undefined).join(", ") || null;

  const pickBalances = (file: File | null) => (setBalanceFile(file), setPreview(null), setFinished(null), setBalanceCols(file === null ? { person: null, left: null } : guessColumns(file.headers, BALANCE_TARGETS)));
  const pickAgreed = (file: File | null) => (setAgreedFile(file), setPreview(null), setFinished(null), setAgreedCols(file === null ? { person: null, type: null, first: null, last: null, firstPart: null, lastPart: null } : guessColumns(file.headers, AGREED_TARGETS)));

  const check = (withAgreed: boolean) => {
    setTried(true);
    if (goLiveBad) return document.getElementById("pd-op-live")?.focus();
    void run(async (d) => {
      setRefusedWhy(null);
      setFinished(null);
      setProgress(null);
      if (balances.balances.length + (withAgreed ? agreed.agreed.length : 0) === 0) return setPreview(null);
      const out = await previewOpening(d, { goLive, file: files, balances: balances.balances, agreed: withAgreed ? agreed.agreed : [] });
      if (!out.ok) return setRefusedWhy(why(out.refusal));
      setPreview({ read: out.value, withAgreed });
      say(t("opening.checked", {}, out.value.lines.length));
    });
  };

  const finish = () =>
    void run(async (d) => {
      if (preview === null) return;
      setRefusedWhy(null);
      const out = await applyOpening(d, preview.read.runId, toApply(preview.read.lines), (done, of) => (setProgress({ done, of }), say(t("close.progress", { done, of }))));
      if (!out.ok) return setRefusedWhy(why(out.refusal));
      setFinished(out.value.applied);
      // The day the import brought balances over from is the company's go-live day (Found 27).
      if (out.value.applied > 0 && saved.row !== null) {
        const kept = await saveGoLive(d, saved.row, goLive);
        if (kept !== null && kept.ok) useHr.setState({ goLive });
      }
      if (out.value.failed.length > 0) setRefusedWhy(out.value.failed.map((f) => f.message).filter((m) => m !== "").join(" ") || t("opening.refused", {}, out.value.failed.length));
      toast(t("opening.finished"));
      const again = await d.hr?.runs.read(preview.read.runId);
      if (again !== undefined) setPreview({ ...preview, read: { ...preview.read, lines: preview.read.lines.map((l) => ({ ...l, outcome: again.lines.find((one) => one.id === l.id)?.outcome ?? l.outcome })) } });
    });

  const undo = () =>
    void run(async (d) => {
      if (preview === null) return;
      const lines = applied(preview.read.lines);
      const out = await undoOpening(d, preview.read.runId, lines);
      if (!out.ok) return setRefusedWhy(why(out.refusal));
      if (out.value.refused.length > 0) setRefusedWhy(out.value.refused.map((r) => r.message).join(" "));
      toast(t("opening.undone"));
      setFinished(null);
      setPreview({ ...preview, read: { ...preview.read, lines: preview.read.lines.map((l) => (out.value.undone.includes(l.id) ? { ...l, outcome: "undone" } : l)) } });
    });

  const lines = preview?.read.lines ?? [];
  const shownLines = lines.filter((l) => l.outcome !== "error");
  const errors = refused(lines);
  const skipped = preview?.read.sampleSkipped ?? null;

  const errorsCard =
    errors.length > 0 ? (
      <Card title={t("opening.refused", {}, errors.length)}>
        <Rows>
          {errors.map((l) => (
            <Row key={l.id} compact icon="circle-alert" iconTone="warn" title={<Latin>{l.name}</Latin>} meta={t("opening.lineError", { why: l.error ?? "" })} />
          ))}
        </Rows>
      </Card>
    ) : null;

  const balanceTable = (rows: readonly OpeningLine[]) => (
    <Card title={t("opening.tableTitle")} sub={t("opening.firstOf", { n: Math.min(SHOWN, rows.length), t: rows.length })}>
      <Table
        minWidth={700}
        cols={[t("opening.col.name"), t("opening.col.before"), t("opening.col.allowance"), t("opening.col.used"), t("opening.col.after")]}
        rows={rows.slice(0, SHOWN).map((l) => ({
          key: l.id,
          cells: [
            { text: <Latin>{l.name}</Latin>, bold: true, person: { name: l.name } },
            { text: l.before === null ? "—" : fmt.units(l.before), mono: true },
            { text: l.balance === null ? "—" : fmt.units(l.balance.gives), mono: true },
            { text: l.balance === null ? "—" : fmt.units(l.balance.taken), mono: true },
            { text: l.after === null ? "—" : fmt.units(l.after), mono: true, bold: true },
          ],
        }))}
      />
    </Card>
  );

  const goLiveField = (
    <Field id="pd-op-live" type="date" label={t("opening.goLive")} req dir="ltr" hint={t("opening.goLiveHint")} value={goLive} onChange={(v) => (setGoLive(v), setPreview(null))} error={tried && goLiveBad ? t("opening.err.goLive") : undefined} />
  );

  if (step === 2)
    return (
      <Page
        wide
        main={
          <>
            <Card>
              {steps}
              <Banner tone="info" icon="archive-restore" title={t("opening.broughtTitle")}>
                {t("opening.broughtBody")}
              </Banner>
              {goLiveField}
              <FilePick id={ids.balances} file={balanceFile} hint={t("opening.balanceFile")} onPick={pickBalances} />
            </Card>
            {balanceFile !== null && (
              <Card title={t("import.mapTitle")} sub={t("import.mapSub")}>
                <Mapping prefix="pd-op-b" file={balanceFile} targets={BALANCE_TARGETS} columns={balanceCols} onChange={(c) => (setBalanceCols(c), setPreview(null))} />
                {balanceCols.person === null && <Banner tone="warn" icon="key-round">{t("opening.needPerson")}</Banner>}
                {balanceCols.left === null && <Banner tone="warn" icon="hash">{t("opening.needLeft")}</Banner>}
                <Btns layout="end">
                  <Btn kind="pri" icon="list-checks" busy={busy} disabled={balanceCols.person === null || balanceCols.left === null || balances.balances.length === 0} onClick={() => check(false)}>
                    {t("opening.check")}
                  </Btn>
                </Btns>
              </Card>
            )}
            <Problems problems={balances.problems} />
            {refusedWhy !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {refusedWhy}
              </Banner>
            )}
            {skipped !== null && skipped > 0 && (
              <Banner tone="neutral" icon="users">
                {t("close.sampleSkipped", {}, skipped)}
              </Banner>
            )}
            {preview !== null && !preview.withAgreed && balanceTable(shownLines)}
            {errorsCard}
            <Btns layout="end">
              <Btn onClick={() => onStep(1)}>{t("opening.back")}</Btn>
              <Btn kind="pri" icon="arrow-right" onClick={() => (setPreview(null), onStep(3))}>
                {t("opening.toAgreed")}
              </Btn>
            </Btns>
          </>
        }
      />
    );

  const requests = shownLines.flatMap((l) => l.agreed.map((a, i) => ({ key: `${l.id}-${String(i)}`, name: l.name, ...a })));
  const typeName = (code: string) => typeWord(t, code, types.find((one) => one["code"] === code)?.["name"]) ?? code;
  return (
    <Page
      wide
      main={
        <>
          <Card>
            {steps}
            <Banner tone="info" icon="bell-off">
              {t("opening.agreedBanner")}
            </Banner>
            {goLiveField}
            <FilePick id={ids.agreed} file={agreedFile} hint={t("opening.agreedFile")} onPick={pickAgreed} />
            {balanceFile === null && <P kind="small">{t("opening.noBalances")}</P>}
          </Card>
          {agreedFile !== null && (
            <Card title={t("import.mapTitle")} sub={t("import.mapSub")}>
              <Mapping prefix="pd-op-a" file={agreedFile} targets={AGREED_TARGETS} columns={agreedCols} onChange={(c) => (setAgreedCols(c), setPreview(null))} />
              {agreedCols.person === null && <Banner tone="warn" icon="key-round">{t("opening.needPerson")}</Banner>}
              {(agreedCols.first === null || agreedCols.last === null) && <Banner tone="warn" icon="calendar">{t("opening.needDates")}</Banner>}
            </Card>
          )}
          {agreedFile === null && balanceFile !== null && <P kind="small">{t("opening.noAgreed")}</P>}
          <Problems problems={agreed.problems} />
          {refusedWhy !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refusedWhy}
            </Banner>
          )}
          <Btns layout="end">
            <Btn kind={preview?.withAgreed === true ? "sec" : "pri"} icon="list-checks" busy={busy && preview === null} disabled={balances.balances.length + agreed.agreed.length === 0} onClick={() => check(true)}>
              {t("opening.check")}
            </Btn>
          </Btns>
          {skipped !== null && skipped > 0 && preview?.withAgreed === true && (
            <Banner tone="neutral" icon="users">
              {t("close.sampleSkipped", {}, skipped)}
            </Banner>
          )}
          {preview !== null && preview.withAgreed && (
            <>
              <Card title={t("opening.requests", {}, requests.length)}>
                {requests.length === 0 ? (
                  <P>{t("leaving.open.none")}</P>
                ) : (
                  <Table
                    minWidth={640}
                    cols={[t("opening.col.name"), t("opening.col.typeName"), t("opening.col.dates"), t("opening.col.days")]}
                    rows={requests.map((r) => ({
                      key: r.key,
                      cells: [
                        { text: <Latin>{r.name}</Latin>, bold: true, person: { name: r.name } },
                        { text: <Latin>{typeName(r.code)}</Latin> },
                        { text: r.first === r.last ? fmt.day(r.first) : `${fmt.day(r.first)} – ${fmt.day(r.last)}`, mono: true },
                        { text: fmt.units(r.units), mono: true },
                      ],
                    }))}
                  />
                )}
              </Card>
              {shownLines.some((l) => l.balance !== null) && balanceTable(shownLines.filter((l) => l.balance !== null))}
              {errorsCard}
              {progress !== null && <P kind="strong">{t("close.progressLine", { done: progress.done, of: progress.of }, progress.of)}</P>}
              {finished !== null ? (
                <Banner tone="pos" icon="circle-check" role="status" title={t("opening.finishedTitle")} act={t("opening.undo")} onAct={undo}>
                  {t("opening.finishedBody", {}, finished)}
                </Banner>
              ) : (
                <>
                  <P kind="small">{t("opening.agreedBanner")}</P>
                  <Btns layout="end">
                    <Btn onClick={() => onStep(2)}>{t("opening.back")}</Btn>
                    <Btn kind="pri" icon="check" busy={busy} disabled={toApply(lines).length === 0} onClick={finish}>
                      {t("opening.finish")}
                    </Btn>
                  </Btns>
                </>
              )}
            </>
          )}
          {preview === null && (
            <Btns layout="end">
              <Btn onClick={() => onStep(2)}>{t("opening.back")}</Btn>
            </Btns>
          )}
        </>
      }
    />
  );
}
