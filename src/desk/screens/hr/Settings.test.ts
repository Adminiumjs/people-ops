/** Settings (D53): the form from the one row, and a save that sends only what changed. */
import { describe, expect, it } from "vitest";

import { CONFIDENTIAL_SWITCH as MANIFEST_CONFIDENTIAL, SWITCHES } from "../../../manifest/roles.ts";
import { makeDeskT } from "../../i18n/index.ts";
import { LANGS } from "../../i18n/group.ts";
import { ABSENCE_SWITCH, changesOf, CONFIDENTIAL_SWITCH, formOf, switchLine, switchOn, SWITCH_COLUMNS } from "./settings/model.ts";

const ALL_ON = { time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false };

describe("settings", () => {
  const row = { id: 1, company_name: "Foundry", reply_to: null, help_line: "", default_language: null, away_scope: "team" };
  it("reads the row as the form shows it", () => {
    expect(formOf(row)).toEqual({ company: "Foundry", replyTo: "", help: "", language: "", away: "team", on: ALL_ON });
    expect(formOf(null).away).toBe("team");
  });
  it("sends only what changed, with an emptied text as no value", () => {
    const before = formOf(row);
    expect(changesOf(before, before)).toEqual({});
    expect(changesOf(before, { ...before, help: " 0114 555 0142 ", company: "", away: "everyone" })).toEqual({ help_line: "0114 555 0142", company_name: null, away_scope: "everyone" });
  });
});

describe("what's switched on (S45)", () => {
  it("draws the manifest's five switches, in the comp's order, with the one Absence switch Reports shares", () => {
    expect([...SWITCH_COLUMNS]).toEqual(SWITCHES);
    expect(CONFIDENTIAL_SWITCH).toBe(MANIFEST_CONFIDENTIAL);
    expect(ABSENCE_SWITCH).toBe("absence_by_team_on");
  });
  it("reads each engine's stored yes and no, and an unset switch as its default (only Absence by team starts off)", () => {
    expect(SWITCH_COLUMNS.map((c) => switchOn({ id: 1 }, c))).toEqual([true, true, true, true, false]);
    expect([true, 1, "1", "t"].map((v) => switchOn({ id: 1, checklists_on: v }, "checklists_on"))).toEqual([true, true, true, true]);
    expect([false, 0, "0", "f"].map((v) => switchOn({ id: 1, checklists_on: v }, "checklists_on"))).toEqual([false, false, false, false]);
  });
  it("says under every switch what it hides, in every language, always all five (S47)", () => {
    for (const tag of LANGS) {
      const t = makeDeskT(tag);
      const lines = SWITCH_COLUMNS.map((column) => switchLine(t, column, true));
      expect(lines.every((line) => line.trim() !== ""), tag).toBe(true);
      expect(new Set(lines).size, tag).toBe(5);
      // The confidential switch keeps S46's line, and says who may turn it to anyone else.
      expect(switchLine(t, CONFIDENTIAL_SWITCH, true)).toContain(t("settings.on.confHelp"));
      expect(switchLine(t, CONFIDENTIAL_SWITCH, false)).toContain(t("settings.on.confOnly"));
      expect(switchLine(t, "time_in_lieu_on", true)).toBe(t("settings.on.toilHides"));
    }
  });
  it("sends a turned switch alone, as a boolean", () => {
    const before = formOf({ id: 1, checklists_on: 1, absence_by_team_on: 0 });
    expect(changesOf(before, { ...before, on: { ...before.on, checklists_on: false, absence_by_team_on: true } })).toEqual({ checklists_on: false, absence_by_team_on: true });
    expect(changesOf(before, { ...before, on: { ...before.on } })).toEqual({});
  });
});
