/**
 * `manifest.json` is what the modules write, and the labels left in English
 * are the ones listed: a test that reads the manifest as a stranger would.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LEAVE_MIN } from "../leave-core/leave-shape.ts";
import { buildManifest, manifestText, MIN_ADMINIUM, UPDATES_FROM, VERSION } from "./build.ts";
import { untranslated } from "./labels.ts";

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
