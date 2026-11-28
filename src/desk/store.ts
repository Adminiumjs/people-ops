/**
 * The desk's screen state: which screen is open, who the session resolved to,
 * and the toasts. Rows are not kept here: each screen reads its own through
 * the door, and nothing here holds a figure.
 */
import { create } from "zustand";

import type { Me } from "./door.ts";
import type { NavView } from "./nav.ts";
import type { SentRecord } from "./screens/request/model.ts";
import type { Id } from "./wire.ts";

/** A screen, `item` for one request's own address (S31), or `notfound` for an address no screen answers (E08). */
export type View = NavView | "item" | "notfound";

export type Session =
  | { kind: "loading" }
  | { kind: "unlinked" }
  /** Nothing is drawn but the failure. `retrying` is a press in flight; `stillOff` that one came back with no answer. */
  | { kind: "failed"; retrying: boolean; stillOff: boolean }
  | { kind: "ready"; me: Me };

export interface Toast {
  id: number;
  tone: "pos" | "warn" | "danger";
  text: string;
}

/**
 * A sheet over the current screen. `sick` is "I'm off sick": `reportId` is the
 * report running today, if there is one, so the sheet can ask "still off?".
 */
export type DeskOverlay = { kind: "sick"; reportId: Id | null } | { kind: "balance" } | { kind: "person"; id: string } | { kind: "ask" } | { kind: "doc"; id: string };

export interface DeskState {
  /** Null until the address or the person picks one: the person's own first screen. */
  view: View | null;
  session: Session;
  toasts: Toast[];
  /** What the one polite live region last said. */
  said: string;
  /** Counts each saying, so the same words said twice are announced twice (the region's node is new). */
  saidN: number;
  theme: "light" | "dark" | null;
  overlay: DeskOverlay | null;
  /** Unsent reminders put away on this page. Never sent anywhere: a sent notice is not affected. */
  dismissed: string[];
  /** The request just sent, as the server answered it: what the Sent screen draws (F10). */
  sent: SentRecord | null;
  /** Bumped by a write made outside a screen (a sheet): the screen under it reads again. */
  stamp: number;
  /** The month the calendar shows, `YYYY-MM`, for the top line. */
  calMonth: string | null;
  /** Welcome (E04) was finished on this page. */
  welcomed: boolean;
  /** The request the Decide screen opens on (T06). Not in the address: a reload goes back to Approvals. */
  deciding: string | null;
  /** The limit Contested days opens on. */
  contested: string | null;
  /** The request `time-off/<id>` names, and the menu item it lights once its card says whose it is. */
  opening: { id: string; lights: NavView | null } | null;
  /** What waits for this person, as the queue's first page counted it: the menu's badge. */
  badge: string | null;
}

export const useDesk = create<DeskState>(() => ({
  view: null,
  session: { kind: "loading" },
  toasts: [],
  said: "",
  saidN: 0,
  theme: null,
  overlay: null,
  dismissed: [],
  sent: null,
  stamp: 0,
  calMonth: null,
  welcomed: false,
  deciding: null,
  contested: null,
  opening: null,
  badge: null,
}));

/** Opens one request at its own address (`time-off/<id>`). */
export function openRequest(id: string): void {
  useDesk.setState({ opening: { id, lights: null }, view: "item" });
}

/** Opens one request on the Decide screen. */
export function openDecide(id: string): void {
  useDesk.setState({ deciding: id, view: "decide" });
}

export function openContested(limitId: string): void {
  useDesk.setState({ contested: limitId, view: "contested" });
}

/** A sheet wrote something: the screen under it reads its rows again. */
export function wrote(): void {
  useDesk.setState((s) => ({ stamp: s.stamp + 1 }));
}

export function go(view: View): void {
  useDesk.setState({ view });
}

export function openOverlay(overlay: DeskOverlay): void {
  useDesk.setState({ overlay });
}

export function closeOverlay(): void {
  useDesk.setState({ overlay: null });
}

export function dismissReminder(id: string): void {
  useDesk.setState((s) => (s.dismissed.includes(id) ? s : { dismissed: [...s.dismissed, id] }));
}

/** The view the address bar reflects. Empty until there is one, so the first screen doesn't rewrite the URL. */
export const currentView = (): string => useDesk.getState().view ?? "";

export function say(text: string): void {
  useDesk.setState((s) => ({ said: text, saidN: s.saidN + 1 }));
}

let toastId = 0;

/** A toast that goes by itself after a few seconds; it is said once, in the live region. */
export function toast(text: string, tone: Toast["tone"] = "pos"): void {
  toastId += 1;
  const id = toastId;
  useDesk.setState((s) => ({ toasts: [...s.toasts, { id, tone, text }], said: text, saidN: s.saidN + 1 }));
  setTimeout(() => useDesk.setState((s) => ({ toasts: s.toasts.filter((one) => one.id !== id) })), 4_500);
}
