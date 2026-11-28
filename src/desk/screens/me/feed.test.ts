/** Me's calendar card (A7, S48), as pure answers: what it draws for each answer of the engine. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { makeDeskT } from "../../i18n/index.ts";
import { feedView } from "./feed.ts";

const TAGS = ["en-US", "de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"] as const;
/** The engine's title for every entry, in the holder's language (`email:leaveFeed.away`). */
const AWAY: Readonly<Record<(typeof TAGS)[number], string>> = {
  "en-US": "Away",
  "de-DE": "Abwesend",
  "fr-FR": "Absence",
  "cs-CZ": "Nepřítomnost",
  "da-DK": "Fraværende",
  "zh-CN": "不在",
  "zh-TW": "不在",
  "ar-EG": "غياب",
};
const ENGINE = process.env["ADMINIUM_REPO"];

describe("Add to your calendar", () => {
  it("draws the link, says plainly when the server has no public address, and nothing for somebody with no feed", () => {
    expect(feedView({ link: "https://hr.example/feed/a.ics" })).toEqual({ kind: "link", link: "https://hr.example/feed/a.ics" });
    expect(feedView({ link: null })).toEqual({ kind: "noAddress" });
    expect(feedView(null)).toEqual({ kind: "hidden" });
    expect(feedView("loading")).toEqual({ kind: "loading" });
    expect(feedView("failed")).toEqual({ kind: "failed" });
  });

  it("shows a link just renewed in place of the one read", () => {
    expect(feedView({ link: "https://hr.example/feed/old.ics" }, "https://hr.example/feed/new.ics")).toEqual({ kind: "link", link: "https://hr.example/feed/new.ics" });
    expect(feedView({ link: "https://hr.example/feed/old.ics" }, null)).toEqual({ kind: "noAddress" });
  });

  it("says the calendar shows only Away, in the reader's own language, and that renewing stops the old link", () => {
    for (const tag of TAGS) {
      const t = makeDeskT(tag);
      expect(t("me.feedAway"), tag).toContain(AWAY[tag]);
      if (tag !== "en-US") expect(t("me.feedAway"), tag).not.toContain("Away");
      expect(t("me.feedNone"), tag).toContain("Adminium");
    }
    expect(makeDeskT("en-US")("me.feedRenewAsk")).toContain("stops working at once");
  });

  it.skipIf(ENGINE === undefined || !existsSync(join(ENGINE ?? "", "packages/i18n/locales/en-US/email.json")))("names the engine's own word for Away in each language", () => {
    for (const tag of TAGS) {
      const email = JSON.parse(readFileSync(join(ENGINE!, "packages/i18n/locales", tag, "email.json"), "utf8")) as { leaveFeed?: { away?: string } };
      expect(email.leaveFeed?.away, tag).toBe(AWAY[tag]);
    }
  });
});
