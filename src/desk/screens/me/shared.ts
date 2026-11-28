/**
 * "This is a shared device": a fact about this browser, kept in its own
 * storage, never sent anywhere. While it is on, the desk signs out after two
 * minutes untouched (comp 1156-1160). The server ends a session that signed in
 * as shared on its own clock too (`sharedDevice`, two idle minutes, P1b-F32):
 * a sleeping device's timer is not what keeps anyone out.
 */
import { useEffect } from "react";

const KEY = "people-desk:shared-device";
export const IDLE_MS = 120_000;

export function isShared(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setShared(on: boolean): void {
  try {
    if (on) globalThis.localStorage?.setItem(KEY, "1");
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Storage refused (a private window): the switch holds for this page only.
  }
}

/** Signs out after `IDLE_MS` without a pointer, key, wheel or touch, while this is a shared device. */
export function useIdleSignOut(onIdle: () => void): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = () => {
      if (timer !== null) clearTimeout(timer);
      timer = isShared() ? setTimeout(onIdle, IDLE_MS) : null;
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const name of events) window.addEventListener(name, arm, { passive: true });
    arm();
    return () => {
      if (timer !== null) clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, arm);
    };
  }, [onIdle]);
}
