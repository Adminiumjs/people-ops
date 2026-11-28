/**
 * D38, "Set up in one go" (comp 1455-1466): for a company of a few people,
 * Get started's first five steps in one tap. The country, the place, the
 * company's name, the days a year (S44: in every country, filled with the
 * country's default, never below the law's least), and "Everyone reports to me".
 * The side card lists the steps left after it, as Get started judges them.
 */
import { useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Check, Field, P, Page, Pill, Row, Rows } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { ZONES } from "./Start.tsx";
import { doneOf, statesOf, STEPS, type StepKey } from "./start/model.ts";
import { readStart, type StartRead } from "./start/reads.ts";
import { DEFAULT_DAYS, floorDays } from "./rules/model.ts";
import { EMPTY_TEAM, PRESET_OF, TEAM_COUNTRIES, teamProblems, type TeamCountry, type TeamForm, type TeamProblem } from "./start/team.ts";
import { setUpTeam, type TeamDone } from "./start/teamReads.ts";
import { groupLimits, presetLimits } from "./rules/limits.ts";
import { Limits } from "./rules/Limits.tsx";
import { useI18n } from "../../../i18n/index.tsx";

const ERR: Record<Exclude<TeamProblem, "days">, DeskKey> = { company: "start.fill", country: "team.err.country", place: "start.fill", zone: "start.pl.err.zone" };
const FIELD: Record<TeamProblem, string> = { company: "pd-tm-co", country: "pd-tm-k", place: "pd-tm-pl", zone: "pd-tm-z", days: "pd-tm-a" };
/** What is left after the tap (comp 1465: the steps from People on, Balances left out: a small team starts from the allowance). */
const AFTER: readonly StepKey[] = ["people", "check", "invite"];
const COUNTRY_KEY: Record<TeamCountry, DeskKey> = { GB: "start.pl.c.GB", DE: "start.pl.c.DE", US: "start.pl.c.US", FR: "start.pl.c.FR", DK: "start.pl.c.DK", CZ: "start.pl.c.CZ" };
const GROUP_KEY: Record<TeamCountry, DeskKey> = { GB: "start.ru.p.ew", DE: "start.ru.p.de", US: "start.ru.p.us", FR: "start.ru.p.fr", DK: "start.ru.p.dk", CZ: "start.ru.p.cz" };

/** A country's limits (S50 b): a group of it the setup read already answers, else the catalogue's words. */
function countryLimits(r: StartRead, preset: string, locale: Parameters<typeof presetLimits>[1]): readonly string[] {
  const group = r.facts.setup.policyGroups.find((g) => g.preset === preset && g.limits !== undefined);
  return group === undefined ? presetLimits(preset, locale) : groupLimits(group, locale);
}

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
  const { locale } = useI18n();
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
  const daysErr = () => (form.country === "" || form.country === "US" ? t("rules.us.err") : t("rules.days.floorErr", { days: fmt.days(floorDays(PRESET_OF[form.country])) }));
  const err = (k: TeamProblem) => (tried && problems.includes(k) ? (k === "days" ? daysErr() : t(ERR[k])) : undefined);
  // A country fills in its own default days (the US's too, for HR to confirm or change).
  const countryMoves = (value: unknown) => (value === "" ? { zone: "", days: "" } : { zone: value === "US" ? "America/New_York" : "", days: String(DEFAULT_DAYS[PRESET_OF[value as TeamCountry]]) });
  const set = <K extends keyof TeamForm>(key: K, value: TeamForm[K]) => (setDone(null), setRefused(null), setForm((was) => ({ ...was, [key]: value, ...(key === "country" ? countryMoves(value) : {}) })));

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
          {form.country !== "" && <Limits key={form.country} limits={countryLimits(r, PRESET_OF[form.country], locale)} open />}
          <Field id="pd-tm-pl" label={t("start.pl.name")} req hint={t("start.pl.nameHint")} value={form.place} onChange={(v) => set("place", v)} error={err("place")} />
          {form.country === "US" && (
            <Field id="pd-tm-z" kind="select" label={t("start.pl.zone")} req dir="ltr" value={form.zone} onChange={(v) => set("zone", v)} options={[["", t("add.choose")], ...ZONES.map((z) => [z, z] as [string, string])]} error={err("zone")} />
          )}
          {form.country !== "" && (
            <Field id="pd-tm-a" label={t("team.days")} req dir="ltr" inputMode="numeric" hint={t(form.country === "GB" ? "team.daysHintEW" : "team.daysHint")} value={form.days} onChange={(v) => set("days", v)} error={err("days")} />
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
