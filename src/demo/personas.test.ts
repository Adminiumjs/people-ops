/** The demo's people (T08): an employee, a manager and HR, and nothing saved for any of them. */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { entryForPathOf, PERSONAS, personaOf } from "./personas.ts";
import { FakeDoor, type FakeWorld } from "./sampleDoor.ts";

const world = JSON.parse(readFileSync(new URL("../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;

describe("the demo", () => {
  it("shows each side's person of the sample, and the first for anything else", () => {
    expect(PERSONAS.map((who) => new FakeDoor({ world, viewer: who }).who().roles)).toEqual([["employee"], ["employee", "manager"], ["employee", "manager", "hr", "confidential"]]);
    expect([personaOf("jonas"), personaOf("nobody"), personaOf(null)]).toEqual(["jonas", "maya", "maya"]);
    expect([entryForPathOf("approvals"), entryForPathOf("nowhere"), entryForPathOf(null)]).toEqual(["approvals", null, null]);
  });

  it("saves nothing: a person's own save and every leave move are refused", async () => {
    const door = new FakeDoor({ world, viewer: "maya", readOnly: true });
    await expect(door.saveOwn("employee_private", "maya", { phone: "1" })).rejects.toMatchObject({ code: "DEMO_READ_ONLY" });
    await expect(door.createOwn("asks", { about: "x" })).rejects.toMatchObject({ code: "DEMO_READ_ONLY" });
    const cancel = await door.leave.cancel("LR-1434", { status: "approved", updated_at: "2026-11-17T09:40:00Z" });
    expect(!cancel.ok && cancel.refusal.code).toBe("LEAVE_SAMPLE_PERSON");
  });
});
