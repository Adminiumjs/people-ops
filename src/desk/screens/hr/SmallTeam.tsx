/**
 * D38, "Set up in one go" (comp 1455-1466): for a company of a few people,
 * Get started's first five steps in one tap. The country, the place, the
 * company's name, and "Everyone reports to me"; the allowance is asked only
 * where the rules leave it open (the US, S15g), and shown where they fix it.
 * The side card lists the steps left after it, as Get started judges them.
 */
import { useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Check, Field, KV, P, Page, Pill, Row, Rows } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { ZONES } from "./Start.tsx";
import { doneOf, GERMAN_STATES, statesOf, STEPS, type StepKey } from "./start/model.ts";
import { readStart, type StartRead } from "./start/reads.ts";
import { EMPTY_TEAM, FIXED_DAYS, TEAM_COUNTRIES, teamProblems, type TeamCountry, type TeamForm, type TeamProblem } from "./start/team.ts";
import { setUpTeam, type TeamDone } from "./start/teamReads.ts";

const ERR: Record<TeamProblem, DeskKey> = { company: "start.fill", country: "team.err.country", region: "start.pl.err.region", place: "start.fill", zone: "start.pl.err.zone", days: "rules.us.err" };
const FIELD: Record<TeamProblem, string> = { company: "pd-tm-co", country: "pd-tm-k", region: "pd-tm-r", place: "pd-tm-pl", zone: "pd-tm-z", days: "pd-tm-a" };
/** What is left after the tap (comp 1465: the steps from People on, Balances left out: a small team starts from the allowance). */
const AFTER: readonly StepKey[] = ["people", "check", "invite"];
const COUNTRY_KEY: Record<TeamCountry, DeskKey> = { GB: "start.pl.c.GB", DE: "start.pl.c.DE", US: "start.pl.c.US" };
const GROUP_KEY: Record<TeamCountry, DeskKey> = { GB: "start.ru.p.ew", DE: "start.ru.p.de", US: "start.ru.p.us" };

async function readAll(d: Parameters<typeof readStart>[0]): Promise<StartRead> {
  const out = await readStart(d);
  if (!out.ok) throw new Error(out.refusal.message);
  return out.value;
}

export function SmallTeam() {
  const read = useRead((d) => readAll(d), []);
  if (read.state === "loading") return <Page desktopOnly main={<Skeleton height={480} />} side={<Skeleton height={240} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return <TeamBody r={read.value} onChanged={read.reload} />;
}

function TeamBody({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const me = useMe();
  const { door } = useEnv();
  const { busy, run } = useRun();
  const today = dayIn(door.now(), useZone());
  const [form, setForm] = useState<TeamForm>(() => ({ ...EMPTY_TEAM, company: r.facts.company ?? "" }));
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<TeamDone | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const problems = teamProblems(form, ZONES);
  const err = (k: TeamProblem) => (tried && problems.includes(k) ? t(ERR[k]) : undefined);
  const set = <K extends keyof TeamForm>(key: K, value: TeamForm[K]) => (setDone(null), setRefused(null), setForm((was) => ({ ...was, [key]: value, ...(key === "country" ? { region: "", zone: value === "US" ? "America/New_York" : "" } : {}) })));

  const setUp = () => {
    setTried(true);
    if (problems.length > 0) return document.getElementById(FIELD[problems[0]!])?.focus();
    const country = form.country as TeamCountry;
    void run(async (d) => {
      const out = await setUpTeam(d, form, { group: t(GROUP_KEY[country]), pattern: t("team.pattern"), position: t("team.position") }, today, String(me.employee.id));
      if (!out.ok) return setRefused(t("team.refused", { step: t(`team.step.${out.step}` as DeskKey) }) + (out.message === "" ? "" : ` ${out.message}`));
      setDone(out.value);
      say(t("team.done"));
      toast(t("team.done"));
      onChanged();
    });
  };

  const states = statesOf(doneOf(r.facts));
  const fixed = form.country === "GB" || form.country === "DE" ? FIXED_DAYS[form.country] : null;
  return (
    <Page
      desktopOnly
      main={
        <Card title={t("team.title")} sub={t("team.sub")}>
          <Field id="pd-tm-co" label={t("start.you.company")} req value={form.company} onChange={(v) => set("company", v)} error={err("company")} />
          <Field
            id="pd-tm-k"
            kind="select"
            label={t("start.pl.country")}
            req
            value={form.country}
            onChange={(v) => set("country", v as TeamCountry | "")}
            options={[["", t("add.choose")], ...TEAM_COUNTRIES.map((c) => [c, t(COUNTRY_KEY[c])] as [string, string])]}
            hint={t("team.countryHint")}
            error={err("country")}
          />
          {form.country === "DE" && (
            <Field id="pd-tm-r" kind="select" label={t("start.pl.state")} req value={form.region} onChange={(v) => set("region", v)} options={[["", t("add.choose")], ...GERMAN_STATES.map((s) => [s, t(`start.de.${s}` as DeskKey)] as [string, string])]} error={err("region")} />
          )}
          <Field id="pd-tm-pl" label={t("start.pl.name")} req hint={t("start.pl.nameHint")} value={form.place} onChange={(v) => set("place", v)} error={err("place")} />
          {form.country === "US" && (
            <>
              <Field id="pd-tm-z" kind="select" label={t("start.pl.zone")} req dir="ltr" value={form.zone} onChange={(v) => set("zone", v)} options={[["", t("add.choose")], ...ZONES.map((z) => [z, z] as [string, string])]} error={err("zone")} />
              <Field id="pd-tm-a" label={t("team.days")} req dir="ltr" inputMode="numeric" hint={t("team.daysHint")} value={form.days} onChange={(v) => set("days", v)} error={err("days")} />
            </>
          )}
          {fixed !== null && (
            <>
              <KV items={[[t("team.days"), fixed.statutory === null ? t("team.fixed", { days: fmt.days(fixed.total) }) : t("team.fixedDe", { days: fmt.days(fixed.total), statutory: fmt.days(fixed.statutory) }), true]]} />
              <P kind="small">{t("team.fixedHint")}</P>
            </>
          )}
          <Check id="pd-tm-me" label={t("team.me")} sub={t("team.meSub")} on={form.reportsToMe} onChange={() => set("reportsToMe", !form.reportsToMe)} />
          {refused !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused}
            </Banner>
          )}
          {done !== null && (
            <Banner tone="pos" icon="circle-check" title={t("team.doneTitle")} act={t("team.addPeople")} onAct={() => go("addperson")} role="status">
              {[t("team.next"), done.holidays === null ? t("team.noCalendar", { place: form.place.trim() }) : t("team.filled", { place: form.place.trim() }, done.holidays), done.reporting > 0 ? t("team.reporting", {}, done.reporting) : null].filter((s) => s !== null).join(" ")}
            </Banner>
          )}
          <Btns layout="end">
            <Btn kind="pri" busy={busy} onClick={setUp}>
              {t("team.setUp")}
            </Btn>
          </Btns>
        </Card>
      }
      side={
        <Card title={t("team.left")}>
          <Rows>
            {AFTER.map((k) => {
              const st = states[k];
              return (
                <Row
                  key={k}
                  icon={st === "done" ? "check" : k === "people" ? "users" : k === "check" ? "shield-check" : "send"}
                  iconTone={st === "done" ? "pos" : st === "next" ? "accent" : "neutral"}
                  title={`${String(STEPS.indexOf(k) + 1)}. ${t(`start.s.${k}` as DeskKey)}`}
                  meta={t(`start.m.${k}` as DeskKey)}
                  chips={<Pill tone={st === "done" ? "pos" : st === "next" ? "accent" : "neutral"}>{t(st === "done" ? "start.c.done" : st === "next" ? "start.c.next" : st === "waiting" ? "start.c.waiting" : "start.c.open")}</Pill>}
                  btn={st === "done" ? undefined : t("start.start")}
                  onBtn={st === "done" ? undefined : () => go(k === "people" ? "addperson" : k === "invite" ? "invite" : "start")}
                />
              );
            })}
          </Rows>
          <P kind="small">{t("team.noHr")}</P>
        </Card>
      }
    />
  );
}
