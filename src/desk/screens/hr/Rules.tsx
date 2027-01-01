/**
 * Leave rules (comp D40-D42, 1474-1496): the types of leave, then each rule
 * group with its country's allowance, carry-over, part-time and notice rules,
 * the places that use it, and a change as a new dated version (P2b-F11).
 *
 * S15g: a US group that has no figure of its own says its 15 days are a
 * starting figure for HR to confirm, not a law, until HR confirms or changes
 * them. A setup screen: on a phone it says "Open this on a computer".
 */
import { useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Field, H, KV, P, Page, Pill, Rows, Row, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { carryWords, changeFrom, changeMissing, daysFigure, DEFAULT_DAYS, floorDays, PRESET_KEY, PRESETS, TYPE_KIND_KEY, unconfirmed, VISIBILITY_KEY, type PolicyChange, type PolicyField, type PresetKey, type RuleGroup } from "./rules/model.ts";
import { addGroup, changePolicy, confirmDays, readRules } from "./rules/reads.ts";
import { groupLimits, presetLimits } from "./rules/limits.ts";
import { Limits } from "./rules/Limits.tsx";
import { addMissingTypes, missingTypes } from "./rules/types.ts";
import { useHr } from "./store.ts";
import { typeWord } from "../../typeWord.ts";

const FIELD_ERR: Record<PolicyField, DeskKey> = {
  validFrom: "rules.change.fromErr",
  thresholdDays: "rules.change.daysErr",
  minNoticeDays: "rules.change.daysErr",
  graceDays: "rules.change.daysErr",
  waitDays: "rules.change.daysErr",
};

export function Rules() {
  const t = useDeskT();
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const year = Number(today.slice(0, 4));
  const read = useRead((d) => readRules(d, year), [year]);
  if (read.state === "loading") return <Page wide desktopOnly main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const { types, groups, limits } = read.value;
  if (useHr.getState().groups !== groups.length) queueMicrotask(() => useHr.setState({ groups: groups.length }));
  return (
    <Page
      wide
      desktopOnly
      main={
        <>
          <Card>
            <Banner tone="warn" icon="scale">
              {t("rules.adviser")}
            </Banner>
          </Card>
          <Card title={t("rules.types")}>
            {missingTypes(types).length > 0 && <MissingTypes onAdded={read.reload} names={missingTypes(types).map((type) => typeWord(t, type.code, type.name) ?? type.name)} />}
            <Table
              minWidth={720}
              cols={[t("rules.col.type"), t("rules.col.kind"), t("rules.col.show"), t("rules.col.approval")]}
              rows={types.map((type) => ({
                key: String(type.id),
                cells: [
                  { text: <Latin>{typeWord(t, type["code"], type["name"]) ?? ""}</Latin>, bold: true },
                  { text: t(TYPE_KIND_KEY[String(type["kind"])] ?? "rules.kind.tracked") },
                  { text: t(VISIBILITY_KEY[String(type["visibility"])] ?? "rules.visibility.asBooked") },
                  { text: type["needs_approval"] === true || type["needs_approval"] === 1 ? t("rules.approval.yes") : t("rules.approval.no"), tone: "neutral" },
                ],
              }))}
            />
          </Card>
          {groups.map((g) => (
            <GroupCard key={g.id} group={g} limits={limits[g.id]} today={today} onChanged={read.reload} />
          ))}
          <AddGroup today={today} onChanged={read.reload} />
        </>
      }
    />
  );
}

/** A company from before the types came with the install, running without the sample: nobody can ask for time off until HR adds them. */
function MissingTypes({ names, onAdded }: { names: string[]; onAdded: () => void }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const { busy, run } = useRun();
  const [refused, setRefused] = useState(false);
  const add = () =>
    void run(async (d) => {
      const out = await addMissingTypes(d);
      if (out !== null) return setRefused(true);
      toast(t("rules.types.added"));
      onAdded();
    });
  return (
    <>
      <Banner tone="warn" icon="triangle-alert" title={t("rules.types.missing")}>
        {t("rules.types.missingBody", { types: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) })}
      </Banner>
      {refused && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {t("rules.refused")}
        </Banner>
      )}
      <Btns>
        <Btn kind="pri" busy={busy} onClick={add}>
          {t("rules.types.add")}
        </Btn>
      </Btns>
    </>
  );
}

/** The top bar's line: how many groups. */
export function RulesSub() {
  const t = useDeskT();
  const count = useHr((s) => s.groups);
  return count === null ? null : <>{t("rules.sub", {}, count)}</>;
}

/** The banner's body while a group's days are the country's default (S44), by country. */
const DAYS_BODY: Record<PresetKey, DeskKey> = {
  "england-wales": "rules.days.bodyEW",
  germany: "rules.days.bodyDE",
  us: "rules.us.body",
  france: "rules.days.bodyFR",
  denmark: "rules.days.bodyDK",
  czechia: "rules.days.bodyCZ",
};

/** The leave year, by the month it starts in (S49: France from June, Denmark from September). */
const YEAR_WORD: Record<RuleGroup["yearStart"], DeskKey> = { 1: "rules.year.calendar", 6: "rules.year.june", 9: "rules.year.september" };

/** "31 March": a yearly rule's day, with no weekday, since it falls on another one each year (P2b-D3). */
const monthDay = (locale: string, md: string): string => new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { day: "numeric", month: "long", timeZone: "UTC" }).format(Date.UTC(2001, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5))));

function GroupCard({ group: g, limits, today, onChanged }: { group: RuleGroup; limits: readonly string[] | undefined; today: string; onChanged: () => void }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const fallback = g.preset === null ? null : DEFAULT_DAYS[g.preset];
  const [days, setDays] = useState(fallback === null ? "" : String(fallback));
  const [daysErr, setDaysErr] = useState(false);
  const [editing, setEditing] = useState<PolicyChange | null>(null);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const policy = g.policy;
  const pending = unconfirmed(g);
  const missing = editing !== null && tried ? changeMissing(editing) : [];
  const units = (n: unknown) => (n === null || n === undefined ? "—" : fmt.days(n));
  const allowance = g.fullTime === null ? "—" : fmt.units(g.fullTime.total);
  const carry = g.carryRule ?? carryWords(g.carry, t, (u) => fmt.units(u), (md) => monthDay(locale, md));

  const confirm = () => {
    const n = g.preset === null ? null : daysFigure(g.preset, days);
    if (n === null) {
      setDaysErr(true);
      return;
    }
    void run(async (d) => {
      const out = await confirmDays(d, g, n);
      // Below the law's least the engine says why (S44); the screen's own check holds the same floor first.
      if (!out.ok) return JSON.stringify(out.refusal.details).includes("too-small") ? setDaysErr(true) : setRefused(t("rules.refused"));
      toast(t("rules.us.done", { name: g.name, days: fmt.days(n) }));
      onChanged();
    });
  };

  const save = () => {
    if (editing === null) return;
    setTried(true);
    if (changeMissing(editing).length > 0) return;
    void run(async (d) => {
      const out = await changePolicy(d, g, editing);
      if (!out.ok) return setRefused(out.refusal.code === "CONFLICT" || out.refusal.status === 409 ? t("rules.change.moved") : t("rules.refused"));
      toast(t("rules.change.done", { name: g.name, date: fmt.date(editing.validFrom) }));
      setEditing(null);
      onChanged();
    });
  };

  return (
    <Card title={<Latin>{g.name}</Latin>} sub={g.preset === null ? undefined : t(PRESET_KEY[g.preset])} badge={policy === null ? t("rules.noPolicy") : t("rules.version", { n: String(policy["version"] ?? "") })} badgeTone={policy === null ? "warn" : "neutral"}>
      {pending && (
        <>
          <Banner tone="warn" icon="triangle-alert" title={t("rules.us.title", { days: fmt.days(fallback) })}>
            {t(g.preset === null ? "rules.us.body" : DAYS_BODY[g.preset], { days: fmt.days(fallback) })}
          </Banner>
          <div className="pd-x-inline-form">
            <Field id={`pd-ru-us-${g.id}`} label={t("rules.us.field")} req value={days} onChange={(v) => (setDaysErr(false), setDays(v))} inputMode="numeric" dir="ltr" error={daysErr ? (g.preset !== null && g.preset !== "us" ? t("rules.days.floorErr", { days: fmt.days(floorDays(g.preset)) }) : t("rules.us.err")) : undefined} />
            <Btns>
              <Btn kind="pri" busy={busy} onClick={confirm}>
                {t("rules.us.confirm")}
              </Btn>
            </Btns>
          </div>
        </>
      )}
      <KV
        min={200}
        items={[
          [t("rules.allowance"), !pending && g.daysPerYear !== null ? t("rules.us.confirmed", { days: allowance }) : allowance, true],
          [t("rules.year"), t(YEAR_WORD[g.yearStart])],
          [t("rules.halfDays"), t("rules.halfDays.allowed")],
          carry === null ? null : [t("rules.carry"), carry],
          [t("rules.notice"), units(policy?.["min_notice_days"]), true],
          [t("rules.second"), policy?.["threshold_days"] === null || policy?.["threshold_days"] === undefined ? t("rules.second.none") : units(policy["threshold_days"]), true],
          [t("rules.movesUp"), units(policy?.["wait_days"]), true],
          [t("rules.from"), policy === null ? "—" : fmt.date(policy["valid_from"]), true],
          [t("rules.places"), g.places.length === 0 ? t("rules.places.none") : fmt.list(g.places)],
        ]}
      />
      {g.fullTime !== null && g.fullTime.tiers.length > 1 && (
        <>
          <H>{t("rules.tiers")}</H>
          <Rows>
            {g.fullTime.tiers.map((tier) => (
              <Row key={String(tier.tier)} compact title={t(tier.tier === "statutory" ? "rules.tier.statutory" : tier.tier === "extra" ? "rules.tier.extra" : "rules.tier.all")} value={fmt.units(tier.amount)} />
            ))}
          </Rows>
        </>
      )}
      {g.partTime.length > 0 && (
        <>
          <H>{t("rules.partTime")}</H>
          {g.partTimeRule !== null && <P kind="small">{g.partTimeRule}</P>}
          <Rows>
            {g.partTime.map((p) => (
              <Row key={p.pattern} compact title={<Latin>{p.pattern}</Latin>} meta={g.holidaysWithinPartTime ? t("rules.partTime.within") : undefined} value={fmt.units(p.total)} />
            ))}
          </Rows>
        </>
      )}
      <Limits limits={groupLimits({ preset: g.preset, limits }, locale)} />
      {refused !== null && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {refused}
        </Banner>
      )}
      {editing === null ? (
        <Btns layout="end">
          <Btn icon="pencil" onClick={() => (setRefused(null), setTried(false), setEditing(changeFrom(policy, today)))}>
            {t("rules.change")}
          </Btn>
        </Btns>
      ) : (
        <Card title={t("rules.change.title", { name: g.name })} sub={t("rules.change.sub")} tone="soft" onClose={() => setEditing(null)}>
          <Field id={`pd-ru-from-${g.id}`} type="date" label={t("rules.from")} req value={editing.validFrom} onChange={(v) => setEditing({ ...editing, validFrom: v })} error={missing.includes("validFrom") ? t(FIELD_ERR.validFrom) : undefined} />
          <Field id={`pd-ru-th-${g.id}`} label={t("rules.second")} hint={t("rules.second.hint")} inputMode="numeric" dir="ltr" value={editing.thresholdDays} onChange={(v) => setEditing({ ...editing, thresholdDays: v })} error={missing.includes("thresholdDays") ? t(FIELD_ERR.thresholdDays) : undefined} />
          <Field id={`pd-ru-mn-${g.id}`} label={t("rules.notice")} req hint={t("rules.notice.hint")} inputMode="numeric" dir="ltr" value={editing.minNoticeDays} onChange={(v) => setEditing({ ...editing, minNoticeDays: v })} error={missing.includes("minNoticeDays") ? t(FIELD_ERR.minNoticeDays) : undefined} />
          <Field id={`pd-ru-gr-${g.id}`} label={t("rules.grace")} req hint={t("rules.grace.hint")} inputMode="numeric" dir="ltr" value={editing.graceDays} onChange={(v) => setEditing({ ...editing, graceDays: v })} error={missing.includes("graceDays") ? t(FIELD_ERR.graceDays) : undefined} />
          <Field id={`pd-ru-wt-${g.id}`} label={t("rules.movesUp")} req hint={t("rules.movesUp.hint")} inputMode="numeric" dir="ltr" value={editing.waitDays} onChange={(v) => setEditing({ ...editing, waitDays: v })} error={missing.includes("waitDays") ? t(FIELD_ERR.waitDays) : undefined} />
          <Btns layout="end">
            <Btn onClick={() => setEditing(null)}>{t("hr.cancel")}</Btn>
            <Btn kind="pri" busy={busy} onClick={save}>
              {t("rules.change.save")}
            </Btn>
          </Btns>
        </Card>
      )}
    </Card>
  );
}

function AddGroup({ today, onChanged }: { today: string; onChanged: () => void }) {
  const t = useDeskT();
  const { locale } = useI18n();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<PresetKey | "">("");
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const add = () => {
    setTried(true);
    if (name.trim() === "" || preset === "") return;
    void run(async (d) => {
      const out = await addGroup(d, name, preset, today);
      if (!out.ok) return setRefused(out.refusal.status === 409 || out.refusal.code === "VALIDATION_FAILED" ? t("rules.add.taken") : t("rules.refused"));
      toast(t("rules.add.done", { name: name.trim() }));
      setName("");
      setPreset("");
      setTried(false);
      setRefused(null);
      onChanged();
    });
  };
  return (
    <Card title={t("rules.add")} sub={t("rules.add.sub")} icon="scale" iconTone="neutral">
      <Field id="pd-ru-add-name" label={t("rules.add.name")} req value={name} onChange={setName} error={tried && name.trim() === "" ? t("rules.add.nameErr") : undefined} />
      <Field
        id="pd-ru-add-preset"
        kind="select"
        label={t("rules.add.country")}
        req
        value={preset}
        onChange={(v) => setPreset(v as PresetKey | "")}
        options={[["", t("add.choose")], ...PRESETS.map((key) => [key, t(PRESET_KEY[key])] as [string, string])]}
        error={tried && preset === "" ? t("rules.add.countryErr") : undefined}
      />
      {preset !== "" && <Pill tone="warn">{t("rules.add.usNote", { days: fmt.days(DEFAULT_DAYS[preset]) })}</Pill>}
      {preset !== "" && <Limits key={preset} limits={presetLimits(preset, locale)} open />}
      {refused !== null && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {refused}
        </Banner>
      )}
      <Btns layout="end">
        <Btn kind="pri" busy={busy} onClick={add}>
          {t("rules.add.button")}
        </Btn>
      </Btns>
    </Card>
  );
}
