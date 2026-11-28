/**
 * Reports (comp D35, 1387-1398): the leave report for the accountant, who has
 * not read each policy's newest version, and annual leave taken by team.
 *
 * The report is the engine's (A3): HR asks for a period, a job makes the file,
 * and it opens only to whoever asked, for 24 hours, every download logged
 * first. Sample people are left out of it, and the file says how many (S15y).
 * The comp's one button becomes "Make the report", then "Download CSV" once it
 * is ready (F-D25). A policy's row opens Company documents (D33). Absence by team is off until HR switches it on, and a team
 * under five is never shown; nobody is ranked and sickness is never compared. Its switch is Settings' one
 * `absence_by_team_on` (D35, S45): turned here or there, it is the same column.
 */
import { useState } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, useWhy } from "../../i18n/index.ts";
import { go, say } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Empty, Field, H, P, Page, Row, Rows, Switch, Table } from "../../hr/parts.tsx";
import { periodsFor, type Period } from "./reports/model.ts";
import { makeReport, readAbsence, readUnread, type ReportReady } from "./reports/reads.ts";
import { ABSENCE_SWITCH, switchOn } from "./settings/model.ts";
import { readSettings } from "./settings/reads.ts";
import { hrOf } from "./people/reads.ts";

export function Reports() {
  const t = useDeskT();
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  return (
    <Page
      main={
        <>
          <AccountantCard today={today} />
          <UnreadCard />
          <AbsenceCard today={today} t={t} />
        </>
      }
    />
  );
}

function AccountantCard({ today }: { today: string }) {
  const t = useDeskT();
  const why = useWhy();
  const fmt = useFmt();
  const { locale } = useI18n();
  const periods = periodsFor(today);
  const [key, setKey] = useState(periods[1]!.key);
  const [made, setMade] = useState<ReportReady | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const period: Period = periods.find((p) => p.key === key) ?? periods[1]!;
  const label = (p: Period) => (p.kind === "year" ? t("reports.wholeYear", { year: p.key }) : new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${p.from}T12:00:00Z`)));
  const make = () =>
    void run(async (d) => {
      setRefused(null);
      setMade(null);
      const out = await makeReport(d, period);
      if (!out.ok) return setRefused(out.refusal.details["reason"] === "NO_LEAVE_REPORT_ACCESS" || out.refusal.status === 403 ? t("reports.noGrant") : why(out.refusal));
      setMade(out.value);
      say(out.value.state.status === "ready" ? t("reports.ready", {}, out.value.state.rowCount ?? 0) : t("reports.notReady"));
    });
  const ready = made?.state.status === "ready";
  return (
    <Card icon="file-spreadsheet" title={t("reports.accountant")}>
      <Field id="pd-rp-period" kind="select" label={t("reports.period")} value={key} onChange={(v) => (setMade(null), setKey(v))} options={periods.map((p) => [p.key, label(p)] as [string, string])} />
      <H>{t("reports.inIt")}</H>
      <P>{t("reports.inItBody")}</P>
      <P kind="small">{t("reports.yoursAlone")}</P>
      {refused !== null && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {refused}
        </Banner>
      )}
      {made !== null && !ready && (
        <Banner tone={made.state.status === "processing" ? "info" : "danger"} icon={made.state.status === "processing" ? "loader" : "circle-alert"} role="status">
          {made.state.status === "processing" ? t("reports.notReady") : made.state.status === "expired" ? t("reports.expired") : t("reports.failed")}
        </Banner>
      )}
      {ready && made !== null && (
        <Banner tone="pos" icon="circle-check" role="status" title={t("reports.ready", {}, made.state.rowCount ?? 0)}>
          {made.state.expiresAt === null ? t("reports.readyBody") : t("reports.until", { when: fmt.dayTime(made.state.expiresAt) })}
        </Banner>
      )}
      <Btns>
        {ready && made !== null ? (
          <>
            <a className="pd-x-btn pd-x-btn--pri" href={made.url} download>
              {t("reports.download")}
            </a>
            <Btn icon="refresh-cw" busy={busy} onClick={make}>
              {t("reports.again")}
            </Btn>
          </>
        ) : (
          <Btn kind="pri" icon="file-spreadsheet" busy={busy} onClick={make}>
            {t("reports.make")}
          </Btn>
        )}
      </Btns>
    </Card>
  );
}

function UnreadCard() {
  const t = useDeskT();
  const read = useRead((d) => readUnread(d), []);
  return (
    <Card icon="book-open" title={t("reports.unread")}>
      {read.state === "loading" ? (
        <Skeleton height={120} />
      ) : read.state === "failed" ? (
        <P>{t("reports.cantRead")}</P>
      ) : read.value.length === 0 ? (
        <Empty icon="book-open" title={t("reports.noPolicies")} tone="neutral" />
      ) : (
        <Rows>
          {read.value.map((u) => (
            <Row key={u.id} compact icon="file-text" iconTone="neutral" title={<Latin>{u.title}</Latin>} meta={t("reports.unreadOf", { n: u.unread, of: u.audience, v: u.version })} value={String(u.unread)} onClick={() => go("handbook")} />
          ))}
        </Rows>
      )}
    </Card>
  );
}

function AbsenceCard({ today, t }: { today: string; t: ReturnType<typeof useDeskT> }) {
  const { busy, run } = useRun();
  const settings = useRead((d) => readSettings(d), []);
  const [failed, setFailed] = useState(false);
  const year = Number(today.slice(0, 4));
  const row = settings.state === "ready" ? settings.value : null;
  const on = switchOn(row, ABSENCE_SWITCH);
  const toggle = () =>
    row !== null &&
    void run(async (d) => {
      const out = await hrOf(d).save("settings", row.id, { [ABSENCE_SWITCH]: !on });
      setFailed(!out.ok);
      if (out.ok) settings.reload();
    });
  return (
    <Card icon="bar-chart-3" title={t("reports.absence")}>
      <Switch id="pd-rp-abs" label={t("reports.absenceSwitch")} sub={t("reports.absenceSub")} on={on} onToggle={toggle} disabled={row === null || busy} />
      {failed && (
        <Banner tone="danger" icon="circle-alert" role="alert">
          {t("rules.refused")}
        </Banner>
      )}
      {on && <AbsenceTable key={String(row?.[ABSENCE_SWITCH])} year={year} today={today} />}
      <P kind="small">{t("reports.noRanking")}</P>
    </Card>
  );
}

/** The engine's figures by team (S53): a withheld team shows its people and says why it has no figure. */
function AbsenceTable({ year, today }: { year: number; today: string }) {
  const t = useDeskT();
  const fmt = useFmt();
  const read = useRead((d) => readAbsence(d, today), [today]);
  if (read.state === "loading") return <Skeleton height={120} />;
  if (read.state === "failed") return <P>{t("reports.cantRead")}</P>;
  // Switched off elsewhere since this page read the switch: the engine says so, and so does the card.
  if (read.value.off) return <Empty icon="power" title={t("reports.off")} tone="neutral" />;
  if (read.value.rows.length === 0) return <Empty icon="bar-chart-3" title={t("reports.noTeams")} tone="neutral" />;
  return (
    <Table
      minWidth={420}
      cols={[t("reports.team"), t("reports.people"), t("reports.taken", { year })]}
      rows={read.value.rows.map((r) => ({
        key: r.key === "" ? "-" : r.key,
        cells: [
          { text: <Latin>{r.team}</Latin>, bold: true },
          { text: String(r.people), mono: true },
          r.days === null ? { text: t(r.withheld === "another" ? "reports.withheldToo" : "reports.under5") } : { text: fmt.days(r.days), mono: true },
        ],
      }))}
    />
  );
}
