/**
 * THE UPDATE OF A LIVE PEOPLE 0.2.0 INSTALL, IN PLACE, WITH LIVE LOTS (T13).
 *
 * On each SOURCE engine (the app's tables on SQLite, Postgres or MySQL; the
 * meta store, which holds the accounts and the audit log, is the harness's
 * SQLite on every leg):
 *
 *   1. the RELEASED 0.2.0 is installed: the published tarball's own bytes
 *      (`CONTRACT_FROM_TARBALL`), refused unless they hash to what
 *      RELEASES.json recorded, with Holiday Calendars and the sample;
 *   2. a company at work in 0.2.0, on the real routes: people in England and
 *      Germany, a manager and HR, requests approved and declined, a sick day
 *      reported and ended, a leaver posted, and the year 2026 closed after New
 *      Year, which carries days (a carried lot) and holds the rest (a held lot);
 *   3. every balance, lot, request, notice and audit entry is recorded, and
 *      what each person may read;
 *   4. this build is uploaded and checked as the dashboard checks it:
 *      the check asks for no new grant, role table, public key or add-on, and
 *      its only table changes are the new words' values (the weekly note's
 *      outbox kind; France, Denmark and Czechia) and the staff reference beside
 *      a request (0.2.3); the update is sent with what
 *      the dialog sends, and nothing more;
 *   5. after it, every row of every table is as it was, every balance and
 *      audit entry too, and nothing anyone could read is now refused;
 *   6. release 2 works on the updated install: a France and a Denmark group
 *      (refused on 0.2.0), the absence-by-team report behind its switch, the
 *      weekly team note on Friday, and the calendar feed.
 *
 * It runs where the plain contract runs, with the released tarball; under
 * `ADMINIUM_REQUIRE_CONTRACT=1` a missing one is a failure. On a checkout not
 * yet versioned as release 2's engine, `CONTRACT_ENGINE_RELEASE=0.3.81` runs it
 * as that release (`engine-release.mjs`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { LIMIT_WORDS } from "../desk/hr/limit-words.ts";
import { weeklyWaiting } from "../desk/screens/home/model.ts";
import { readWeekly, readWeeklyAway } from "../desk/screens/home/reads.ts";
import { toApply } from "../desk/screens/hr/close/model.ts";
import { applyClose, previewClose, readNotices } from "../desk/screens/hr/close/reads.ts";
import { announce, postLeaving, readLeaving, saveCase } from "../desk/screens/hr/leaving/reads.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { readAbsence } from "../desk/screens/hr/reports/reads.ts";
import { addGroup, readRules } from "../desk/screens/hr/rules/reads.ts";
import { readQueue } from "../desk/screens/manager/reads.ts";
import { feedView, readFeed } from "../desk/screens/me/feed.ts";
import { TABLES } from "../manifest/tables/index.ts";
import { deskOf, meOf } from "./desk.ts";
import { door, retryKey, seenOf } from "./door.ts";
import { appBundle, Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
import { RELEASED_FROM, releasedBundle, releasedMissing } from "./released.ts";
import { ADMIN, CLOCK, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing() ?? releasedMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the update contract must run here, and cannot: ${why}`);

const DB = "r2_update";
const TO = (JSON.parse(MANIFEST_TEXT) as { version: string }).version;
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00Z`);
const ZONE = "Europe/London";
/** Leo's last day: Thursday, two days on. */
const LAST = "2026-11-19";
const key = (value: unknown) => String(value);

// ── the dialog, as the dashboard's `UpdateReviewDialog` reads a check ─────────

interface Grant {
  added?: true;
}
interface Plan {
  installable: boolean;
  checksum: string;
  problems?: unknown[];
  tables: { ref: string; table: string; class: string; action: string; edits: { kind: string; column: string; values?: string[] }[]; blocked: unknown[] }[];
  publicAccess?: { endpoints: { onUpdate?: string }[]; opensWithoutStaff?: unknown[]; phoneKey?: string };
  publicWider?: unknown[];
  roleTables?: { wider?: unknown }[];
  privacyGrants?: Grant[];
  addOnGrants?: Grant[];
  refundGrants?: Grant[];
  peopleGrants?: Grant[];
  leaveReportGrants?: Grant[];
  shippingGrants?: Grant[];
  addOns?: { key: string; action: string | null; state?: string; need?: string }[];
  shareOffers?: unknown[];
  pageClashes?: unknown[];
  afterInstall?: unknown[];
  instance?: unknown;
  instanceRestore?: unknown;
  madeAt?: unknown;
}

/** What the dialog asks the operator about (`grantsAddedOf`, `roleTablesWider`, `publicAccessAdded`, `updateAddOnRows`, …). */
function dialogAsks(plan: Plan) {
  const added = (list?: Grant[]) => (list ?? []).filter((g) => g.added === true).length;
  const access = plan.publicAccess;
  const grantedAccess = (access?.endpoints ?? []).filter((e) => e.onUpdate === "granted").length + (access?.opensWithoutStaff ?? []).length + (access?.phoneKey === "made" ? 1 : 0);
  return {
    grants: { privacy: added(plan.privacyGrants), addOn: added(plan.addOnGrants), refund: added(plan.refundGrants), people: added(plan.peopleGrants), leaveReport: added(plan.leaveReportGrants), shipping: added(plan.shippingGrants) },
    roleTablesWider: (plan.roleTables ?? []).filter((r) => r.wider !== undefined).length,
    publicAccess: grantedAccess,
    publicWider: (plan.publicWider ?? []).length,
    addOns: (plan.addOns ?? []).filter((r) => r.action === "update" || r.state === "outdated" || (r.need === "requires" && (r.action === "install" || r.state === "unavailable"))).map((r) => r.key),
    shareOffers: (plan.shareOffers ?? []).length,
    pageClashes: (plan.pageClashes ?? []).length,
    afterInstall: (plan.afterInstall ?? []).length,
    instance: plan.instance !== undefined || plan.instanceRestore !== undefined || plan.madeAt !== undefined,
    newTables: plan.tables.filter((t) => t.class === "new" || t.class === "taken").map((t) => t.ref),
    edits: plan.tables.flatMap((t) => t.edits.map((e) => `${t.ref}.${e.column} ${e.kind} ${[...(e.values ?? [])].sort().join(",")}`)).sort(),
  };
}

/** What Update sends (`answersToSend`): the checksum, and a say only on what the check asked. */
function dialogBody(plan: Plan): Record<string, unknown> {
  const asks = dialogAsks(plan);
  const anyGrant = Object.values(asks.grants).some((n) => n > 0);
  return {
    planChecksum: plan.checksum,
    ...(asks.publicAccess === 0 ? {} : { publicAccess: true }),
    ...(asks.roleTablesWider === 0 ? {} : { roleTables: true }),
    ...(anyGrant ? { roleGrants: true } : {}),
    ...(asks.publicWider === 0 ? {} : { publicWider: false }),
  };
}

// ── what the manifest adds, key by key ────────────────────────────────────────

/** Every path where two manifests differ: `+` added, `-` removed, `~` changed. Lists of rows are matched by `ref`/`key`. */
function manifestDiff(a: unknown, b: unknown, path = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (Array.isArray(a) && Array.isArray(b)) {
    const id = (x: unknown) => (x !== null && typeof x === "object" ? ((x as Row)["ref"] ?? (x as Row)["key"] ?? (x as Row)["side"]) : undefined);
    if ([...a, ...b].every((x) => typeof id(x) === "string")) {
      const ka = new Map(a.map((x) => [String(id(x)), x]));
      const kb = new Map(b.map((x) => [String(id(x)), x]));
      const out: string[] = [];
      for (const k of new Set([...ka.keys(), ...kb.keys()])) {
        if (!ka.has(k)) out.push(`+ ${path}[${k}]`);
        else if (!kb.has(k)) out.push(`- ${path}[${k}]`);
        else out.push(...manifestDiff(ka.get(k), kb.get(k), `${path}[${k}]`));
      }
      return out;
    }
    if ([...a, ...b].every((x) => typeof x === "string")) return [...b.filter((x) => !a.includes(x)).map((x) => `+ ${path}[${String(x)}]`), ...a.filter((x) => !b.includes(x)).map((x) => `- ${path}[${String(x)}]`)];
  }
  if (a !== null && b !== null && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const out: string[] = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a)) out.push(`+ ${path}.${k}`);
      else if (!(k in b)) out.push(`- ${path}.${k}`);
      else out.push(...manifestDiff((a as Row)[k], (b as Row)[k], `${path}.${k}`));
    }
    return out;
  }
  return [`~ ${path}`];
}

/** Every manifest word since 0.2.0, and nothing else: release 2's (0.2.1), and 0.2.3's below them. */
const RELEASE_2_WORDS = [
  "+ .emailTemplates[hr-leave-weekly]",
  "+ .outbox.classes.leave-weekly",
  "+ .outbox.kinds.leave-weekly",
  "+ .requiredSchema.tables[leave_requests].leave.absenceByTeam",
  "+ .requiredSchema.tables[outbox].columns[kind].enum[leave-weekly]",
  "+ .requiredSchema.tables[outbox].columns[kind].rules.enumLabels.labels.leave-weekly",
  "+ .requiredSchema.tables[policy_groups].columns[preset].enum[czechia]",
  "+ .requiredSchema.tables[policy_groups].columns[preset].enum[denmark]",
  "+ .requiredSchema.tables[policy_groups].columns[preset].enum[france]",
  "+ .requiredSchema.tables[policy_groups].columns[preset].rules.enumLabels.labels.czechia",
  "+ .requiredSchema.tables[policy_groups].columns[preset].rules.enumLabels.labels.denmark",
  "+ .requiredSchema.tables[policy_groups].columns[preset].rules.enumLabels.labels.france",
  "~ .compatibility.minAdminiumVersion",
  "~ .version",
  // 0.2.2: MIT.
  "~ .license",
  // 0.2.3: Staff rota is told that somebody is away, with a staff reference in place of a name.
  "+ .addOns.suggests[staff-rota]",
  "+ .requiredSchema.tables[leave_requests].columns[staff_ref]",
  "+ .requiredSchema.tables[leave_requests].postings",
  // 0.2.4: the points to check; and the types of leave come with the install, no more with the sample.
  "+ .points",
  "~ .seeds",
].sort();

// ── people who sign in again after a long jump of the clock ──────────────────

interface Person {
  key: string;
  caller: Caller;
  userId: string;
  employeeId: string;
  signInName: string;
  secret: string;
}

describe.skipIf(why !== null)(`the update of a live People ${RELEASED_FROM} install to ${TO}, with live lots${why === null ? "" : ` — skipped: ${why}`}`, () => {
  it(`adds these words to the released ${RELEASED_FROM}'s manifest, and nothing else`, () => {
    const released = JSON.parse(releasedBundle().manifest) as unknown;
    expect(manifestDiff(released, JSON.parse(MANIFEST_TEXT)).sort()).toEqual(RELEASE_2_WORDS);
  });

  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let clock = CLOCK;
      const people: Record<string, Person> = {};
      const desks: Record<string, AdminiumDesk> = {};
      let annualId: unknown;
      let leave: ReturnType<typeof door>;
      const nextMinute = async () => {
        clock += 61_000;
        await stand.server.setClock(clock);
      };
      const setClock = async (to: number, still = false) => {
        clock = to;
        await stand.server.setClock(to, still);
      };

      /** A real person, as `company.ts` makes one, who keeps their secret to sign in again. */
      const person = async (name: string, options: { manager?: Person; place: string; hr?: boolean }): Promise<Person> => {
        await nextMinute();
        const first = async (ref: string, match: (row: Row) => boolean) => (await stand.rows(ref)).find(match)!;
        const position = await first("positions", () => true);
        const location = await first("locations", (l) => l["name"] === options.place);
        const pattern = await first("work_patterns", (p) => p["share"] === 1000);
        const row = await stand.create("employees", { name: `${name.replace(/^./, (c) => c.toUpperCase())} Real`, position_id: position["id"], location_id: location["id"], manager_id: options.manager?.employeeId ?? null, listed: true });
        await stand.create("employment", { employee_id: row["id"], start_date: "2024-01-08", status: "active" });
        await stand.create("employment_terms", { employee_id: row["id"], valid_from: "2024-01-08", pattern_id: pattern["id"], share: 1000, location_id: location["id"] });
        const signInName = `${name}-${engine}-up`;
        const invited = ok(await stand.staff.post<{ results: { outcome: string; userId?: string; slip?: { token: string } }[] }>("/api/v1/apps/hr/people/invite", { rows: [{ row: String(row["id"]), signInName, deliver: "slip" }] })).results[0]!;
        if (invited.outcome !== "invited" || invited.slip === undefined || invited.userId === undefined) throw new Error(`invite ${name}: ${JSON.stringify(invited)}`);
        const secret = `${retryKey().slice(0, 24)}Aa1!`;
        ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: invited.slip.token, newPassword: secret }));
        if (options.hr === true) {
          const roles = ok(await stand.staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
          const held = ok(await stand.staff.get<{ roles?: { id: string }[]; user?: { roles?: { id: string }[] } }>(`/api/v1/users/${invited.userId}`));
          const current = (held.user?.roles ?? held.roles ?? []).map((r) => r.id);
          ok(await stand.staff.put(`/api/v1/users/${invited.userId}/roles`, { roleIds: [...current, roles.find((r) => /^hr$/i.test(r.name))!.id] }));
        }
        const one: Person = { key: name, caller: new Caller(stand.server.base, { origin: stand.server.base }), userId: invited.userId, employeeId: String(row["id"]), signInName, secret };
        await signIn(one);
        people[name] = one;
        return one;
      };
      const signIn = async (one: Person) => {
        await nextMinute();
        one.caller = new Caller(stand.server.base, { origin: stand.server.base });
        await one.caller.signInToScreens(one.signInName, one.secret, "hr");
        desks[one.key] = (await deskOf(one.caller)).desk;
        await meOf(desks[one.key]!);
      };
      /** The operator and everyone still here sign in again: a session left idle for a week ends. */
      const signInAgain = async () => {
        await nextMinute();
        await stand.staff.signIn(ADMIN.email, ADMIN.password);
        for (const one of Object.values(people)) if (one.key !== "leo") await signIn(one);
      };

      // ── what is recorded, and compared ─────────────────────────────────────

      /** Every row of every table the app declares, by ref, in id order. */
      const tables = async () => {
        const out: Record<string, Row[]> = {};
        for (const table of TABLES) out[table.ref] = (await stand.rows(table.ref)).sort((a, b) => key(a["id"]).localeCompare(key(b["id"]), undefined, { numeric: true }));
        return out;
      };
      /** Each person's own figures: every year and lot of every type, as the door answers them. */
      const balances = async () => {
        const out: Record<string, unknown> = {};
        for (const one of Object.values(people)) if (one.key !== "leo") out[one.key] = ok(await one.caller.get(leave.leave("hr_leave_requests/state")));
        return out;
      };
      /** The audit log, every entry, by id. */
      const audit = async () => {
        const out = new Map<string, unknown>();
        for (let cursor: string | null = null; ; ) {
          const page: { entries: { id: string }[]; nextCursor: string | null } = ok(await stand.staff.get(`/api/v1/audit?limit=200${cursor === null ? "" : `&cursor=${encodeURIComponent(cursor)}`}`));
          for (const entry of page.entries) out.set(entry.id, entry);
          if (page.nextCursor === null) return out;
          cursor = page.nextCursor;
        }
      };
      /** What each person may read: the status of every table's list and each leave read. */
      const reach = async () => {
        const out: Record<string, number> = {};
        const reads = ["hr_leave_requests/state", "hr_leave_requests/queue", "hr_leave_requests/away?from=2027-01-01&to=2027-01-31", "covers", "feed", "setup", "absence-by-team?from=2027-01-01&to=2027-01-04"];
        for (const one of Object.values(people)) {
          if (one.key === "leo") continue;
          for (const table of TABLES) out[`${one.key} ${table.ref}`] = (await one.caller.get(stand.data(table.ref))).status;
          for (const path of reads) out[`${one.key} ${path}`] = (await one.caller.get(leave.leave(path))).status;
        }
        return out;
      };
      /** A clock that stands still never gives a minute's budget of requests back, so it is put on by a minute, and stands again. */
      const standOn = (by = 61_000) => setClock(clock + by, true);
      /** Two reads a few seconds apart agree: no job is still at a row. */
      const still = () =>
        until(
          async () => {
            await standOn();
            const a = await tables();
            await new Promise((resolve) => setTimeout(resolve, 3_000));
            const b = await tables();
            // A task that shows itself on its day still will, a moment after the clock jumped there.
            const today = new Date(clock).toISOString().slice(0, 10);
            if (b["checklist_tasks"]!.some((task) => task["visibility"] === "hidden" && task["visible_from"] !== null && String(task["visible_from"]).slice(0, 10) <= today)) return undefined;
            // Leo has left: a job that runs every quarter of an hour ends the access and takes the login off the row.
            if (b["employees"]!.some((one) => key(one["id"]) === people["leo"]!.employeeId && one["user_id"] !== null)) return undefined;
            return JSON.stringify(a) === JSON.stringify(b) ? b : undefined;
          },
          "the tables to be still",
          180_000,
        );

      let before: { tables: Record<string, Row[]>; balances: Record<string, unknown>; audit: Map<string, unknown>; reach: Record<string, number>; notices: unknown };
      let plan: Plan;

      beforeAll(async () => {
        const released = releasedBundle();
        stand = await standUp(engine as Engine, PORT_BASE + 300 + index * PORTS_PER_ENGINE, DB, { app: released });
        leave = door(stand);
        annualId = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!["id"];
      }, 600_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      // ── 0.2.0, released, at work ───────────────────────────────────────────

      it(`is the released ${RELEASED_FROM}, byte for byte, with its sample and Holiday Calendars`, async () => {
        const apps = ok(await stand.staff.get<{ apps: { key: string; version: string; connectionId: string }[] }>("/api/v1/apps"));
        expect(apps.apps.filter((a) => a.key === "hr").map((a) => [a.version, a.connectionId])).toEqual([[RELEASED_FROM, stand.connectionId]]);
        expect((await stand.rows("employees")).length).toBeGreaterThan(40);
        const { addOns } = ok(await stand.staff.get<{ addOns: { key: string; attachments: { attachedTo: string; enabled: boolean }[] }[] }>("/api/v1/add-ons"));
        expect(addOns.find((a) => a.key === "holiday-calendars")!.attachments.filter((a) => a.enabled).map((a) => a.attachedTo)).toContain("hr");
      });

      it("takes on people in England and Germany, a manager over them, a manager above her, and HR", async () => {
        const carl = await person("carl", { place: "Sheffield" });
        const mia = await person("mia", { manager: carl, place: "Sheffield" });
        await person("alice", { manager: mia, place: "Sheffield" });
        await person("bob", { manager: mia, place: "Sheffield" });
        await person("greta", { manager: mia, place: "Hamburg" });
        await person("leo", { manager: mia, place: "Sheffield" });
        await person("hana", { place: "Sheffield", hr: true });
        const groups = (await stand.rows("policy_groups")).map((g) => g["preset"]);
        expect(groups.sort()).toEqual(["england-wales", "germany"]);
      }, 600_000);

      it("decides requests, reports a sick day and ends it, in England and Germany", async () => {
        const { alice, bob, greta, carl, mia } = people as Record<string, Person>;
        const approve = async (who: Person, first: string, last: string) => {
          const asked = await leave.ask(who.caller, who.employeeId, annualId, first, last);
          expect(ok(await leave.decide(mia!.caller, asked["id"], "approved")).data.status).toBe("approved");
        };
        await approve(alice!, "2026-12-01", "2026-12-02");
        await approve(greta!, "2026-12-07", "2026-12-08");
        const declined = await leave.ask(bob!.caller, bob!.employeeId, annualId, "2026-12-03", "2026-12-03");
        expect(ok(await leave.decide(mia!.caller, declined["id"], "declined", "Stocktake that day.")).data.status).toBe("declined");
        // Carl's waits at his manager, nobody: HR decides it.
        const carls = await leave.ask(carl!.caller, carl!.employeeId, annualId, "2026-12-10", "2026-12-11");
        const hr = ok(await leave.decide(people["hana"]!.caller, carls["id"], "approved", "Approved by HR: no manager."));
        expect(hr.data.status).toBe("approved");
        // Bob's sick day, reported by himself and ended the same day.
        const sick = await desks["bob"]!.leave.sick({ first_day: "2026-11-17", first_part: "full", client_key: retryKey() } as never);
        if (!sick.ok) throw new Error(`sick: ${JSON.stringify(sick.refusal)}`);
        const ended = await desks["bob"]!.leave.sickEnd(sick.value.id, "2026-11-17", seenOf(sick.value as never) as never);
        if (!ended.ok) throw new Error(`sick end: ${JSON.stringify(ended.refusal)}`);
        const sickRows = (await stand.rows("sick_records")).filter((r) => key(r["employee_id"]) === bob!.employeeId);
        expect(sickRows.length).toBe(1);
        const requests = (await stand.rows("leave_requests")).filter((r) => Object.values(people).some((p) => p.employeeId === key(r["employee_id"])));
        expect(requests.map((r) => r["status"]).sort()).toEqual(expect.arrayContaining(["approved", "approved", "approved", "declined"]));
      }, 300_000);

      it("posts Leo's leaving, announced, on his last day", async () => {
        const hana = desks["hana"]!;
        const leo = people["leo"]!;
        const made = await saveCase(hana, leo.employeeId, null, { lastDay: LAST, reason: "resigned" });
        if (made === null || !made.ok) throw new Error(JSON.stringify(made));
        const read = (await readLeaving(hana, leo.employeeId))!;
        const announced = await announce(hana, read);
        if (!announced.ok) throw new Error(JSON.stringify(announced.refusal));
        const posted = await postLeaving(hana, leo.employeeId, LAST, false);
        if (!posted.ok) throw new Error(JSON.stringify(posted.refusal));
        expect(posted.value.line).toMatchObject({ outcome: "done", announced: true });
        expect(String((await stand.rows("employees")).find((e) => key(e["id"]) === leo.employeeId)!["left_on"]).slice(0, 10)).toBe(LAST);
      }, 300_000);

      it("closes 2026 after New Year: days carried into a lot of 2027's, the rest held", async () => {
        await setClock(at("2027-01-04", "10:00"));
        await signInAgain();
        const hana = desks["hana"]!;
        const preview = await previewClose(hana, 2026);
        if (!preview.ok) throw new Error(JSON.stringify(preview.refusal));
        const lines = toApply(preview.value.lines);
        // Each real person with a lot of 2026's a request of their own posted (the sample's people never move).
        expect(lines.map((l) => l.name).sort()).toEqual(["Alice Real", "Bob Real", "Carl Real", "Greta Real"]);
        const applied = await applyClose(hana, preview.value.run.id, lines, () => {}, () => false);
        expect(applied).toMatchObject({ ok: true, value: { done: lines.length, failed: [] } });
        const lots = await stand.rows("leave_lots");
        const own = (one: Person) => lots.filter((l) => key(l["employee_id"]) === one.employeeId);
        const shown = (one: Person) => own(one).map((l) => `${String(l["post_key"]).split(":")[0]}/${String(l["state"])}/${String(l["amount"])}/${String(l["expires_on"] ?? "").slice(0, 10)}`);
        console.info(`[close, ${engine}] alice ${JSON.stringify(shown(people["alice"]!))} greta ${JSON.stringify(shown(people["greta"]!))}`);
        // England: Alice's five days carried into a lot of 2027's, usable to 31 March; the rest of 2026's held (no notice went).
        expect(shown(people["alice"]!)).toContain("carry/open/5000/2027-03-31");
        expect(shown(people["alice"]!).some((l) => /^grant\/held\//.test(l))).toBe(true);
        // Germany: Greta's two lots of 2026 held past 31 December, never lapsed with no notice (S50 a).
        expect(shown(people["greta"]!).length).toBeGreaterThan(0);
        expect(shown(people["greta"]!).every((l) => /^grant\/held\/\d+\/2026-12-31$/.test(l))).toBe(true);
        expect((await stand.rows("period_runs")).filter((r) => r["kind"] === "close" && Number(r["year"]) === 2026).length).toBeGreaterThan(0);
      }, 600_000);

      it("refuses a France group on 0.2.0, and writes nothing", async () => {
        const groups = (await stand.rows("policy_groups")).length;
        const out = await addGroup(desks["hana"]!, "Lyon", "france", "2027-01-04");
        expect(out.ok).toBe(false);
        expect((await stand.rows("policy_groups")).length).toBe(groups);
      });

      it("records every row, balance, notice and audit entry, and what each person may read", async () => {
        const reached = await reach();
        const figures = await balances();
        // The clock stands still from here to the comparison, but for a minute's step before a long read: no day turns.
        await standOn(600_000);
        const rows = await still();
        await standOn();
        before = { tables: rows, balances: figures, audit: await audit(), reach: reached, notices: await readNotices(desks["hana"]!, 2026) };
        const lots = rows["leave_lots"]!;
        console.info(`[update, ${engine}] before: ${Object.values(rows).reduce((n, list) => n + list.length, 0)} rows, ${lots.length} lots (${lots.filter((l) => l["state"] === "held").length} held, ${lots.filter((l) => String(l["post_key"]).startsWith("carry:")).length} carried), ${before.audit.size} audit entries, ${Object.keys(reached).length} reads`);
        expect(lots.length).toBeGreaterThan(0);
        // The reads are real: each person reads their own figures, HR its checks.
        for (const one of ["alice", "bob", "greta", "mia", "carl", "hana"]) expect(reached[`${one} hr_leave_requests/state`], one).toBe(200);
        expect(reached["hana setup"]).toBe(200);
        expect([403, 404]).toContain(reached["alice setup"]);
        console.info(`[update, ${engine}] reads refused before: ${Object.values(reached).filter((s) => s >= 400).length} of ${Object.keys(reached).length}; HR's absence by team ${String(reached["hana absence-by-team?from=2027-01-01&to=2027-01-04"])}`);
      }, 600_000);

      // ── the update, as the dashboard checks and sends it ───────────────────

      it(`checks ${TO} as the dialog does: no new grant, role table, key or add-on; only the new words' values and the staff reference`, async () => {
        const app = appBundle();
        expect(app.version).toBe(TO);
        const staged = await stand.staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        expect([200, 201], JSON.stringify(staged.body).slice(0, 800)).toContain(staged.status);
        plan = ok(await stand.staff.post<{ plan: Plan }>("/api/v1/apps/plan", { key: "hr", version: TO, connectionId: stand.connectionId })).plan;
        const asks = dialogAsks(plan);
        console.info(`[update plan, ${engine}] ${JSON.stringify(asks)}`);
        expect([plan.installable, plan.problems ?? []]).toEqual([true, []]);
        expect(plan.tables.map((t) => t.ref).sort()).toEqual(TABLES.map((t) => t.ref).sort());
        for (const t of plan.tables) expect([t.ref, t.action, t.blocked]).toEqual([t.ref, "reuse", []]);
        expect(asks).toEqual({
          grants: { privacy: 0, addOn: 0, refund: 0, people: 0, leaveReport: 0, shipping: 0 },
          roleTablesWider: 0,
          publicAccess: 0,
          publicWider: 0,
          addOns: [],
          shareOffers: 0,
          pageClashes: 0,
          afterInstall: 0,
          instance: false,
          newTables: [],
          edits: ["leave_requests.staff_ref add-column ", "outbox.kind enum-values leave-weekly", "policy_groups.preset enum-values czechia,denmark,france"],
        });
        // So Update sends the check's checksum and nothing else.
        expect(dialogBody(plan)).toEqual({ planChecksum: plan.checksum });
      }, 180_000);

      it(`updates in place to ${TO}, as the dialog sends it`, async () => {
        const updated = ok(await stand.staff.post<{ app: { version: string; schema?: { created: string[] }; rules?: { skipped: unknown[] } }; from: string; to: string }>("/api/v1/apps/hr/update", dialogBody(plan)));
        expect([updated.from, updated.to, updated.app.version]).toEqual([RELEASED_FROM, TO, TO]);
        expect(updated.app.schema?.created ?? []).toEqual([]);
        expect(JSON.stringify(updated.app.rules?.skipped ?? [])).toBe("[]");
        const apps = ok(await stand.staff.get<{ apps: { key: string; version: string; connectionId: string }[] }>("/api/v1/apps"));
        expect(apps.apps.filter((a) => a.key === "hr").map((a) => [a.version, a.connectionId])).toEqual([[TO, stand.connectionId]]);
      }, 300_000);

      it("keeps every row of every table as it was: lots, balances, requests, sick days, runs, the leaver, notices", async () => {
        await standOn();
        const after = await tables();
        for (const table of TABLES) expect(after[table.ref]!.map(({ staff_ref: _new, ...row }) => (table.ref === "leave_requests" ? row : { ...row, ...(_new === undefined ? {} : { staff_ref: _new }) })), `the rows of ${table.ref}`).toEqual(before.tables[table.ref]);
        expect(await balances()).toEqual(before.balances);
        expect(await readNotices(desks["hana"]!, 2026)).toEqual(before.notices);
      }, 300_000);

      it("keeps every audit entry as it was, and adds the update's own", async () => {
        await standOn();
        const after = await audit();
        const changed = [...before.audit].filter(([id, entry]) => JSON.stringify(after.get(id)) !== JSON.stringify(entry)).map(([id]) => id);
        expect(changed).toEqual([]);
        const added = [...after.values()].filter((e) => !before.audit.has((e as { id: string }).id)).map((e) => (e as { action: string }).action);
        console.info(`[update audit, ${engine}] added: ${JSON.stringify(added)}`);
        expect(added.some((action) => /app.*update|update.*app/i.test(action))).toBe(true);
      }, 300_000);

      it("refuses nobody anything they could read before", async () => {
        await standOn();
        const now = await reach();
        const refused = Object.entries(before.reach).filter(([read, status]) => status < 400 && now[read] !== status);
        expect(refused).toEqual([]);
        // …and gives nobody a read they were refused, but the absence report HR is now told is switched off.
        const opened = Object.entries(before.reach).filter(([read, status]) => status >= 400 && now[read]! < 400);
        expect(opened).toEqual([]);
        console.info(`[update reach, ${engine}] changed: ${JSON.stringify(Object.entries(before.reach).filter(([read, status]) => now[read] !== status).map(([read, status]) => `${read} ${String(status)}→${String(now[read])}`))}`);
      }, 300_000);

      // ── release 2 on the updated install ───────────────────────────────────

      it("adds a France and a Denmark group, each with its leave year, its 25 days and its limits", async () => {
        await setClock(clock + 60_000);
        const hana = desks["hana"]!;
        for (const [name, preset] of [["Lyon", "france"], ["Aarhus", "denmark"]] as const) {
          const made = await addGroup(hana, name, preset, "2027-01-04");
          if (!made.ok) throw new Error(`${name}: ${JSON.stringify(made.refusal)}`);
        }
        const read = await readRules(hana, 2027);
        const byName = (name: string) => read.groups.find((g) => g.name === name)!;
        expect([byName("Lyon").preset, byName("Lyon").yearStart, byName("Aarhus").preset, byName("Aarhus").yearStart]).toEqual(["france", 6, "denmark", 9]);
        for (const [name, preset] of [["Lyon", "france"], ["Aarhus", "denmark"]] as const) {
          expect(byName(name).fullTime?.total, name).toBe(25_000);
          expect(read.limits[byName(name).id], name).toEqual(LIMIT_WORDS[preset]["en-US"]);
        }
        // The groups that were there are as they were.
        expect(read.groups.filter((g) => g.preset === "england-wales" || g.preset === "germany").map((g) => g.name).sort()).toEqual(["England", "Germany"]);
      }, 120_000);

      it("reads absence by team only while its switch is on", async () => {
        const hana = desks["hana"]!;
        expect(await readAbsence(hana, "2027-01-04")).toEqual({ off: true });
        const off = await hrOf(hana).absenceByTeam("2027-01-01", "2027-01-04");
        expect(off.ok === false && [off.refusal.status, off.refusal.code]).toEqual([403, "LEAVE_TEAM_REPORT_OFF"]);
        const settings = (await stand.rows("settings"))[0]!;
        await stand.patch("settings", settings["id"], { absence_by_team_on: true });
        try {
          const read = await readAbsence(hana, "2027-01-04");
          if (read.off) throw new Error("still off");
          expect(read.rows.length).toBeGreaterThan(0);
          const mia = await hrOf(desks["mia"]!).absenceByTeam("2027-01-01", "2027-01-04");
          expect(mia.ok).toBe(false);
        } finally {
          await stand.patch("settings", settings["id"], { absence_by_team_on: false });
        }
      }, 120_000);

      let waiting: string;
      it("keeps the weekly team note for Mia on Friday: what waits for her, and who is away, with no type", async () => {
        const { alice, greta, mia } = people as Record<string, Person>;
        waiting = key((await leave.ask(alice!.caller, alice!.employeeId, annualId, "2027-01-11", "2027-01-12"))["id"]);
        const gretas = await leave.ask(greta!.caller, greta!.employeeId, annualId, "2027-01-13", "2027-01-14");
        expect(ok(await leave.decide(mia!.caller, gretas["id"], "approved")).data.status).toBe("approved");
        expect(await readWeekly(desks["mia"]!, mia!.employeeId, ZONE)).toEqual([]);
        await setClock(at("2027-01-07", "09:00"));
        for (const one of ["mia", "alice", "greta", "hana"]) await meOf(desks[one]!);
        // Friday 8 January, 06:10 in London: the weekly round keeps a note for each manager.
        await setClock(at("2027-01-08", "06:10"));
        const notes = await until(async () => {
          const found = await readWeekly(desks["mia"]!, mia!.employeeId, ZONE);
          return found.length > 0 ? found : undefined;
        }, "Mia's weekly note", 300_000);
        expect(notes.map((n) => [n.from, n.to])).toEqual([["2027-01-11", "2027-01-17"]]);
        const queue = weeklyWaiting(await readQueue(desks["mia"]!, 1));
        expect(queue.lines.find((l) => l.id === waiting)).toMatchObject({ first: "2027-01-11", last: "2027-01-12", units: 2000 });
        const away = await readWeeklyAway(desks["mia"]!, notes[0]!, mia!.employeeId);
        expect(away).toEqual([{ id: greta!.employeeId, name: "Greta Real", runs: [{ first: "2027-01-13", last: "2027-01-14", part: null }] }]);
        expect(JSON.stringify(away)).not.toMatch(/annual|Annual/);
        // Alice leads nobody: nothing for her.
        expect(await readWeekly(desks["alice"]!, alice!.employeeId, ZONE)).toEqual([]);
      }, 600_000);

      it("gives Alice a calendar link of her own days, each Away, once Mia approves the request the note named", async () => {
        const mia = people["mia"]!;
        expect(ok(await leave.decide(mia.caller, waiting, "approved")).data.status).toBe("approved");
        const set = await stand.staff.put("/api/v1/settings/email", { publicOrigin: stand.server.base });
        expect([200, 204]).toContain(set.status);
        const view = feedView(await readFeed(desks["alice"]!));
        if (view.kind !== "link") throw new Error(`no link: ${JSON.stringify(view)}`);
        const got = await fetch(view.link);
        expect(got.status).toBe(200);
        const ics = await got.text();
        const summaries = [...ics.matchAll(/\r?\nSUMMARY:([^\r\n]*)/g)].map((m) => m[1]);
        expect(ics).toMatch(/DTSTART;VALUE=DATE:20270111/);
        expect(summaries.length).toBeGreaterThan(0);
        for (const s of summaries) expect(s).toBe("Away");
        expect(ics).not.toMatch(/annual|sick|Annual|Sick|Greta|Mia/);
      }, 120_000);

      it("still takes a sick report and a request from the people of 0.2.0", async () => {
        const bob = desks["bob"]!;
        const sick = await bob.leave.sick({ first_day: "2027-01-08", first_part: "full", client_key: retryKey() } as never);
        if (!sick.ok) throw new Error(`sick: ${JSON.stringify(sick.refusal)}`);
        const ended = await bob.leave.sickEnd(sick.value.id, "2027-01-08", seenOf(sick.value as never) as never);
        expect(ended.ok).toBe(true);
        const bobs = await leave.ask(people["bob"]!.caller, people["bob"]!.employeeId, annualId, "2027-02-01", "2027-02-02");
        expect(ok(await leave.decide(people["mia"]!.caller, bobs["id"], "approved")).data.status).toBe("approved");
      }, 120_000);
    });
  });
});
