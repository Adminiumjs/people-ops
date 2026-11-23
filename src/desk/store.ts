/**
 * The desk's screen state: which screen is open, who the session resolved to,
 * and the toasts. Rows are not kept here: each screen reads its own through
 * the door, and nothing here holds a figure.
 */
import { create } from "zustand";

import type { Me } from "./door.ts";
import type { NavView } from "./nav.ts";

/** A screen, or `notfound` for an address no screen answers (E08). */
export type View = NavView | "notfound";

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

export interface DeskState {
  /** Null until the address or the person picks one: the person's own first screen. */
  view: View | null;
  session: Session;
  toasts: Toast[];
  /** What the one polite live region last said. */
  said: string;
  theme: "light" | "dark" | null;
}

export const useDesk = create<DeskState>(() => ({
  view: null,
  session: { kind: "loading" },
  toasts: [],
  said: "",
  theme: null,
}));

export function go(view: View): void {
  useDesk.setState({ view });
}

/** The view the address bar reflects. Empty until there is one, so the first screen doesn't rewrite the URL. */
export const currentView = (): string => useDesk.getState().view ?? "";

export function say(text: string): void {
  useDesk.setState({ said: text });
}

let toastId = 0;

/** A toast that goes by itself after a few seconds; it is said once, in the live region. */
export function toast(text: string, tone: Toast["tone"] = "pos"): void {
  toastId += 1;
  const id = toastId;
  useDesk.setState((s) => ({ toasts: [...s.toasts, { id, tone, text }], said: text }));
  setTimeout(() => useDesk.setState((s) => ({ toasts: s.toasts.filter((one) => one.id !== id) })), 4_500);
}
