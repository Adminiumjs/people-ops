/**
 * Every language carries every key of the desk, with the same blanks to fill
 * and one form per plural rule of that language. A key missing here would show
 * English on a translated screen. The plan's words hold too (D16).
 */
import { describe, expect, it } from "vitest";

import { GROUPS } from "./all.ts";
import { LANGS, type Words } from "./group.ts";
import { makeDeskT, PLURAL_ORDER, type DeskKey } from "./index.ts";

const FORMS: Record<string, number> = { "de-DE": 2, "fr-FR": 2, "da-DK": 2, "cs-CZ": 3, "ar-EG": 6, "zh-CN": 1, "zh-TW": 1 };
const all = Object.values(GROUPS).flatMap((g) => Object.entries(g) as [string, Words][]);
const blanks = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

describe("the desk's words", () => {
  it("keeps each key in one group, prefixed with it", () => {
    expect(new Set(all.map(([key]) => key)).size).toBe(all.length);
    for (const [name, words] of Object.entries(GROUPS)) for (const key of Object.keys(words)) expect(key.startsWith(`${name}.`), key).toBe(true);
  });

  it("uses the plan's words in English (D16)", () => {
    const banned = [/stand-in/i, /acknowledge/i, /\baccepted\b/i, /(?<!public )\bholidays?\b/i];
    for (const [key, words] of all) for (const word of banned) expect(words[0], key).not.toMatch(word);
  });

  it("names the same plural order the rules have", () => {
    for (const tag of LANGS) {
      // French `many` is for exact millions and Czech `many` for fractions: neither has a form of its own here (format.ts).
      const rules = new Intl.PluralRules(tag).resolvedOptions().pluralCategories.filter((rule) => !(rule === "many" && (tag === "fr-FR" || tag === "cs-CZ")));
      expect([...PLURAL_ORDER[tag]].sort(), tag).toEqual([...rules].sort());
    }
  });
});

describe.each(Object.keys(FORMS))("the desk in %s", (tag) => {
  const at = LANGS.indexOf(tag as (typeof LANGS)[number]);

  it("has every key", () => {
    expect(all.filter(([, words]) => words[at] === undefined || words[at] === "").map(([key]) => key)).toEqual([]);
  });

  it("keeps the same blanks", () => {
    const wrong = all.filter(([, words]) => {
      const forms = words[at]!.split("|");
      const english = blanks(words[0]);
      // A plural form may spell its number out ("يوم واحد"), so a form may drop `{count}` and nothing else.
      return forms.some((form) => blanks(form).filter((b) => b !== "{count}").join() !== english.filter((b) => b !== "{count}").join());
    });
    expect(wrong.map(([key]) => key)).toEqual([]);
  });

  it("has one form per plural rule, and only where English counts", () => {
    const wrong = all.filter(([, words]) => {
      const forms = words[at]!.split("|").length;
      return words[0].includes("|") ? forms !== FORMS[tag] : forms !== 1;
    });
    expect(wrong.map(([key]) => key)).toEqual([]);
  });

  it("fills a sentence with a count", () => {
    const t = makeDeskT(tag as Parameters<typeof makeDeskT>[0]);
    expect(t("shell.days" as DeskKey, {}, 3)).toContain("3");
  });
});

describe("filling in", () => {
  it("picks the plural form", () => {
    const en = makeDeskT("en-US");
    expect(en("shell.days", {}, 1)).toBe("1 day");
    expect(en("shell.days", {}, 0.5)).toBe("0.5 days");
    const cs = makeDeskT("cs-CZ");
    expect([cs("shell.days", {}, 1), cs("shell.days", {}, 3), cs("shell.days", {}, 5)]).toEqual(["1 den", "3 dny", "5 dnů"]);
    const ar = makeDeskT("ar-EG");
    expect([ar("shell.days", {}, 1), ar("shell.days", {}, 2)]).toEqual(["يوم واحد", "يومان"]);
  });

  it("isolates a filled-in value in a right-to-left page, and only there", () => {
    expect(makeDeskT("ar-EG")("shell.greet.morning", { first: "Maya" })).toBe("صباح الخير يا ⁨Maya⁩");
    expect(makeDeskT("en-US")("shell.greet.morning", { first: "Maya" })).toBe("Good morning, Maya");
  });
});
