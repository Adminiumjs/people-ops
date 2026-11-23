/**
 * Sheets over the current screen, opened through the store's `overlay`.
 *
 * PLACEHOLDER: the "I'm off sick" sheet (E26-E29) is built by its own group. It
 * replaces `SickSheet` here, and reads `reportId` to tell a first report (E26)
 * from "still off?" on a report already running (E28). Nothing is sent from here.
 */
import { useId } from "react";

import { useDeskT } from "../i18n/index.ts";
import { closeOverlay, useDesk, type DeskOverlay } from "../store.ts";
import { Sheet } from "../ui.tsx";

function SickSheet(_props: { overlay: Extract<DeskOverlay, { kind: "sick" }> }) {
  const t = useDeskT();
  const id = useId();
  return (
    <Sheet labelledBy={id} onClose={closeOverlay}>
      <h2 id={id} className="pd-st-title">
        {t("home.btn.sick")}
      </h2>
      <p className="pd-soon">{t("shell.soon")}</p>
      <button type="button" className="pd-st-btn" onClick={closeOverlay}>
        {t("shell.close")}
      </button>
    </Sheet>
  );
}

export function OverlayHost() {
  const overlay = useDesk((s) => s.overlay);
  if (overlay === null) return null;
  return <SickSheet overlay={overlay} />;
}
