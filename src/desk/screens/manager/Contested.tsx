/**
 * Contested days (comp D11, D12; script 1007-1049): more people asking than a
 * limit has places, side by side, from `POST …/contested/preview`, and Apply
 * through `…/contested/apply`.
 *
 * THE CLIENT DECIDES NOTHING. The places left each day, who fits, the balance
 * after and who had the period off last year are the preview's. A limit is per
 * day (P2a-F9): a person is held back only when they would overfill one of
 * their days. Nobody is chosen for the manager, and "who asked first" is no
 * reason (P2a-F10). Apply sends the approvals first; nobody is declined while
 * an approval still waits on its second step, or after one stopped. Each
 * outcome is the server's, including what was not done (`notDone`).
 */
import { useEffect, useId, useState } from "react";

import { useRead, useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import type { ContestedPreview } from "../../leave.ts";
import { go, say, useDesk, wrote } from "../../store.ts";
import { FieldError, Icon, Latin, PersonTile, Skeleton } from "../../ui.tsx";
import { text } from "../../wire.ts";
import { Empty, SectionFailed } from "../home/parts.tsx";
import { choosable, overfills, placesLeft } from "./model.ts";
import { useRange } from "./parts.tsx";
import { applyContested, readContested, type ContestedOutcome } from "./reads.ts";

export function Contested() {
  const limitId = useDesk((s) => s.contested);
  useEffect(() => {
    if (limitId === null) go("approvals");
  }, [limitId]);
  return limitId === null ? null : <ContestedLimit key={limitId} limitId={limitId} />;
}

function ContestedLimit({ limitId }: { limitId: string }) {
  const t = useDeskT();
  const why = useWhy();
  const read = useRead((d) => readContested(d, limitId), [limitId]);
  const [result, setResult] = useState<{ outcome: Extract<ContestedOutcome, { ok: true }>; preview: ContestedPreview } | null>(null);

  if (read.state === "loading") return <Skeleton height={320} />;
  if (read.state === "failed") return <SectionFailed onRetry={read.reload} />;
  const { limit, team, preview } = read.value;
  if (result !== null)
    return (
      <Applied
        result={result}
        onAgain={() => {
          setResult(null);
          read.reload();
        }}
      />
    );
  if (limit === null || !preview.ok)
    return (
      <section className="pd-h-card">
        <Empty icon="columns-3" tone="muted" title={t("mgr.con.none")} body={preview.ok ? "" : preview.refusal.code === "NOT_FOUND" ? t("mgr.con.noneBody") : why(preview.refusal)} />
      </section>
    );
  return <Choose limitClose={text(limit["requests_close_on"])} rule={text(limit["rule"])} team={team} preview={preview.value} onApplied={(outcome) => setResult({ outcome, preview: preview.value })} />;
}

function Choose({ limitClose, rule, team, preview, onApplied }: { limitClose: string | null; rule: string | null; team: string | null; preview: ContestedPreview; onApplied: (outcome: Extract<ContestedOutcome, { ok: true }>) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const range = useRange();
  const [chosen, setChosen] = useState<string[]>([]);
  const [showLast, setShowLast] = useState(true);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<"reason" | "nothing" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, run } = useRun();
  const listId = useId();
  const reasonId = useId();
  const errId = useId();
  const places = preview.days[0]?.places ?? 0;
  const left = placesLeft(preview, chosen);
  const declines = preview.rows.filter((row) => !chosen.includes(row.id) && row.may.includes("decline"));
  const knowsLast = preview.rows.some((row) => row.hadLastYear !== undefined);

  const toggle = (id: string) => setChosen((was) => (was.includes(id) ? was.filter((one) => one !== id) : [...was, id]));
  const apply = async () => {
    setProblem(null);
    if (chosen.length === 0 && declines.length === 0) return setErr("nothing");
    if (declines.length > 0 && reason.trim() === "") {
      setErr("reason");
      document.getElementById(reasonId)?.focus();
      return;
    }
    setErr(null);
    say(t("mgr.con.applying"));
    const outcome = await run((d) => applyContested(d, preview, chosen, reason.trim()));
    if (outcome === undefined) return;
    if (!outcome.ok) return setProblem(why(outcome.refusal));
    say(t("mgr.con.done"));
    wrote();
    onApplied(outcome);
  };

  return (
    <div className="pd-con">
      <section className="pd-h-card">
        <div className="pd-con-stats">
          <div className="pd-con-stat">
            <span className="pd-con-stat-label">{t("mgr.con.asking")}</span>
            <bdi className="pd-con-stat-fig">{preview.rows.length}</bdi>
          </div>
          <div className="pd-con-stat">
            <span className="pd-con-stat-label">{t("mgr.con.places")}</span>
            <bdi className="pd-con-stat-fig">{places}</bdi>
          </div>
          {limitClose !== null && (
            <div className="pd-con-stat">
              <span className="pd-con-stat-label">{t("mgr.con.closes")}</span>
              <bdi className="pd-con-stat-fig pd-con-stat-fig--day">{fmt.dayNear(limitClose)}</bdi>
            </div>
          )}
        </div>
        <div className="pd-dc-ban pd-dc-ban--info" role="note">
          <Icon name="info" size={16} />
          <span>
            {team !== null && (
              <>
                <strong>
                  <Latin>{team}</Latin>
                </strong>{" "}
              </>
            )}
            {rule !== null && <>{rule} </>}
            {t("mgr.con.rule")}
          </span>
        </div>
        <h3 className="pd-con-sub">{t("mgr.con.days")}</h3>
        <ul className="pd-con-days">
          {left.map((one) => (
            <li key={one.day} className={one.left <= 0 ? "pd-con-day pd-con-day--full" : "pd-con-day"}>
              <span>{fmt.dayNear(one.day)}</span>
              <bdi className="pd-fig">{t("mgr.con.dayLeft", { left: Math.max(one.left, 0), places: one.places })}</bdi>
            </li>
          ))}
        </ul>
        {preview.hrSeesMore === true && <p className="pd-dc-line pd-dc-line--small">{t("mgr.con.hrMore", { n: preview.others })}</p>}
      </section>

      <section aria-labelledby={listId} className="pd-h-card">
        <h2 id={listId} className="pd-h-card-title">
          {t("mgr.con.choose")}
        </h2>
        <p className="pd-dc-line pd-dc-line--small">{t("mgr.con.chooseSub")}</p>
        {knowsLast && (
          <label className="pd-con-switch">
            <input type="checkbox" role="switch" checked={showLast} onChange={() => setShowLast((was) => !was)} />
            <span>{t("mgr.con.last")}</span>
          </label>
        )}
        <ul className="pd-con-rows">
          {preview.rows.map((row) => {
            const on = chosen.includes(row.id);
            const full = on ? null : overfills(preview, chosen, row);
            const mine = choosable(row);
            const blocked = !on && (full !== null || !mine || !row.fits);
            const why = !mine ? t("mgr.con.notYours") : !row.fits ? t("mgr.con.noFit") : full !== null ? t("mgr.con.full", { day: fmt.dayNear(full) }) : null;
            return (
              <li key={row.id} className={`pd-con-row${on ? " pd-con-row--on" : ""}`}>
                <PersonTile name={row.name} size={36} />
                <span className="pd-h-grow">
                  <span className="pd-h-row-title">
                    <Latin>{row.name}</Latin>
                  </span>
                  <span className="pd-ap-chips">
                    <span className={`pd-ap-chip pd-ap-chip--dates${on ? "" : " pd-ap-chip--waiting"}`}>
                      <bdi className="pd-fig">{range(row.first_day, row.last_day)}</bdi>
                    </span>
                    <span className="pd-ap-chip">
                      <bdi className="pd-fig">{t("mgr.con.daysIn", { n: row.days.length })}</bdi>
                    </span>
                    {row.balanceAfter !== undefined && (
                      <span className="pd-ap-chip">
                        <bdi className="pd-fig">{t("mgr.con.after", { n: fmt.units(row.balanceAfter) })}</bdi>
                      </span>
                    )}
                    {showLast && row.hadLastYear === true && <span className="pd-ap-chip pd-ap-chip--info">{t("mgr.con.lastChip")}</span>}
                  </span>
                  {why !== null && !on && <span className="pd-con-why">{why}</span>}
                </span>
                <button type="button" className={`pd-con-pick${on ? " pd-con-pick--on" : ""}`} aria-pressed={on} aria-label={`${on ? t("mgr.con.chosen") : t("mgr.con.pick")}: ${row.name}`} aria-disabled={blocked} disabled={busy} onClick={() => (blocked ? why !== null && say(why) : toggle(row.id))}>
                  {on && <Icon name="check" size={15} />}
                  {on ? t("mgr.con.chosen") : t("mgr.con.pick")}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="pd-h-card">
        <h2 className="pd-h-card-title">{t("mgr.con.others")}</h2>
        <p className="pd-dc-line pd-dc-line--small">{t("mgr.con.othersSub")}</p>
        <label htmlFor={reasonId} className="pd-dc-label">
          {t("mgr.s.reason")}
          {declines.length > 0 && <span aria-hidden="true"> *</span>}
        </label>
        <textarea id={reasonId} className="pd-dc-area" rows={3} maxLength={500} value={reason} aria-invalid={err === "reason"} aria-describedby={err === "reason" ? errId : undefined} onChange={(e) => {
            setReason(e.target.value);
            setErr(null);
          }} />
        {err === "reason" && <FieldError id={errId}>{t("mgr.con.reasonErr")}</FieldError>}
        <div className="pd-con-sugs">
          {(["mgr.con.sugFull", "mgr.con.sugTurns"] as const).map((key) => (
            <button key={key} type="button" className="pd-con-sug" onClick={() => {
                setReason(t(key));
                setErr(null);
              }}>
              {t(key)}
            </button>
          ))}
        </div>
        {err === "nothing" && (
          <p role="alert" className="pd-to-err">
            {t("mgr.con.nothing")}
          </p>
        )}
        {problem !== null && (
          <p role="alert" className="pd-to-err">
            {problem}
          </p>
        )}
        {busy && (
          <p role="status" className="pd-con-running">
            {t("mgr.con.applying")}
          </p>
        )}
        <div className="pd-dc-btns pd-dc-btns--end">
          <button type="button" className="pd-dc-btn pd-dc-btn--primary" disabled={busy} onClick={() => void apply()}>
            <Icon name="check-check" size={16} />
            {t("mgr.con.apply")}
          </button>
        </div>
      </section>
    </div>
  );
}

/** D12: what Apply came to, by the server's lists, and what was never tried. */
function Applied({ result, onAgain }: { result: { outcome: Extract<ContestedOutcome, { ok: true }>; preview: ContestedPreview }; onAgain: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const range = useRange();
  const { outcome, preview } = result;
  const nameOf = (id: string) => preview.rows.find((row) => row.id === id)?.name ?? id;
  const rowOf = (id: string) => preview.rows.find((row) => row.id === id);
  const declined = outcome.declined;
  const parts: { key: string; title: string; ids: string[]; tone: "pos" | "info" | "neutral" }[] = [
    { key: "approved", title: t("mgr.con.res.approved"), ids: outcome.approved.approved, tone: "pos" },
    { key: "advanced", title: t("mgr.con.res.advanced"), ids: outcome.approved.advanced, tone: "info" },
    { key: "declined", title: t("mgr.con.res.declined"), ids: declined?.declined ?? [], tone: "neutral" },
    { key: "skipped", title: t("mgr.con.res.skipped"), ids: [...outcome.approved.skipped, ...(declined?.skipped ?? [])], tone: "neutral" },
    { key: "notDone", title: t("mgr.con.res.notDone"), ids: [...outcome.approved.notDone, ...(declined?.notDone ?? [])], tone: "neutral" },
  ];
  const stopped = outcome.approved.stopped ?? declined?.stopped;
  return (
    <div className="pd-con">
      {outcome.heldDeclines && (
        <div className="pd-dc-ban pd-dc-ban--info" role="status">
          <Icon name="info" size={16} />
          <span>{t("mgr.con.res.held")}</span>
        </div>
      )}
      {stopped !== undefined && (
        <div className="pd-dc-ban pd-dc-ban--warn" role="alert">
          <Icon name="triangle-alert" size={16} />
          <span>{t("mgr.con.res.stopped", { name: nameOf(stopped.id), why: why(stopped) })}</span>
        </div>
      )}
      {parts
        .filter((part) => part.ids.length > 0)
        .map((part) => (
          <section key={part.key} className="pd-h-card">
            <h2 className="pd-h-card-title pd-ap-part-title">
              {part.title} <bdi className="pd-ap-count pd-fig">{part.ids.length}</bdi>
            </h2>
            <ul className="pd-con-rows">
              {part.ids.map((id) => {
                const row = rowOf(id);
                return (
                  <li key={id} className="pd-con-row">
                    <PersonTile name={nameOf(id)} size={32} />
                    <span className="pd-h-grow">
                      <span className="pd-h-row-title">
                        <Latin>{nameOf(id)}</Latin>
                      </span>
                      {row !== undefined && (
                        <span className="pd-ap-chips">
                          <span className="pd-ap-chip pd-ap-chip--dates">
                            <bdi className="pd-fig">{range(row.first_day, row.last_day)}</bdi>
                          </span>
                        </span>
                      )}
                    </span>
                    <span className={`pd-ap-chip pd-ap-chip--${part.tone}`}>{part.title}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      <div className="pd-dc-btns">
        <button type="button" className="pd-dc-btn pd-dc-btn--primary" onClick={onAgain}>
          {t("mgr.con.again")}
        </button>
        <button type="button" className="pd-dc-btn" onClick={() => go("approvals")}>
          {t("mgr.d.backTo")}
        </button>
      </div>
    </div>
  );
}
