/**
 * THE LEAVE DRIFT GATE (D26): one pure leave core, used by the engine and by
 * the demo, and nothing between them that can tell a visitor another figure.
 *
 * Two halves, and either fails the gate:
 *
 *  1. THE CODE. `src/leave-core/` is the engine's `packages/manifest/src/leave/*.ts`
 *     and `leave-shape.ts`, at the engine `ADMINIUM_REPO` points to, after
 *     `sync-leave-core.mjs`'s one rewrite (the import specifiers). The gate runs
 *     the sync's own `--check`, and shows that a one-character change to the
 *     engine's core is caught by it.
 *
 *  2. THE FIGURES. On each engine the shipped app is installed with its sample,
 *     and real people get accounts through the app's door (`company.ts`). Every
 *     request of the sample is then asked again:
 *
 *     a. by its own person, through the demo's dry-run (`fakeQuote`) over the
 *        demo's world (`foundry-sample.json`, what the website shows) and over
 *        the rows the engine installed and settled from it: the demo's facts
 *        are the engine's;
 *     b. by Alice and Bob, who are real, through the engine's own dry-run and
 *        through `fakeQuote` over the same rows: the demo judges a request as
 *        the engine does. A sample person can't be asked for on the engine
 *        (`LEAVE_SAMPLE_PERSON`), so the engine's judge is held to the demo's on
 *        the real people of the same company.
 *
 *     Days, the days skipped and why, the balance before and after, how short,
 *     the year, who decides and the refusal's code must all be the same.
 *
 * These are SOURCE engines: the app's tables on SQLite, Postgres or MySQL.
 */
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { LeaveAsk, LeavePart, LeaveQuote } from "../desk/leave.ts";
import { fakeQuote } from "../demo/sampleQuote.ts";
import type { FakeWorld } from "../demo/sampleDoor.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const SCRIPT = fileURLToPath(new URL("../../scripts/sync-leave-core.mjs", import.meta.url));
const ENGINE_REPO = process.env["ADMINIUM_REPO"];
const REQUIRED = process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1";
if (REQUIRED && ENGINE_REPO === undefined) throw new Error("the leave drift gate must run here, and cannot: set ADMINIUM_REPO to the engine checkout");

const check = (repo: string) => spawnSync(process.execPath, [SCRIPT, "--check"], { encoding: "utf8", env: { ...process.env, ADMINIUM_REPO: repo } });

describe.skipIf(ENGINE_REPO === undefined)(`the vendored leave core is the engine's${ENGINE_REPO === undefined ? " — skipped: no ADMINIUM_REPO" : ""}`, () => {
  const roots: string[] = [];
  afterAll(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  });

  it("matches the engine's leave/*.ts and leave-shape.ts, after the sync's one rewrite", () => {
    const result = check(ENGINE_REPO!);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("fails on one character changed in the engine's core", () => {
    const root = mkdtempSync(join(tmpdir(), "leave-drift-"));
    roots.push(root);
    const src = join(root, "packages", "manifest", "src");
    cpSync(join(ENGINE_REPO!, "packages", "manifest", "src", "leave"), join(src, "leave"), { recursive: true });
    cpSync(join(ENGINE_REPO!, "packages", "manifest", "src", "leave-shape.ts"), join(src, "leave-shape.ts"));
    expect(check(root).status, "an untouched copy of the engine passes").toBe(0);
    const file = join(src, "leave", "count.ts");
    const text = readFileSync(file, "utf8");
    const at = text.indexOf("export ");
    expect(at).toBeGreaterThan(-1);
    writeFileSync(file, `${text.slice(0, at)}E${text.slice(at + 1)}`);
    const result = check(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("count.ts is out of date");
  });
});

// ── the figures ───────────────────────────────────────────────────────────────

const why = missing();
if (why !== null && REQUIRED) throw new Error(`the leave drift gate must run here, and cannot: ${why}`);

const DEMO = JSON.parse(readFileSync(new URL("../sample/foundry-sample.json", import.meta.url), "utf8")) as Omit<FakeWorld, "requests"> & { requests: (Omit<FakeWorld["requests"][number], "firstPart" | "lastPart"> & { firstPart: LeavePart; lastPart: LeavePart })[] };
const TODAY = DEMO.now.iso;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const str = (value: unknown) => (value === null || value === undefined ? null : String(value));
const day = (value: unknown) => (value === null || value === undefined ? null : String(value).slice(0, 10));

/** What both sides answer, in one shape: a decider by the person it is, never by an id. */
interface Figures {
  days: string;
  skipped: string[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
  deciders: string[];
  refusal: string | null;
}
const figures = (quote: LeaveQuote, who: (userId: string) => string): Figures => ({
  days: String(Number(quote.days)),
  skipped: quote.skipped.map((one) => `${one.day} ${one.why}`).sort(),
  balanceBefore: quote.balanceBefore === null ? null : String(Number(quote.balanceBefore)),
  balanceAfter: quote.balanceAfter === null ? null : String(Number(quote.balanceAfter)),
  shortBy: quote.shortBy === null ? null : String(Number(quote.shortBy)),
  year: quote.year,
  deciders: quote.deciders.map((one) => ("role" in one ? `${String(one.step)} ${one.role}` : `${String(one.step)} ${who(one.userId)}`)),
  refusal: quote.refusal?.code ?? null,
});

/**
 * The demo's world, read off the rows the engine installed: what `fakeQuote`
 * reads, and only that, with each person by their row's id and each type by
 * its code (as the demo's world names them).
 */
function worldOf(rows: Record<string, Row[]>, hr: ReadonlySet<string>): FakeWorld {
  const code = new Map(rows["leave_types"]!.map((t) => [String(t["id"]), String(t["code"])]));
  const department = new Map(rows["positions"]!.map((p) => [String(p["id"]), str(p["department_id"])]));
  const groupOf = new Map(rows["locations"]!.map((l) => [String(l["id"]), str(l["policy_group_id"])]));
  const employeeOfUser = new Map(rows["employees"]!.flatMap((e) => (e["user_id"] === null ? [] : [[String(e["user_id"]), String(e["id"])] as const])));
  const inForce = new Map<string, Row>();
  for (const policy of [...rows["leave_policies"]!].sort((a, b) => String(a["valid_from"]).localeCompare(String(b["valid_from"])))) {
    if (String(day(policy["valid_from"])) <= TODAY) inForce.set(String(policy["policy_group_id"]), policy);
  }
  return {
    now: DEMO.now,
    people: rows["employees"]!.map((e) => ({
      id: String(e["id"]),
      loc: String(e["location_id"]),
      dept: department.get(String(e["position_id"])) ?? "",
      mgr: str(e["manager_id"]),
      group: groupOf.get(String(e["location_id"])) ?? null,
      roles: hr.has(String(e["id"])) ? ["employee", "hr"] : ["employee"],
      terms: rows["employment_terms"]!.filter((t) => String(t["employee_id"]) === String(e["id"])).map((t) => ({ from: day(t["valid_from"])!, to: day(t["valid_to"]), pattern: String(t["pattern_id"]) })),
    })),
    locations: rows["locations"]!.map((l) => ({ id: String(l["id"]), confirmed: rows["calendar_years"]!.filter((y) => String(y["location_id"]) === String(l["id"]) && y["confirmed_at"] !== null && y["confirmed_at"] !== undefined).map((y) => Number(y["year"])) })),
    patterns: rows["work_patterns"]!.map((p) => ({
      id: String(p["id"]),
      days: WEEKDAYS.filter((d) => rows["pattern_days"]!.some((pd) => String(pd["pattern_id"]) === String(p["id"]) && Number(pd["week"] ?? 1) === 1 && pd["weekday"] === d && Number(pd["hours"]) > 0)),
    })),
    days: Object.fromEntries(rows["locations"]!.map((l) => [String(l["id"]), rows["days"]!.filter((d) => String(d["location_id"]) === String(l["id"])).map((d) => ({ day: day(d["day"])!, name: String(d["name"]), kind: String(d["kind"]) }))])),
    types: rows["leave_types"]!.map((t) => ({ id: String(t["code"]), kind: String(t["kind"]) })),
    balances: rows["leave_balances"]!.map((b) => ({ person: String(b["employee_id"]), type: code.get(String(b["leave_type_id"]))!, year: Number(b["year"]), granted: Number(b["granted"]), left: Number(b["left"]) })),
    leaveDays: rows["leave_days"]!.map((d) => ({ person: String(d["employee_id"]), day: day(d["day"])!, part: String(d["part"]), live: d["live"] !== null && d["live"] !== undefined && Number(d["live"]) === 1 })),
    blocked: rows["blocked_days"]!.map((b) => ({ id: String(b["id"]), team: str(b["department_id"]) ?? "", from: day(b["first_day"])!, to: day(b["last_day"])!, why: String(b["reason"] ?? "") })),
    covers: rows["covers"]!.flatMap((c) => {
      const [forId, byId] = [employeeOfUser.get(String(c["for_user_id"])), employeeOfUser.get(String(c["cover_user_id"]))];
      return forId === undefined || byId === undefined ? [] : [{ for: forId, by: byId, from: day(c["from_day"])!, to: day(c["to_day"])! }];
    }),
    policies: [...inForce.values()].map((p) => ({ id: String(p["id"]), group: String(p["policy_group_id"]), thresholdDays: p["threshold_days"] === null ? 5 : Number(p["threshold_days"]) })),
  } as unknown as FakeWorld;
}

const TABLES = ["employees", "positions", "locations", "employment_terms", "work_patterns", "pattern_days", "days", "calendar_years", "leave_types", "leave_balances", "leave_days", "blocked_days", "covers", "leave_policies"];

/** Each sample request once, as a person would ask for it again: its type, days and parts. */
const ASKS = [...new Map(DEMO.requests.map((r) => [`${r.type} ${r.from} ${r.to} ${r.firstPart} ${r.lastPart}`, r])).values()];

describe.skipIf(why !== null)(`the demo's figures are the engine's${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let rows: Record<string, Row[]>;
      let world: FakeWorld;
      /** The sample's people by the demo's key, and back. */
      let rowOf: Map<string, string>;
      let keyOf: Map<string, string>;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 170 + index * PORTS_PER_ENGINE, "lane_e_drift");
        co = await makeCompany(stand, engine);
        // Every sample person's years are open; a real person's opens with their first booking. Alice and Bob each book a
        // day of 2026 and one of 2027, approved, so the demo's judge and the engine's read the same kind of facts.
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const leave = door(stand);
        for (const [who, first, next] of [[co.alice, "2026-12-30", "2027-03-03"], [co.bob, "2026-12-29", "2027-03-04"]] as const) {
          for (const day of [first, next]) {
            const asked = await leave.ask(who.caller, who.employeeId, annual["id"], day, day);
            ok(await leave.decide(co.mia.caller, asked["id"], "approved"));
          }
        }
        rows = Object.fromEntries(await Promise.all(TABLES.map(async (ref) => [ref, await stand.rows(ref)] as const)));
        const byName = new Map(rows["employees"]!.map((e) => [String(e["name"]), String(e["id"])]));
        rowOf = new Map(DEMO.people.map((p) => [p.id, byName.get(p.name)!]));
        keyOf = new Map([...rowOf].map(([key, id]) => [id, key]));
        const hr = new Set([...DEMO.people.filter((p) => p.roles.includes("hr")).map((p) => rowOf.get(p.id)!), co.hana.employeeId, co.hazel.employeeId]);
        world = worldOf(rows, hr);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("knows every sample person and every sample request by its own rows", () => {
        expect([...rowOf.values()].filter((id) => id === undefined)).toEqual([]);
        expect(ASKS.length).toBeGreaterThan(100);
      });

      it("a. answers each sample request for its own person over the demo's world as over the rows the engine installed", () => {
        const demoDecider = (userId: string) => userId.replace(/^user-/, "");
        const rowsDecider = (userId: string) => keyOf.get(userId.replace(/^user-/, "")) ?? `?${userId}`;
        const typeIds = new Map(rows["leave_types"]!.map((t) => [String(t["code"]), String(t["id"])]));
        expect([...typeIds.keys()].sort()).toEqual(DEMO.types.map((t) => t.id).sort());
        const differ: string[] = [];
        for (const r of DEMO.requests) {
          const ask = { leave_type_id: r.type, first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart };
          const demo = figures(fakeQuote(DEMO as unknown as FakeWorld, r.person)({ ...ask, employee_id: r.person }), demoDecider);
          const installed = figures(fakeQuote(world, rowOf.get(r.person)!)({ ...ask, employee_id: rowOf.get(r.person)! }), rowsDecider);
          if (JSON.stringify(demo) !== JSON.stringify(installed)) differ.push(`${r.code} ${r.person}: demo ${JSON.stringify(demo)} · installed ${JSON.stringify(installed)}`);
        }
        expect(differ.slice(0, 12), `${String(differ.length)} of ${String(DEMO.requests.length)} differ`).toEqual([]);
      });

      it("b. the engine's dry-run answers every sample ask for real people as the demo's does over the same rows", async () => {
        const typeIds = new Map(rows["leave_types"]!.map((t) => [String(t["code"]), String(t["id"])]));
        const employeeOfUser = new Map(rows["employees"]!.flatMap((e) => (e["user_id"] === null ? [] : [[String(e["user_id"]), String(e["id"])] as const])));
        const engineDecider = (userId: string) => employeeOfUser.get(userId) ?? `?${userId}`;
        const demoDecider = (userId: string) => userId.replace(/^user-/, "");
        const differ: string[] = [];
        let asked = 0;
        // The dry-run is rate-limited per person: on a "too many", the server's clock moves on past the minute and asks again.
        let serverAt = Date.parse("2026-11-17T15:00:00Z");
        let setAt = Date.now();
        await stand.server.setClock(serverAt);
        const quote = async (desk: Awaited<ReturnType<typeof deskOf>>["desk"], ask: LeaveAsk): Promise<LeaveQuote> => {
          for (let tries = 0; ; tries += 1) {
            try {
              return await desk.leave.quote(ask);
            } catch (error) {
              if (tries > 3 || (error as { status?: number }).status !== 429) throw error;
              serverAt += Date.now() - setAt + 61_000;
              setAt = Date.now();
              await stand.server.setClock(serverAt);
            }
          }
        };
        for (const person of [co.alice, co.bob]) {
          const { desk } = await deskOf(person.caller);
          const me = await meOf(desk);
          for (const r of ASKS) {
            const ask: LeaveAsk = { employee_id: me.employee.id, leave_type_id: typeIds.get(r.type)!, first_day: r.from, last_day: r.to, first_part: r.firstPart, last_part: r.lastPart };
            const engineSays = figures(await quote(desk, ask), engineDecider);
            const demoSays = figures(fakeQuote(world, person.employeeId)({ ...ask, leave_type_id: r.type }), demoDecider);
            asked += 1;
            if (JSON.stringify(engineSays) !== JSON.stringify(demoSays)) differ.push(`${r.code} as ${person === co.alice ? "Alice" : "Bob"}: engine ${JSON.stringify(engineSays)} · demo ${JSON.stringify(demoSays)}`);
          }
        }
        expect(differ.slice(0, 12), `${String(differ.length)} of ${String(asked)} differ`).toEqual([]);
      }, 900_000);
    });
  });
});
