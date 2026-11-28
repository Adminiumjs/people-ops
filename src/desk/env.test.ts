/** The session's answers, and the promise E06 makes: that the desk keeps trying by itself. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DeskDoor, Me, Standing } from "./door.ts";
import { retrySession, RETRY_MS, startSession } from "./env.tsx";
import { useDesk } from "./store.ts";

const me = { employee: { id: 7, name: "Maya Torres" }, employment: null, location: null, position: null, zone: "Europe/Berlin", company: null } as Me;
const doorWith = (standing: () => Promise<Standing>) => ({ standing }) as unknown as DeskDoor;
const session = () => useDesk.getState().session;

beforeEach(() => {
  vi.useFakeTimers();
  useDesk.setState({ session: { kind: "loading" } });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("the session", () => {
  it("is ready for a linked person", async () => {
    await startSession(doorWith(() => Promise.resolve({ state: "linked", me })));
    expect(session()).toEqual({ kind: "ready", me });
  });

  it("is unlinked for an account with no row", async () => {
    await startSession(doorWith(() => Promise.resolve({ state: "unlinked" })));
    expect(session()).toEqual({ kind: "unlinked" });
  });

  it("fails on a read that failed, and never reads that as unlinked", async () => {
    await startSession(doorWith(() => Promise.reject(new Error("down"))));
    expect(session()).toEqual({ kind: "failed", retrying: false, stillOff: false });
  });

  it("keeps trying by itself, and comes back when the server does", async () => {
    let up = false;
    const standing = vi.fn(() => (up ? Promise.resolve<Standing>({ state: "linked", me }) : Promise.reject(new Error("down"))));
    await startSession(doorWith(standing));
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(standing).toHaveBeenCalledTimes(2);
    expect(session().kind).toBe("failed");
    up = true;
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(session()).toEqual({ kind: "ready", me });
    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(standing).toHaveBeenCalledTimes(3);
  });

  it("says 'still no answer' only after a press came back empty, and keeps trying", async () => {
    const standing = vi.fn(() => Promise.reject<Standing>(new Error("down")));
    const door = doorWith(standing);
    await startSession(door);
    const pressed = retrySession(door);
    expect(session()).toEqual({ kind: "failed", retrying: true, stillOff: false });
    await pressed;
    expect(session()).toEqual({ kind: "failed", retrying: false, stillOff: true });
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(standing).toHaveBeenCalledTimes(3);
    expect(session()).toEqual({ kind: "failed", retrying: false, stillOff: true });
  });

  it("drops a slow answer once a newer try has begun", async () => {
    let first: (value: Standing) => void = () => undefined;
    const door = doorWith(vi.fn().mockImplementationOnce(() => new Promise<Standing>((resolve) => (first = resolve))).mockImplementation(() => Promise.resolve<Standing>({ state: "linked", me })));
    const slow = startSession(door);
    await retrySession(door);
    first({ state: "unlinked" });
    await slow;
    expect(session()).toEqual({ kind: "ready", me });
  });
});

describe("a screen's read", () => {
  it("fails, and never throws, when the read throws before it answers (T09: Settings on a desk with no HR door)", async () => {
    const { attempt } = await import("./env.tsx");
    const { readStatement } = await import("./screens/hr/settings/reads.ts");
    const noHr = {} as DeskDoor;
    await expect(attempt(() => { throw new Error("This desk has no HR door."); }, noHr)).rejects.toThrow("no HR door");
    // Settings' statement read answers a rejected promise, which `useRead` draws as can't reach.
    const answer = readStatement(noHr, "de-DE");
    expect(answer).toBeInstanceOf(Promise);
    await expect(answer).rejects.toThrow("no HR door");
    await expect(attempt(() => Promise.resolve(3), noHr)).resolves.toBe(3);
  });
});
