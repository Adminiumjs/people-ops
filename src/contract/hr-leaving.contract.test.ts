/**
 * SOMEONE IS LEAVING ON THE REAL ROUTES (T07 F4: D29-D32; leave.md B11; D33;
 * S15i, S15r, S27 b, S33).
 *
 * The screen's own reads and writes (`screens/hr/leaving/reads.ts`) run
 * through `AdminiumDesk` over Hana's session. The case is the app's
 * `leaving_cases`; the leaving itself is the engine's `leaver` run: its
 * preview is the live statement, its apply waits for the one-way Announce
 * (or a quiet leaving), and its undo puts everything back. After the last day
 * the access-end job stops the account, HR closes the case, and Bring back
 * rehires them on the account they had, their address moved by the rehire.
 * SOURCE engines; the meta store (accounts, links, access ends) is the
 * harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { EMPTY_PERSON } from "../desk/screens/hr/people/model.ts";
import { addPerson, hrOf, pastMatches, readPeople } from "../desk/screens/hr/people/reads.ts";
import { stageOf } from "../desk/screens/hr/leaving/model.ts";
import { announce, closeCase, liveStatement, postLeaving, readLeaving, saveCase, startLeavingList, undoLeaving } from "../desk/screens/hr/leaving/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { addDays, dayStartIn } from "../desk/time.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's leaving contract must run here, and cannot: ${why}`);

const DB = "lane_f_leaving";
const TODAY = "2026-11-17";
/** Bob's last day: Thursday, two days on, so every session outlives it. */
const LAST = "2026-11-19";
const day = (value: unknown) => (value === null || value === undefined ? null : String(value).slice(0, 10));

describe.skipIf(why !== null)(`someone is leaving, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      const own = async (ref: string, person: Person) => (await stand.rows(ref)).filter((r) => String(r["employee_id"]) === person.employeeId);
      const personRow = async (person: Person) => (await stand.rows("employees")).find((e) => String(e["id"]) === person.employeeId)!;
      const requestsOf = async (person: Person) => (await own("leave_requests", person)).sort((a, b) => String(a["first_day"]).localeCompare(String(b["first_day"])));
      const ask = async (person: Person, first: string, last: string) => {
        const { desk } = await deskOf(person.caller);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const out = await desk.leave.request({ employee_id: person.employeeId, leave_type_id: annual["id"], first_day: first, last_day: last, first_part: "full", last_part: "full" } as never, `${person.employeeId}-${first}-leaving-key-of-enough-length`);
        if (!out.ok) throw new Error(`request ${first}: ${JSON.stringify(out.refusal)}`);
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 200 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        // One request across the last day, one after it: both waiting, so both close.
        await ask(co.bob, "2026-11-18", "2026-11-20");
        await ask(co.bob, "2026-12-01", "2026-12-02");
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("opens a case for HR alone, with its last day and reason (D29, D33)", async () => {
        const before = (await readLeaving(hana, co.bob.employeeId))!;
        expect(before.current).toBeNull();
        expect(stageOf(before.current, before.applied, TODAY)).toBe("none");
        const made = await saveCase(hana, co.bob.employeeId, null, { lastDay: LAST, reason: "resigned" });
        if (made === null || !made.ok) throw new Error(JSON.stringify(made));
        const read = (await readLeaving(hana, co.bob.employeeId))!;
        expect(read.current).toMatchObject({ lastDay: LAST, reason: "resigned", state: "draft" });
        expect(await saveCase(hana, co.bob.employeeId, read.current, { lastDay: LAST, reason: "resigned" })).toBeNull();
        for (const who of [co.bob, co.mia, co.alice]) expect([403, 404]).toContain((await who.caller.get(stand.data("leaving_cases"))).status);
      });

      it("starts the leaving list from its template, dated on the last day, and only HR sees it", async () => {
        const read = (await readLeaving(hana, co.bob.employeeId))!;
        expect(read.template.tasks.length).toBeGreaterThan(0);
        const out = await startLeavingList(hana, read, LAST, co.hana.employeeId);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const after = (await readLeaving(hana, co.bob.employeeId))!;
        expect(after.list).toMatchObject({ kind: "leaving", anchor: LAST, announced: false });
        expect(after.list!.total).toBe(read.template.tasks.length);
        const { desk } = await deskOf(co.bob.caller);
        expect((await desk.rows("checklists")).filter((l) => l["kind"] === "leaving")).toEqual([]);
      });

      it("works the live statement out without posting anything (D30, B11)", async () => {
        const out = await liveStatement(hana, co.bob.employeeId, LAST);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const line = out.value.line!;
        expect(line).toMatchObject({ lastDay: LAST, announced: false, quiet: false, outcome: "previewed" });
        expect(line.requests.map((r) => [r.first, r.to])).toEqual([["2026-11-18", "closed"], ["2026-12-01", "closed"]]);
        const annual = line.statement.find((s) => s.code === "annual")!;
        expect(annual.year).toBe(2026);
        expect(annual.earned).toBeGreaterThan(0);
        // The days owed are plain figures, and what is asked and not decided is not in them.
        expect(annual.pending).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(annual.difference)).toBe(true);
        expect(out.value.sampleSkipped).toBe(0);
        expect((await requestsOf(co.bob)).map((r) => r["status"])).toEqual(["pending", "pending"]);
        expect(day((await personRow(co.bob))["left_on"])).toBeNull();
      });

      it("writes the run's year itself, the last day's, and refuses a wrong one (S38 a)", async () => {
        const live = await liveStatement(hana, co.bob.employeeId, LAST);
        if (!live.ok) throw new Error(JSON.stringify(live.refusal));
        const run = (await stand.rows("period_runs")).find((r) => r["kind"] === "leaver" && String(r["id"]) === live.value.runId);
        expect(Number(run!["year"])).toBe(2026);
        const wrong = await hrOf(hana).runs.preview({ kind: "leaver", year: 2027, scope: { employee_id: co.bob.employeeId }, input: { last_day: LAST } });
        expect(wrong.ok).toBe(false);
        if (!wrong.ok) expect(wrong.refusal.status).toBe(422);
      });

      it("refuses to post a leaving nobody has announced (S33)", async () => {
        const preview = await hrOf(hana).runs.preview({ kind: "leaver", scope: { employee_id: co.bob.employeeId }, input: { last_day: LAST } });
        if (!preview.ok) throw new Error(JSON.stringify(preview.refusal));
        const out = await hrOf(hana).runs.apply(preview.value.run.id);
        expect(out.ok).toBe(false);
        if (!out.ok) expect([out.refusal.status, out.refusal.code]).toEqual([409, "LEAVE_NOT_ANNOUNCED"]);
      });

      it("announces it one way: the list opens, the case and employment say so (D32, D33)", async () => {
        const read = (await readLeaving(hana, co.bob.employeeId))!;
        const out = await announce(hana, read);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const after = (await readLeaving(hana, co.bob.employeeId))!;
        expect([after.current!.state, after.list!.announced, after.employment!["status"]]).toEqual(["announced", true, "leaving"]);
        expect(stageOf(after.current, after.applied, TODAY)).toBe("announced");
        expect((await hrOf(hana).save("checklists", after.list!.id, { announced: "no" })).ok).toBe(false);
        // The case can't go back to being prepared either (S51 L4), and stays announced.
        const back = await hrOf(hana).save("leaving_cases", after.current!.id, { state: "draft" });
        expect(back.ok).toBe(false);
        if (!back.ok) expect([400, 409, 422]).toContain(back.refusal.status);
        expect((await readLeaving(hana, co.bob.employeeId))!.current!.state).toBe("announced");
        const { desk } = await deskOf(co.bob.caller);
        expect((await desk.rows("checklists")).filter((l) => l["kind"] === "leaving").length).toBe(1);
      });

      it("posts it: leave after the last day closes, left_on is set, access ends at the end of it (S15i, S15r)", { timeout: 180_000 }, async () => {
        const out = await postLeaving(hana, co.bob.employeeId, LAST, false);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.applied.failed).toEqual([]);
        expect(out.value.applied.applied.length).toBe(1);
        expect(out.value.line).toMatchObject({ outcome: "done", announced: true });
        expect((await requestsOf(co.bob)).map((r) => r["status"])).toEqual(["closed", "closed"]);
        expect(day((await personRow(co.bob))["left_on"])).toBe(LAST);
        const read = (await readLeaving(hana, co.bob.employeeId))!;
        expect(stageOf(read.current, read.applied, TODAY)).toBe("applied");
        // Still in on the last day: the access-end job runs at a minute to midnight and leaves Bob be.
        await stand.server.setClock(Date.parse("2026-11-19T23:59:00Z"));
        await new Promise((done) => setTimeout(done, 35_000));
        expect((await co.bob.caller.get(stand.data("leave_requests"))).status).toBe(200);
        expect(String((await personRow(co.bob))["user_id"] ?? "")).toBe(co.bob.userId);
        // The instant it ends is the engine's: the end of the last day in Sheffield, what the screen says (S38 d).
        // Only a console user reads it; HR's screens never reach the users route.
        const user = ok(await stand.staff.get<{ accessEndsAt: number | null }>(`/api/v1/users/${co.bob.userId}`));
        expect(user.accessEndsAt).toBe(dayStartIn(addDays(LAST, 1), "Europe/London"));
        expect([403, 404]).toContain((await co.hana.caller.get(`/api/v1/users/${co.bob.userId}`)).status);
      });

      it("refuses a second leaving for someone who has left", async () => {
        const out = await liveStatement(hana, co.bob.employeeId, LAST);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.line?.outcome).toBe("error");
      });

      it("posts a quiet leaving with no announcement and tells nobody, then takes it back (D31, P2b-F4)", async () => {
        const made = await saveCase(hana, co.alice.employeeId, null, { lastDay: TODAY, reason: "died" });
        if (made === null || !made.ok) throw new Error(JSON.stringify(made));
        // Whatever is kept for her to read or be sent names her account or her row.
        const hers = (row: Row) => Object.values(row).some((v) => String(v) === co.alice.userId) || String(row["employee_id"]) === co.alice.employeeId;
        const mail = async () => (await stand.rows("notices")).filter(hers).length + (await stand.rows("outbox")).filter(hers).length;
        const before = await mail();
        const out = await postLeaving(hana, co.alice.employeeId, TODAY, true);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.line).toMatchObject({ outcome: "done", quiet: true, announced: false });
        expect(day((await personRow(co.alice))["left_on"])).toBe(TODAY);
        expect(await mail()).toBe(before);
        const undone = await undoLeaving(hana, out.value.line!);
        if (!undone.ok) throw new Error(JSON.stringify(undone.refusal));
        expect(undone.value.undone).toEqual([out.value.line!.id]);
        expect(day((await personRow(co.alice))["left_on"])).toBeNull();
        const read = (await readLeaving(hana, co.alice.employeeId))!;
        expect(read.applied?.outcome).toBe("undone");
      });

      it("stops the account once the last day is over, then HR closes the case and Bring back rehires them (S27 b)", async () => {
        // Past midnight on Thursday: the access-end job's next round stops Bob.
        await stand.server.setClock(Date.parse("2026-11-20T00:00:40Z"));
        // At once his account reads as stopped; the job then takes his roles and ends the link to his row.
        expect((await co.bob.caller.get(stand.data("leave_requests"))).status).toBe(401);
        await until(async () => ((await personRow(co.bob))["user_id"] === null ? true : undefined), "the access-end job to end Bob's link", 180_000);
        // His row names no account now: the link to it is over, and the door says so, with the name he signed in with (S38 c).
        const [access] = await hrOf(hana).access([co.bob.employeeId]);
        expect(access).toMatchObject({ state: "ended", why: "ACCESS_ENDED", signInName: `bob-${engine}`, mayIssue: false, linkLive: false });
        const read = (await readLeaving(hana, co.bob.employeeId))!;
        expect(stageOf(read.current, read.applied, "2026-11-20")).toBe("over");
        const closed = await closeCase(hana, read);
        if (!closed.ok) throw new Error(JSON.stringify(closed.refusal));
        const after = (await readLeaving(hana, co.bob.employeeId))!;
        expect([after.current!.state, after.employment!["status"]]).toEqual(["closed", "left"]);

        const people = await readPeople(hana);
        const back = pastMatches(people.people, "bob")[0]!;
        expect(back.id).toBe(co.bob.employeeId);
        // Bring back fills the sign-in name from the door's answer, not a guess.
        expect(back.access?.signInName).toBe(`bob-${engine}`);
        const out = await addPerson(hana, { ...EMPTY_PERSON, first: "Bob", last: "Real", noMailbox: true, signInName: back.access!.signInName!, start: "2027-01-04", positionId: String(people.org.positions[0]!.id), locationId: String(back.locationId), patternId: String(people.org.patterns[0]!.id) }, people.org, "2026-11-20", back.id);
        if (!out.ok) throw new Error(JSON.stringify(out));
        expect(out.invite).toMatchObject({ outcome: "invited", userId: co.bob.userId });
        const rows: Row[] = (await stand.rows("employees")).filter((e) => String(e["name"]) === "Bob Real");
        expect(rows.length).toBe(2);
      }, 240_000);
    });
  });
});
