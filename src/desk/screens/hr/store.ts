/**
 * What the HR screens keep between screens on this page: the slips handed
 * out and not yet printed. A slip's code is a way in, so it is never stored
 * anywhere else and goes when the page does.
 */
import { create } from "zustand";

import type { SlipCard } from "./people/model.ts";

export interface HrState {
  slips: SlipCard[];
  /** People's own read, counted, for its top line. */
  people: { count: number; places: number } | null;
  /** Leave rules' groups, counted, for its top line. */
  groups: number | null;
  /** The year Close the year and its notices log are about; null until HR picks one. */
  closeYear: number | null;
  /** What Recount opens with when another screen sends HR there (a pattern just changed). */
  recountAsk: { kind: "recount" | "terms"; reason: string } | null;
  /** Company documents' policies and the confidential area's documents, counted, for their top lines. */
  docs: number | null;
  confidential: number | null;
  /** Whose leaving Someone is leaving is about: picked on People. */
  leaving: string | null;
  /** Which of Import's three steps is open. */
  importStep: 1 | 2 | 3;
  /** Whom Add a person opens Bring back for: picked on People's sheet once their access has ended (S38 c). */
  bringBack: string | null;
  /** The go-live day Get started just saved on settings, so Import's step 2 opens on it before it reads settings. */
  goLive: string | null;
  /** Get started's steps done, for its top line. */
  startDone: number | null;
  /** Places and days' places, counted, for its top line. */
  places: number | null;
  /** Organisation's departments and positions, counted, for its top line. */
  org: { departments: number; positions: number } | null;
  /** Follow-ups' lines that want a look, for its top line. */
  followUps: number | null;
}

export const useHr = create<HrState>(() => ({ slips: [], people: null, groups: null, closeYear: null, recountAsk: null, docs: null, confidential: null, leaving: null, importStep: 1, bringBack: null, goLive: null, startDone: null, places: null, org: null, followUps: null }));

/** A slip for a person replaces any earlier one of theirs: only the newest code works. */
export function keepSlip(slip: SlipCard): void {
  useHr.setState((s) => ({ slips: [...s.slips.filter((one) => one.row !== slip.row), slip] }));
}

export function clearSlips(): void {
  useHr.setState({ slips: [] });
}
