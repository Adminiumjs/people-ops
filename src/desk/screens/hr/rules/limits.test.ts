/**
 * S50 b: what each country's starting rules don't model. The desk's copy is
 * the engine's catalogue (`scripts/sync-limit-words.mjs --check` with an
 * engine checkout), its English is the core's own sentences, every language
 * has each of them, and a group the setup read answered shows the read's words.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { LOCALE_TAGS } from "../../../../i18n/locales.ts";
import { CZECHIA_LIMITS, DENMARK_LIMITS, ENGLAND_WALES_LIMITS, FRANCE_LIMITS, GERMANY_LIMITS, US_LIMITS } from "../../../../leave-core/index.ts";
import { LIMIT_WORDS } from "../../../hr/limit-words.ts";
import { groupLimits, presetLimits } from "./limits.ts";
import { PRESETS } from "./model.ts";

const SCRIPT = fileURLToPath(new URL("../../../../../scripts/sync-limit-words.mjs", import.meta.url));
const ENGINE = process.env["ADMINIUM_REPO"];
const CORE = { "england-wales": ENGLAND_WALES_LIMITS, germany: GERMANY_LIMITS, us: US_LIMITS, france: FRANCE_LIMITS, denmark: DENMARK_LIMITS, czechia: CZECHIA_LIMITS } as const;

describe("the presets' limits (S50 b)", () => {
  it("has every preset the desk offers, its English the core's own sentences", () => {
    for (const preset of PRESETS) expect(LIMIT_WORDS[preset]["en-US"], preset).toEqual(CORE[preset]);
  });

  it("says each of them in every language, none blank or left in English", () => {
    for (const preset of PRESETS)
      for (const tag of LOCALE_TAGS) {
        const words = LIMIT_WORDS[preset][tag];
        expect(words.length, `${preset} ${tag}`).toBe(CORE[preset].length);
        expect(words.every((w) => w.trim() !== ""), `${preset} ${tag}`).toBe(true);
        if (tag !== "en-US") expect(words.filter((w, i) => w === CORE[preset][i]), `${preset} ${tag}`).toEqual([]);
      }
  });

  it("shows a group the read's own words, and the catalogue's when it sent none", () => {
    expect(groupLimits({ preset: "germany", limits: ["Von der Engine."] }, "de-DE")).toEqual(["Von der Engine."]);
    expect(groupLimits({ preset: "germany" }, "de-DE")).toEqual(LIMIT_WORDS.germany["de-DE"]);
    expect(groupLimits({ preset: null, limits: [] }, "fr-FR")).toEqual([]);
    expect(groupLimits(undefined, "en-US")).toEqual([]);
    expect(presetLimits("us", "ar-EG")).toEqual(LIMIT_WORDS.us["ar-EG"]);
    expect(presetLimits("france", "en-US")).toEqual(FRANCE_LIMITS);
    expect(presetLimits("netherlands", "en-US")).toEqual([]);
  });

  it.skipIf(ENGINE === undefined)("is the engine's catalogue, word for word", () => {
    const out = spawnSync(process.execPath, [SCRIPT, "--check"], { encoding: "utf8", env: { ...process.env, ADMINIUM_REPO: ENGINE } });
    expect(out.status, out.stderr).toBe(0);
  });
});
