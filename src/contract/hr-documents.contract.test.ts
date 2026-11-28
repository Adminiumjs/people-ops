/**
 * COMPANY DOCUMENTS ON THE REAL ROUTES (T07 F5: D33, D34; S25's starter).
 *
 * The screens' own reads and writes (`screens/hr/documents/reads.ts`) run
 * through `AdminiumDesk` over each person's session: Hana (HR) publishes,
 * Alice (an employee) reads and says so, Sue (a starter, before day one)
 * reads the handbook as published, Hazel (HR and Confidential) keeps the
 * confidential area. The files go up through `/files` and open through
 * `/files/:id/content`; every open of a confidential document is in A3's read
 * log. SOURCE engines; the meta store (and the read log in it) is the
 * harness's SQLite.
 *
 * Hana holds HR and the employee role, as every HR person the app invites
 * does, and the engine judges her receipt for a colleague by her UPDATE
 * reach of `read_receipts`, which is the employee role's own rows: so she can
 * ask only herself (pinned below, for lane A). The publishing tests then run
 * with her employee role taken away, which is the shipped manifest's HR.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { NEW_POLICY, type Policy } from "../desk/screens/hr/documents/model.ts";
import { addConfidential, askToRead, publishVersion, readConfidential, readHandbook, readPublished } from "../desk/screens/hr/documents/reads.ts";
import { dayIn } from "../desk/time.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { CLOCK, PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the documents contract must run here, and cannot: ${why}`);

const DB = "lane_f_docs";
const REFUSED = [403, 404];
const pdf = (name: string) => new File([`%PDF-1.4\n% ${name}\n%%EOF\n`], name, { type: "application/pdf" });
/** The real people at work on the day: everyone `company.ts` makes but Sue, who starts on 7 Dec. */
const AT_WORK = ["alice", "bob", "mia", "carl", "hana", "cora", "hazel", "rex"] as const;

describe.skipIf(why !== null)(`company documents on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let alice: AdminiumDesk;
      /** A starter's desk keeps the handbook for two minutes, as the screen does: each read here is a fresh page. */
      const sue = async () => (await deskOf(co.sue.caller)).desk;
      let hazel: AdminiumDesk;
      let today = "";
      let timeOff: Policy;
      let v4File = "";
      const policy = async (title: string) => (await readHandbook(hana, today)).policies.find((p) => p.title === title)!;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 190 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        const me = await meOf(hana);
        // The server's day, on the contract's clock (the desk here measures no skew).
        today = dayIn(CLOCK, me.zone);
        alice = (await deskOf(co.alice.caller)).desk;
        hazel = (await deskOf(co.hazel.caller)).desk;
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("reads the sample's handbook, each newest version's receipts counted, and who would be asked (D33)", async () => {
        const read = await readHandbook(hana, today);
        expect(read.policies.map((p) => p.title).sort()).toEqual(["Time off policy", "What this app records", "Workshop safety rules"]);
        timeOff = read.policies.find((p) => p.title === "Time off policy")!;
        expect(timeOff).toMatchObject({ latest: { version: 3, publishedOn: "2026-11-09", href: null }, draft: null, next: 4, audience: 47, read: 38 });
        expect(timeOff.waiting).toHaveLength(9);
        expect(timeOff.waiting.every((w) => w.name !== "")).toBe(true);
        expect(read.first?.title).toBe("Time off policy");
        // The real people at work, and nobody from the sample, nor Sue before her first day.
        expect(read.audience.sort()).toEqual(AT_WORK.map((k) => co[k].employeeId).sort());
        expect(read.notAsked[String(timeOff.id)]!.sort()).toEqual([...read.audience].sort());
      });

      it.fails("lets HR who is also an employee ask a colleague to read a policy (lane A: a create is judged by the update reach)", async () => {
        expect(hana.who().roles).toEqual(expect.arrayContaining(["employee", "hr"]));
        const asked = await askToRead(hana, timeOff.latest!.id, [co.bob.employeeId]);
        expect(asked).toEqual({ ok: true, value: { asked: 1, refused: 0 } });
      });

      it("publishes version 4 of the Time off policy with its file, and asks everyone at work to read it (D33)", async () => {
        // HR alone, so the receipts for colleagues are hers to make (the pin above).
        const roles = ok(await stand.staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        ok(await stand.staff.put(`/api/v1/users/${co.hana.userId}/roles`, { roleIds: [roles.find((r) => /^hr$/i.test(r.name))!.id] }));
        hana = (await deskOf(co.hana.caller)).desk;
        expect(hana.who().roles).toEqual(["hr"]);
        const read = await readHandbook(hana, today);
        const out = await publishVersion(hana, read, { policy: String(timeOff.id), title: "", summary: "  Booking for 2027 opens on 1 December  ", file: pdf("time-off-v4.pdf") });
        expect(out).toMatchObject({ ok: true, version: 4, asked: AT_WORK.length, notAsked: 0 });
        const after = await policy("Time off policy");
        expect(after).toMatchObject({ latest: { version: 4, summary: "Booking for 2027 opens on 1 December", publishedOn: today }, draft: null, next: 5, audience: AT_WORK.length, read: 0 });
        expect(after.latest!.href).toMatch(/^\/api\/v1\/files\/file_[0-9A-Z]{26}\/content$/);
        v4File = after.latest!.href!;
        expect((await co.hana.caller.get(v4File)).status).toBe(200);
        expect((await readHandbook(hana, today)).notAsked[String(after.id)]).toEqual([]);
        // Alice holds a receipt of her own for it, unread.
        const mine = (await alice.rows("read_receipts")).filter((r) => String(r["version_id"]) === String(after.latest!.id));
        expect(mine.map((r) => [String(r["employee_id"]), r["state"]])).toEqual([[co.alice.employeeId, "unread"]]);
      });

      it("counts Alice once she reads it, with the server's who and when (D33)", async () => {
        const latest = (await policy("Time off policy")).latest!;
        const receipt = (await alice.rows("read_receipts")).find((r) => String(r["version_id"]) === String(latest.id))!;
        const read = await alice.saveOwn("read_receipts", receipt.id, { state: "read" }, { seen: { state: "unread" } });
        expect(read["state"]).toBe("read");
        expect(read["read_at"]).not.toBeNull();
        expect(String(read["read_by"])).toBe(co.alice.userId);
        const after = await policy("Time off policy");
        expect(after).toMatchObject({ audience: AT_WORK.length, read: 1 });
        expect(after.waiting.map((w) => w.employeeId)).not.toContain(co.alice.employeeId);
        // Reading is one way.
        await expect(alice.saveOwn("read_receipts", receipt.id, { state: "unread" })).rejects.toMatchObject({ status: expect.any(Number) });
      });

      it("gives the starter the handbook as published, its file, and no receipt (S25)", async () => {
        const handbook = await readPublished(await sue());
        const time = handbook.find((p) => p.title === "Time off policy")!;
        expect(time.version).toMatchObject({ version: 4, href: v4File });
        expect((await co.sue.caller.get(v4File)).status).toBe(200);
        expect(await (await sue()).rows("read_receipts")).toEqual([]);
        // A draft HR has not published stays HR's: its row and its file.
        const hr = hrOf(hana);
        const up = await hr.uploadFile("handbook_versions", "file", pdf("time-off-v5.pdf"), "time-off-v5.pdf");
        if (!up.ok) throw new Error(JSON.stringify(up.refusal));
        const draft = await hr.create("handbook_versions", { handbook_id: timeOff.id, version: 5, summary: "Not yet", file: up.value.ref });
        if (!draft.ok) throw new Error(JSON.stringify(draft.refusal));
        expect((await readPublished(await sue())).find((p) => p.title === "Time off policy")!.version.version).toBe(4);
        expect(REFUSED).toContain((await co.sue.caller.get(`/api/v1/files/${up.value.id}/content`)).status);
        expect(REFUSED).toContain((await co.alice.caller.get(`/api/v1/files/${up.value.id}/content`)).status);
        expect((await policy("Time off policy")).draft).toMatchObject({ id: draft.value.id, version: 5 });
      });

      it("finishes a draft a publish left behind, rather than making another (D33)", async () => {
        const read = await readHandbook(hana, today);
        const out = await publishVersion(hana, read, { policy: String(timeOff.id), title: "", summary: "Booking rules for 2027", file: null });
        expect(out).toMatchObject({ ok: true, version: 5, asked: AT_WORK.length });
        const after = await policy("Time off policy");
        expect(after).toMatchObject({ latest: { version: 5, summary: "Booking rules for 2027" }, draft: null, next: 6, read: 0 });
        // The draft's file went with it, and the starter now reads version 5.
        const raw = (await hana.rows("handbook_versions")).filter((v) => String(v["handbook_id"]) === String(timeOff.id));
        expect(after.latest!.href, JSON.stringify(raw)).not.toBeNull();
        expect((await readPublished(await sue())).find((p) => p.title === "Time off policy")!.version.version).toBe(5);
        expect((await co.sue.caller.get(after.latest!.href!)).status).toBe(200);
      });

      it("makes a new policy with its first version (F-D29)", async () => {
        const read = await readHandbook(hana, today);
        const out = await publishVersion(hana, read, { policy: NEW_POLICY, title: "Working from home", summary: "Who may, and how to ask", file: pdf("home.pdf") });
        expect(out).toMatchObject({ ok: true, version: 1, asked: AT_WORK.length });
        const made = await policy("Working from home");
        expect(made).toMatchObject({ slug: "working-from-home", latest: { version: 1 }, audience: AT_WORK.length });
        // A second one of the same title gets a key of its own.
        const again = await publishVersion(hana, await readHandbook(hana, today), { policy: NEW_POLICY, title: "Working from home", summary: "A second", file: null });
        expect(again.ok).toBe(true);
        expect((await readHandbook(hana, today)).policies.filter((p) => p.title === "Working from home").map((p) => p.slug).sort()).toEqual(["working-from-home", "working-from-home-2"]);
      });

      it("refuses a policy, a version or its file to anyone but HR", async () => {
        for (const desk of [alice, await sue()]) {
          const hr = hrOf(desk);
          const made = await hr.create("handbook_versions", { handbook_id: timeOff.id, version: 9, summary: "Mine" });
          expect(made.ok).toBe(false);
          if (!made.ok) expect(REFUSED.concat(400, 422)).toContain(made.refusal.status);
          const up = await hr.uploadFile("handbook_versions", "file", pdf("mine.pdf"), "mine.pdf");
          expect(up.ok).toBe(false);
          if (!up.ok) expect(up.refusal.status).toBe(403);
          const policyMade = await hr.create("handbook", { slug: `mine-${engine}`, title: "Mine" });
          expect(policyMade.ok).toBe(false);
          const asked = await askToRead(desk, (await policy("Time off policy")).latest!.id, [co.bob.employeeId]);
          expect(asked.ok === false || asked.value.asked === 0).toBe(true);
        }
      });

      it("keeps the confidential area to the Confidential role, the soonest to expire first (D34)", async () => {
        const read = await readConfidential(hazel, today);
        expect(read.rows.map((d) => [d.kind, d.expiresOn])).toEqual([
          ["right-to-work", "2027-01-22"],
          ["right-to-work", "2027-08-18"],
          ["right-to-work", "2028-02-16"],
          ["medical-letter", null],
        ]);
        expect(read.rows.map((d) => d.soon)).toEqual([true, false, false, false]);
        expect(read.rows.every((d) => d.person !== "")).toBe(true);
        // HR alone reads nothing of it, and Hana's desk never offers the list.
        expect((await readConfidential(hana, today)).rows).toEqual([]);
        expect(hana.who().roles).not.toContain("confidential");
        expect(hazel.who().roles).toContain("confidential");
      });

      it("adds a confidential document with its file, and logs every open of it (D34, A3)", async () => {
        const out = await addConfidential(hazel, { employeeId: co.alice.employeeId, kind: "right-to-work", title: "Right-to-work check", expiresOn: "2027-01-10", file: pdf("alice-rtw.pdf") }, today);
        if (!out.ok) throw new Error(JSON.stringify(out));
        const read = await readConfidential(hazel, today);
        const first = read.rows[0]!;
        expect(first).toMatchObject({ person: "Alice Real", expiresOn: "2027-01-10", soon: true, addedOn: today });
        expect(first.href).not.toBeNull();
        expect((await co.hazel.caller.get(first.href!)).status).toBe(200);
        for (const who of [co.hana, co.alice, co.mia]) expect(REFUSED).toContain((await who.caller.get(first.href!)).status);
        // HR alone may not add one, nor its file.
        const refused = await addConfidential(hana, { employeeId: co.bob.employeeId, kind: "medical-letter", title: "Letter", expiresOn: "", file: pdf("bob.pdf") }, today);
        expect(refused.ok).toBe(false);
        // Hazel's opens, as the read log holds them: the list and the file.
        const log = ok(await stand.staff.get<{ data: { door: string; row: string; table: string }[] }>(`/api/v1/privacy/records/log?who=${encodeURIComponent(co.hazel.userId)}&limit=200`)).data;
        const ofAlice = log.filter((e) => e.row === String(out.row.id));
        expect(new Set(ofAlice.map((e) => e.door))).toEqual(new Set(["list", "file"]));
        expect(log.filter((e) => e.door === "list").length).toBeGreaterThanOrEqual(4);
        // Hana's empty read opened nothing, so nothing of hers is there.
        const hanas = ok(await stand.staff.get<{ data: unknown[] }>(`/api/v1/privacy/records/log?who=${encodeURIComponent(co.hana.userId)}&limit=200`)).data;
        expect(hanas).toEqual([]);
      });

      it("asks someone who started after a version went out (F-D32)", async () => {
        // Jo starts today, after version 5 went out: a row of HR's, at work from today.
        const first = async (ref: string) => (await stand.rows(ref))[0]!;
        const [position, location, pattern] = [await first("positions"), await first("locations"), await first("work_patterns")];
        const jo = await hrOf(hana).create("employees", { name: "Jo Real", position_id: position["id"], location_id: location["id"], listed: true }, { employment: [{ start_date: today, status: "active" }], employment_terms: [{ valid_from: today, pattern_id: pattern["id"], share: 1000 }] });
        if (!jo.ok) throw new Error(JSON.stringify(jo.refusal));
        const read = await readHandbook(hana, today);
        const time = read.policies.find((p) => p.title === "Time off policy")!;
        expect(read.audience).toContain(String(jo.value.id));
        expect(read.audience).not.toContain(co.sue.employeeId);
        expect(read.notAsked[String(time.id)]).toEqual([String(jo.value.id)]);
        const asked = await askToRead(hana, time.latest!.id, read.notAsked[String(time.id)]!);
        expect(asked).toEqual({ ok: true, value: { asked: 1, refused: 0 } });
        const after = await readHandbook(hana, today);
        expect(after.notAsked[String(time.id)]).toEqual([]);
        expect(after.policies.find((p) => p.title === "Time off policy")!.audience).toBe(AT_WORK.length + 1);
        // Asking again makes nothing twice: one receipt a person a version.
        const twice = await askToRead(hana, time.latest!.id, [String(jo.value.id)]);
        expect(twice.ok === false || twice.value.asked === 0).toBe(true);
      });
    });
  });
});
