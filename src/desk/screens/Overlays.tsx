/**
 * Sheets over the current screen, opened through the store's `overlay`.
 * Each sheet reads what it needs when it opens.
 */
import { useDesk } from "../store.ts";
import { DocSheet } from "./Documents.tsx";
import { AskSheet } from "./Me.tsx";
import { PersonSheet } from "./People.tsx";
import { SickSheet } from "./sick/SickSheet.tsx";
import { BalanceSheet } from "./timeoff/BalanceSheet.tsx";

export function OverlayHost() {
  const overlay = useDesk((s) => s.overlay);
  if (overlay === null) return null;
  if (overlay.kind === "balance") return <BalanceSheet />;
  if (overlay.kind === "person") return <PersonSheet key={overlay.id} id={overlay.id} />;
  if (overlay.kind === "ask") return <AskSheet />;
  if (overlay.kind === "doc") return <DocSheet id={overlay.id} />;
  return <SickSheet />;
}
