/**
 * What every desk screen reaches through React: the door into Adminium, the
 * person the session resolved to, and the hooks that read rows and run a write.
 *
 * A failed read is said plainly and shows nothing else. There is no sample data
 * to fall back on, anywhere in a shipped bundle.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type DependencyList, type ReactNode } from "react";

import type { DeskDoor, Me } from "./door.ts";
import { useDeskT } from "./i18n/index.ts";
import { toast, useDesk } from "./store.ts";
import { isApiError } from "./wire.ts";

export interface DeskEnv {
  door: DeskDoor;
  /** Where the desk goes once its person signed out; `idle` when a shared device went untouched (E41). */
  signedOut?: (why?: "idle") => void;
}

const Ctx = createContext<DeskEnv | null>(null);

export function DeskProvider({ env, children }: { env: DeskEnv; children: ReactNode }) {
  return <Ctx.Provider value={env}>{children}</Ctx.Provider>;
}

export function useEnv(): DeskEnv {
  const env = useContext(Ctx);
  if (env === null) throw new Error("useEnv() outside <DeskProvider>");
  return env;
}

/** The signed-in person. The shell renders screens only once there is one. */
export function useMe(): Me {
  const session = useDesk((s) => s.session);
  if (session.kind !== "ready") throw new Error("useMe() before the session resolved");
  return session.me;
}

/** The sections the company switched off in Settings (S45); none before the session resolves. */
export function useOff(): readonly string[] {
  const session = useDesk((s) => s.session);
  return session.kind === "ready" ? (session.me.off ?? []) : [];
}

/** How often the desk tries again by itself while it can't reach Adminium. */
export const RETRY_MS = 30_000;

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let latest = 0;

function clearRetry(): void {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

async function resolveSession(door: DeskDoor, pressed: boolean): Promise<void> {
  latest += 1;
  const mine = latest;
  clearRetry();
  try {
    const standing = await door.standing();
    if (mine !== latest) return;
    useDesk.setState({ session: standing.state === "linked" ? { kind: "ready", me: standing.me } : { kind: "unlinked" } });
  } catch {
    if (mine !== latest) return;
    const was = useDesk.getState().session;
    useDesk.setState({ session: { kind: "failed", retrying: false, stillOff: pressed || (was.kind === "failed" && was.stillOff) } });
    // The words say we keep trying in the background, so we do (P1a §3).
    retryTimer = setTimeout(() => void resolveSession(door, false), RETRY_MS);
  }
}

/** The first read: who this account is. Every later screen stands on it. */
export const startSession = (door: DeskDoor): Promise<void> => resolveSession(door, false);

/** "Try again" on E06. */
export function retrySession(door: DeskDoor): Promise<void> {
  useDesk.setState({ session: { kind: "failed", retrying: true, stillOff: false } });
  return resolveSession(door, true);
}

export type Read<T> = { state: "loading" } | { state: "failed" } | { state: "ready"; value: T };

/**
 * A read's answer as a promise, whatever the read does: one that throws before
 * it returns a promise (a desk with no HR door, say) is a failed read, drawn
 * as "can't reach", never a page error.
 */
export function attempt<T>(read: (door: DeskDoor) => Promise<T>, door: DeskDoor): Promise<T> {
  try {
    return Promise.resolve(read(door));
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

/**
 * A screen's own read through the door: loading, ready, or failed (the screen
 * shows <CantReach />, never a guess). `reload` reads again, and an older answer
 * arriving late is dropped.
 */
export function useRead<T>(read: (door: DeskDoor) => Promise<T>, deps: DependencyList): Read<T> & { reload: () => void } {
  const { door } = useEnv();
  const [state, setState] = useState<Read<T>>({ state: "loading" });
  const turn = useRef(0);
  const reader = useRef(read);
  reader.current = read;
  const reload = useCallback(() => {
    turn.current += 1;
    const mine = turn.current;
    attempt(reader.current, door).then(
      (value) => mine === turn.current && setState({ state: "ready", value }),
      () => mine === turn.current && setState({ state: "failed" }),
    );
  }, [door]);
  useEffect(() => {
    setState({ state: "loading" });
    reload();
  }, [reload, ...deps]);
  return { ...state, reload };
}

/**
 * A write as a screen runs it: `busy` while it is on. A throw (a lost session,
 * a server that didn't answer) is said in a toast. A leave verb's refusal is a
 * value the screen reads and words itself.
 */
export function useRun(): { busy: boolean; run: <T>(work: (door: DeskDoor) => Promise<T>) => Promise<T | undefined> } {
  const { door } = useEnv();
  const t = useDeskT();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(work: (door: DeskDoor) => Promise<T>): Promise<T | undefined> => {
      setBusy(true);
      try {
        return await work(door);
      } catch (error) {
        // The website's demo answers every save so: nothing is saved, and it says so (T08).
        if (isApiError(error) && error.code === "DEMO_READ_ONLY") toast(t("shell.demo"), "warn");
        else toast(t("shell.failed"), "danger");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [door, t],
  );
  return { busy, run };
}

/** Signs the person out, and goes wherever the desk was told to. */
export function useSignOut(): (why?: "idle") => Promise<void> {
  const { door, signedOut } = useEnv();
  return useCallback(
    async (why?: "idle") => {
      // Nothing of this person stays on screen: no sheet, no reply, no toast (E41).
      useDesk.setState({ overlay: null, sent: null, toasts: [], said: "", dismissed: [] });
      try {
        await door.signOut?.();
      } finally {
        signedOut?.(why);
      }
    },
    [door, signedOut],
  );
}
