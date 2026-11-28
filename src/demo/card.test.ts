/**
 * The website's demo card (R6): what `build:demo` writes as `demo.json` is a
 * manifest the website accepts, in all eight languages, and the bridge
 * answers to the same screen ids.
 */
import { describe, expect, it } from "vitest";

import { buildDemoJson } from "../../demo-emit.ts";
import { DEMO_LOCALES, demoJsonIssues } from "../demo-types.ts";
import { addressFor, screenOf } from "../demoBridge.ts";
import { CARD_MESSAGES, DEMO_CARD } from "./card.ts";
import { PERSONAS } from "./personas.ts";

describe("the demo card", () => {
  const doc = buildDemoJson({ ...DEMO_CARD, messages: CARD_MESSAGES });

  it("is a manifest the website accepts, at the address it serves the app from", () => {
    expect(doc.base).toBe("/demo/people-ops/app/");
    expect(demoJsonIssues(doc, { appKey: "hr", dir: "people-ops" })).toEqual([]);
  });

  it("offers the five screens, Approvals as Jonas's", () => {
    expect(doc.screens.map((s) => s.id)).toEqual(["home", "timeoff", "approvals", "me", "docs"]);
    expect(doc.screens.filter((s) => s.persona !== undefined).map((s) => [s.id, s.persona])).toEqual([["approvals", "jonas"]]);
  });

  it("names each sample person and who they are, in all eight languages", () => {
    expect(doc.personas?.map((p) => p.id)).toEqual([...PERSONAS]);
    for (const p of doc.personas ?? []) expect(Object.keys(p.who?.labels ?? {}).sort()).toEqual([...DEMO_LOCALES].sort());
    expect(doc.personas?.map((p) => p.who?.labels["en-US"])).toEqual(["An employee in the workshop", "A manager of six", "HR"]);
    expect(doc.note?.labels["en-US"]).toBe("Foundry's sample: nothing you do is saved");
  });

  it("reports a screen by the menu item it lights, and opens a person by the address the demo reads", () => {
    expect(screenOf("request")).toBe("timeoff");
    expect(screenOf("decide")).toBe("approvals");
    expect(screenOf("docs")).toBe("docs");
    expect(addressFor("jonas", "approvals")).toBe("?who=jonas&view=approvals");
  });
});
