/**
 * Sheets over the current screen, opened through the store's `overlay`.
 * Each sheet reads what it needs when it opens.
 */
import { useDesk } from "../store.ts";
import { PersonSheet } from "./People.tsx";
import { SickSheet } from "./sick/SickSheet.tsx";
import { BalanceSheet } from "./timeoff/BalanceSheet.tsx";

export function OverlayHost() {
  const overlay = useDesk((s) => s.overlay);
  if (overlay === null) return null;
  if (overlay.kind === "balance") return <BalanceSheet />;
  if (overlay.kind === "person") return <PersonSheet key={overlay.id} id={overlay.id} />;
  return <SickSheet />;
}
