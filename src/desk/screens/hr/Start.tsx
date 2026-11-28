/**
 * Get started (comp D36, D37, 1402-1453) and Invite (D39, 1467-1472).
 *
 * Nine steps, each judged from what the server holds (P2b-F9): the setup read
 * (A10: the four gaps, each place's confirmed years, each group of rules), the
 * settings row, the people and their accounts, and the opening run. A step's
 * panel does the step's work where it is small (the company's name, a place,
 * confirming a year, the go-live day, invites) and opens the screen that does
 * it otherwise (Work patterns, Leave rules, Add a person, Import). The go-live
 * day is asked here (step 7) and saved on settings (`settings.go_live`), where
 * Import's step 2 reads it.
 *
 * The countries are Q11's (P2b-F8): England and Wales, Germany with its state,
 * the US, and any other country with a blank policy. The invite warning names
 * the real limit (P2b-F7): sign-ins from one connection, not a plan.
 */
import { useEffect, useState } from "react";

import { useEnv, useMe, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone, type Fmt } from "../../format.ts";
import { useDeskT, useWhy, type DeskKey } from "../../i18n/index.ts";
import { go, say, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, KV, P, Page, Pill, Row, Rows, Stats, type Tone } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { inviteReasonKey } from "./people/model.ts";
import { groupLimits } from "./rules/limits.ts";
import { Limits } from "./rules/Limits.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { keepSlip, useHr } from "./store.ts";
import {
  batchesOf,
  checkPasses,
  COUNTRIES,
  currentOf,
  doneCount,
  doneOf,
  EMPTY_PLACE,
  GAPS,
  gapBlocks,
  fromAllowance,
  goLiveOk,
  goLiveShown,
  missingFor,
  placeProblems,
  slipPeople,
  statesOf,
  STEPS,
  toInvite,
  zoneFor,
  type BatchBy,
  type Country,
  type GapKey,
  type PlaceForm,
  type PlaceProblem,
  type StepKey,
  type StepState,
} from "./start/model.ts";
import { KNOWN_SETS, setsForCountry } from "./places/model.ts";
import { addPlace, confirmYear, inviteByMail, inviteBySlip, nameOfRow, readStart, saveCompany, saveGoLive, type StartRead } from "./start/reads.ts";

const ICON: Record<StepKey, string> = { you: "user-round", places: "map-pin", hol: "calendar-days", week: "calendar-clock", rules: "scale", people: "users", bal: "archive-restore", check: "shield-check", invite: "send" };
const CHIP: Record<StepState, [DeskKey, Tone]> = { done: ["start.c.done", "pos"], next: ["start.c.next", "accent"], waiting: ["start.c.waiting", "neutral"], open: ["start.c.open", "neutral"] };
const GAP_TO: Record<GapKey, "people" | "patterns"> = { noManager: "people", noPattern: "patterns", noLocation: "people", noSignIn: "people" };

async function readAll(d: Parameters<typeof readStart>[0]): Promise<StartRead> {
  const out = await readStart(d);
  if (!out.ok) throw new Error(out.refusal.message);
  return out.value;
}

export function StartSub() {
  const t = useDeskT();
  const n = useHr((s) => s.startDone);
  return <>{n === null ? null : n === 0 ? t("start.sub.none") : t("start.sub.done", { d: n, n: STEPS.length })}</>;
}

export function GetStarted() {
  const read = useRead((d) => readAll(d), []);
  if (read.state === "loading") return <Page desktopOnly main={<Skeleton height={520} />} side={<Skeleton height={300} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return <StartBody r={read.value} onChanged={read.reload} />;
}

function StartBody({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const [picked, setPicked] = useState<StepKey | null>(null);
  const done = doneOf(r.facts);
  const states = statesOf(done);
  const n = doneCount(done);
  useEffect(() => useHr.setState({ startDone: n }), [n]);
  const cur = currentOf(picked, states);
  const name = (k: StepKey) => t(`start.s.${k}` as DeskKey);
  const open = (k: StepKey) => {
    if (states[k] === "waiting") return say(t("start.finishFirst", { x: fmt.list(missingFor(k, done).map(name)) }));
    setPicked(k);
    document.getElementById("pd-st-panel")?.focus();
  };
  return (
    <Page
      desktopOnly
      main={
        <Card title={t("start.steps")} sub={t("start.stepsSub")}>
          {/* D38: a small team does the first five steps in one go. Offered until those five are done. */}
          {!(done.you && done.places && done.hol && done.week && done.rules) && (
            <Banner tone="info" icon="users" title={t("team.link")} act={t("team.title")} onAct={() => go("smallteam")}>
              {t("team.linkBody")}
            </Banner>
          )}
          <Rows>
            {STEPS.map((k, i) => {
              const st = states[k];
              const [chip, tone] = CHIP[st];
              const skipped = k === "bal" && st === "done" && fromAllowance(r.facts);
              return (
                <Row
                  key={k}
                  icon={st === "done" ? "check" : ICON[k]}
                  iconTone={st === "done" ? "pos" : st === "next" ? "accent" : "neutral"}
                  title={`${String(i + 1)}. ${name(k)}`}
                  meta={st === "done" ? t(`start.m.${k}` as DeskKey) : `${t(`start.m.${k}` as DeskKey)} · ${t(`start.b.${k}` as DeskKey)}`}
                  chips={<Pill tone={tone}>{skipped ? t("start.c.skipped") : t(chip)}</Pill>}
                  btn={st === "done" ? t("start.review") : t("start.start")}
                  onBtn={() => open(k)}
                />
              );
            })}
          </Rows>
        </Card>
      }
      side={
        <div id="pd-st-panel" tabIndex={-1}>
          {cur === null ? (
            <Card>
              <Empty icon="party-popper" title={t("start.allSet")}>
                {t("start.allSetBody")}
              </Empty>
            </Card>
          ) : (
            <Card key={cur} title={`${String(STEPS.indexOf(cur) + 1)}. ${name(cur)}`} sub={done[cur] ? t("start.c.done") : t(`start.b.${cur}` as DeskKey)} icon={ICON[cur]}>
              <Panel step={cur} r={r} onChanged={onChanged} onSkipped={() => setPicked(null)} />
            </Card>
          )}
        </div>
      }
    />
  );
}

function Panel({ step, r, onChanged, onSkipped }: { step: StepKey; r: StartRead; onChanged: () => void; onSkipped: () => void }) {
  switch (step) {
    case "you":
      return <YouPanel r={r} onChanged={onChanged} />;
    case "places":
      return <PlacesPanel r={r} onChanged={onChanged} />;
    case "hol":
      return <HolidaysPanel r={r} onChanged={onChanged} />;
    case "week":
      return <WeekPanel r={r} />;
    case "rules":
      return <RulesPanel r={r} />;
    case "people":
      return <PeoplePanel r={r} />;
    case "bal":
      return <BalancesPanel r={r} onChanged={onChanged} onSkipped={onSkipped} />;
    case "check":
      return <CheckPanel r={r} onChanged={onChanged} />;
    case "invite":
      return <InvitePanel r={r} />;
  }
}

function YouPanel({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const me = useMe();
  const { busy, run } = useRun();
  const [company, setCompany] = useState(r.facts.company ?? "");
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (company.trim() === "" || r.settings === null) return document.getElementById("pd-st-co")?.focus();
    void run(async (d) => {
      const out = await saveCompany(d, r.settings!, company);
      if (out !== null && !out.ok) return toast(why(out.refusal), "danger");
      toast(t("start.stepDone", { s: t("start.s.you") }));
      onChanged();
    });
  };
  return (
    <>
      <KV items={[[t("start.you.name"), <Latin key="n">{String(me.employee["name"] ?? "")}</Latin>]]} />
      <Field id="pd-st-co" label={t("start.you.company")} req value={company} onChange={setCompany} error={tried && company.trim() === "" ? t("start.fill") : undefined} />
      <Btns layout="end">
        <Btn kind="pri" busy={busy} onClick={save}>
          {t("start.continue")}
        </Btn>
      </Btns>
    </>
  );
}

export const ZONES: readonly string[] = (() => {
  try {
    return (Intl as unknown as { supportedValuesOf(kind: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["Europe/London", "Europe/Berlin", "America/New_York", "UTC"];
  }
})();

const PLACE_ERR: Record<PlaceProblem, DeskKey> = { name: "start.pl.err.name", taken: "start.pl.err.taken", country: "start.pl.err.country", code: "start.pl.err.code", region: "start.pl.err.region", zone: "start.pl.err.zone" };

function PlacesPanel({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const { busy, run } = useRun();
  const [form, setForm] = useState<PlaceForm>(EMPTY_PLACE);
  const [tried, setTried] = useState(false);
  const places = r.facts.setup.places;
  const problems = placeProblems(form, places.map((p) => p.name), ZONES);
  const err = (k: PlaceProblem) => (tried && problems.includes(k) ? t(PLACE_ERR[k]) : undefined);
  const set = <K extends keyof PlaceForm>(key: K, value: PlaceForm[K]) => setForm((was) => ({ ...was, [key]: value, ...(key === "country" ? { zone: zoneFor(value as Country), region: "" } : {}) }));
  const add = () => {
    setTried(true);
    if (problems.length > 0) return document.getElementById(problems[0] === "taken" ? "pd-st-pl-n" : `pd-st-pl-${problems[0]!.slice(0, 1)}`)?.focus();
    void run(async (d) => {
      const out = await addPlace(d, form);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("start.pl.added", { name: form.name.trim() }));
      setForm(EMPTY_PLACE);
      setTried(false);
      onChanged();
    });
  };
  const groups: [string, string][] = [["", t("start.pl.noRules")], ...r.groups.map((g) => [String(g.id), String(g["name"] ?? "")] as [string, string])];
  return (
    <>
      {places.length === 0 ? (
        <P>{t("start.pl.none")}</P>
      ) : (
        <Rows label={t("start.pl.list")}>
          {places.map((p) => (
            <Row key={p.id} compact icon="map-pin" iconTone="neutral" title={<Latin>{p.name}</Latin>} meta={<bdi dir="ltr">{p.zone}</bdi>} chips={p.policyGroup === null ? <Pill tone="warn">{t("start.pl.noRules")}</Pill> : null} />
          ))}
        </Rows>
      )}
      <Field id="pd-st-pl-n" label={t("start.pl.name")} req hint={t("start.pl.nameHint")} value={form.name} onChange={(v) => set("name", v)} error={err("name") ?? err("taken")} />
      <Field id="pd-st-pl-c" kind="select" label={t("start.pl.country")} req value={form.country} onChange={(v) => set("country", v as Country | "")} options={[["", t("add.choose")], ...COUNTRIES.map((c) => [c, t(`start.pl.c.${c}` as DeskKey)] as [string, string])]} error={err("country")} />
      {form.country === "other" && <Field id="pd-st-pl-o" label={t("start.pl.code")} req dir="ltr" hint={t("start.pl.codeHint")} value={form.code} onChange={(v) => set("code", v)} error={err("code")} />}
      {/* Another country's calendar, when Holiday Calendars has more than one for it: the set's own key, never a code of ours (S43 d). */}
      {form.country === "other" && setsForCountry(form.code.trim(), KNOWN_SETS).length > 1 && (
        <Field
          id="pd-st-pl-r"
          kind="select"
          label={t("start.pl.calendar")}
          value={form.region}
          onChange={(v) => set("region", v)}
          options={setsForCountry(form.code.trim(), KNOWN_SETS).map((c) => [c.region ?? "", c.region === null ? t("start.pl.cal.national") : t(`start.pl.cal.${c.region}` as DeskKey)] as [string, string])}
          error={err("region")}
        />
      )}
      <Field id="pd-st-pl-z" kind="select" label={t("start.pl.zone")} req dir="ltr" value={form.zone} onChange={(v) => set("zone", v)} options={[["", t("add.choose")], ...ZONES.map((z) => [z, z] as [string, string])]} error={err("zone")} />
      <Field id="pd-st-pl-rules" kind="select" label={t("start.pl.rules")} value={form.groupId} onChange={(v) => set("groupId", v)} options={groups} />
      <Btns layout="end">
        <Btn kind="pri" icon="plus" busy={busy} onClick={add}>
          {t("start.pl.add")}
        </Btn>
      </Btns>
    </>
  );
}

function HolidaysPanel({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const { busy, run } = useRun();
  const confirm = (id: string, place: string, year: number) =>
    void run(async (d) => {
      const out = await confirmYear(d, id, year);
      if (!out.ok) return toast(why(out.refusal), "danger");
      toast(t("start.hol.done", { place, year }));
      onChanged();
    });
  return (
    <>
      <P>{t("start.hol.body")}</P>
      <Rows>
        {r.facts.setup.places.flatMap((p) =>
          p.years.map((y) => {
            const n = r.facts.holidays[`${p.id}:${String(y.year)}`] ?? 0;
            return (
              <Row
                key={`${p.id}:${String(y.year)}`}
                compact
                icon={y.confirmed ? "check" : "calendar-days"}
                iconTone={y.confirmed ? "pos" : "neutral"}
                title={
                  <>
                    <Latin>{p.name}</Latin> {y.year}
                  </>
                }
                meta={n === 0 ? t("start.hol.none") : t("start.hol.count", {}, n)}
                chips={<Pill tone={y.confirmed ? "pos" : "warn"}>{y.confirmed ? t("start.hol.confirmed") : t("start.hol.notConfirmed")}</Pill>}
                {...(y.confirmed || busy ? {} : { btn: t("start.hol.confirm", { year: y.year }), onBtn: () => confirm(p.id, p.name, y.year) })}
              />
            );
          }),
        )}
      </Rows>
      {/* Places and days fills each place's year from Holiday Calendars, and lists the days before a year is confirmed (D44, D45). */}
      <Btns layout="end">
        <Btn icon="calendar-days" onClick={() => go("places")}>
          {t("places.title")}
        </Btn>
      </Btns>
    </>
  );
}

const namesOf = (people: readonly { name: string }[], count: number, t: ReturnType<typeof useDeskT>, fmt: Fmt) => {
  const shown = fmt.list(people.map((p) => p.name));
  return count > people.length ? `${shown} ${t("start.ck.more", {}, count - people.length)}` : shown;
};

function WeekPanel({ r }: { r: StartRead }) {
  const t = useDeskT();
  const fmt = useFmt();
  const s = r.facts.setup;
  return (
    <>
      <P>{t("start.wk.body", {}, s.patterns)}</P>
      {s.gaps.noPattern.count > 0 && <Banner tone="warn" icon="circle-alert" title={`${t("start.ck.noPattern")}: ${String(s.gaps.noPattern.count)}`}>{namesOf(s.gaps.noPattern.people, s.gaps.noPattern.count, t, fmt)}</Banner>}
      <Btns layout="end">
        <Btn kind="pri" icon="calendar-clock" onClick={() => go("patterns")}>
          {t("start.wk.open")}
        </Btn>
      </Btns>
    </>
  );
}

const PRESET: Record<string, DeskKey> = { "england-wales": "start.ru.p.ew", germany: "start.ru.p.de", us: "start.ru.p.us" };

function RulesPanel({ r }: { r: StartRead }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const fmt = useFmt();
  const s = r.facts.setup;
  const without = s.places.filter((p) => p.policyGroup === null);
  return (
    <>
      <Banner tone="warn" icon="scale">
        {t("start.ru.warn")}
      </Banner>
      <Rows>
        {s.policyGroups.map((g) => {
          const row = r.groups.find((one) => String(one.id) === g.id);
          return (
            <Row
              key={g.id}
              compact
              icon={g.policies > 0 && !g.defaultUnconfirmed ? "check" : "scale"}
              iconTone={g.policies > 0 && !g.defaultUnconfirmed ? "pos" : "warn"}
              title={<Latin>{String(row?.["name"] ?? g.id)}</Latin>}
              meta={`${t(PRESET[g.preset ?? ""] ?? "start.ru.p.own")} · ${t("start.ru.count", {}, g.policies)}`}
              chips={g.defaultUnconfirmed ? <Pill tone="warn">{t("start.ru.usFigure")}</Pill> : null}
            />
          );
        })}
      </Rows>
      {s.policyGroups.map((g) => (
        <Limits key={g.id} name={String(r.groups.find((one) => String(one.id) === g.id)?.["name"] ?? g.id)} limits={groupLimits(g, locale)} />
      ))}
      {without.length > 0 && <P>{t("start.ru.noGroup", { names: fmt.list(without.map((p) => p.name)) })}</P>}
      <Btns layout="end">
        <Btn kind="pri" icon="scale" onClick={() => go("rules")}>
          {t("start.ru.open")}
        </Btn>
      </Btns>
    </>
  );
}

function PeoplePanel({ r }: { r: StartRead }) {
  const t = useDeskT();
  const real = r.facts.setup.people - r.facts.setup.sample;
  return (
    <>
      <P>{real === 0 ? t("start.pe.none") : t("start.pe.count", {}, real)}</P>
      <Btns>
        <Btn icon="user-plus" onClick={() => go("addperson")}>
          {t("start.pe.hand")}
        </Btn>
        <Btn icon="file-up" onClick={() => (useHr.setState({ importStep: 1 }), go("import"))}>
          {t("start.pe.import")}
        </Btn>
      </Btns>
    </>
  );
}

function BalancesPanel({ r, onChanged, onSkipped }: { r: StartRead; onChanged: () => void; onSkipped: () => void }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { door } = useEnv();
  const { busy, run } = useRun();
  const today = dayIn(door.now(), useZone());
  const [day, setDay] = useState(() => goLiveShown(r.facts, today));
  const [tried, setTried] = useState(false);
  const bad = !goLiveOk(day, today);
  const brought = r.facts.opening;
  // The day is saved first, whichever way HR goes on: Import's step 2 reads it from settings.
  const keep = (then: () => void) => {
    setTried(true);
    if (bad || r.settings === null) return document.getElementById("pd-st-live")?.focus();
    void run(async (d) => {
      const out = await saveGoLive(d, r.settings!, day);
      if (out !== null && !out.ok) return toast(why(out.refusal), "danger");
      useHr.setState({ goLive: day });
      then();
    });
  };
  const bring = () => keep(() => (useHr.setState({ importStep: 2 }), go("import")));
  const allowance = () =>
    keep(() => {
      say(t("start.bal.allowanceSaid"));
      onSkipped();
      onChanged();
    });
  return (
    <>
      {brought !== null && brought.applied > 0 && (
        <Banner tone="pos" icon="circle-check" role="status">
          {t("start.bal.brought", { day: brought.goLive === null ? "—" : fmt.day(brought.goLive) }, brought.applied)}
        </Banner>
      )}
      {fromAllowance(r.facts) && (
        <Banner tone="pos" icon="circle-check" role="status">
          {t("start.bal.fromDay", { day: fmt.day(r.facts.goLive!) })}
        </Banner>
      )}
      <P>{t("start.bal.body")}</P>
      <Field id="pd-st-live" type="date" label={t("start.bal.goLive")} req dir="ltr" hint={t("start.bal.goLiveHint")} value={day} onChange={setDay} error={tried && bad ? t("start.bal.goLiveErr") : undefined} />
      <Btns>
        <Btn icon="archive-restore" busy={busy} onClick={bring}>
          {t("start.bal.bring")}
        </Btn>
        {(brought?.applied ?? 0) === 0 && (
          <Btn kind="pri" busy={busy} onClick={allowance}>
            {t("start.bal.allowance")}
          </Btn>
        )}
      </Btns>
    </>
  );
}

function CheckPanel({ r, onChanged }: { r: StartRead; onChanged: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const gaps = r.facts.setup.gaps;
  return (
    <>
      <P>{t("start.ck.body")}</P>
      <Rows>
        {GAPS.map((k) => {
          const gap = gaps[k];
          const label = t(`start.ck.${k}` as DeskKey);
          if (gap.count === 0) return <Row key={k} compact icon="check" iconTone="pos" title={`${label}: 0`} meta={t(`start.ck.ok.${k}` as DeskKey)} />;
          return (
            <Row
              key={k}
              compact
              icon="circle-alert"
              iconTone={gapBlocks(k, gap) ? "warn" : "neutral"}
              title={`${label}: ${String(gap.count)}`}
              meta={namesOf(gap.people, gap.count, t, fmt)}
              chips={gapBlocks(k, gap) ? null : <Pill>{t("start.ck.topChip")}</Pill>}
              btn={t("start.ck.open")}
              onBtn={() => go(GAP_TO[k])}
            />
          );
        })}
      </Rows>
      <P kind="small">{t("start.ck.top")}</P>
      {checkPasses(gaps) && (
        <Banner tone="pos" icon="shield-check" role="status">
          {t("start.ck.passed")}
        </Banner>
      )}
      <Btns layout="end">
        <Btn kind="pri" icon="shield-check" onClick={onChanged}>
          {t("start.ck.again")}
        </Btn>
      </Btns>
    </>
  );
}

function InvitePanel({ r }: { r: StartRead }) {
  const t = useDeskT();
  const waiting = toInvite(r.facts.real);
  return (
    <>
      <P>{waiting.length === 0 ? t("start.iv.allDoneBody") : t("start.iv.waiting", {}, waiting.length)}</P>
      <Btns layout="end">
        <Btn kind="pri" icon="send" onClick={() => go("invite")}>
          {t("start.iv.open")}
        </Btn>
      </Btns>
    </>
  );
}

// ── D39: Invite ─────────────────────────────────────────────────────────────

export function Invite() {
  const t = useDeskT();
  const fmt = useFmt();
  const read = useRead((d) => readAll(d), []);
  const [by, setBy] = useState<BatchBy>("dept");
  const [refused, setRefused] = useState<string[]>([]);
  const { busy, run } = useRun();
  if (read.state === "loading") return <Page desktopOnly main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const people = toInvite(read.value.facts.real);
  const slips = slipPeople(people);
  const batches = batchesOf(people, by);
  const mail = people.length - slips.length;
  const why = (rows: { row: string; reason?: string }[]) => rows.map((x) => t("start.iv.refused", { name: nameOfRow(read.value.people, x.row), why: t(inviteReasonKey(x.reason)) }));
  const send = (name: string, who: typeof people) =>
    void run(async (d) => {
      const out = await inviteByMail(d, who);
      setRefused(why(out.refused));
      toast(out.refused.length === 0 ? t("start.iv.sent", { name }) : t("start.iv.sentSome", { n: out.invited, of: who.length }), out.refused.length === 0 ? "pos" : "danger");
      read.reload();
    });
  const print = () =>
    void run(async (d) => {
      const out = await inviteBySlip(d, slips);
      setRefused(why(out.refused));
      out.slips.forEach(keepSlip);
      if (out.slips.length > 0) go("slips");
      else read.reload();
    });
  const batchName = (key: string, name: string | null) => (name !== null ? name : key === "all" ? t("start.iv.everyone") : by === "dept" ? t("start.iv.noTeam") : t("start.iv.noPlace"));
  return (
    <Page
      desktopOnly
      main={
        <>
          <Card>
            <Banner tone="warn" icon="triangle-alert" title={t("start.iv.warnTitle")}>
              {t("start.iv.warn")}
            </Banner>
          </Card>
          {refused.length > 0 && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused.join(" ")}
            </Banner>
          )}
          {people.length === 0 ? (
            <Card>
              <Empty icon="party-popper" title={t("start.iv.allDone")}>
                {t("start.iv.allDoneBody")}
              </Empty>
            </Card>
          ) : (
            <>
              <Card title={t("start.iv.how")}>
                <Stats
                  min={160}
                  items={[
                    { label: t("start.iv.mail"), value: String(mail) },
                    { label: t("start.iv.slips"), value: String(slips.length), ...(slips.length === 0 ? {} : { sub: fmt.list(slips.map((p) => p.name)) }) },
                  ]}
                />
                <Field
                  id="pd-iv-b"
                  kind="select"
                  label={t("start.iv.batchBy")}
                  value={by}
                  onChange={(v) => setBy(v as BatchBy)}
                  options={[
                    ["dept", t("start.iv.by.dept")],
                    ["loc", t("start.iv.by.loc")],
                    ["all", t("start.iv.by.all")],
                  ]}
                />
              </Card>
              <Card title={t("start.iv.batches")}>
                {batches.length === 0 ? (
                  <P>{t("start.iv.noMail")}</P>
                ) : (
                  <Rows>
                    {batches.map((b) => (
                      <Row key={b.key} icon="mail" title={<Latin>{batchName(b.key, b.name)}</Latin>} value={String(b.mail.length)} {...(busy ? {} : { btn: t("start.iv.send"), onBtn: () => send(batchName(b.key, b.name), b.mail) })} />
                    ))}
                  </Rows>
                )}
                {slips.length > 0 && (
                  <Btns>
                    <Btn icon="printer" busy={busy} onClick={print}>
                      {t("start.iv.print")}
                    </Btn>
                  </Btns>
                )}
              </Card>
            </>
          )}
        </>
      }
    />
  );
}
