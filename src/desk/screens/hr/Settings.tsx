/**
 * Settings (comp D53, 1613-1621): the company's name and reply-to address, the
 * sign-in help line printed on every slip (P2a-F30), the default language,
 * and who sees "Away" (Q16). One save sends only what changed.
 *
 * The comp's trade, mail domain and head office have no column (F-D11).
 * "What's switched on" (S45) holds five switches, saved with the rest: off
 * hides a section and deletes nothing. All five are always drawn, each with a
 * line saying what it hides (S47), so whoever may turn one back on can. The confidential area's is the
 * Confidential role's and the owner's alone, so HR without that role sees it
 * and can't turn it; its help line says the count and the expiry mail go on (S46).
 *
 * "What this app records" (D39) is the engine's records statement, worked out
 * when it is read from live grants and effective keeping, in HR's language:
 * each kind of record and how long it is kept, who reads each table, and what
 * Adminium itself keeps. The comp does not draw it; it sits under the
 * settings as its own card (F-D26).
 */
import { useState } from "react";

import { LOCALES } from "../../../i18n/locales.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useEnv, useRead, useRun } from "../../env.tsx";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { toast } from "../../store.ts";
import { Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Field, H, P, Page, Pill, Row, Rows, Seg, Switch, Table } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { CONFIDENTIAL_SWITCH, formOf, switchLine, SWITCH_COLUMNS, type SettingsForm, type SwitchColumn } from "./settings/model.ts";
import { readSettings, readStatement, saveSettings } from "./settings/reads.ts";

export function Settings() {
  const t = useDeskT();
  const read = useRead((d) => readSettings(d), []);
  if (read.state === "loading") return <Page desktopOnly main={<Skeleton height={360} />} />;
  if (read.state === "failed" || read.value === null) return <CantReach onRetry={read.reload} />;
  return <SettingsBody key={String(read.value["updated_at"] ?? read.value.id)} row={read.value} onSaved={read.reload} t={t} />;
}

function SettingsBody({ row, onSaved, t }: { row: NonNullable<Awaited<ReturnType<typeof readSettings>>>; onSaved: () => void; t: ReturnType<typeof useDeskT> }) {
  const before = formOf(row);
  const [form, setForm] = useState<SettingsForm>(before);
  const [refused, setRefused] = useState<string | null>(null);
  const { busy, run } = useRun();
  const { door } = useEnv();
  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => (setRefused(null), setForm({ ...form, [key]: value }));
  // The confidential area's switch is the Confidential role's (and the owner's, in Adminium): the server judges it either way.
  const mayHide = door.who().roles.includes("confidential");
  const flip = (column: SwitchColumn) => set("on", { ...form.on, [column]: !form.on[column] });
  const save = () =>
    void run(async (d) => {
      const out = await saveSettings(d, row, before, form);
      if (out === null) return toast(t("settings.nothing"));
      if (!out.ok) {
        const fields = Object.keys((out.refusal.details["fields"] as Record<string, unknown> | undefined) ?? {});
        return setRefused(fields.includes("reply_to") ? t("settings.replyToErr") : fields.includes(CONFIDENTIAL_SWITCH) || out.refusal.code === "COLUMN_FORBIDDEN" ? t("settings.on.confOnly") : t("rules.refused"));
      }
      toast(t("settings.saved"));
      onSaved();
    });
  return (
    <Page
      desktopOnly
      main={
        <>
          <Card title={t("settings.company")}>
            <Field id="pd-set-name" label={t("settings.name")} value={form.company} onChange={(v) => set("company", v)} hint={t("settings.nameHint", { company: form.company.trim() === "" ? "…" : form.company.trim() })} />
            <Field id="pd-set-reply" label={t("settings.replyTo")} type="email" inputMode="email" dir="ltr" value={form.replyTo} onChange={(v) => set("replyTo", v)} hint={t("settings.replyToHint")} />
            <Field id="pd-set-lang" kind="select" label={t("settings.language")} value={form.language} onChange={(v) => set("language", v)} options={[["", t("settings.languageNone")], ...Object.values(LOCALES).map((l) => [l.tag, l.native] as [string, string])]} />
          </Card>
          <Card title={t("settings.help")}>
            <Field id="pd-set-help" label={t("settings.helpField")} hint={t("settings.helpHint")} dir="ltr" value={form.help} onChange={(v) => set("help", v)} />
            {form.help.trim() === "" && <P kind="small">{t("settings.helpNone")}</P>}
          </Card>
          <Card title={t("settings.away")}>
            <Seg
              label={t("settings.away")}
              options={[
                { label: t("settings.away.team"), on: form.away === "team", onClick: () => set("away", "team") },
                { label: t("settings.away.everyone"), on: form.away === "everyone", onClick: () => set("away", "everyone") },
              ]}
            />
            <P kind="small">{t(form.away === "team" ? "settings.away.teamSub" : "settings.away.everyoneSub")}</P>
            <P kind="small">{t("settings.away.never")}</P>
            {door.facts().addOns.includes("staff-rota") && <P kind="small">{t("settings.away.rota")}</P>}
          </Card>
          <Card title={t("settings.on")}>
            {SWITCH_COLUMNS.map((column) => (
              <Switch
                key={column}
                id={`pd-set-${column}`}
                label={t(SWITCH_LABEL[column])}
                sub={switchLine(t, column, mayHide)}
                on={form.on[column]}
                onToggle={() => flip(column)}
                disabled={column === CONFIDENTIAL_SWITCH && !mayHide}
              />
            ))}
          </Card>
          {refused !== null && (
            <Banner tone="danger" icon="circle-alert" role="alert">
              {refused}
            </Banner>
          )}
          <Btns layout="end">
            <Btn onClick={() => setForm(before)}>{t("settings.undo")}</Btn>
            <Btn kind="pri" busy={busy} onClick={save}>
              {t("settings.save")}
            </Btn>
          </Btns>
          <Records t={t} />
        </>
      }
    />
  );
}

/** The switches' names: the sections' own (comp 1620). */
const SWITCH_LABEL: Record<SwitchColumn, DeskKey> = { time_in_lieu_on: "request.type.toil", checklists_on: "checklists.nav", company_documents_on: "docs.title", confidential_area_on: "docs.conf.title", absence_by_team_on: "settings.on.absence" };

/** What this app records (D39), as the engine states it. */
function Records({ t }: { t: ReturnType<typeof useDeskT> }) {
  const { locale } = useI18n();
  const read = useRead((d) => readStatement(d, locale), [locale]);
  if (read.state === "loading") return <Skeleton height={200} />;
  if (read.state === "failed" || !read.value.ok)
    return (
      <Card icon="scroll-text" iconTone="neutral" title={t("settings.records")}>
        <P>{t(read.state === "ready" && !read.value.ok && read.value.refusal.code === "DEMO_READ_ONLY" ? "settings.recordsDemo" : "settings.recordsCant")}</P>
      </Card>
    );
  const s = read.value.value;
  return (
    <Card icon="scroll-text" iconTone="neutral" title={t("settings.records")} sub={t("settings.recordsSub")}>
      <H>{t("settings.recordsKinds")}</H>
      <Rows>
        {s.classes.map((c) => (
          <Row key={c.key} compact title={c.label} meta={[c.what, c.words.keep, c.words.then].filter((x) => x !== null && x !== "").join(" · ")} chips={c.words.law === null ? undefined : <Pill tone="neutral">{c.words.law}</Pill>} />
        ))}
      </Rows>
      <H>{t("settings.recordsWho")}</H>
      <Table
        minWidth={560}
        cols={[t("settings.recordsTable"), t("settings.recordsReaders"), t("settings.recordsKeep")]}
        rows={s.tables.map((x) => ({ key: x.ref, cells: [{ text: x.label, bold: true, ...(x.words.notes.length === 0 ? {} : { sub: x.words.notes.join(" ") }) }, { text: x.words.readers }, { text: x.words.keep }] }))}
      />
      <H>{t("settings.recordsServer")}</H>
      <Rows>
        {s.server.map((x) => (
          <Row key={x.key} compact icon="server" iconTone="neutral" title={x.words.what} meta={`${x.words.keep} · ${x.words.readers}`} />
        ))}
      </Rows>
      {s.always.map((a) => (
        <P key={a.key} kind="small">
          {a.text}
        </P>
      ))}
    </Card>
  );
}
