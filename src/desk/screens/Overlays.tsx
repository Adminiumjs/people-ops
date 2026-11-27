/**
 * Sheets over the current screen, opened through the store's `overlay`.
 * Each sheet reads what it needs when it opens.
 */
import { useDesk } from "../store.ts";
import { SickSheet } from "./sick/SickSheet.tsx";
import { BalanceSheet } from "./timeoff/BalanceSheet.tsx";

export function OverlayHost() {
  const overlay = useDesk((s) => s.overlay);
  if (overlay === null) return null;
  return overlay.kind === "balance" ? <BalanceSheet /> : <SickSheet />;
}
