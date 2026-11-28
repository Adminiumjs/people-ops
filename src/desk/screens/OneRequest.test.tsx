/**
 * One request's own address (`time-off/<id>`, S31), as each person opens it:
 * the sample on the fake door, whose card answers as the server's does for
 * the person and their manager.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import { lightsOf, readOneRequest } from "./item/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;

async function open(viewer: string, id: string) {
  const door = new FakeDoor({ world, viewer });
  const standing = await door.standing();
  if (standing.state !== "linked") throw new Error("unlinked");
  return readOneRequest(door, standing.me, id);
}

describe("one request's own address", () => {
  it("shows the person their own request, as its row of My time off", async () => {
    const read = await open("maya", "LR-1434");
    expect(read.kind).toBe("own");
    if (read.kind === "own") expect(read.row.id).toBe("LR-1434");
    expect(lightsOf(read)).toBe("timeoff");
  });

  it("shows the person's manager the decision", async () => {
    const read = await open("jonas", "LR-1434");
    expect(read.kind).toBe("decide");
    if (read.kind === "decide") expect(read.card.as).toBe("manager");
    expect(lightsOf(read)).toBe("approvals");
  });

  it("shows anybody else the same page as a request that isn't there", async () => {
    expect(await open("felix", "LR-1434")).toEqual({ kind: "none" });
    expect(await open("maya", "LR-9999")).toEqual({ kind: "none" });
    expect(lightsOf({ kind: "none" })).toBeNull();
  });
});
