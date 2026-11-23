/** The screens that stand in for a page. */
import { useDeskT } from "../i18n/index.ts";

export function LoadingScreen() {
  return <div aria-busy="true" />;
}
export function UnlinkedScreen() {
  const t = useDeskT();
  return <main>{t("status.unlinked")}</main>;
}
export function OfflineScreen(_: { busy: boolean; stillOff: boolean; onRetry: () => void }) {
  const t = useDeskT();
  return <main role="alert">{t("status.offline")}</main>;
}
export function NoAccessScreen(_: { joiner: boolean }) {
  const t = useDeskT();
  return <div>{t("status.noAccess")}</div>;
}
export function NotFoundScreen() {
  const t = useDeskT();
  return <div>{t("status.notFound")}</div>;
}
