/** Settings (D53): the form from the one row, and a save that sends only what changed. */
import { describe, expect, it } from "vitest";

import { changesOf, formOf } from "./settings/model.ts";

describe("settings", () => {
  const row = { id: 1, company_name: "Foundry", reply_to: null, help_line: "", default_language: null, away_scope: "team" };
  it("reads the row as the form shows it", () => {
    expect(formOf(row)).toEqual({ company: "Foundry", replyTo: "", help: "", language: "", away: "team" });
    expect(formOf(null).away).toBe("team");
  });
  it("sends only what changed, with an emptied text as no value", () => {
    const before = formOf(row);
    expect(changesOf(before, before)).toEqual({});
    expect(changesOf(before, { ...before, help: " 0114 555 0142 ", company: "", away: "everyone" })).toEqual({ help_line: "0114 555 0142", company_name: null, away_scope: "everyone" });
  });
});
