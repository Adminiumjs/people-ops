/**
 * Documents (comp E38, markup 823-854, script 1734-1747) and a document's
 * sheet (999-1008), What this app records (E39, 856-872) and My first weeks
 * (E40, 874-904).
 *
 * Each is the person's own rows. A document opens through Adminium's file
 * door, which judges who may and logs it. "I've read this" writes the receipt
 * `read` and nothing else: never "accepted" or "signed".
 */
import { useId, useState } from "react";

import { useI18n } from "../../i18n/index.tsx";

import { useEnv, useMe, useRead, useRun } from "../env.tsx";
import { useFmt } from "../format.ts";
import { useDeskT, type DeskKey } from "../i18n/index.ts";
import { closeOverlay, openOverlay, say, useDesk, wrote } from "../store.ts";
import { DateFig, Fig, Icon, Latin, PersonTile, Sheet, Skeleton } from "../ui.tsx";
import { text, type Row } from "../wire.ts";
import { Rich, SectionFailed } from "./home/parts.tsx";
import type { RecordsStatement } from "../records.ts";
import { fileUrl, isDone, isMine, markRead, readDocs, readFirst, taskGroups, tickTask, type DocsFacts, type FirstFacts } from "./me/reads.ts";

const KIND: Record<string, DeskKey> = { contract: "me.kind.contract", certificate: "me.kind.certificate", form: "me.kind.form", letter: "me.kind.letter" };
const kindOf = (row: Row): DeskKey | null => KIND[String(row["kind"])] ?? null;

export function Documents() {
  const me = useMe();
  const stamp = useDesk((s) => s.stamp);
  const docs = useRead((d) => readDocs(d, me), [me.employee.id, stamp]);
  if (docs.state === "loading") return <Skeleton height={240} />;
  if (docs.state === "failed") return <SectionFailed onRetry={docs.reload} />;
  return <DocumentsView docs={docs.value} />;
}

export function DocumentsView({ docs }: { docs: DocsFacts }) {
  const t = useDeskT();
  const fmt = useFmt();
  const ids = useId();
  const { busy, run } = useRun();
  const [justRead, setJustRead] = useState<Record<string, string>>({});
  const read = async (receipt: Row, version: number) => {
    const saved = await run((d) => markRead(d, receipt));
    if (saved === undefined) return;
    setJustRead((was) => ({ ...was, [String(receipt.id)]: text(saved["read_at"]) ?? new Date().toISOString() }));
    say(t("me.docs.readDone", { v: version }));
    wrote();
  };
  return (
    <div className="pd-dc">
      <section aria-labelledby={`${ids}-m`} className="pd-dc-group">
        <h2 id={`${ids}-m`} className="pd-to-eyebrow">
          {t("me.docs.mine")}
        </h2>
        {docs.documents.length === 0 ? (
          <p className="pd-dc-none">{t("me.docs.none")}</p>
        ) : (
          docs.documents.map((doc) => {
            const title = text(doc["title"]) ?? "";
            const kind = kindOf(doc);
            return (
              <div key={String(doc.id)} className="pd-dc-doc">
                <span className="pd-dc-ic">
                  <Icon name="file-text" size={18} />
                </span>
                <span className="pd-sk-grow">
                  <span className="pd-dc-title">
                    <Latin>{title}</Latin>
                  </span>
                  <span className="pd-dc-meta">
                    {kind !== null && `${t(kind)} · `}
                    <Rich words={t("me.docs.added")} fill={{ date: <DateFig>{fmt.date(doc["added_on"])}</DateFig> }} />
                  </span>
                </span>
                <button type="button" className="pd-dc-open" aria-label={t("me.docs.open", { title })} onClick={() => openOverlay({ kind: "doc", id: String(doc.id) })}>
                  <Icon name="arrow-up-right" size={16} flip />
                </button>
              </div>
            );
          })
        )}
      </section>
      {docs.policies.length > 0 && (
        <section aria-labelledby={`${ids}-p`} className="pd-dc-group">
          <h2 id={`${ids}-p`} className="pd-to-eyebrow">
            {t("me.docs.policies")}
          </h2>
          {docs.policies.map((p) => {
            const receipt = p.receipt;
            const readAt = p.readAt ?? (receipt === null ? null : (justRead[String(receipt.id)] ?? null));
            return (
              <div key={String(p.versionId)} className="pd-dc-policy">
                <div className="pd-dc-policy-head">
                  <span className="pd-dc-ic pd-dc-ic--accent">
                    <Icon name="book-open" size={18} />
                  </span>
                  <div className="pd-sk-grow">
                    <h3 className="pd-dc-ptitle">
                      <Latin>{p.title}</Latin>
                    </h3>
                    <div className="pd-dc-meta">
                      <Rich words={t("me.docs.version")} fill={{ v: <Fig>{p.version}</Fig>, date: <DateFig>{fmt.date(p.publishedOn)}</DateFig> }} />
                    </div>
                    {p.summary !== null && (
                      <p className="pd-dc-summary" dir="auto">
                        {p.summary}
                      </p>
                    )}
                  </div>
                </div>
                {/* Asked to read it (a receipt): its stamp or the button. Not asked: the file to open, and nothing to tick (S36). */}
                {readAt !== null ? (
                  <div className="pd-dc-stamp">
                    <Icon name="check" size={14} />
                    <span>
                      <Rich words={t("me.docs.readOn")} fill={{ date: <DateFig>{fmt.dayNear(readAt)}</DateFig>, v: <Fig>{p.version}</Fig> }} />
                    </span>
                  </div>
                ) : receipt !== null ? (
                  <button type="button" className="pd-dc-read" disabled={busy} onClick={() => void read(receipt, p.version)}>
                    {t("me.docs.readBtn")}
                  </button>
                ) : null}
                {p.href !== null && (
                  <a className="pd-dc-open" href={p.href} target="_blank" rel="noopener" aria-label={t("me.docs.open", { title: p.title })}>
                    <Icon name="arrow-up-right" size={16} flip />
                  </a>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

/** The document sheet (comp 999-1008): its kind, when it was added, and the file through Adminium's door. */
export function DocSheet({ id }: { id: string }) {
  const t = useDeskT();
  const fmt = useFmt();
  const me = useMe();
  const titleId = useId();
  const docs = useRead((d) => readDocs(d, me), [me.employee.id]);
  const doc = docs.state === "ready" ? (docs.value.documents.find((one) => String(one.id) === id) ?? null) : null;
  const url = doc === null ? null : fileUrl(doc["file"]);
  const kind = doc === null ? null : kindOf(doc);
  return (
    <Sheet labelledBy={titleId} onClose={closeOverlay}>
      <div className="pd-sk-head">
        <h2 id={titleId} className="pd-sk-title">
          {doc === null ? t("shell.nav.docs") : <Latin>{text(doc["title"]) ?? ""}</Latin>}
        </h2>
        <button type="button" className="pd-sk-close" aria-label={t("shell.close")} onClick={closeOverlay}>
          <Icon name="x" size={17} />
        </button>
      </div>
      {docs.state === "loading" ? (
        <Skeleton height={120} />
      ) : docs.state === "failed" ? (
        <SectionFailed onRetry={docs.reload} />
      ) : doc === null ? (
        <p className="pd-sk-body">{t("me.docs.none")}</p>
      ) : (
        <div className="pd-sk-col">
          <dl className="pd-ps-fields">
            {kind !== null && (
              <div className="pd-ps-field">
                <dt>{t("me.docs.kind")}</dt>
                <dd>{t(kind)}</dd>
              </div>
            )}
            {/* The added date's own label (P1b-F30: the comp labels it "Documents"). */}
            <div className="pd-ps-field">
              <dt>{t("me.docs.addedOn")}</dt>
              <dd className="pd-ps-mail">{fmt.date(doc["added_on"])}</dd>
            </div>
          </dl>
          <p className="pd-dc-lock">
            <Icon name="lock" size={14} />
            {t("me.docs.previewB")}
          </p>
          {url === null ? (
            <p className="pd-sk-body">{t("me.docs.noFile")}</p>
          ) : (
            <a className="pd-dc-file" href={url} target="_blank" rel="noopener noreferrer">
              <Icon name="arrow-up-right" size={16} flip />
              {t("me.docs.openBtn")}
            </a>
          )}
        </div>
      )}
    </Sheet>
  );
}

/**
 * E39. The statement of what the app records is the server's (A3's
 * `records-statement`): until it answers, the page says where the list will be
 * and says the one thing that is always true, rather than guessing periods or
 * readers (P1b-F3-F6).
 */
/**
 * E39 (comp 856-872): one card a kind of record, with who sees it and how long
 * it's kept, then what Adminium keeps itself, then what is always true. Every
 * sentence is the server's statement (S24 e), in the reader's language; the desk
 * adds none. An Adminium without it gets the plain line that the list is to come.
 */
export function Records() {
  const { locale } = useI18n();
  const read = useRead((d) => d.recordsStatement(locale), [locale]);
  if (read.state === "loading") return <Skeleton height={240} />;
  if (read.state === "failed") return <SectionFailed onRetry={read.reload} />;
  return <RecordsView statement={read.value} />;
}

export function RecordsView({ statement }: { statement: RecordsStatement | null }) {
  const t = useDeskT();
  const fmt = useFmt();
  const always = statement === null || statement.always.length === 0 ? [{ key: "honest", text: t("me.recordsHonest") }] : statement.always;
  const card = (key: string, what: string, who: string | null | undefined, keep: string | null | undefined, notes: readonly string[] = []) => (
    <section key={key} className="pd-rc-card">
      <h2 className="pd-rc-what">{what}</h2>
      <dl className="pd-rc-dl">
        {who != null && who !== "" && (
          <div>
            <dt>{t("me.rec.who")}</dt>
            <dd>{who}</dd>
          </div>
        )}
        {keep != null && keep !== "" && (
          <div>
            <dt>{t("me.rec.keep")}</dt>
            <dd>{keep}</dd>
          </div>
        )}
      </dl>
      {notes.map((note, index) => (
        <p key={index} className="pd-rc-note">
          {note}
        </p>
      ))}
    </section>
  );
  return (
    <div className="pd-rc">
      {statement === null ? (
        <section className="pd-rc-card">
          <p className="pd-rc-text">{t("me.recordsSoon")}</p>
        </section>
      ) : (
        <>
          {statement.tables.map((table) => card(`t-${table.ref}`, table.label, table.words.readers, table.words.keep, table.words.notes ?? []))}
          {statement.server.length > 0 && <h2 className="pd-to-eyebrow">{t("me.rec.server")}</h2>}
          {statement.server.map((item) => card(`s-${item.key}`, item.words.what ?? item.key, item.words.readers, item.words.keep))}
        </>
      )}
      {always.map((one) => (
        <section key={one.key} className="pd-rc-honest">
          <Icon name="shield" size={18} />
          <p className="pd-rc-honest-text">{one.text}</p>
        </section>
      ))}
      {statement !== null && <p className="pd-rc-note">{t("me.rec.asOf", { date: fmt.dayNear(statement.at) })}</p>}
    </div>
  );
}

export function FirstWeeks() {
  const me = useMe();
  const stamp = useDesk((s) => s.stamp);
  const first = useRead((d) => readFirst(d, me), [me.employee.id, stamp]);
  if (first.state === "loading") return <Skeleton height={240} />;
  if (first.state === "failed") return <SectionFailed onRetry={first.reload} />;
  return <FirstView first={first.value} onTicked={first.reload} />;
}

const RING = 2 * Math.PI * 30;

export function FirstView({ first, onTicked }: { first: FirstFacts; onTicked: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { door } = useEnv();
  const { busy, run } = useRun();
  if (first.list === null) return <p className="pd-dc-none">{t("me.first.none")}</p>;
  const done = first.tasks.filter(isDone).length;
  const total = first.tasks.length;
  const userId = door.who().id;
  const start = text(first.list["anchor_date"]);
  const tick = async (task: Row) => {
    const saved = await run((d) => tickTask(d, task));
    if (saved === undefined) return;
    wrote();
    onTicked();
  };
  return (
    <div className="pd-fw">
      <div className="pd-fw-top">
        <section className="pd-fw-card">
          <span className="pd-fw-ring">
            <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
              <circle cx="36" cy="36" r="30" fill="none" stroke="var(--surface-3)" strokeWidth="7" />
              {total > 0 && done > 0 && <circle cx="36" cy="36" r="30" fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${((done / total) * RING).toFixed(1)} ${RING.toFixed(1)}`} transform="rotate(-90 36 36)" />}
            </svg>
          </span>
          <span className="pd-sk-grow">
            <span className="pd-fw-ring-t">{t("me.first.ring")}</span>
            {total > 0 && <span className="pd-fw-count">{t("me.first.done", { done, total })}</span>}
            {start !== null && (
              <span className="pd-fw-start">
                <Icon name="calendar-check" size={12} />
                <Rich words={t("me.first.starts")} fill={{ date: <DateFig>{fmt.dayNear(start)}</DateFig> }} />
              </span>
            )}
          </span>
        </section>
        {first.buddy !== null && (
          <section className="pd-fw-card">
            <PersonTile name={text(first.buddy["name"]) ?? ""} tint={text(first.buddy["tint"])} size={44} />
            <span className="pd-sk-grow">
              <span className="pd-me-eyebrow">{t("me.first.buddy")}</span>
              <span className="pd-fw-buddy">
                <Latin>{text(first.buddy["name"]) ?? ""}</Latin>
              </span>
              {first.buddyJob !== null && <span className="pd-fw-buddy-job">{first.buddyJob}</span>}
              <span className="pd-fw-buddy-b">{t("me.first.buddyB", { name: text(first.buddy["preferred_name"]) ?? (text(first.buddy["name"]) ?? "").split(" ")[0] ?? "" })}</span>
            </span>
          </section>
        )}
      </div>
      {taskGroups(first.tasks).map((g) => (
        <section key={g.name} className="pd-fw-group">
          <h2 className="pd-fw-gh">
            <Latin>{g.name}</Latin>
            <span className="pd-fw-gn">
              {g.tasks.filter(isDone).length}/{g.tasks.length}
            </span>
          </h2>
          {g.tasks.map((task) => {
            const title = text(task["title"]) ?? "";
            const finished = isDone(task);
            const own = isMine(task, userId);
            return (
              <div key={String(task.id)} className="pd-fw-task">
                {own && !finished ? (
                  // A person's own task gets a real checkbox (P1b-F34).
                  <button type="button" className="pd-fw-box" aria-label={t("me.first.tick", { title })} disabled={busy} onClick={() => void tick(task)} />
                ) : (
                  <span aria-hidden="true" className={`pd-fw-box${finished ? " pd-fw-box--done" : ""}`}>
                    {finished && <Icon name="check" size={12} />}
                  </span>
                )}
                <span className="pd-sk-grow">
                  <span className={`pd-fw-title${finished ? " pd-fw-title--done" : ""}`} dir="auto">
                    {title}
                  </span>
                  <span className="pd-fw-meta">
                    <span className="pd-fw-when">{finished ? t("me.first.doneOn", { date: fmt.dayNear(task["done_at"]) }) : t("me.first.due", { date: fmt.dayNear(task["due_on"]) })}</span>
                    <span>{own ? t("me.first.yours") : t("me.first.theirs")}</span>
                  </span>
                </span>
              </div>
            );
          })}
        </section>
      ))}
      <p className="pd-fw-more">
        <Icon name="lock" size={14} />
        {t("me.first.more")}
      </p>
    </div>
  );
}
