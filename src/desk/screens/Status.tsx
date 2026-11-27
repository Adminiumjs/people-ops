/**
 * The screens that stand in for a page (comp 96-112, 203-214, 906-925):
 * loading, E05 not linked, E06 can't reach, E07 no access and E08 not found.
 * E05 and E06 are bare: there is no person to draw a menu for. E07 and E08 sit
 * inside the chrome.
 *
 * E06 shows nothing but itself. There is no sample data to fall back on.
 */
import { useId, type ReactNode } from "react";

import { useSignOut } from "../env.tsx";
import { useDeskT } from "../i18n/index.ts";
import { Icon, Skeleton } from "../ui.tsx";

export function LoadingScreen() {
  const t = useDeskT();
  return (
    <div className="pd-loading" role="status" aria-busy="true" aria-label={t("shell.loading")}>
      <div className="pd-skel pd-skel--title" />
      <Skeleton height={140} />
      <Skeleton height={200} />
    </div>
  );
}

function StatusIcon({ name }: { name: string }) {
  return (
    <span className="pd-st-icon">
      <Icon name={name} size={24} />
    </span>
  );
}

function Bare({ icon, title, body, action, onAction, busy = false, note = "", alert = false }: { icon: string; title: string; body: string; action: string; onAction: () => void; busy?: boolean; note?: string; alert?: boolean }) {
  const noteId = useId();
  return (
    <div className="pd-bare">
      <div className="pd-bare-inner">
        <main className="pd-st pd-st--bare" role={alert ? "alert" : undefined}>
          <StatusIcon name={icon} />
          <h1 className="pd-st-title">{title}</h1>
          <p className="pd-st-body">{body}</p>
          <button type="button" className="pd-st-btn" disabled={busy} aria-describedby={noteId} onClick={onAction}>
            {action}
          </button>
          <p id={noteId} role="status" className="pd-st-note">
            {note}
          </p>
        </main>
      </div>
    </div>
  );
}

/** E05: this account has no `employees` row. */
export function UnlinkedScreen() {
  const t = useDeskT();
  const signOut = useSignOut();
  return <Bare icon="link-2-off" title={t("status.unlinked")} body={t("status.unlinked.body")} action={t("shell.signOut")} onAction={() => void signOut()} />;
}

/** E06: a read failed. `stillOff` is said only because the desk really does keep trying (`env.tsx`). */
export function OfflineScreen({ busy, stillOff, onRetry }: { busy: boolean; stillOff: boolean; onRetry: () => void }) {
  const t = useDeskT();
  return <Bare alert icon="cloud-off" title={t("status.offline")} body={t("status.offline.body")} action={t(busy ? "status.retrying" : "status.tryAgain")} onAction={onRetry} busy={busy} note={stillOff ? t("status.stillOff") : ""} />;
}

function Inner({ icon, code, title, body, action, onAction }: { icon: string; code?: ReactNode; title: string; body: string; action: string; onAction: () => void }) {
  return (
    <div className="pd-st pd-st--inner">
      <StatusIcon name={icon} />
      {code !== undefined && <span className="pd-st-code">{code}</span>}
      <h2 className="pd-st-title">{title}</h2>
      <p className="pd-st-body">{body}</p>
      <button type="button" className="pd-st-btn" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

/**
 * E07. A joiner has no Home to go back to, and "ask HR" is the wrong answer when
 * the answer is their start date: they are told the page opens on their first
 * day, and sent to My first weeks (P1a-F22).
 */
export function NoAccessScreen({ joiner, startDay, onHome }: { joiner: boolean; startDay: string | null; onHome: () => void }) {
  const t = useDeskT();
  if (joiner) {
    return <Inner icon="lock" title={t("status.joiner")} body={startDay === null ? t("status.joiner.bodyNoDate") : t("status.joiner.body", { date: startDay })} action={t("status.joiner.action")} onAction={onHome} />;
  }
  return <Inner icon="lock" title={t("status.noAccess")} body={t("status.noAccess.body")} action={t("status.backHome")} onAction={onHome} />;
}

/** E08. A joiner's way back is My first weeks, for the same reason as E07. */
export function NotFoundScreen({ joiner, onHome }: { joiner: boolean; onHome: () => void }) {
  const t = useDeskT();
  return <Inner icon="clock-4" code="404" title={t("status.notFound")} body={t("status.notFound.body")} action={t(joiner ? "status.joiner.action" : "status.backHome")} onAction={onHome} />;
}

/** A screen's own read failed: the same words as E06, inside the chrome. */
export function CantReach({ onRetry }: { onRetry: () => void }) {
  const t = useDeskT();
  return (
    <div role="alert">
      <Inner icon="cloud-off" title={t("status.offline")} body={t("status.offline.body")} action={t("status.tryAgain")} onAction={onRetry} />
    </div>
  );
}
