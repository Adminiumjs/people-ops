/**
 * THE DESK'S OWN LEAVE CLIENT, AGAINST THE REAL ROUTES.
 *
 * On each engine, `AdminiumDesk` (the class the staff build boots) over a real
 * signed-in session drives every employee verb the engine has at `3bedb26c7`.
 *
 * WHO IS SIGNED IN. Role sign-in through the stand waits for lane D's commit 9,
 * so this runs as the stand's operator, linked to a real, non-sample row of
 * `employees` by the engine's own door: invite, then confirm. `user_id` is never
 * written by hand (the engine refuses that, for an administrator too). This
 * proves the routes, bodies, replies and refusals. It proves NOTHING about what
 * the employee role's grants reach: the operator's reads are unlimited.
 *
 * THE PROOF'S MANIFEST, here and nowhere else, is the shipped one plus
 * `staffAccounts` and one screens-only role, which the invite needs. Its expiry
 * stand also seeds two notices, because the job that writes them (A1b) is not
 * on this engine, and a notice of a sample person is refused before it is read.
 *
 * NOT HERE, because the engine has no route for them yet (A8): `decide`,
 * `queue`, `card`, `team`, `away`, `covers`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { LeaveAsk, LeaveRefusal, LeaveResult } from "../desk/leave.ts";
import { seenOf } from "../desk/screens/home/model.ts";
import { createSessionTransport } from "../desk/transport/sessionSource.ts";
import { loadStaffConfig } from "../desk/transport/staffConnection.ts";
import type { Id, Row as DeskRow } from "../desk/wire.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
import { ADMIN, CLOCK, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the desk's verbs contract must run here, and cannot: ${why}`);

/** Lane D's databases are `p81_app_<name>_<engine>`: these names are this file's alone. */
const VERBS_DB = "lane_e_verbs";
const EXPIRY_DB = "lane_e_expiry";
const DAY_MS = 86_400_000;

const STAFF_ACCOUNTS = {
  table: "employees",
  identity: "user_id",
  address: "work_email",
  start: { table: "employment", via: "employee_id", column: "start_date" },
  zone: { via: "location_id", table: "locations", column: "time_zone" },
};
const ROLE = { key: "employee", name: "Employee", screensOnly: true, invitedByApp: "from-start", permissions: ["app:@:staff", "table:@employees:read"] };

/** The shipped manifest, with what the people door needs, and any starting rows. */
function proofManifest(seeds: readonly unknown[] = []): string {
  const manifest = JSON.parse(MANIFEST_TEXT) as Record<string, unknown> & { seeds?: unknown[] };
  return JSON.stringify({ ...manifest, staffAccounts: STAFF_ACCOUNTS, roles: [ROLE], seeds: [...(manifest.seeds ?? []), ...seeds] });
}

const NOTICE = { source_year: 2026, kind: "yearly", generation: 1, at_risk: 3000, carry_units: 0, text: "You have 3 days of 2026 left.", language: "en" };
const EXPIRY_SEEDS = [
  { table: "leave_types", rows: [{ "@label": "type:annual", code: "annual", name: "Annual leave", short_name: "Annual" }] },
  { table: "employees", rows: [{ "@label": "person:me", name: "Lane E Proof", work_email: ADMIN.email }] },
  {
    table: "expiry_notices",
    rows: [
      { ...NOTICE, employee_id: { "@ref": "person:me" }, leave_type_id: { "@ref": "type:annual" }, post_key: "proof:unsent" },
      { ...NOTICE, employee_id: { "@ref": "person:me" }, leave_type_id: { "@ref": "type:annual" }, post_key: "proof:sent", sent_at: "2026-11-10T09:00:00.000Z" },
    ],
  },
];

/** The door the staff build boots, over this caller's session. */
async function deskOf(caller: Caller): Promise<{ desk: AdminiumDesk; userId: string }> {
  const fetchImpl = caller.fetchAs();
  const config = () => loadStaffConfig({ hostedStaff: true, base: "/apps/hr/staff/", fetchImpl });
  const cfg = await config();
  if (cfg?.user === null || cfg?.user === undefined || cfg.csrfToken === null) throw new Error("the staff config named nobody signed in");
  const transport = createSessionTransport({
    tableOfRef: cfg.tables,
    connectionId: cfg.connectionId ?? undefined,
    installId: cfg.installId,
    staff: { csrfToken: cfg.csrfToken, timezone: cfg.timezone, timezoneSource: cfg.timezoneSource, serverTimezone: cfg.serverTimezone, currency: cfg.currency },
    refreshToken: async () => (await config())?.csrfToken ?? null,
    fetchImpl,
  });
  return { desk: new AdminiumDesk(transport, cfg), userId: cfg.user.id };
}

/** This row is the signed-in operator's, by the engine's own invite and confirm. */
async function linkToOperator(stand: Stand, employeeId: Id): Promise<void> {
  const invited = ok(await stand.staff.post<{ results: { outcome: string; reason?: string; emailSent?: boolean; slip?: { token: string } }[] }>("/api/v1/apps/hr/people/invite", { rows: [{ row: String(employeeId) }] })).results[0];
  if (invited?.outcome !== "confirm-sent") throw new Error(`the invite answered ${JSON.stringify(invited)}`);
  const token =
    invited.slip?.token ??
    (await until(async () => {
      const mail = ok(await new Caller(stand.server.sink).get<unknown[]>("/messages"));
      return /admp_[A-Za-z0-9_-]+/.exec(JSON.stringify(mail))?.[0];
    }, "the is-this-you mail", 60_000));
  ok(await stand.staff.post("/api/v1/me/person-link/confirm", { token }));
}

const value = <T, C extends string>(result: LeaveResult<T, C>): T => {
  if (!result.ok) throw new Error(`refused: ${result.refusal.wireCode} ${result.refusal.message} ${JSON.stringify(result.refusal.details)}`);
  return result.value;
};
const refusal = <T, C extends string>(result: LeaveResult<T, C>): LeaveRefusal<C> => {
  if (result.ok) throw new Error(`expected a refusal, got ${JSON.stringify(result.value)}`);
  return result.refusal;
};
/**
 * One moment, as the engine answers it twice. MySQL's DATETIME keeps whole
 * seconds, and the first answer carries the milliseconds it was about to store.
 */
const sameMoment = (a: string, b: string): boolean => Math.abs(Date.parse(a) - Date.parse(b)) < 1_000;
const fieldCode = (r: LeaveRefusal<string>, field: string): unknown => (r.details["fields"] as Record<string, { code?: unknown }> | undefined)?.[field]?.code;

describe.skipIf(why !== null)(`the desk's leave client on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      describe("a real person's verbs", () => {
        let stand: Stand;
        let desk: AdminiumDesk;
        let userId: string;
        let me: Id;
        let report: Id;
        let annual: Id;
        let parental: Id;
        let keyCount = 0;
        const key = () => `lane-e-${engine}-${String((keyCount += 1)).padStart(12, "0")}`;
        const ask = (first_day: string, last_day: string, leave_type_id: Id = annual): LeaveAsk => ({ employee_id: me, leave_type_id, first_day, last_day, first_part: "full", last_part: "full" });
        /** The row as Home reads it, and what Home would send as `seen`. */
        const seen = async (id: Id) => seenOf((await desk.row("leave_requests", id))!);
        const made = async (table: string, values: Row): Promise<Row> => ok(await stand.staff.post<{ data: Row }>(stand.data(table), { values }), 201).data;

        beforeAll(async () => {
          stand = await standUp(engine as Engine, PORT_BASE + 60 + index * PORTS_PER_ENGINE, VERBS_DB, { manifest: proofManifest() });
          const [locations, patterns, positions, people, types] = await Promise.all([stand.rows("locations"), stand.rows("work_patterns"), stand.rows("positions"), stand.rows("employees"), stand.rows("leave_types")]);
          const place = { location_id: locations.find((l) => l["name"] === "Sheffield")!["id"], position_id: positions[0]!["id"] };
          const pattern = patterns.find((p) => p["name"] === "Monday to Friday")!["id"];
          annual = types.find((t) => t["code"] === "annual")!["id"] as Id;
          parental = types.find((t) => t["code"] === "parental")!["id"] as Id;
          const person = async (name: string, work_email: string, manager_id: unknown): Promise<Id> => {
            const id = (await made("employees", { name, work_email, manager_id, listed: true, ...place }))["id"] as Id;
            await made("employment", { employee_id: id, start_date: "2025-01-06", status: "active" });
            await made("employment_terms", { employee_id: id, valid_from: "2025-01-06", pattern_id: pattern, share: 1000, location_id: place.location_id });
            return id;
          };
          // A sample manager has no account that can sign in, so my requests wait with nobody deciding: pending, which is what `cancel` needs.
          me = await person("Lane E Proof", ADMIN.email, people.find((p) => p["name"] === "Jonas Wilde")!["id"]);
          report = await person("Lane E Report", "lane-e-report@foundry.example", me);
          await linkToOperator(stand, me);
          ({ desk, userId } = await deskOf(stand.staff));
        }, 900_000);

        afterAll(async () => {
          await stand?.server.stop();
        });

        it("the door resolves the operator to the linked row", async () => {
          const standing = await desk.standing();
          expect(standing.state).toBe("linked");
          if (standing.state === "linked") expect(String(standing.me.employee.id)).toBe(String(me));
        }, 120_000);

        it("state: the person's own figures", async () => {
          const figures = (await desk.leave.state())!;
          expect(figures.asOf).toBe("2026-11-17");
          const year = figures.types.find((t) => t.code === "annual")?.years.find((y) => y.year === 2026);
          expect(year?.left).toBeGreaterThan(0);
        }, 120_000);

        it("the dry-run quotes and writes nothing", async () => {
          const before = (await stand.rows("leave_requests")).length;
          const quote = await desk.leave.quote(ask("2026-12-07", "2026-12-09"));
          expect([quote.days, quote.refusal, quote.year]).toEqual(["3", null, 2026]);
          expect(Number(quote.balanceAfter)).toBe(Number(quote.balanceBefore) - 3);
          expect((await stand.rows("leave_requests")).length).toBe(before);
          const weekend = await desk.leave.quote(ask("2026-12-05", "2026-12-06"));
          expect(weekend.refusal?.code).toBe("LEAVE_NOTHING_TO_BOOK");
        }, 120_000);

        it("the single create: pending, a retry answers the first row, a note is its own write", async () => {
          const clientKey = key();
          const first = value(await desk.leave.request(ask("2026-12-07", "2026-12-09"), clientKey));
          expect([first["status"], Number(first["units"])]).toEqual(["pending", 3000]);
          const again = value(await desk.leave.request(ask("2026-12-07", "2026-12-09"), clientKey));
          expect(String(again.id)).toBe(String(first.id));
          value(await desk.leave.addNote(first.id, "  Back for the stock take.  "));
          const notes = (await stand.rows("request_notes")).filter((n) => String(n["request_id"]) === String(first.id));
          expect(notes.map((n) => n["body"])).toEqual(["Back for the stock take."]);
          expect(refusal(await desk.leave.request(ask("2026-12-08", "2026-12-08"), key())).code).toBe("LEAVE_OVERLAP");
          expect(refusal(await desk.leave.request(ask("2026-12-12", "2026-12-13"), key())).code).toBe("LEAVE_NOTHING_TO_BOOK");
          expect(refusal(await desk.leave.request(ask("2026-12-21", "2026-12-20"), key())).code).toBe("VALIDATION_FAILED");
        }, 120_000);

        it("cancel answers the card; the same seen again is one look-again", async () => {
          const row = value(await desk.leave.request(ask("2027-01-11", "2027-01-12"), key()));
          const held = await seen(row.id);
          const card = value(await desk.leave.cancel(row.id, held));
          expect(card).toMatchObject({ id: String(row.id), status: "cancelled", first_day: "2027-01-11", last_day: "2027-01-12", units: 2000 });
          expect(Object.keys(card).sort()).toEqual(["first_day", "first_part", "id", "last_day", "last_part", "proposal_first_day", "proposal_last_day", "status", "step", "units", "updated_at"]);
          const stale = refusal(await desk.leave.cancel(row.id, held));
          expect([stale.status, stale.code, stale.wireCode]).toEqual([409, "LEAVE_MOVED", "STATE_MOVE_REFUSED"]);
        }, 120_000);

        it("a seen with an old updated_at is the same look-again, under the other code", async () => {
          const row = value(await desk.leave.request(ask("2027-01-18", "2027-01-19"), key()));
          const held = await seen(row.id);
          const stale = refusal(await desk.leave.cancel(row.id, { ...held, updated_at: "2026-01-01T00:00:00.000Z" }));
          expect([stale.status, stale.code, stale.wireCode]).toEqual([409, "LEAVE_MOVED", "LEAVE_MOVED"]);
          // Refused means nothing moved: the seen read before it still works.
          expect(value(await desk.leave.cancel(row.id, held)).status).toBe("cancelled");
        }, 120_000);

        it("the create's own reply is a good seen for the next move", async () => {
          const row = value(await desk.leave.request(ask("2027-01-25", "2027-01-26"), key()));
          expect(value(await desk.leave.cancel(row.id, seenOf(row))).status).toBe("cancelled");
        }, 120_000);

        it("change/ask stores the proposal and holds no days", async () => {
          const row = value(await desk.leave.request(ask("2027-02-01", "2027-02-03", parental), key()));
          expect(row["status"]).toBe("approved");
          const held = await seen(row.id);
          const same = refusal(await desk.leave.changeAsk(row.id, { first_day: "2027-02-01", last_day: "2027-02-03", first_part: "full", last_part: "full" }, held));
          expect([same.code, fieldCode(same, "first_day")]).toEqual(["VALIDATION_FAILED", "unchanged"]);
          const card = value(await desk.leave.changeAsk(row.id, { first_day: "2027-02-02", last_day: "2027-02-04", first_part: "full", last_part: "full" }, held));
          expect(card).toMatchObject({ status: "approved", first_day: "2027-02-01", last_day: "2027-02-03", proposal_first_day: "2027-02-02", proposal_last_day: "2027-02-04" });
          const days = (await stand.rows("leave_days")).filter((d) => String(d["request_id"]) === String(row.id) && d["live"] !== null);
          expect(new Set(days.map((d) => String(d["day"]).slice(0, 10)))).toEqual(new Set(["2027-02-01", "2027-02-02", "2027-02-03"]));
          // A fresh seen, and a change already waits.
          const waits = refusal(await desk.leave.changeAsk(row.id, { first_day: "2027-02-08", last_day: "2027-02-09", first_part: "full", last_part: "full" }, await seen(row.id)));
          expect([waits.code, waits.wireCode]).toEqual(["LEAVE_MOVED", "LEAVE_MOVED"]);
        }, 120_000);

        it("back-early/ask on leave that has begun", async () => {
          const row = value(await desk.leave.request(ask("2026-11-09", "2026-11-13", parental), key()));
          const card = value(await desk.leave.backEarlyAsk(row.id, "2026-11-11", await seen(row.id)));
          expect(card).toMatchObject({ status: "approved", last_day: "2026-11-13", proposal_first_day: "2026-11-09", proposal_last_day: "2026-11-11" });
          const ahead = value(await desk.leave.request(ask("2027-03-01", "2027-03-05", parental), key()));
          const early = refusal(await desk.leave.backEarlyAsk(ahead.id, "2027-03-02", await seen(ahead.id)));
          expect([early.code, fieldCode(early, "last_day")]).toEqual(["VALIDATION_FAILED", "not-started"]);
        }, 120_000);

        it("notices/:id/read: a report's sickness tells me, and reading it twice keeps the first time", async () => {
          value(await desk.leave.sick({ employee_id: report, first_day: "2026-11-17", first_part: "full", client_key: key() }));
          const mine = (await stand.rows("notices")).filter((n) => n["person_user_id"] === userId && n["kind"] === "sick-reported");
          expect(mine.length).toBe(1);
          const id = mine[0]!["id"] as Id;
          const read = value(await desk.leave.noticeRead(id));
          expect(String(read.id)).toBe(String(id));
          expect(Number.isNaN(Date.parse(read.read_at))).toBe(false);
          await stand.server.setClock(CLOCK + 60_000);
          expect(sameMoment(value(await desk.leave.noticeRead(id)).read_at, read.read_at)).toBe(true);
          expect(refusal(await desk.leave.noticeRead(99_999_999)).code).toBe("NOT_FOUND");
        }, 120_000);

        it("sick, sick/extend, sick/end, with a retry and a stale seen", async () => {
          const clientKey = key();
          const card = value(await desk.leave.sick({ first_day: "2026-11-17", first_part: "full", client_key: clientKey }));
          expect(card).toMatchObject({ status: "reported", first_day: "2026-11-17", last_day: "2026-11-17", units: 1000 });
          expect(value(await desk.leave.sick({ first_day: "2026-11-17", first_part: "full", client_key: clientKey })).id).toBe(card.id);
          const ahead = refusal(await desk.leave.sick({ first_day: "2026-11-18", first_part: "full", client_key: key() }));
          expect([ahead.code, fieldCode(ahead, "first_day")]).toEqual(["VALIDATION_FAILED", "ahead"]);
          const onSick = refusal(await desk.leave.sick({ first_day: "2026-11-17", first_part: "full", client_key: key() }));
          expect(onSick.code).toBe("LEAVE_OVERLAP");

          await stand.server.setClock(CLOCK + DAY_MS);
          // The card a move answered is a good seen for the next one, on every engine.
          const before = { status: card.status, updated_at: card.updated_at };
          const longer = value(await desk.leave.sickExtend(card.id, "2026-11-18", before));
          expect(longer).toMatchObject({ status: "reported", last_day: "2026-11-18", units: 2000 });
          const stale = refusal(await desk.leave.sickEnd(card.id, "2026-11-18", before));
          expect([stale.code, stale.wireCode]).toEqual(["LEAVE_MOVED", "LEAVE_MOVED"]);
          const held = await seen(card.id);
          const outside = refusal(await desk.leave.sickEnd(card.id, "2026-11-16", held));
          expect([outside.code, fieldCode(outside, "day")]).toEqual(["VALIDATION_FAILED", "outside"]);
          const ended = value(await desk.leave.sickEnd(card.id, "2026-11-18", held));
          expect(ended).toMatchObject({ status: "closed", last_day: "2026-11-18", units: 2000 });
          const again = refusal(await desk.leave.sickEnd(card.id, "2026-11-18", held));
          expect([again.code, again.wireCode]).toEqual(["LEAVE_MOVED", "STATE_MOVE_REFUSED"]);
        }, 180_000);

        it("a sample person is refused on every verb that names them", async () => {
          const requests = await desk.rows("leave_requests");
          const people = await desk.rows("employees");
          const sampleIds = new Set(people.filter((p) => String(p.id) !== String(me) && String(p.id) !== String(report)).map((p) => String(p.id)));
          const pending = requests.find((r) => r["status"] === "pending" && sampleIds.has(String(r["employee_id"]))) as DeskRow;
          expect(pending).toBeDefined();
          const person = pending["employee_id"] as Id;
          expect(refusal(await desk.leave.cancel(pending.id, seenOf(pending))).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.changeAsk(pending.id, { first_day: "2027-04-05", last_day: "2027-04-06", first_part: "full", last_part: "full" }, seenOf(pending))).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.backEarlyAsk(pending.id, "2027-04-05", seenOf(pending))).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.sickExtend(pending.id, "2026-11-18", seenOf(pending))).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.sickEnd(pending.id, "2026-11-18", seenOf(pending))).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.sick({ employee_id: person, first_day: "2026-11-18", first_part: "full", client_key: key() })).code).toBe("LEAVE_SAMPLE_PERSON");
          expect(refusal(await desk.leave.request({ ...ask("2027-04-12", "2027-04-13"), employee_id: person }, key())).code).toBe("LEAVE_SAMPLE_PERSON");
          expect((await desk.leave.quote({ ...ask("2027-04-12", "2027-04-13"), employee_id: person })).refusal?.code).toBe("LEAVE_SAMPLE_PERSON");
          const expiry = (await stand.rows("expiry_notices"))[0]!;
          expect(refusal(await desk.leave.expirySeen(expiry["id"] as Id)).code).toBe("LEAVE_SAMPLE_PERSON");
        }, 180_000);
      });

      describe("an expiry notice of a real person", () => {
        let stand: Stand;
        let desk: AdminiumDesk;
        let notices: Row[];
        const byKey = (post_key: string) => notices.find((n) => n["post_key"] === post_key)!["id"] as Id;

        beforeAll(async () => {
          stand = await standUp(engine as Engine, PORT_BASE + 75 + index * PORTS_PER_ENGINE, EXPIRY_DB, { sample: false, manifest: proofManifest(EXPIRY_SEEDS) });
          const me = (await stand.rows("employees")).find((p) => p["work_email"] === ADMIN.email)!;
          await linkToOperator(stand, me["id"] as Id);
          ({ desk } = await deskOf(stand.staff));
          notices = await stand.rows("expiry_notices");
        }, 600_000);

        afterAll(async () => {
          await stand?.server.stop();
        });

        it("the link carried the account onto the notices written before it", async () => {
          const { userId } = await deskOf(stand.staff);
          expect(notices.map((n) => n["person_user_id"])).toEqual([userId, userId]);
        }, 120_000);

        it("an unsent notice answers LEAVE_NOT_SENT and records nothing", async () => {
          const got = refusal(await desk.leave.expirySeen(byKey("proof:unsent")));
          expect([got.status, got.code, got.wireCode]).toEqual([409, "LEAVE_NOT_SENT", "LEAVE_NOT_SENT"]);
          const row = (await stand.rows("expiry_notices")).find((n) => n["post_key"] === "proof:unsent")!;
          expect(row["seen_at"]).toBeNull();
        }, 120_000);

        it("a sent notice is seen once, and pressing again keeps the first moment", async () => {
          const first = value(await desk.leave.expirySeen(byKey("proof:sent")));
          expect(String(first.id)).toBe(String(byKey("proof:sent")));
          expect(Number.isNaN(Date.parse(first.seen_at))).toBe(false);
          await stand.server.setClock(CLOCK + DAY_MS);
          const again = value(await desk.leave.expirySeen(byKey("proof:sent")));
          expect(sameMoment(again.seen_at, first.seen_at)).toBe(true);
        }, 120_000);
      });
    });
  });
});
