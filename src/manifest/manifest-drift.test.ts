/**
 * `manifest.json` is what the modules write, and the labels left in English
 * are the ones listed: a test that reads the manifest as a stranger would.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LEAVE_MIN } from "../leave-core/leave-shape.ts";
import { buildManifest, manifestText, MIN_ADMINIUM, UPDATES_FROM, VERSION } from "./build.ts";
import { untranslated } from "./labels.ts";
import { TABLES } from "./tables/index.ts";

describe("manifest.json", () => {
  it("is what the modules write", () => {
    expect(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")).toBe(manifestText());
  });

  it("lists every label still in English", () => {
    buildManifest();
    const listed = JSON.parse(readFileSync(new URL("./untranslated-labels.json", import.meta.url), "utf8")) as string[];
    expect(untranslated()).toEqual(listed);
  });

  it("is 0.2.0, on the engine that reads the leave words, and refuses an update from the old example", () => {
    expect([VERSION, MIN_ADMINIUM, UPDATES_FROM]).toEqual(["0.2.0", LEAVE_MIN, ">=0.2.0"]);
  });
});

describe("the tables", () => {
  it("are the 43 the plan counts, each named once", () => {
    expect(TABLES).toHaveLength(43);
    expect(new Set(TABLES.map((t) => t.ref)).size).toBe(43);
  });

  it("give the leave word a real table for every key", () => {
    const word = TABLES.find((t) => t.ref === "leave_requests")?.leave as { tables: Record<string, string | undefined> };
    for (const [key, ref] of Object.entries(word.tables)) expect(TABLES.some((t) => t.ref === ref), key).toBe(true);
  });
});

describe("the rules that need no core (AP-8, AP-20)", () => {
  const table = (ref: string) => TABLES.find((t) => t.ref === ref)!;
  const rules = (ref: string, name: string) => table(ref).columns.find((c) => c.ref === name)?.rules as Record<string, any>;

  it("works a task's dates out from its checklist, and nobody types them", () => {
    expect(rules("checklist_tasks", "anchor_date")["copy"]).toEqual({ via: "checklist_id", from: "anchor_date", mode: "always", follow: true });
    for (const [name, days] of [["due_on", "offset_days"], ["visible_from", "visible_offset_days"]] as const) {
      expect(rules("checklist_tasks", name)["stamp"].set).toEqual({ addDays: { date: "anchor_date", days } });
      expect(rules("checklist_tasks", name)["stamp"].strict).toBe(true);
    }
  });

  it("shows a task only once its day has come and, on a leaving list, once it is announced", () => {
    expect(table("checklist_tasks").states?.["timed"]).toEqual([{ from: "hidden", to: "visible", at: { column: "visible_from", time: "00:00" } }]);
    expect(rules("checklist_tasks", "announced")["copy"].follow).toBe(true);
    expect(rules("checklist_tasks", "shown")["formula"]).toEqual({ if: [{ and: [{ eq: ["visibility", "visible"] }, { or: [{ eq: ["list_kind", "joining"] }, { eq: ["announced", "yes"] }] }] }, 1, 0] });
  });

  it("can't take an announcement or a reading back", () => {
    expect(table("checklists").states?.["moves"]).toEqual({ no: ["yes"], yes: [] });
    expect(table("read_receipts").states?.["moves"]).toEqual({ unread: ["read"], read: [] });
    expect(rules("read_receipts", "read_by")["stamp"]).toMatchObject({ set: "user-id", strict: true });
  });

  it("stamps the welcome once, on the server's clock", () => {
    expect(rules("employment", "welcomed_at")["stamp"]).toMatchObject({ set: "now", strict: true });
  });
});
