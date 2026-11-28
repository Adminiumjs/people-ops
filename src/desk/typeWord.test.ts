/** A built-in type with the preset's English name reads in the reader's language; a name HR gave it stays (T09). */
import { describe, expect, it } from "vitest";

import { makeDeskT } from "./i18n/index.ts";
import { typeWord } from "./typeWord.ts";

describe("a leave type's name", () => {
  const de = makeDeskT("de-DE");
  it("says a built-in type in the reader's language while it has the preset's name", () => {
    expect(typeWord(de, "annual", "Annual leave")).toBe("Jahresurlaub");
    expect(typeWord(de, "sick", "Sick leave")).toBe("Krankheit");
    expect(typeWord(de, "toil", null)).toBe("Freizeitausgleich");
  });
  it("keeps a name HR gave, and a type of its own", () => {
    expect(typeWord(de, "annual", "Urlaub (Hamburg)")).toBe("Urlaub (Hamburg)");
    expect(typeWord(de, "study", "Bildungsurlaub")).toBe("Bildungsurlaub");
    expect(typeWord(makeDeskT("en-US"), "annual", "Annual leave")).toBe("Annual leave");
  });
});
