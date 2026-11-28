/**
 * Who decides while I'm away (comp D14, 1068-1095): a manager names a cover for
 * some days, sees the covers they have, and ends one.
 *
 * The cover is named by their row of the company (S19, `cover: { employee }`):
 * the server finds their account, so this screen never reads an account id.
 * Whether they may cover is the server's (Q5): someone with people of their own
 * or in HR, never the person's own report, and not someone already covered by
 * them on those days. The list leaves out only the person and their own reports
 * (P2a-F4); every other refusal comes back with its reason in plain words.
 */
import { useId, useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../../i18n/index.ts";
import type { LeaveRefusal } from "../../leave.ts";
import { say, toast, useDesk, wrote } from "../../store.ts";
import { addDays, dayIn } from "../../time.ts";
import { FieldError, Icon, Latin, PersonTile, Skeleton } from "../../ui.tsx";
import { same, text, type Id, type Row } from "../../wire.ts";
import { SectionFailed } from "../home/parts.tsx";
import { RangePicker } from "../RangePicker.tsx";
import { NO_MARKS, NO_PICK, type DayPick } from "../request/model.ts";
import { readDayMarks } from "../request/reads.ts";
import { useRange } from "./parts.tsx";
import { coverName, readCovers, setCover } from "./reads.ts";

/** The field codes the cover door refuses with (`cover_user_id`, or S19's `cover`). */
const WHY: Record<string, DeskKey> = {
  self: "mgr.c.why.self",
  "no-account": "mgr.c.why.no-account",
  "own-report": "mgr.c.why.own-report",
  "cannot-decide": "mgr.c.why.cannot-decide",
  unlinked: "mgr.c.why.unlinked",
  unknown: "mgr.c.why.unlinked",
};

export function Cover() {
  const { door } = useEnv();
  const me = useMe();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const facts = useRead((d) => readCovers(d, me.employee.id, today), [me.employee.id, today, stamp]);
  const marks = useRead((d) => readDayMarks(d, me), [me.employee.id]);
  const [saved, setSaved] = useState<{ name: string; from: string; to: string } | null>(null);

  if (facts.state === "loading") return <Skeleton height={300} />;
  if (facts.state === "failed") return <SectionFailed onRetry={facts.reload} />;
  return (
    <div className="pd-cv">
      <Current covers={facts.value.mine} everyone={facts.value.everyone} justSaved={saved} onEnded={facts.reload} />
      <CoverForm people={facts.value.people} today={today} marks={marks.state === "ready" ? marks.value : NO_MARKS} onSaved={(one) => {
          setSaved(one);
          facts.reload();
        }} />
    </div>
  );
}

function Current({ covers, everyone, justSaved, onEnded }: { covers: Row[]; everyone: Row[]; justSaved: { name: string; from: string; to: string } | null; onEnded: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const [problem, setProblem] = useState<string | null>(null);
  const end = async (cover: Row) => {
    setProblem(null);
    const result = await run((d) => d.leave.coverRemove(cover.id));
    if (result === undefined) return;
    if (!result.ok) return setProblem(result.refusal.code === "LEAVE_SAMPLE_PERSON" ? t("home.refused.sample") : why(result.refusal));
    toast(t("mgr.c.ended"));
    wrote();
    onEnded();
  };
  if (covers.length === 0) return <p className="pd-cv-none">{t("mgr.c.none")}</p>;
  return (
    <>
      {covers.map((cover) => {
        const from = fmt.dayNear(text(cover["from_day"]));
        const to = fmt.dayNear(text(cover["to_day"]));
        // A cover saved just now carries the name that was picked; otherwise the server's (S24 c) or the directory's (S19).
        const fresh = justSaved !== null && justSaved.from === from && justSaved.to === to ? justSaved.name : null;
        const name = fresh ?? coverName(cover, everyone);
        return (
          <section key={String(cover.id)} className="pd-h-card pd-cv-current">
            <div className="pd-ap-part-head">
              <span className="pd-h-ic pd-h-ic--accent">
                <Icon name="user-check" size={17} />
              </span>
              <h2 className="pd-h-card-title pd-ap-part-title">{name === null ? t("mgr.c.currentAnon", { from, to }) : t("mgr.c.current", { name, from, to })}</h2>
            </div>
            <p className="pd-dc-line pd-dc-line--small">{t("mgr.c.currentSub")}</p>
            <div className="pd-dc-btns">
              <button type="button" className="pd-dc-btn pd-dc-btn--ghost" disabled={busy} onClick={() => void end(cover)}>
                {t("mgr.c.end")}
              </button>
            </div>
          </section>
        );
      })}
      {problem !== null && (
        <p role="alert" className="pd-to-err">
          {problem}
        </p>
      )}
    </>
  );
}

function CoverForm({ people, today, marks, onSaved }: { people: Row[]; today: string; marks: Parameters<typeof RangePicker>[0]["marks"]; onSaved: (one: { name: string; from: string; to: string }) => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const range = useRange();
  const [who, setWho] = useState<Id | null>(null);
  const [find, setFind] = useState("");
  const [pick, setPick] = useState<DayPick>(NO_PICK);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, run } = useRun();
  const pickId = useId();
  const whoErr = useId();
  const daysErr = useId();
  const findId = useId();
  const shown = people.filter((p) => (text(p["name"]) ?? "").toLocaleLowerCase().includes(find.trim().toLocaleLowerCase()));
  const picked = people.find((p) => same(p.id, who));
  const pickedName = text(picked?.["name"]) ?? "";
  const days = pick.from !== null && pick.to !== null && !pick.picking ? { from: pick.from, to: pick.to } : null;

  const refused = (refusal: LeaveRefusal<string>) => {
    const fields = (refusal.details["fields"] as Record<string, { code?: unknown }> | undefined) ?? {};
    const code = String(fields["cover"]?.code ?? fields["cover_user_id"]?.code ?? fields["cover.employee"]?.code ?? "");
    const key = WHY[code];
    if (key !== undefined) return setProblem(t(key, { name: pickedName }));
    if (refusal.code === "LEAVE_OVERLAP") return setProblem(t("mgr.c.why.overlap", { from: fmt.dayNear(refusal.details["from_day"]), to: fmt.dayNear(refusal.details["to_day"]) }));
    if (refusal.code === "LEAVE_SAMPLE_PERSON") return setProblem(t("home.refused.sample"));
    setProblem(why(refusal));
  };

  const save = async () => {
    setTried(true);
    setProblem(null);
    if (who === null || days === null) return;
    const result = await run((d) => setCover(d, who, days.from, days.to));
    if (result === undefined) return;
    if (!result.ok) return refused(result.refusal);
    const one = { name: pickedName, from: fmt.dayNear(days.from), to: fmt.dayNear(days.to) };
    say(t("mgr.c.saved", one));
    toast(t("mgr.c.saved", one));
    setWho(null);
    setPick(NO_PICK);
    setTried(false);
    wrote();
    onSaved(one);
  };

  return (
    <>
      <section aria-labelledby={pickId} className="pd-h-card">
        <h2 id={pickId} className="pd-h-card-title">
          {t("mgr.c.pick")}
        </h2>
        <p className="pd-dc-line pd-dc-line--small">{t("mgr.c.pickNote")}</p>
        <label htmlFor={findId} className="pd-dc-label">
          {t("mgr.c.search")}
        </label>
        <input id={findId} className="pd-cv-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" />
        <div role="radiogroup" aria-labelledby={pickId} aria-describedby={tried && who === null ? whoErr : undefined} className="pd-cv-people">
          {shown.length === 0 && <p className="pd-dc-line pd-dc-line--small">{t("mgr.c.noMatch")}</p>}
          {shown.slice(0, 40).map((person) => {
            const on = same(person.id, who);
            const name = text(person["name"]) ?? "";
            return (
              <label key={String(person.id)} className={`pd-cv-person${on ? " pd-cv-person--on" : ""}`}>
                <input type="radio" name="pd-cover" checked={on} onChange={() => setWho(person.id)} />
                <PersonTile name={name} tint={text(person["tint"])} size={32} />
                <Latin>{name}</Latin>
              </label>
            );
          })}
        </div>
        {tried && who === null && <FieldError id={whoErr}>{t("mgr.c.pickErr")}</FieldError>}
      </section>
      <section className="pd-h-card">
        <h2 className="pd-h-card-title">{t("mgr.c.days")}</h2>
        <RangePicker value={pick} onChange={setPick} today={today} marks={marks} min={today} max={addDays(today, 366)} hint={t("mgr.c.daysHint")} />
        {days !== null && (
          <p className="pd-dc-line">
            <bdi className="pd-fig">{range(days.from, days.to)}</bdi>
          </p>
        )}
        {tried && days === null && <FieldError id={daysErr}>{t("mgr.c.daysErr")}</FieldError>}
        {problem !== null && (
          <p role="alert" className="pd-to-err">
            {problem}
          </p>
        )}
        <div className="pd-dc-btns pd-dc-btns--end">
          <button type="button" className="pd-dc-btn pd-dc-btn--primary" disabled={busy} onClick={() => void save()}>
            <Icon name="check" size={16} />
            {t("mgr.c.save")}
          </button>
        </div>
      </section>
    </>
  );
}
