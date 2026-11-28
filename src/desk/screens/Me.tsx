/**
 * Me (comp E37, markup 742-821, script 1698-1733) and the "Ask HR" sheet
 * (1010-1021, 1749-1760).
 *
 * The person changes only what their role may write (`MY_DETAILS`). Everything
 * on their contract is HR's: they ask HR, and the ask is a row HR answers
 * (P1b-F2, ruled A). A refusal of a field comes back tied to that field.
 */
import { useId, useState } from "react";

import { LOCALES, LOCALE_TAGS, useI18n, type LocaleTag } from "../../i18n/index.tsx";
import { useEnv, useMe, useOff, useRead, useRun, useSignOut } from "../env.tsx";
import { useFmt, useZone } from "../format.ts";
import { useDeskT, type DeskKey } from "../i18n/index.ts";
import { closeOverlay, go, openOverlay, say, toast, useDesk, wrote } from "../store.ts";
import { dayIn } from "../time.ts";
import { DateFig, FieldError, Icon, Latin, Sheet, Skeleton } from "../ui.tsx";
import { isApiError, text, type Row } from "../wire.ts";
import { SectionFailed } from "./home/parts.tsx";
import { patternWords } from "./home/parts.tsx";
import { askHr, changedDetails, readMeFacts, saveDetails, MY_DETAILS, type MeFacts, type MyDetail } from "./me/reads.ts";
import { navKind } from "../nav.ts";
import { isShared, setShared } from "./me/shared.ts";
import { FeedCard } from "./me/FeedCard.tsx";

const LABEL: Record<MyDetail, DeskKey> = {
  phone: "me.phone",
  home_address: "me.address",
  emergency_relation: "me.emergencyWho",
  emergency_phone: "me.emergencyPhone",
  personal_email: "me.personalMail",
};
const AUTOCOMPLETE: Record<MyDetail, string> = { phone: "tel", home_address: "street-address", emergency_relation: "off", emergency_phone: "off", personal_email: "email" };
const ASK_STATE: Record<string, DeskKey> = { open: "me.ask.open", answered: "me.ask.answered", closed: "me.ask.closed" };

export function MeScreen() {
  const { door } = useEnv();
  const me = useMe();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const facts = useRead((d) => readMeFacts(d, me, today), [me.employee.id, today, stamp]);
  if (facts.state === "loading") return <Skeleton height={320} />;
  if (facts.state === "failed") return <SectionFailed onRetry={facts.reload} />;
  return <MeView facts={facts.value} onSaved={facts.reload} />;
}

export function MeView({ facts, onSaved }: { facts: MeFacts; onSaved: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { door } = useEnv();
  const me = useMe();
  const off = useOff();
  const { locale, setLocale } = useI18n();
  const theme = useDesk((s) => s.theme);
  const signOut = useSignOut();
  const { busy, run } = useRun();
  const ids = useId();
  const [draft, setDraft] = useState<Partial<Record<MyDetail, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<MyDetail, string>>>({});
  const [shared, setSharedState] = useState(isShared);
  const roles = door.who().roles;
  const joiner = navKind(roles) === "joiner";
  const row = facts.private;
  const mail = text(me.employee["work_email"]);
  const start = text(me.employment?.["start_date"]);

  const save = async () => {
    if (row === null) return;
    const { values, seen } = changedDetails(row, draft);
    if (Object.keys(values).length === 0) {
      say(t("me.saved"));
      return;
    }
    setErrors({});
    try {
      await saveDetails(door, row, values, seen);
      setDraft({});
      toast(t("me.saved"));
      onSaved();
    } catch (error) {
      // A field the server refused says why, tied to that field (P1b-F26).
      const fields = isApiError(error) ? (error.params["fields"] as Record<string, { message?: unknown }> | undefined) : undefined;
      if (fields !== undefined) {
        const next: Partial<Record<MyDetail, string>> = {};
        for (const key of MY_DETAILS) if (fields[key] !== undefined) next[key] = text(fields[key]?.message) ?? (isApiError(error) ? error.message : "");
        setErrors(next);
        if (Object.keys(next).length > 0) return;
      }
      toast(isApiError(error) && error.status === 409 ? t("home.refused.moved") : t("shell.failed"), "danger");
      if (isApiError(error) && error.status === 409) onSaved();
    }
  };

  const contract: { key: string; label: DeskKey; value: React.ReactNode }[] = [];
  const job = text(me.position?.["name"]);
  if (job !== null) contract.push({ key: "job", label: "me.job", value: job });
  if (start !== null) contract.push({ key: "start", label: start > dayIn(door.now(), me.zone) ? "me.starts" : "me.started", value: <DateFig>{fmt.date(start)}</DateFig> });
  if (facts.pattern !== null) contract.push({ key: "days", label: "me.days", value: patternWords(facts.pattern, locale) });
  const place = text(me.location?.["name"]);
  if (place !== null) contract.push({ key: "place", label: "me.place", value: <Latin>{place}</Latin> });
  if (facts.manager !== null) contract.push({ key: "mgr", label: "me.manager", value: <Latin>{text(facts.manager["name"]) ?? ""}</Latin> });
  const preferred = text(me.employee["preferred_name"]);
  if (preferred !== null) contract.push({ key: "pref", label: "me.preferred", value: <Latin>{preferred}</Latin> });
  const pronouns = text(me.employment?.["pronouns"]);
  if (pronouns !== null) contract.push({ key: "pron", label: "me.pronouns", value: <Latin>{pronouns}</Latin> });

  return (
    <div className="pd-me">
      <section aria-labelledby={`${ids}-d`} className="pd-me-card">
        <h2 id={`${ids}-d`} className="pd-me-h">
          {t("me.details")}
        </h2>
        <p className="pd-me-b">
          <Icon name="lock" size={13} />
          {t("me.detailsB")}
        </p>
        {row === null ? (
          <p className="pd-me-b">{t("people.cantSee")}</p>
        ) : (
          <>
            <div className="pd-me-fields">
              {MY_DETAILS.map((key) => {
                const id = `${ids}-${key}`;
                const err = errors[key];
                return (
                  <div key={key} className="pd-me-field">
                    <label htmlFor={id} className="pd-me-label">
                      {t(LABEL[key])}
                    </label>
                    <input
                      id={id}
                      className={`pd-me-input${err === undefined ? "" : " pd-me-input--bad"}`}
                      value={draft[key] ?? text(row[key]) ?? ""}
                      autoComplete={AUTOCOMPLETE[key]}
                      type={key === "personal_email" ? "email" : key.endsWith("phone") ? "tel" : "text"}
                      aria-invalid={err !== undefined}
                      aria-describedby={err === undefined ? undefined : `${id}-err`}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDraft((was) => ({ ...was, [key]: value }));
                        setErrors((was) => ({ ...was, [key]: undefined }));
                      }}
                    />
                    {err !== undefined && <FieldError id={`${id}-err`}>{t("me.fieldBad", { why: err })}</FieldError>}
                  </div>
                );
              })}
            </div>
            <button type="button" className="pd-me-save" disabled={busy} onClick={() => void run(async () => save())}>
              {t("me.save")}
            </button>
          </>
        )}
      </section>

      <section aria-labelledby={`${ids}-c`} className="pd-me-card">
        <h2 id={`${ids}-c`} className="pd-me-h">
          {t("me.contract")}
        </h2>
        <p className="pd-me-b">{t("me.contractB")}</p>
        <dl className="pd-me-dl">
          {contract.map((one) => (
            <div key={one.key} className="pd-me-dt-box">
              <dt>{t(one.label)}</dt>
              <dd>{one.value}</dd>
            </div>
          ))}
        </dl>
        {!joiner && (
          <button type="button" className="pd-me-ask" onClick={() => openOverlay({ kind: "ask" })}>
            <Icon name="pencil" size={15} />
            {t("me.askHr")}
          </button>
        )}
        {facts.asks.length > 0 && (
          <div className="pd-me-asks">
            <h3 className="pd-me-eyebrow">{t("me.asks")}</h3>
            <ul className="pd-me-ask-list">
              {facts.asks.map((ask) => (
                <li key={String(ask.id)} className="pd-me-ask-row">
                  <span className="pd-me-ask-what">
                    <span className="pd-me-ask-body" dir="auto">
                      {text(ask["body"])}
                    </span>
                    {text(ask["answer"]) !== null && (
                      <span className="pd-me-ask-answer" dir="auto">
                        {text(ask["answer"])}
                      </span>
                    )}
                  </span>
                  <span className="pd-to-pill">{t(ASK_STATE[String(ask["state"])] ?? "me.ask.open")}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {roles.includes("manager") && (
        // A summary; the editor is the manager's own tool (P1b-D6, F28).
        <section aria-labelledby={`${ids}-cv`} className="pd-me-card">
          <h2 id={`${ids}-cv`} className="pd-me-h">
            {t("me.cover")}
          </h2>
          {facts.covers.length === 0 ? (
            <p className="pd-me-b pd-me-b--body">{t("me.coverNone")}</p>
          ) : (
            facts.covers.map((cover) => (
              <p key={String(cover.id)} className="pd-me-cover">
                {t("me.coverRow", { from: fmt.dayNear(cover["from_day"]), to: fmt.dayNear(cover["to_day"]) })}
              </p>
            ))
          )}
        </section>
      )}

      <section aria-labelledby={`${ids}-p`} className="pd-me-card pd-me-prefs">
        <h2 id={`${ids}-p`} className="pd-me-h">
          {t("me.prefs")}
        </h2>
        <div className="pd-me-pref">
          <label htmlFor={`${ids}-lang`} className="pd-me-pref-l">
            {t("me.lang")}
          </label>
          <select id={`${ids}-lang`} className="pd-me-select" value={locale} onChange={(e) => setLocale(e.target.value as LocaleTag)}>
            {LOCALE_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                {LOCALES[tag].native}
              </option>
            ))}
          </select>
        </div>
        <div className="pd-me-pref">
          <span className="pd-me-pref-l">{t("me.theme")}</span>
          <div role="group" aria-label={t("me.theme")} className="pd-seg">
            {(["light", "dark"] as const).map((one) => (
              <button key={one} type="button" className={`pd-seg-btn${(theme ?? "light") === one ? " pd-seg-btn--on" : ""}`} aria-pressed={(theme ?? "light") === one} onClick={() => useDesk.setState({ theme: one })}>
                {t(one === "light" ? "me.light" : "me.dark")}
              </button>
            ))}
          </div>
        </div>
        <p className="pd-me-b pd-me-b--body">{mail === null ? t("me.noticeApp") : t("me.noticeMail", { mail })}</p>
        <div className="pd-me-pref">
          <span id={`${ids}-shared`} className="pd-me-pref-l">
            {t("me.shared")}
            <span className="pd-me-hint">{t("me.sharedHint")}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={shared}
            aria-labelledby={`${ids}-shared`}
            className={`pd-switch${shared ? " pd-switch--on" : ""}`}
            onClick={() => {
              setShared(!shared);
              setSharedState(!shared);
            }}
          >
            <span aria-hidden="true" className="pd-switch-knob" />
          </button>
        </div>
      </section>

      <FeedCard />

      <section className="pd-me-links">
        {!off.includes("docs") && (
          <button type="button" className="pd-me-link" onClick={() => go("docs")}>
            <Icon name="folder-open" size={17} />
            <span className="pd-sk-grow">{t("shell.nav.docs")}</span>
            <Icon name="chevron-right" size={16} flip />
          </button>
        )}
        <button type="button" className="pd-me-link" onClick={() => go("records")}>
          <Icon name="shield" size={17} />
          <span className="pd-sk-grow">{t("me.records")}</span>
          <Icon name="chevron-right" size={16} flip />
        </button>
      </section>
      <button type="button" className="pd-me-out" onClick={() => void signOut()}>
        <Icon name="log-out" size={17} flip />
        {t("shell.signOut")}
      </button>
    </div>
  );
}

/** What can be asked about: the contract's own facts (comp 1751). */
const ASK_ABOUT: { key: string; label: DeskKey }[] = [
  { key: "job", label: "me.job" },
  { key: "start", label: "me.started" },
  { key: "days", label: "me.days" },
  { key: "place", label: "me.place" },
  { key: "manager", label: "me.manager" },
  { key: "preferred", label: "me.preferred" },
  { key: "pronouns", label: "me.pronouns" },
];

export function AskSheet() {
  const t = useDeskT();
  const me = useMe();
  const titleId = useId();
  const whatId = useId();
  const msgId = useId();
  const [about, setAbout] = useState("job");
  const [body, setBody] = useState("");
  const [err, setErr] = useState(false);
  const { busy, run } = useRun();
  const send = async () => {
    if (body.trim() === "") {
      setErr(true);
      document.getElementById(msgId)?.focus();
      return;
    }
    const made = await run((d) => askHr(d, me, about, body));
    if (made === undefined) return;
    closeOverlay();
    toast(t("me.askDone"));
    wrote();
  };
  return (
    <Sheet labelledBy={titleId} onClose={closeOverlay}>
      <div className="pd-sk-head">
        <h2 id={titleId} className="pd-sk-title">
          {t("me.askHr")}
        </h2>
        <button type="button" className="pd-sk-close" aria-label={t("shell.close")} onClick={closeOverlay}>
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="pd-sk-col">
        <label htmlFor={whatId} className="pd-me-label">
          {t("me.askWhat")}
        </label>
        <select id={whatId} className="pd-me-select" value={about} onChange={(e) => setAbout(e.target.value)} data-autofocus="">
          {ASK_ABOUT.map((one) => (
            <option key={one.key} value={one.key}>
              {t(one.label)}
            </option>
          ))}
        </select>
        <label htmlFor={msgId} className="pd-me-label">
          {t("me.askMsg")}
        </label>
        <textarea
          id={msgId}
          rows={3}
          className={`pd-me-input pd-me-area${err ? " pd-me-input--bad" : ""}`}
          value={body}
          aria-invalid={err}
          aria-describedby={`${msgId}-err`}
          onChange={(e) => {
            setBody(e.target.value);
            setErr(false);
          }}
        />
        <p id={`${msgId}-err`} className={err ? "pd-me-err" : "pd-me-hint"}>
          {err ? t("me.askErr") : t("me.contractB")}
        </p>
        <button type="button" className="pd-sk-send" disabled={busy} onClick={() => void send()}>
          {t("me.askSend")}
        </button>
      </div>
    </Sheet>
  );
}

export type { Row };
