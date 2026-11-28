/**
 * ME'S CALENDAR LINK ON THE REAL ROUTES (A7, S48; release 2, T12).
 *
 * The card's own reads and moves (`screens/me/feed.ts`) run through
 * `AdminiumDesk` over each person's session. With no public address there is
 * no link and the card says so; with one, the link opens a calendar of the
 * person's own days, every entry "Away" (in the person's own language, as the
 * card says), no type; renewing stops the old link at once. SOURCE engines: the app's tables on SQLite, Postgres or MySQL; the
 * meta store (where the feed's nonce is kept) is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { makeDeskT } from "../desk/i18n/index.ts";
import { feedView, readFeed, renewFeed } from "../desk/screens/me/feed.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`Me's calendar contract must run here, and cannot: ${why}`);

const DB = "r2_feed";

/** Each entry of a calendar file: its title and its first day. */
const entries = (ics: string) =>
  ics
    .split("BEGIN:VEVENT")
    .slice(1)
    .map((one) => ({ summary: /\r?\nSUMMARY:([^\r\n]*)/.exec(one)?.[1] ?? "", start: /\r?\nDTSTART;VALUE=DATE:(\d{8})/.exec(one)?.[1] ?? "" }));

describe.skipIf(why !== null)(`Me's calendar link on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let alice: AdminiumDesk;
      let mia: AdminiumDesk;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 280 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        alice = (await deskOf(co.alice.caller)).desk;
        mia = (await deskOf(co.mia.caller)).desk;
        await meOf(alice);
        await meOf(mia);
        // Alice's two days next week, approved; Bob off sick today. Neither is a colleague's business in Alice's calendar.
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const leave = door(stand);
        const booked = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-11-23", "2026-11-24");
        expect(ok(await leave.decide(co.mia.caller, booked["id"], "approved")).data.status).toBe("approved");
        ok(await leave.sick(co.bob.caller, "2026-11-17"), 201);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("has no link to give on a server with no public address, and says so", async () => {
        const read = await readFeed(alice);
        expect(read).toEqual({ link: null });
        expect(feedView(read)).toEqual({ kind: "noAddress" });
      });

      it("gives the person a link to their own days, each titled Away with no type, and nobody else's (S48)", async () => {
        const set = await stand.staff.put("/api/v1/settings/email", { publicOrigin: stand.server.base });
        expect([200, 204]).toContain(set.status);
        const read = await readFeed(alice);
        const view = feedView(read);
        if (view.kind !== "link") throw new Error(`no link: ${JSON.stringify(read)}`);
        expect(view.link.startsWith(stand.server.base)).toBe(true);
        // A second read seals the same feed again (each sealing is its own string): both open it.
        const again = feedView(await readFeed(alice));
        if (again.kind !== "link") throw new Error("no second link");
        expect((await fetch(again.link)).status).toBe(200);

        const got = await fetch(view.link);
        expect(got.status).toBe(200);
        expect(got.headers.get("content-type") ?? "").toContain("text/calendar");
        const ics = await got.text();
        const own = entries(ics);
        expect(own.map((e) => e.start)).toEqual(["20261123"]);
        for (const e of own) expect(e.summary).toBe("Away");
        // No type, no reason, no name, no link back.
        expect(ics).not.toMatch(/annual|sick|Annual|Sick|Bob|Mia|time-off/);

        // Mia's own calendar holds her own days only: none, though she manages Alice and Bob.
        const theirs = feedView(await readFeed(mia));
        if (theirs.kind !== "link") throw new Error("Mia has no link");
        expect(theirs.link).not.toBe(view.link);
        expect(entries(await (await fetch(theirs.link)).text())).toEqual([]);
      });

      it("renews the link: the old one stops at once, the new one opens the same days", async () => {
        const before = feedView(await readFeed(alice));
        if (before.kind !== "link") throw new Error("no link");
        const renewed = await renewFeed(alice);
        if (!renewed.ok) throw new Error(JSON.stringify(renewed.refusal));
        const after = feedView(await readFeed(alice), renewed.value.link);
        if (after.kind !== "link") throw new Error("no new link");
        expect(after.link).not.toBe(before.link);
        // Every link sealed before the renewal stops; the new one, and the one read now, open the same days.
        for (const stale of [before.link]) {
          const old = await fetch(stale);
          expect(old.status).toBeGreaterThanOrEqual(400);
          expect(await old.text()).not.toContain("BEGIN:VEVENT");
        }
        const now = feedView(await readFeed(alice));
        if (now.kind !== "link") throw new Error("no link after renewing");
        for (const fresh of [after.link, now.link]) expect(entries(await (await fetch(fresh)).text()).map((e) => e.summary)).toEqual(["Away"]);
      });

      it("titles the entries in the person's own language, the word the card names", async () => {
        expect((await co.alice.caller.patch("/api/v1/me/prefs", { locale: "de_DE" })).status).toBe(200);
        try {
          const read = feedView(await readFeed(alice));
          if (read.kind !== "link") throw new Error("no link");
          const ics = await (await fetch(read.link)).text();
          expect(entries(ics).map((e) => e.summary)).toEqual(["Abwesend"]);
          expect(ics).toMatch(/\r?\nX-WR-CALNAME:Abwesend\r?\n/);
          expect(makeDeskT("de-DE")("me.feedAway")).toContain("„Abwesend“");
        } finally {
          await co.alice.caller.patch("/api/v1/me/prefs", { locale: null });
        }
        const back = feedView(await readFeed(alice));
        if (back.kind !== "link") throw new Error("no link");
        expect(entries(await (await fetch(back.link)).text()).map((e) => e.summary)).toEqual(["Away"]);
      });

      it("gives a console account that is nobody in this company no feed, and no card", async () => {
        const { desk } = await deskOf(stand.staff);
        expect(await readFeed(desk)).toBeNull();
        expect(feedView(null)).toEqual({ kind: "hidden" });
      });
    });
  });
});
