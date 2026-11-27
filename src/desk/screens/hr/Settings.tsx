/**
 * Settings (comp D53, 1613-1621): the company's name and reply-to address, the
 * sign-in help line printed on every slip (P2a-F30), the default language,
 * and who sees "Away" (Q16). One save sends only what changed.
 *
 * The comp's trade, mail domain and head office have no column (F-D11); its
 * "What's switched on" and "What this app records" wait on engine reads
 * (F-D12).
 */
import { useState } from "react";

import { LOCALES } from "../../../i18n/locales.ts";
import { useRead, useRun } from "../../env.tsx";
import { useDeskT } from "../../i18n/index.ts";
import { toast } from "../../store.ts";
import { Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Field, P, Page, Seg } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { formOf, type SettingsForm } from "./settings/model.ts";
import { readSettings, saveSettings } from "./settings/reads.ts";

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
  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => (setRefused(null), setForm({ ...form, [key]: value }));
  const save = () =>
    void run(async (d) => {
      const out = await saveSettings(d, row, before, form);
      if (out === null) return toast(t("settings.nothing"));
      if (!out.ok) {
        const fields = Object.keys((out.refusal.details["fields"] as Record<string, unknown> | undefined) ?? {});
        return setRefused(fields.includes("reply_to") ? t("settings.replyToErr") : t("rules.refused"));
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
        </>
      }
    />
  );
}
