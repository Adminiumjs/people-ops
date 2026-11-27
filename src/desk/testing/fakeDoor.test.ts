/** The preview's door over Foundry: the four viewers, and the privacy of what a colleague is told. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { FakeDoor, type FakeWorld } from "./fakeDoor.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const door = (viewer: string, state?: "ready" | "unlinked" | "offline") => new FakeDoor({ world, viewer, ...(state === undefined ? {} : { state }) });

describe("the preview door", () => {
  it("resolves each viewer to their row, in their location's zone", async () => {
    const maya = await door("maya").standing();
    expect(maya.state === "linked" && maya.me.zone).toBe("Europe/Berlin");
    const noa = await door("noa").standing();
    expect(noa.state === "linked" && noa.me.zone).toBe("Europe/London");
  });

  it("makes the joining person a starter, and nobody else", () => {
    expect(door("noa").who().roles).toEqual(["starter"]);
    expect(door("maya").who().roles).toEqual(["employee"]);
    expect(door("felix").who().roles).toEqual(["employee"]);
    expect(door("adaeze").who().roles).toEqual(["employee"]);
  });

  it("is on Tuesday 17 November 2026", () => {
    expect(new Date(door("maya").now()).toISOString()).toBe("2026-11-17T09:40:00.000Z");
  });

  it("can show the two states with no person", async () => {
    await expect(door("maya", "unlinked").standing()).resolves.toEqual({ state: "unlinked" });
    await expect(door("maya", "offline").standing()).rejects.toThrow();
    await expect(door("maya", "offline").rows("employees")).rejects.toThrow();
  });

  it("carries the sample's figures for Maya", async () => {
    const standing = await door("maya").leave.state();
    const annual = standing?.types.find((t) => t.code === "annual")?.years.find((y) => y.year === 2026);
    expect(annual?.left).toBe(3000);
  });

  it("refuses a sample person's verb, as the engine does", async () => {
    const got = await door("maya").leave.cancel(1, { status: "approved", updated_at: "x" });
    expect(got.ok === false && got.refusal.code).toBe("LEAVE_SAMPLE_PERSON");
  });

  it("tells a colleague a name, Away and the days: no type and no return date", async () => {
    const got = await door("maya").leave.away("2026-11-17", "2026-11-17");
    expect(got.refused).toBeUndefined();
    const felix = got.rows.find((r) => r.name === "Felix Braun");
    expect(felix).toBeDefined();
    expect(Object.keys(felix!).sort()).toEqual(["days", "label", "name", "person"]);
    expect(felix!.label).toBe("Away");
    expect(JSON.stringify(got)).not.toMatch(/sick|parental|annual/i);
  });
});
