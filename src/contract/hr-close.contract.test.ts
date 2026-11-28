/**
 * HR'S CLOSE THE YEAR ON THE REAL ROUTES (T07 F10: D48-D50).
 *
 * The screen's own reads and writes (`screens/hr/close/reads.ts`) run through
 * `AdminiumDesk` over Hana's session (the app's `hr` role alone), against the
 * engine's `close` run. The sample's people never move (D38), so the lines
 * are the real people's, each with a lot posted by a request of their own.
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { groupsOf, heldLots, toApply, toUndo } from "../desk/screens/hr/close/model.ts";
import { applyClose, freshNotices, previewClose, readLatestClose, readNotices, readYearLeftOpen, skippedOf, undoClose, type CloseRead } from "../desk/screens/hr/close/reads.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { ADMIN, PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's close contract must run here, and cannot: ${why}`);

const DB = "lane_f_close";

describe.skipIf(why !== null)(`HR's close the year on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let staffNow: Caller;
      const ask = async (person: Person, from: string, to: string) => {
        const { desk } = await deskOf(person.caller);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const out = await desk.leave.request({ employee_id: person.employeeId, leave_type_id: annual["id"], first_day: from, last_day: to, first_part: "full", last_part: "full" } as never, `${person.employeeId}-${from}-key-of-enough-length`);
        if (!out.ok) throw new Error(`request: ${JSON.stringify(out.refusal)}`);
      };

      /**
       * After New Year every session from November has passed its 30 days, so a
       * new HR person is made as company.ts makes one: a row, the app's door,
       * the slip's code, then the role.
       */
      const hrAfterNewYear = async (): Promise<AdminiumDesk> => {
        const staff = new Caller(stand.server.base, { origin: stand.server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        const first = async (ref: string) => ok(await staff.get<{ data: Record<string, unknown>[] }>(`${stand.data(ref)}?limit=1`)).data[0]!;
        const [position, location, pattern] = [await first("positions"), await first("locations"), await first("work_patterns")];
        const made = ok(await staff.post<{ data: { id: unknown } }>(stand.data("employees"), { values: { name: "Hal Real", position_id: position["id"], location_id: location["id"], listed: true }, children: { employment: [{ values: { start_date: "2024-01-08", status: "active" } }], employment_terms: [{ values: { valid_from: "2024-01-08", pattern_id: pattern["id"], share: 1000 } }] } }), 201).data;
        const invited = ok(await staff.post<{ results: { userId?: string; slip?: { token: string } }[] }>("/api/v1/apps/hr/people/invite", { rows: [{ row: String(made.id), signInName: `hal-${engine}`, deliver: "slip" }] })).results[0]!;
        const secret = "Hal-new-year-password-1!";
        ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: invited.slip!.token, newPassword: secret }));
        const roles = ok(await staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const held = ok(await staff.get<{ roles?: { id: string }[]; user?: { roles?: { id: string }[] } }>(`/api/v1/users/${invited.userId!}`));
        const current = (held.user?.roles ?? held.roles ?? []).map((r) => r.id);
        ok(await staff.put(`/api/v1/users/${invited.userId!}/roles`, { roleIds: [...current, roles.find((r) => /^hr$/i.test(r.name))!.id] }));
        const hal = new Caller(stand.server.base, { origin: stand.server.base });
        await hal.signInToScreens(`hal-${engine}`, secret, "hr");
        const { desk } = await deskOf(hal);
        await meOf(desk);
        staffNow = staff;
        return desk;
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 18 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        await ask(co.alice, "2026-12-01", "2026-12-02");
        await ask(co.bob, "2026-12-03", "2026-12-03");
        await ask(co.carl, "2026-12-07", "2026-12-08");
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("has no close of 2026 until HR asks for a preview, which posts nothing (D48)", async () => {
        expect(await readLatestClose(hana, 2026)).toBeNull();
        const lotsBefore = (await stand.rows("leave_lots")).length;
        const out = await previewClose(hana, 2026);
        expect(out.ok).toBe(true);
        if (!out.ok) return;
        const names = out.value.lines.map((l) => l.name).sort();
        expect(names).toEqual(expect.arrayContaining(["Alice Real", "Bob Real", "Carl Real"]));
        // The sample's people never move: none of the 48 has a line.
        expect(names.some((n) => !n.endsWith(" Real"))).toBe(false);
        // No notice went to anyone this year, so nobody's days can lapse.
        const groups = groupsOf(out.value.lines);
        expect(groups.noNotice.lines.length).toBe(out.value.lines.length);
        const alice = out.value.lines.find((l) => l.name === "Alice Real")!;
        expect(alice).toMatchObject({ group: "noNotice", outcome: "previewed", lapse: 0, carry: 5000, until: "2027-03-31" });
        expect(alice.held).toBe(alice.left - alice.carry);
        expect((await stand.rows("leave_lots")).length).toBe(lotsBefore);
        // Read back as the screen opens it: the same run.
        expect((await readLatestClose(hana, 2026))?.run.id).toBe(out.value.run.id);
      });

      it("refuses to apply before the year has ended everywhere (P2b-F10)", async () => {
        const run = (await readLatestClose(hana, 2026))!;
        const out = await applyClose(hana, run.run.id, toApply(run.lines), () => {}, () => false);
        expect(out.ok).toBe(false);
        if (!out.ok) expect(out.refusal).toMatchObject({ status: 409, code: "LEAVE_YEAR_NOT_OVER" });
        expect((await readLatestClose(hana, 2026))!.lines.every((l) => l.outcome === "previewed")).toBe(true);
      });

      it("refuses the run to everyone who is not HR (S15x)", async () => {
        for (const person of [co.alice, co.mia, co.cora]) {
          const { desk } = await deskOf(person.caller);
          const out = await previewClose(desk, 2026);
          expect(out.ok).toBe(false);
          if (!out.ok) expect([403, 404]).toContain(out.refusal.status);
        }
      });

      it("applies a few people at a time after New Year, stops cleanly between them, and carries the days (D49)", async () => {
        // Before New Year Home says nothing of 2026, the year still running; nor of 2025, which nobody holds days of.
        expect(await readYearLeftOpen(hana, "2026-11-17")).toBeNull();
        await stand.server.setClock(Date.parse("2027-01-04T10:00:00Z"));
        hana = await hrAfterNewYear();
        // D51: once 2026 has ended, HR's Home names it until the close is posted.
        expect(await readYearLeftOpen(hana, "2027-01-04")).toBe(2026);
        const fresh = await previewClose(hana, 2026);
        if (!fresh.ok) throw new Error(JSON.stringify(fresh.refusal));
        const lines = toApply(fresh.value.lines);
        expect(lines.length).toBeGreaterThanOrEqual(3);
        const steps: number[] = [];
        let stopAfter = 1;
        const first = await applyClose(hana, fresh.value.run.id, lines, (p) => steps.push(p.done), () => stopAfter-- <= 0, 1);
        expect(first).toMatchObject({ ok: true, value: { done: 1, of: lines.length } });
        const midway = (await readLatestClose(hana, 2026))!;
        expect(midway.lines.filter((l) => l.outcome === "done")).toHaveLength(1);
        // Stopped part way: still open.
        expect(await readYearLeftOpen(hana, "2027-01-04")).toBe(2026);
        const rest = toApply(midway.lines);
        expect(rest).toHaveLength(lines.length - 1);
        const second = await applyClose(hana, fresh.value.run.id, rest, (p) => steps.push(p.done), () => false, 1);
        expect(second).toMatchObject({ ok: true, value: { done: rest.length, of: rest.length, failed: [] } });
        expect(steps).toEqual([1, ...rest.map((_, i) => i + 1)]);
        const after = (await readLatestClose(hana, 2026))!;
        expect(after.lines.every((l) => l.outcome === "done")).toBe(true);
        // Every line posted: Home's banner goes.
        expect(await readYearLeftOpen(hana, "2027-01-04")).toBeNull();
        // Alice's five days now sit in a lot of 2027's, usable until 31 March.
        const lots = ok(await staffNow.get<{ data: Record<string, unknown>[] }>(`${stand.data("leave_lots")}?limit=200&where=${encodeURIComponent(JSON.stringify({ column: "employee_id", op: "eq", value: Number(co.alice.employeeId) }))}`)).data.filter((l) => String(l["employee_id"]) === co.alice.employeeId);
        expect(lots.some((l) => Number(l["amount"]) === 5000 && String(l["post_key"]).startsWith("carry:"))).toBe(true);
        // Applying again changes nothing: there is nothing left to apply.
        expect(toApply(after.lines)).toEqual([]);
      });

      let firstRun: CloseRead;
      const lotsOf = async (person: Person) =>
        ok(await staffNow.get<{ data: Record<string, unknown>[] }>(`${stand.data("leave_lots")}?limit=200&where=${encodeURIComponent(JSON.stringify({ column: "employee_id", op: "eq", value: Number(person.employeeId) }))}`)).data.filter((l) => String(l["employee_id"]) === person.employeeId);

      it("sends a fresh notice for the days the close held, and only for those (B7)", async () => {
        firstRun = (await readLatestClose(hana, 2026))!;
        const bob = firstRun.lines.find((l) => l.name === "Bob Real")!;
        const lots = heldLots(bob);
        expect(lots.length).toBeGreaterThan(0);
        expect((await lotsOf(co.bob)).filter((l) => lots.includes(String(l["id"]))).every((l) => l["state"] === "held")).toBe(true);
        const out = await freshNotices(hana, lots);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value).toHaveLength(lots.length);
        expect(out.value[0]).toMatchObject({ employee_id: co.bob.employeeId, year: 2026, at_risk: bob.held });
        expect(out.value[0]!.take_by > "2027-01-04").toBe(true);
        // It is in the log, as a fresh notice to Bob.
        const logged = (await readNotices(hana, 2026)).filter((n) => n.kind === "fresh");
        expect(logged.map((n) => n.name)).toEqual(["Bob Real"]);
        // A lot the close did not hold gets none.
        const carried = (await lotsOf(co.bob)).find((l) => String(l["post_key"]).startsWith("carry:"))!;
        const refused = await freshNotices(hana, [String(carried["id"])]);
        expect(refused.ok).toBe(false);
        if (!refused.ok) expect(refused.refusal).toMatchObject({ status: 409, code: "LEAVE_NOT_HELD" });
      });

      it("takes one posted line back, and the person's lots stand as before the close (B8)", async () => {
        const alice = firstRun.lines.find((l) => l.name === "Alice Real")!;
        expect(toUndo(firstRun.lines).map((l) => l.id)).toContain(alice.id);
        const out = await undoClose(hana, firstRun.run.id, [alice]);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value).toMatchObject({ undone: [alice.id], refused: [] });
        const lots = await lotsOf(co.alice);
        expect(lots.some((l) => String(l["post_key"]).startsWith("carry:"))).toBe(false);
        expect(lots.filter((l) => alice.sources.some((s) => s.id === String(l["id"]))).every((l) => l["state"] === "open")).toBe(true);
        const after = (await readLatestClose(hana, 2026))!;
        expect(after.lines.find((l) => l.id === alice.id)?.outcome).toBe("undone");
        // Taking it back again is refused for that line alone, in its own words.
        const again = await undoClose(hana, firstRun.run.id, [alice]);
        if (again.ok) expect(again.value.refused[0]).toMatchObject({ id: alice.id, code: "LEAVE_RUN_NOT_APPLIED" });
      });

      it("previews Alice again and closes her alone; the people already closed are listed as held (B8)", async () => {
        const fresh = await previewClose(hana, 2026);
        if (!fresh.ok) throw new Error(JSON.stringify(fresh.refusal));
        const alice = fresh.value.lines.find((l) => l.name === "Alice Real")!;
        expect(alice).toMatchObject({ outcome: "previewed", carry: 5000, until: "2027-03-31" });
        const out = await applyClose(hana, fresh.value.run.id, [alice], () => {}, () => false);
        expect(out).toMatchObject({ ok: true, value: { done: 1, failed: [] } });
        expect((await lotsOf(co.alice)).some((l) => Number(l["amount"]) === 5000 && String(l["post_key"]).startsWith("carry:"))).toBe(true);
      });

      it("refuses to take back a close whose carried days are already booked, and says how many (LEAVE_RUN_SPENT)", async () => {
        const annual = ok(await staffNow.get<{ data: Record<string, unknown>[] }>(`${stand.data("leave_types")}?limit=50`)).data.find((t) => t["code"] === "annual")!;
        // November's session has ended: HR hands Alice a new slip, and she books 28 days, more than 2027 gives her alone.
        const slip = await hrOf(hana).signInLink(co.alice.employeeId, "slip");
        if (!slip.ok || slip.value.slip === undefined) throw new Error(`slip: ${JSON.stringify(slip)}`);
        const secret = "Alice-new-year-password-1!";
        ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: slip.value.slip.token, newPassword: secret }));
        const back = new Caller(stand.server.base, { origin: stand.server.base });
        await back.signInToScreens(`alice-${engine}`, secret, "hr");
        const { desk: aliceDesk } = await deskOf(back);
        const asked = await aliceDesk.leave.request({ employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2027-01-11", last_day: "2027-02-17", first_part: "full", last_part: "full" } as never, `${co.alice.employeeId}-2027-01-11-hr-key-of-enough-length`);
        if (!asked.ok) throw new Error(`request: ${JSON.stringify(asked.refusal)}`);
        const run = (await readLatestClose(hana, 2026))!;
        const alice = run.lines.find((l) => l.name === "Alice Real" && l.outcome === "done")!;
        const out = await undoClose(hana, run.run.id, [alice]);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.undone).toEqual([]);
        expect(out.value.refused[0]).toMatchObject({ id: alice.id, code: "LEAVE_RUN_SPENT" });
        expect(Number((out.value.refused[0]!.details as { shortBy?: unknown }).shortBy)).toBeGreaterThan(0);
      });

      it("says how many sample people a preview left out (S27 d)", async () => {
        const out = await hrOf(hana).runs.preview({ kind: "close", year: 2026 });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        // 47 of the 48: Callum has left (S41 43 gives him his `left_on`), so the close has no line of his to skip.
        expect(skippedOf(out.value)).toBe(47);
      });

      it("logs every yearly notice with its state, text and seen time, and sends nothing to a sample person (D50)", async () => {
        const notices = (await readNotices(hana, 2026)).filter((n) => n.kind === "yearly");
        expect(notices.length).toBeGreaterThan(0);
        const count = (s: string) => notices.filter((n) => n.state === s).length;
        expect(count("seen") + count("sent") + count("failed") + count("due")).toBe(notices.length);
        expect(notices.filter((n) => n.state === "seen").every((n) => n.seenAt !== null && n.text !== null)).toBe(true);
        const due = notices.find((n) => n.state === "due");
        expect(due).toBeDefined();
        const sent = await hrOf(hana).sendNotice(due!.id);
        expect(sent.ok).toBe(false);
        if (!sent.ok) expect(sent.refusal.code).toBe("LEAVE_SAMPLE_PERSON");
        // Each sent notice has its mail row, Gethin's bounced (S29), and Maya's is due. Since S42 the four notices the close
        // reads as seen carry their `seen_at`, so the log reads 34 seen and 9 sent where the comp's D50 draws 30 and 13 (F-D60).
        expect({ seen: count("seen"), sent: count("sent"), failed: count("failed"), due: count("due") }).toEqual({ seen: 34, sent: 9, failed: 1, due: 1 });
        expect(due!.name).toBe("Maya Torres");
      });

      it("shows Gethin's bounced notice as failed, as the comp's D50 draws it (S29)", async () => {
        const notices = (await readNotices(hana, 2026)).filter((n) => n.kind === "yearly");
        expect(notices.find((n) => n.state === "failed")?.name).toBe("Gethin Bevan");
      });
    });
  });
});
