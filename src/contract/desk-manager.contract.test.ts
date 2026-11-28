/**
 * THE MANAGER'S SIDE (T06), AS THE PEOPLE WHO USE IT.
 *
 * On each engine the shipped app is installed with its own roles, and real
 * people get their accounts through the app's door (`company.ts`): Mia manages
 * Alice and Bob, Carl manages Mia, Hana is HR. Each group's own reads and moves
 * (`screens/manager/reads.ts`) run through `AdminiumDesk` over that person's
 * session, so this proves the routes and what each role reaches.
 *
 * These are SOURCE engines: the app's tables on SQLite, Postgres or MySQL, the
 * meta store the harness's SQLite.
 *
 * `CONTRACT_HAS` names what the engine under test has beyond `59846637a`:
 * `S19` (a cover by their employee row), `S20` (every verb answers to the
 * card's `may`), `S23` (giving up approved leave), `S24a` (its reason),
 * `S24c` (covers named). Without them, the screens' honest fallbacks are
 * what's proved.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { Me } from "../desk/door.ts";
import type { LeaveStanding } from "../desk/leave.ts";
import { navKind } from "../desk/nav.ts";
import { seenOf } from "../desk/screens/home/model.ts";
import { badgeOf, cardView, cellOf, chipOf, outcomeOf, overfills, queueGroups, stateKeyOf, teamWindow } from "../desk/screens/manager/model.ts";
import { makeDeskT } from "../desk/i18n/index.ts";
import { applyContested, coverName, decideCard, moveKindOf, readCard, readContested, readCovers, readLimits, readQueue, readTeam, setCover, withdrawCard } from "../desk/screens/manager/reads.ts";
import { mintKey } from "../desk/screens/request/model.ts";
import { lightsOf, readOneRequest } from "../desk/screens/item/reads.ts";
import { movesOf, pillOf, storyOf, wroteOf } from "../desk/screens/timeoff/model.ts";
import { askGiveUp, readMyTimeOff } from "../desk/screens/timeoff/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the manager's contract must run here, and cannot: ${why}`);

const DB = "lane_e_manager";
const HAS = new Set((process.env["CONTRACT_HAS"] ?? "").split(",").map((one) => one.trim()));
const at = (day: string, time = "09:40") => Date.parse(`${day}T${time}:00Z`);
/** What is left of annual leave in 2027, from the person's own figures. */
const leftIn2027 = (state: LeaveStanding | null): number | null => state?.types.find((t) => t.code === "annual")?.years.find((y) => y.year === 2027)?.left ?? null;

interface Seat {
  person: Person;
  desk: AdminiumDesk;
  me: Me;
}

describe.skipIf(why !== null)(`the manager's side as its people${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let mia: Seat;
      let alice: Seat;
      let bob: Seat;
      let carl: Seat;
      let hana: Seat;
      let annual: Row;
      const seat = async (person: Person): Promise<Seat> => {
        const { desk } = await deskOf(person.caller);
        return { person, desk, me: await meOf(desk) };
      };
      /** A request as the person sends it from Request (E15). */
      const ask = async (who: Seat, first: string, last: string): Promise<string> => {
        const made = await who.desk.leave.request({ employee_id: who.me.employee.id, leave_type_id: annual["id"] as string, first_day: first, last_day: last, first_part: "full", last_part: "full" }, mintKey());
        if (!made.ok) throw new Error(`refused: ${made.refusal.wireCode} ${made.refusal.message}`);
        return String(made.value.id);
      };
      const own = async (who: Seat, id: string) => (await readMyTimeOff(who.desk, who.me)).requests.find((r) => String(r.id) === id)!;
      const cardOf = async (who: Seat, id: string) => {
        const read = await readCard(who.desk, id);
        if (read.card === null) throw new Error(`no card of ${id} for ${String(who.me.employee["name"])}`);
        return read.card;
      };
      /** The clock's day as this file last set it: the server's clock only goes forward. */
      let day = "2026-11-17";
      const today = () => Promise.resolve(day);
      const clock = async (to: string, time: string) => {
        day = to;
        await stand.server.setClock(at(to, time));
      };
      let a1 = "";
      let b1 = "";
      let a2 = "";

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 170 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        [mia, alice, bob, carl, hana] = await Promise.all([seat(co.mia), seat(co.alice), seat(co.bob), seat(co.carl), seat(co.hana)]);
        annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        await clock("2026-11-17", "10:30");
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("the queue and its badge (D01, D05, D10): a manager's reports' requests, nobody else's", async () => {
        a1 = await ask(alice, "2026-12-07", "2026-12-08");
        b1 = await ask(bob, "2026-12-09", "2026-12-10");
        a2 = await ask(alice, "2027-01-11", "2027-01-12");
        expect(mia.desk.who().roles).toContain("manager");
        expect(navKind(mia.desk.who().roles)).toBe("manager");
        const queue = await readQueue(mia.desk);
        const ids = queue.lines.map((l) => l.id);
        expect([a1, b1, a2].every((id) => ids.includes(id))).toBe(true);
        expect(badgeOf(queue.badge)).toBe(String(queue.lines.length));
        const line = queue.lines.find((l) => l.id === a1)!;
        expect([line.as, line.status, line.name, line.first_day, line.last_day, line.units, line.type?.code]).toEqual(["manager", "pending", "Alice Real", "2026-12-07", "2026-12-08", 2000, "annual"]);
        expect(line.may).toEqual(["approve", "decline"]);
        expect(queueGroups(queue.lines).map((g) => g.group)).toEqual(["manager"]);
        // An employee decides nothing, and Carl isn't anybody's decider for these yet.
        const alices = await readQueue(alice.desk);
        expect([alices.lines.length, badgeOf(alices.badge)]).toEqual([0, null]);
        expect((await readQueue(carl.desk)).lines.some((l) => [a1, b1, a2].includes(l.id))).toBe(false);
      }, 180_000);

      it("one request's own address (S31): the person's own, the manager's and HR's decision, nothing for anyone else", async () => {
        const id = await ask(bob, "2027-05-10", "2027-05-11");
        const as = async (who: Seat) => {
          const read = await readOneRequest(who.desk, who.me, id);
          return [read.kind, read.kind === "decide" ? read.card.as : read.kind === "own" ? String(read.row.id) : null, lightsOf(read)];
        };
        expect(await as(bob)).toEqual(["own", id, "timeoff"]);
        expect(await as(mia)).toEqual(["decide", "manager", "approvals"]);
        expect(await as(hana)).toEqual(["decide", "hr", "approvals"]);
        // A colleague, and a manager who isn't Bob's: the same page as a request that isn't there.
        expect(await as(alice)).toEqual(["none", null, null]);
        expect(await as(carl)).toEqual(["none", null, null]);
        expect((await readOneRequest(alice.desk, alice.me, "999999")).kind).toBe("none");
        ok(await door(stand).decide(co.mia.caller, id, "declined", "Not this week."));
        // Decided, it is still the person's to read, and still the manager's card.
        expect(await as(bob)).toEqual(["own", id, "timeoff"]);
        expect((await as(mia))[0]).toBe("decide");
      }, 180_000);

      it("deciding from the card (D03, D09): approve, a stale card, decline with a reason, one's own request", async () => {
        const card = await cardOf(mia, a1);
        expect([card.as, cardView(card), card.type?.code, card.fits]).toEqual(["manager", "decide", "annual", true]);
        expect(card.balance?.map((b) => b.year)).toEqual([2026]);
        expect(card.balance![0]!.before - card.balance![0]!.after).toBe(2000);
        expect(Array.isArray(card.alsoAway)).toBe(true);
        const done = await decideCard(mia.desk, card, "approved", null, await today());
        if (!done.ok) throw new Error(`refused: ${done.refusal.wireCode} ${done.refusal.message}`);
        expect([done.value.status, outcomeOf("decide", "approved", done.value)]).toEqual(["approved", "approved"]);
        // The card read before it moved is refused, as one look-again outcome.
        const stale = await decideCard(mia.desk, card, "declined", null, await today());
        expect(!stale.ok && stale.refusal.code).toBe("LEAVE_MOVED");
        const decided = await cardOf(mia, a1);
        // S20 offers the decider "withdraw" on approved leave; before it, the card offers nothing.
        expect(cardView(decided)).toBe(HAS.has("S20") ? "withdraw" : "decided");

        const no = await decideCard(mia.desk, await cardOf(mia, b1), "declined", "The launch lands that week.", await today());
        expect(no.ok && no.value.status).toBe("declined");
        const bobs = await readMyTimeOff(bob.desk, bob.me);
        const event = bobs.events.find((e) => String(e["request_id"]) === b1 && e["kind"] === "declined");
        const data = typeof event?.["data"] === "string" ? (JSON.parse(event["data"]) as Record<string, unknown>) : (event?.["data"] as Record<string, unknown> | undefined);
        expect(data?.["note"]).toBe("The launch lands that week.");

        // D09: Alice's own request reads as hers, with no decision on it.
        const hers = await cardOf(alice, a2);
        expect([hers.as, cardView(hers)]).toEqual(["person", "own"]);
      }, 180_000);

      it("HR stepping in must say why (S15q), and the reason is kept", async () => {
        const card = await cardOf(hana, a2);
        expect([card.as, card.noteNeeded, cardView(card)]).toEqual(["hr", true, "decide"]);
        const bare = await decideCard(hana.desk, card, "approved", null, await today());
        expect(!bare.ok && bare.refusal.code).toBe("VALIDATION_FAILED");
        const done = await decideCard(hana.desk, card, "approved", "Mia is out until December.", await today());
        expect(done.ok && done.value.status).toBe("approved");
      }, 120_000);

      it("two steps (D04): the manager's approval leaves it pending at step 2, HR's books it", async () => {
        const long = await ask(bob, "2027-02-01", "2027-02-09");
        const first = await decideCard(mia.desk, await cardOf(mia, long), "approved", null, await today());
        if (!first.ok) throw new Error(`refused: ${first.refusal.wireCode} ${first.refusal.message}`);
        expect([first.value.status, first.value.step, outcomeOf("decide", "approved", first.value)]).toEqual(["pending", 2, "step"]);
        const hrQueue = await readQueue(hana.desk);
        const line = hrQueue.lines.find((l) => l.id === long)!;
        expect([line.as, line.step, chipOf(line, await today())]).toEqual(["hr", 2, "step2"]);
        expect(queueGroups(hrQueue.lines).some((g) => g.group === "hr")).toBe(true);
        const second = await decideCard(hana.desk, await cardOf(hana, long), "approved", null, await today());
        expect(second.ok && [second.value.status, second.value.step]).toEqual(["approved", null]);
      }, 180_000);

      it("a change of dates: approved, and declined with the old dates kept", async () => {
        const row = await own(alice, a1);
        const asked = await alice.desk.leave.changeAsk(a1, { first_day: "2026-12-14", last_day: "2026-12-15", first_part: "full", last_part: "full" }, seenOf(row));
        if (!asked.ok) throw new Error(`refused: ${asked.refusal.wireCode} ${asked.refusal.message}`);
        const line = (await readQueue(mia.desk)).lines.find((l) => l.id === a1)!;
        expect([line.status, line.proposal?.first_day, chipOf(line, await today())]).toEqual(["approved", "2026-12-14", "change"]);
        const card = await cardOf(mia, a1);
        expect([cardView(card), moveKindOf(card, await today())]).toEqual(["change", "change"]);
        const done = await decideCard(mia.desk, card, "approved", null, await today());
        if (!done.ok) throw new Error(`refused: ${done.refusal.wireCode} ${done.refusal.message}`);
        expect([done.value.first_day, done.value.last_day, done.value.proposal_first_day, outcomeOf("change", "approved", done.value)]).toEqual(["2026-12-14", "2026-12-15", null, "changeApproved"]);

        const again = await alice.desk.leave.changeAsk(a1, { first_day: "2026-12-16", last_day: "2026-12-17", first_part: "full", last_part: "full" }, seenOf(await own(alice, a1)));
        expect(again.ok).toBe(true);
        const kept = await decideCard(mia.desk, await cardOf(mia, a1), "declined", "That week is the audit.", await today());
        if (!kept.ok) throw new Error(`refused: ${kept.refusal.wireCode} ${kept.refusal.message}`);
        expect([kept.value.first_day, kept.value.proposal_first_day, outcomeOf("change", "declined", kept.value)]).toEqual(["2026-12-14", null, "changeDeclined"]);
      }, 180_000);

      it("back early, confirmed through its own verb: the days after it return", async () => {
        const id = await ask(bob, "2026-11-18", "2026-11-20");
        ok(await door(stand).decide(co.mia.caller, id, "approved"));
        await clock("2026-11-19", "10:00");
        const back = await bob.desk.leave.backEarlyAsk(id, "2026-11-19", seenOf(await own(bob, id)));
        if (!back.ok) throw new Error(`refused: ${back.refusal.wireCode} ${back.refusal.message}`);
        const card = await cardOf(mia, id);
        expect([cardView(card), moveKindOf(card, "2026-11-19")]).toEqual(["change", "back"]);
        const done = await decideCard(mia.desk, card, "approved", null, "2026-11-19");
        if (!done.ok) throw new Error(`refused: ${done.refusal.wireCode} ${done.refusal.message}`);
        expect([done.value.last_day, done.value.units, done.value.proposal_last_day, outcomeOf("back", "approved", done.value)]).toEqual(["2026-11-19", 2000, null, "back"]);
      }, 180_000);

      it.runIf(HAS.has("S23"))("giving up approved leave (S23): asked with a reason, kept once, then cancelled and the days back", async () => {
        const id = await ask(alice, "2027-04-05", "2027-04-06");
        ok(await door(stand).decide(co.mia.caller, id, "approved"));
        const booked = await own(alice, id);
        expect(movesOf(booked, await today(), "annual")).toEqual(["change", "giveUp"]);
        expect((await cardOf(alice, id)).may).toEqual(["change", "back-early", "ask-cancel"]);
        const before = leftIn2027(await alice.desk.leave.state());

        const asked = await askGiveUp(alice.desk, booked, "  Plans fell through.  ");
        if (!asked.ok) throw new Error(`refused: ${asked.refusal.wireCode} ${asked.refusal.message}`);
        // Nothing moves until it is decided: still approved, the days still booked.
        expect([asked.value.status, asked.value.proposal_first_day, asked.value.proposal_last_day]).toEqual(["approved", "2027-04-05", null]);
        const waiting = await own(alice, id);
        expect([pillOf(waiting, await today()), movesOf(waiting, await today(), "annual")]).toEqual(["giveUp", []]);
        expect((await cardOf(alice, id)).may).toEqual([]);

        // Mia sees a give-up, with Alice's reason (S24 a), and keeps the leave once.
        const line = (await readQueue(mia.desk)).lines.find((l) => l.id === id)!;
        expect([line.status, chipOf(line, await today())]).toEqual(["approved", "cancel"]);
        const card = await cardOf(mia, id);
        expect([cardView(card), moveKindOf(card, await today()), card.proposal?.reason ?? null]).toEqual(["change", "cancel", HAS.has("S24a") ? "Plans fell through." : null]);
        const kept = await decideCard(mia.desk, card, "declined", "We need you for the stocktake.", await today());
        if (!kept.ok) throw new Error(`refused: ${kept.refusal.wireCode} ${kept.refusal.message}`);
        expect([kept.value.status, kept.value.proposal_first_day, outcomeOf("cancel", "declined", kept.value)]).toEqual(["approved", null, "kept"]);
        const after = await readMyTimeOff(alice.desk, alice.me);
        const row = after.requests.find((r) => String(r.id) === id)!;
        expect(storyOf(row, after.events, await today()).map((s) => s.key)).toEqual(expect.arrayContaining(["timeoff.ev.cancelAsked", "timeoff.ev.cancelDeclined"]));
        expect(wroteOf(row, after.events)).toEqual({ who: "decider", words: "We need you for the stocktake." });

        // Asked again, approved: cancelled, and the days come back.
        const again = await askGiveUp(alice.desk, row, "");
        if (!again.ok) throw new Error(`refused: ${again.refusal.wireCode} ${again.refusal.message}`);
        const done = await decideCard(mia.desk, await cardOf(mia, id), "approved", null, await today());
        if (!done.ok) throw new Error(`refused: ${done.refusal.wireCode} ${done.refusal.message}`);
        expect([done.value.status, outcomeOf("cancel", "approved", done.value)]).toEqual(["cancelled", "cancelApproved"]);
        expect((await own(alice, id))["status"]).toBe("cancelled");
        const left = leftIn2027(await alice.desk.leave.state());
        if (before !== null && left !== null) expect(left - before).toBe(2000);
        // The person never withdraws approved leave: the verb refuses them (S20).
        const id2 = await ask(alice, "2027-04-12", "2027-04-12");
        ok(await door(stand).decide(co.mia.caller, id2, "approved"));
        const mine = await own(alice, id2);
        const refused = await alice.desk.leave.withdraw(id2, "No longer needed.", seenOf(mine));
        expect(!refused.ok && ["LEAVE_NOT_DECIDER", "NOT_FOUND", "FORBIDDEN"].includes(refused.refusal.code)).toBe(true);
      }, 240_000);

      it("withdrawing approval (D13) needs a reason, and the days go back", async () => {
        const card = await cardOf(mia, a1);
        const blank = await withdrawCard(mia.desk, card, "   ");
        expect(!blank.ok && blank.refusal.code).toBe("VALIDATION_FAILED");
        const done = await withdrawCard(mia.desk, card, "The audit moved to that week.");
        if (!done.ok) throw new Error(`refused: ${done.refusal.wireCode} ${done.refusal.message}`);
        expect(done.value.status).toBe("withdrawn");
        expect((await own(alice, a1))["status"]).toBe("withdrawn");
      }, 120_000);

      it("the team (D16): a manager's reports' days, a waiting day dashed, nothing for anyone else", async () => {
        const pending = await ask(alice, "2026-11-26", "2026-11-27");
        const window = teamWindow("2026-11-19");
        expect([window.from, window.to]).toEqual(["2026-11-16", "2026-11-29"]);
        const team = await readTeam(mia.desk, window.from, window.to);
        const bobs = team.lines.find((l) => l.person === co.bob.employeeId)!;
        expect(bobs.name).toBe("Bob Real");
        expect(cellOf(bobs, "2026-11-18")).toMatchObject({ kind: "type", code: "annual", waiting: false });
        expect(cellOf(bobs, "2026-11-20")).toEqual({ kind: "off" });
        const alices = team.lines.find((l) => l.person === co.alice.employeeId)!;
        expect(cellOf(alices, "2026-11-26")).toMatchObject({ kind: "type", code: "annual", waiting: true });
        // An employee has no team; Carl's one report, Mia, has no days here.
        expect((await readTeam(alice.desk, window.from, window.to)).lines).toEqual([]);
        expect((await readTeam(carl.desk, window.from, window.to)).lines).toEqual([]);
        // HR reads anyone.
        expect((await readTeam(hana.desk, window.from, window.to)).lines.some((l) => l.person === co.bob.employeeId)).toBe(true);
        ok(await door(stand).decide(co.mia.caller, pending, "declined", "Not this week."));
      }, 180_000);

      it("contested days (D11, D12): places per day, nobody chosen for you, approvals then declines, notDone", async () => {
        // The sample has its own leave in the window: the limit's places are set one above the busiest day's, so one place is free each day.
        const limit = await stand.create("absence_limits", { first_day: "2027-03-15", last_day: "2027-03-18", places: 1, requests_close_on: "2027-03-01", rule: "At most one more person away." });
        const limitId = String(limit["id"]);
        const days = ["2027-03-15", "2027-03-16", "2027-03-17", "2027-03-18"];
        const ra = await ask(alice, "2027-03-15", "2027-03-17");
        const rb = await ask(bob, "2027-03-16", "2027-03-18");
        const first = await mia.desk.leave.contested(limitId, days);
        if (!first.ok) throw new Error(`refused: ${first.refusal.wireCode} ${first.refusal.message}`);
        const busiest = Math.max(...first.value.days.map((d) => d.taken));
        await stand.patch("absence_limits", limitId, { places: busiest + 1 });
        // Found for lane D: the manager role reads no `absence_limits`, so Approvals lists no limit for Mia.
        const limits = await readLimits(mia.desk, await today());
        // Lane D's S31 grant: the manager reads the company's limits, the sample's among them.
        if (HAS.has("D-limits")) expect(limits.limits.map((l) => String(l.id))).toContain(limitId);
        else expect(limits.limits).toEqual([]);
        const read = await readContested(mia.desk, limitId);
        // Without a read of the limit, the screen can't ask: it says there's nothing here for this person.
        expect(read.limit === null).toBe(!HAS.has("D-limits"));

        const preview = await mia.desk.leave.contested(limitId, days);
        if (!preview.ok) throw new Error(`refused: ${preview.refusal.wireCode} ${preview.refusal.message}`);
        const p = preview.value;
        expect(p.days.map((d) => [d.day, d.places, d.left])).toEqual(days.map((d) => [d, busiest + 1, busiest + 1 - first.value.days.find((x) => x.day === d)!.taken]));
        expect(p.days.every((d) => d.left >= 1)).toBe(true);
        expect(p.rows.map((r) => r.id).sort()).toEqual([ra, rb].sort());
        const rowA = p.rows.find((r) => r.id === ra)!;
        const rowB = p.rows.find((r) => r.id === rb)!;
        expect([rowA.as, rowA.hadLastYear, typeof rowA.balanceAfter, rowA.may]).toEqual(["manager", false, "number", ["approve", "decline"]]);
        // Alice chosen, Bob overfills a shared day only where one place was left.
        const tight = p.days.find((d) => d.left === 1 && rowA.days.includes(d.day) && rowB.days.includes(d.day))?.day ?? null;
        expect(overfills(p, [ra], rowB)).toBe(tight);
        expect(overfills(p, [], rowB)).toBeNull();

        // notDone, from the server: a stale approval stops the run, and the decline after it is never tried.
        const stopped = await mia.desk.leave.contestedApply({ approve: [ra], decline: [rb], seen: { [ra]: { status: "pending", updated_at: "2026-01-01T00:00:00.000Z" }, [rb]: { status: rowB.status, updated_at: rowB.updated_at! } } });
        if (!stopped.ok) throw new Error(`refused: ${stopped.refusal.wireCode} ${stopped.refusal.message}`);
        expect([stopped.value.approved, stopped.value.declined, stopped.value.stopped?.id, stopped.value.stopped?.code, stopped.value.notDone]).toEqual([[], [], ra, "LEAVE_MOVED", [rb]]);

        const applied = await applyContested(mia.desk, p, [ra], "The places are taken on these days.");
        if (!applied.ok) throw new Error(`refused: ${applied.refusal.wireCode} ${applied.refusal.message}`);
        expect([applied.approved.approved, applied.declined?.declined, applied.heldDeclines]).toEqual([[ra], [rb], false]);
        expect([(await own(alice, ra))["status"], (await own(bob, rb))["status"]]).toEqual(["approved", "declined"]);
        // The reason reached only the person it explains.
        const bobs = await readMyTimeOff(bob.desk, bob.me);
        const declined = bobs.events.find((e) => String(e["request_id"]) === rb && e["kind"] === "declined");
        const said = typeof declined?.["data"] === "string" ? (JSON.parse(declined["data"]) as Record<string, unknown>) : (declined?.["data"] as Record<string, unknown> | undefined);
        expect(said?.["note"]).toBe("The places are taken on these days.");
        const alices = await readMyTimeOff(alice.desk, alice.me);
        const approved = alices.events.find((e) => String(e["request_id"]) === ra && e["kind"] === "approved");
        const plain = typeof approved?.["data"] === "string" ? (JSON.parse(approved["data"]) as Record<string, unknown>) : (approved?.["data"] as Record<string, unknown> | null | undefined);
        expect(plain?.["note"] ?? null).toBeNull();

        // Asked again, nothing is waiting: Mia learns nothing, HR sees an empty group.
        const after = await mia.desk.leave.contested(limitId, days);
        expect(after.ok ? after.value.rows.filter((r) => [ra, rb].includes(r.id)) : "NOT_FOUND").toEqual(after.ok ? [] : "NOT_FOUND");
        const hr = await hana.desk.leave.contested(limitId, days);
        expect(hr.ok && hr.value.rows.some((r) => [ra, rb].includes(r.id))).toBe(false);
      }, 240_000);

      it("a cover (D14): named, in the cover's queue as Time off, decided, and ended", async () => {
        const from = await today();
        let coverId: string;
        const named = await setCover(mia.desk, co.carl.employeeId, from, "2026-11-27");
        if (HAS.has("S19")) {
          if (!named.ok) throw new Error(`refused: ${named.refusal.wireCode} ${named.refusal.message}`);
          expect([named.value.for_user_id, named.value.cover_user_id, named.value.cover_employee_id]).toEqual([co.mia.userId, co.carl.userId, co.carl.employeeId]);
          coverId = String(named.value.id);
          const self = await setCover(mia.desk, co.mia.employeeId, "2027-03-01", "2027-03-05");
          const report = await setCover(mia.desk, co.alice.employeeId, "2027-03-01", "2027-03-05");
          // Cora has no team of her own and isn't HR.
          const peer = await setCover(mia.desk, co.cora.employeeId, "2027-03-01", "2027-03-05");
          const code = (r: typeof self) => (r.ok ? "ok" : String((r.refusal.details["fields"] as Record<string, { code?: string }> | undefined)?.["cover"]?.code ?? (r.refusal.details["fields"] as Record<string, { code?: string }> | undefined)?.["cover_user_id"]?.code ?? r.refusal.code));
          expect([code(self), code(report), code(peer)]).toEqual(["self", "own-report", "cannot-decide"]);
          const twice = await setCover(mia.desk, co.carl.employeeId, from, "2026-11-25");
          expect(!twice.ok && twice.refusal.code).toBe("LEAVE_OVERLAP");
        } else {
          // Before S19 the door takes an account id only: the picker's row id is refused, and nothing is stored.
          expect(!named.ok && named.refusal.code).toBe("VALIDATION_FAILED");
          coverId = ok(await door(stand).cover(co.mia.caller, co.mia.userId, co.carl.userId, from, "2026-11-27"), 201).data.id;
        }
        const mine = await readCovers(mia.desk, mia.me.employee.id, from);
        expect(mine.mine.map((c) => String(c.id))).toEqual([coverId]);
        // The picker leaves out Mia and her own reports.
        const pickable = mine.people.map((p) => String(p.id));
        expect([pickable.includes(co.carl.employeeId), pickable.includes(co.mia.employeeId), pickable.includes(co.alice.employeeId), pickable.includes(co.bob.employeeId)]).toEqual([true, false, false, false]);
        // The stored row names an account, not a person: without the server's name (S24 c), the screen names nobody.
        expect(coverName(mine.mine[0]!, mine.everyone)).toBe(HAS.has("S24c") ? "Carl Real" : null);

        // While Mia is away and covered, Carl decides her team's requests and reads no type (D06, P2a-F2).
        const away = await ask(mia, from, "2026-11-20");
        const off = await decideCard(carl.desk, await cardOf(carl, away), "approved", null, from);
        expect(off.ok && off.value.status).toBe("approved");
        const id = await ask(alice, "2026-12-02", "2026-12-03");
        // The request's own address opens for the cover as the decision (S31).
        const viaAddress = await readOneRequest(carl.desk, carl.me, id);
        expect([viaAddress.kind, viaAddress.kind === "decide" ? viaAddress.card.as : null]).toEqual(["decide", "cover"]);
        const line = (await readQueue(carl.desk)).lines.find((l) => l.id === id)!;
        expect([line.as, line.type, line.label, queueGroups([line])[0]?.group]).toEqual(["cover", undefined, "Time off", "cover"]);
        const card = await cardOf(carl, id);
        expect([card.as, card.type, card.balance, card.events, card.label]).toEqual(["cover", undefined, undefined, undefined, "Time off"]);
        const done = await decideCard(carl.desk, card, "approved", null, from);
        expect(done.ok && done.value.status).toBe("approved");
        // Approved, Carl still holds the card as the next person up from Mia, so it offers him withdraw, and it is his to use.
        const after = await cardOf(carl, id);
        expect(cardView(after)).toBe("withdraw");
        const late = await withdrawCard(carl.desk, after, "Plans changed.");
        expect(late.ok, late.ok ? "" : `${late.refusal.wireCode} ${late.refusal.message}`).toBe(true);

        const ended = await mia.desk.leave.coverRemove(coverId);
        expect(ended.ok).toBe(true);
        expect((await readCovers(mia.desk, mia.me.employee.id, from)).mine).toEqual([]);
      }, 240_000);

      it("a hidden type reads Away, with no sick move, and a move sends back what the card said (S51 M1)", async () => {
        // Mia is back from the time off the cover was for.
        await clock("2026-11-23", "10:00");
        const types = await stand.rows("leave_types");
        const typeOf = (code: string) => types.find((t) => t["code"] === code)!["id"];
        const recordPast = async (code: string, first: string, last: string) =>
          ok(await co.hana.caller.post<{ data: { id: string } }>(door(stand).leave(`${encodeURIComponent("hr_leave_requests")}/record-past`), { employee_id: co.alice.employeeId, type: typeOf(code), first_day: first, last_day: last, reason: "Recorded late" }), 201).data.id;
        // Mia has managed Alice since 17 November. HR records Alice off sick before then, and on parental leave (discreet).
        const ill = await recordPast("sick", "2026-11-09", "2026-11-10");
        const parental = await recordPast("parental", "2026-11-11", "2026-11-12");
        const en = makeDeskT("en-US");
        const shown = [];
        for (const id of [ill, parental]) {
          const card = await cardOf(mia, id);
          expect([card.as, card.status, card.may, card.type, card.label, card.updated_at, card.fits]).toEqual(["manager", "away", [], undefined, "Time off", null, true]);
          expect(card).not.toHaveProperty("note");
          expect(cardView(card)).toBe("decided");
          expect(en(stateKeyOf(card.status))).toBe("Away");
          expect(JSON.stringify(card)).not.toMatch(/sick|reported|recorded|parental/i);
          // Who else is away is about the days, not the request.
          const { id: _id, first_day: _f, last_day: _l, alsoAway: _a, ...rest } = card;
          shown.push(rest);
        }
        // The two cards are one, but for the request, its days and who else is away on them.
        expect(shown[0]).toEqual(shown[1]);
        // HR still reads the report as it is.
        const hr = await cardOf(hana, ill);
        expect([hr.status, hr.type?.code]).toEqual(["recorded", "sick"]);

        // Bob asks for parental leave and Mia approves it (the type set to need a decision here); then Bob reports to Alice,
        // so Mia is the next person up and keeps the card to withdraw her approval.
        await stand.patch("leave_types", typeOf("parental"), { needs_approval: true });
        try {
          const parentalAhead = await bob.desk.leave.request({ employee_id: bob.me.employee.id, leave_type_id: typeOf("parental") as string, first_day: "2027-08-16", last_day: "2027-08-17", first_part: "full", last_part: "full" }, mintKey());
          if (!parentalAhead.ok) throw new Error(`refused: ${parentalAhead.refusal.wireCode} ${parentalAhead.refusal.message}`);
          const id = String(parentalAhead.value.id);
          const approved = await decideCard(mia.desk, await cardOf(mia, id), "approved", null, day);
          expect(approved.ok ? approved.value.status : `${approved.refusal.wireCode} ${approved.refusal.message}`).toBe("approved");
          await stand.patch("employees", co.bob.employeeId, { manager_id: co.alice.employeeId });
          const card = await cardOf(mia, id);
          expect([card.as, card.status, card.may, card.type, card.label]).toEqual(["next-up", "away", ["withdraw"], undefined, "Time off"]);
          expect(cardView(card)).toBe("withdraw");
          // The desk sends back `away`, as the card said it; the engine holds it to the state stored.
          const taken = await withdrawCard(mia.desk, card, "Signed by mistake.");
          expect(taken.ok ? taken.value.status : `${taken.refusal.wireCode} ${taken.refusal.message}`).toBe("withdrawn");
        } finally {
          await stand.patch("employees", co.bob.employeeId, { manager_id: co.mia.employeeId });
          await stand.patch("leave_types", typeOf("parental"), { needs_approval: false });
        }
      }, 240_000);
    });
  });
});
