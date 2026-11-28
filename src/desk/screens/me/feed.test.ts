/** Me's calendar card (A7, S48), as pure answers: what it draws for each answer of the engine. */
import { describe, expect, it } from "vitest";

import { makeDeskT } from "../../i18n/index.ts";
import { feedView } from "./feed.ts";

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

  it("says the calendar shows only Away, in every language, and that renewing stops the old link", () => {
    for (const tag of ["en-US", "de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"] as const) {
      const t = makeDeskT(tag);
      expect(t("me.feedAway"), tag).toContain("Away");
      expect(t("me.feedNone"), tag).toContain("Adminium");
    }
    expect(makeDeskT("en-US")("me.feedRenewAsk")).toContain("stops working at once");
  });
});
