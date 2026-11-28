/**
 * Home's cards (comp 255-371). Each takes what it draws as props, so a card can
 * be rendered from a known answer. A figure is one Adminium sent: mono wherever
 * it sits, including inside a sentence (P1a-F16).
 */
import { Fragment, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { useI18n } from "../../../i18n/index.tsx";
import { useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { DateFig, Fig, Icon, Latin, PersonTile } from "../../ui.tsx";
import { text, type Id, type Row } from "../../wire.ts";
import { balanceLine, listSeparator, nextStatus, requestCode, weekdayName, type BalanceView, type NoticeView, type PatternView, type PolicyToRead, type ToldWho } from "./model.ts";
import { pressSeen, type AwayTile } from "./reads.ts";

/** A sentence with parts of it drawn as elements: `{name}` blanks are filled from `fill`. */
export function Rich({ words, fill }: { words: string; fill: Record<string, ReactNode> }) {
  return (
    <>
      {words.split(/(\{\w+\})/).map((part, index) => {
        const blank = /^\{(\w+)\}$/.exec(part)?.[1];
        return <Fragment key={index}>{blank !== undefined && blank in fill ? fill[blank] : part}</Fragment>;
      })}
    </>
  );
}

/** A section whose read failed: said in its own card, with the same words as E06. */
export function SectionFailed({ onRetry }: { onRetry: () => void }) {
  const t = useDeskT();
  return (
    <div className="pd-h-empty" role="alert">
      <span className="pd-h-ic pd-h-ic--muted">
        <Icon name="cloud-off" size={17} />
      </span>
      <span className="pd-h-grow pd-h-empty-title">{t("status.offline")}</span>
      <button type="button" className="pd-h-btn" onClick={onRetry}>
        {t("status.tryAgain")}
      </button>
    </div>
  );
}

export function Empty({ icon, tone, title, body, inset = false }: { icon: string; tone: "pos" | "muted"; title: string; body: string; inset?: boolean }) {
  return (
    <div className={`pd-h-empty${inset ? " pd-h-empty--inset" : ""}`}>
      <span className={`pd-h-ic pd-h-ic--${tone}`}>
        <Icon name={icon} size={17} />
      </span>
      <span>
        <span className="pd-h-empty-title">{title}</span>
        <span className="pd-h-empty-body">{body}</span>
      </span>
    </div>
  );
}

// ── S51 M3: a sign-in somebody at work issued ──────────────────────────────

/**
 * "HR issued a sign-in for you on <date>": shown until the person dismisses it,
 * on every Home they open. A dismiss that fails keeps the notice, and says so.
 */
export function SignInIssued({ at, onDismiss }: { at: number; onDismiss: () => Promise<void> }) {
  const t = useDeskT();
  const fmt = useFmt();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const dismiss = () => {
    setBusy(true);
    onDismiss()
      .then(() => say(t("home.issued.gone")))
      .catch(() => toast(t("shell.failed"), "danger"))
      .finally(() => setBusy(false));
  };
  return (
    <section aria-labelledby={id} className="pd-h-issued" role="note">
      <Icon name="key-round" size={18} />
      <div className="pd-h-grow">
        <h2 id={id} className="pd-h-issued-title">
          <Rich words={t("home.issued.title")} fill={{ date: <DateFig>{fmt.date(at)}</DateFig> }} />
        </h2>
        <p className="pd-h-issued-body">{t("home.issued.body")}</p>
      </div>
      <button type="button" className="pd-h-btn" disabled={busy} onClick={dismiss}>
        {t("home.issued.dismiss")}
      </button>
    </section>
  );
}

// ── E11: off sick today ─────────────────────────────────────────────────────

const REPORTED: Record<"manager" | "hr" | "none", DeskKey> = { manager: "home.sick.reportedManager", hr: "home.sick.reportedHr", none: "home.sick.reported" };

export function SickCard({ reportedAt, told, busy, onBack }: { reportedAt: unknown; told: ToldWho; busy: boolean; onBack: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const id = useId();
  return (
    <section aria-labelledby={id} className="pd-h-card pd-h-stack">
      <div className="pd-h-head">
        <span className="pd-h-ic pd-h-ic--sick">
          <Icon name="thermometer" size={19} />
        </span>
        <div className="pd-h-grow">
          <h2 id={id} className="pd-h-sick-title">
            {t("home.sick.today")}
          </h2>
          <p className="pd-h-sick-line">
            <Rich words={t(REPORTED[told ?? "none"])} fill={{ time: <Fig>{fmt.time(reportedAt)}</Fig> }} />
          </p>
        </div>
      </div>
      <p className="pd-h-sick-next">{t("home.sick.tomorrow")}</p>
      <button type="button" className="pd-h-back" disabled={busy} onClick={onBack}>
        <Icon name="sun" size={16} />
        {t("home.sick.back")}
      </button>
    </section>
  );
}

// ── Needs you ───────────────────────────────────────────────────────────────

export function NeedRow({ icon, title, meta, metaLang, onClick }: { icon: string; title: ReactNode; meta: ReactNode; metaLang?: string; onClick: () => void }) {
  return (
    <button type="button" className="pd-h-row" onClick={onClick}>
      <span className="pd-h-ic pd-h-ic--accent">
        <Icon name={icon} size={17} />
      </span>
      <span className="pd-h-grow">
        <span className="pd-h-row-title">{title}</span>
        <span className="pd-h-row-meta" lang={metaLang} dir={metaLang === undefined ? undefined : "auto"}>
          {meta}
        </span>
      </span>
      <span className="pd-h-chev">
        <Icon name="chevron-right" size={16} flip />
      </span>
    </button>
  );
}

/** A reminder's words, from today's server figure. A lot that cannot lapse gets no date (BN-08). */
function ReminderWords({ notice }: { notice: Extract<NoticeView, { sent: false }> }) {
  const t = useDeskT();
  const fmt = useFmt();
  const fill = { units: <DateFig>{fmt.units(notice.left)}</DateFig>, year: <Fig>{notice.year}</Fig>, date: <DateFig>{fmt.dayNear(notice.until)}</DateFig> };
  return <Rich words={t(notice.until === null ? "home.notice.bodyNoDate" : "home.notice.body")} fill={fill} />;
}

const noticeTitle = (t: ReturnType<typeof useDeskT>, year: number) => <Rich words={t("home.needs.notice")} fill={{ year: <Fig>{year}</Fig> }} />;

/** E10. A sent notice is its stored words, in their language, with the day it went. */
export function NoticeCard({ notice, seenOn, busy, onBook, onSeen }: { notice: NoticeView; seenOn: number | null; busy: boolean; onBook: () => void; onSeen: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  return (
    <div className="pd-h-card pd-h-stack">
      <div className="pd-h-head">
        <span className="pd-h-ic pd-h-ic--accent">
          <Icon name="calendar-clock" size={17} />
        </span>
        <div className="pd-h-grow">
          <h3 className="pd-h-notice-title">{noticeTitle(t, notice.year)}</h3>
          {notice.sent ? (
            <>
              <p className="pd-h-notice-body" lang={notice.language ?? undefined} dir="auto">
                {notice.text}
              </p>
              <p className="pd-h-notice-sent">
                <Rich words={t("home.notice.sentOn")} fill={{ date: <DateFig>{fmt.dayNear(notice.sentAt)}</DateFig> }} />
              </p>
            </>
          ) : (
            <p className="pd-h-notice-body">
              <ReminderWords notice={notice} />
            </p>
          )}
        </div>
      </div>
      {seenOn !== null && (
        <p className="pd-h-seen">
          <Icon name="check" size={14} />
          <span>
            <Rich words={t("home.notice.seenDone")} fill={{ date: <DateFig>{fmt.dayNear(seenOn)}</DateFig> }} />
          </span>
        </p>
      )}
      <div className="pd-h-actions">
        <button type="button" className="pd-h-btn pd-h-btn--primary" onClick={onBook}>
          {t("home.notice.book")}
        </button>
        {seenOn === null && (
          <button type="button" className="pd-h-btn" disabled={busy} onClick={onSeen}>
            {t("home.notice.seen")}
          </button>
        )}
      </div>
    </div>
  );
}

export function NeedsSection({ policies, notices, clear, onPolicy, onBook, queue, weekly }: { policies: readonly PolicyToRead[]; notices: readonly NoticeView[]; clear: boolean; onPolicy: () => void; onBook: () => void; queue?: ReactNode; weekly?: ReactNode }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [opened, setOpened] = useState<readonly Id[]>([]);
  const [seen, setSeen] = useState<Readonly<Record<string, number>>>({});

  const onSeen = async (notice: NoticeView) => {
    const pressed = await run((d) => pressSeen(d, notice));
    if (pressed?.outcome === "seen") {
      const { at } = pressed;
      setSeen((held) => ({ ...held, [String(notice.id)]: at }));
      say(t("home.notice.seenDone", { date: fmt.dayNear(at) }));
    } else if (pressed?.outcome === "dismissed") {
      // The card is gone, so focus moves to what is still there.
      heading.current?.focus();
      say(t("home.notice.dismissed"));
    } else if (pressed?.outcome === "refused") {
      toast(t("home.notice.notSaved"), "danger");
    }
  };

  return (
    <section aria-labelledby={id} className="pd-h-needs">
      <h2 id={id} ref={heading} tabIndex={-1} className="pd-h-eyebrow">
        {t("home.needs")}
      </h2>
      {queue}
      {weekly}
      {policies.map((p) => (
        <NeedRow
          key={String(p.versionId)}
          icon="book-open"
          title={t("home.needs.policy", { title: p.title })}
          meta={<Rich words={t("home.needs.policyMeta")} fill={{ v: <Fig>{p.version}</Fig>, date: <DateFig>{fmt.dayNear(p.publishedOn)}</DateFig> }} />}
          onClick={onPolicy}
        />
      ))}
      {notices.map((notice) =>
        opened.includes(notice.id) ? (
          <NoticeCard key={String(notice.id)} notice={notice} seenOn={seen[String(notice.id)] ?? null} busy={busy} onBook={onBook} onSeen={() => void onSeen(notice)} />
        ) : (
          <NeedRow
            key={String(notice.id)}
            icon="calendar-clock"
            title={noticeTitle(t, notice.year)}
            meta={notice.sent ? notice.text : <ReminderWords notice={notice} />}
            {...(notice.sent && notice.language !== null ? { metaLang: notice.language } : {})}
            onClick={() => setOpened((held) => [...held, notice.id])}
          />
        ),
      )}
      {clear && <Empty icon="check-check" tone="pos" title={t("home.queue")} body={t("home.queue.body")} />}
    </section>
  );
}

// ── balances ────────────────────────────────────────────────────────────────

const TINTS: Record<string, string> = { annual: "var(--lt-annual)", toil: "var(--lt-volunteer)" };

function balanceTitle(t: ReturnType<typeof useDeskT>, b: BalanceView, typeName: string | null): ReactNode {
  const year = <Fig>{b.year}</Fig>;
  if (b.code === "annual") return <Rich words={t("home.bal.annual")} fill={{ year }} />;
  if (b.code === "toil") return <Rich words={t("home.bal.toil")} fill={{ year }} />;
  return <Rich words={t("home.bal.other")} fill={{ name: <Latin>{typeName ?? b.code}</Latin>, year }} />;
}

export function patternWords(pattern: PatternView, locale: string): string {
  return "name" in pattern ? pattern.name : pattern.days.map((day) => weekdayName(day, locale)).join(listSeparator(locale));
}

export function BalanceCard({ b, typeName, pattern, onWhy }: { b: BalanceView; typeName: string | null; pattern: PatternView | null; onWhy: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { locale } = useI18n();
  const figure = (units: number) => <DateFig>{fmt.units(units)}</DateFig>;
  const line = balanceLine(b);
  const key: DeskKey = line === "taken" ? "home.bal.taken" : line === "booked" ? "home.bal.booked" : "home.bal.all";
  const tint = { "--pd-c": TINTS[b.code] ?? "var(--fg-subtle)" } as CSSProperties;
  const ofWords = t("home.bal.of", { total: fmt.units(b.total) });
  const segment = (kind: string, units: number) => (units > 0 ? <span key={kind} className={`pd-h-seg pd-h-seg--${kind}`} style={{ flex: `${String(units)} 0 0` }} /> : null);
  return (
    <section className="pd-h-card pd-h-bal" style={tint}>
      <h3 className="pd-h-bal-title">
        <span aria-hidden="true" className="pd-h-dot" />
        <span>{balanceTitle(t, b, typeName)}</span>
      </h3>
      <div className="pd-h-bal-figure">
        <span className="pd-h-bal-left">{fmt.units(b.left)}</span>
        <span className="pd-h-bal-of">
          <Rich words={t("home.bal.of")} fill={{ total: figure(b.total) }} />
        </span>
      </div>
      <div role="img" aria-label={`${fmt.units(b.left)} ${ofWords}`} className="pd-h-bar">
        {segment("taken", b.taken)}
        {segment("booked", b.booked)}
        {segment("pending", b.pending)}
        {segment("left", b.left)}
      </div>
      <p className="pd-h-bal-line">
        <Rich words={t(key)} fill={{ granted: figure(b.total), year: <Fig>{b.year}</Fig>, taken: figure(b.taken), booked: figure(b.booked), pending: figure(b.pending) }} />
      </p>
      {pattern !== null && <p className="pd-h-bal-line">{t("home.bal.pattern", { pattern: patternWords(pattern, locale) })}</p>}
      <button type="button" className="pd-h-why" onClick={onWhy}>
        {t("home.bal.why")}
        <Icon name="chevron-right" size={14} flip />
      </button>
    </section>
  );
}

// ── next time off ───────────────────────────────────────────────────────────

export function NextBody({ row }: { row: Row | null }) {
  const t = useDeskT();
  const fmt = useFmt();
  if (row === null) return <Empty inset icon="tent-tree" tone="muted" title={t("home.next.none")} body={t("home.next.noneBody")} />;
  const status = nextStatus(row);
  return (
    <div>
      <div className="pd-h-next-day">{fmt.dayNear(row["first_day"])}</div>
      <div className="pd-h-next-range">
        <Rich words={t("home.next.range")} fill={{ from: fmt.dayNear(row["first_day"]), to: fmt.dayNear(row["last_day"]) }} />
      </div>
      <div className="pd-h-chips">
        <span className="pd-h-pill pd-h-pill--units">{fmt.units(row["units"])}</span>
        <span className={`pd-h-pill pd-h-pill--${status}`}>{t(`home.state.${status}`)}</span>
        <span dir="ltr" className="pd-h-code">
          {requestCode(row)}
        </span>
      </div>
    </div>
  );
}

// ── away today ──────────────────────────────────────────────────────────────

/** A tile, a name and "Away". There is no type, no return date and no note to draw (BN-01, D5, R1). */
export function AwayBody({ refused, tiles }: { refused: boolean; tiles: readonly AwayTile[] }) {
  const t = useDeskT();
  if (tiles.length === 0) return refused ? null : <Empty inset icon="users" tone="pos" title={t("home.away.full")} body={t("home.away.fullBody")} />;
  return (
    <ul className="pd-h-away">
      {tiles.map((one) => (
        <li key={one.id} className="pd-h-away-item">
          <PersonTile name={one.name} tint={one.tint} size={34} />
          <span>
            <span className="pd-h-away-name">
              <Latin>{one.name}</Latin>
            </span>
            <span className="pd-h-away-label">{t("home.away.label")}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Whichever name the person goes by. */
export const firstNameOf = (employee: Row): string => text(employee["preferred_name"]) ?? (text(employee["name"]) ?? "").trim().split(/\s+/)[0] ?? "";
