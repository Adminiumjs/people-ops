/**
 * The sample file, its source, the tables and the generator agree. It fails
 * when the file drifts, when a row names a column the table doesn't have or
 * one Adminium decides, and when the rows no longer add up to the generator's.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { sampleText } from "../../scripts/write-sample.ts";
import { buildManifest } from "../manifest/build.ts";
import { TABLES } from "../manifest/tables/index.ts";
import { AS_IT_WAS, londonToUtc, sampleBundle, storedStatus, TO_STATE, WORLD } from "./foundry.ts";

const bundle = sampleBundle();
const rowsOf = (ref: string) => bundle.tables.find((t) => t.ref === ref)!.rows;
const labelOf = (value: unknown) => (value as { "@ref": string })["@ref"];
const ENGINE = process.env["ADMINIUM_REPO"];
const DIST = ENGINE === undefined ? undefined : join(ENGINE, "packages/manifest/dist/index.js");

describe("the sample file", () => {
  it("is what its source writes", () => {
    expect(readFileSync(new URL("../../seeds/hr.sample.json", import.meta.url), "utf8")).toBe(sampleText());
  });

  it("names only columns its tables have, and none Adminium works out", () => {
    for (const t of bundle.tables) {
      const table = TABLES.find((x) => x.ref === t.ref);
      expect(table, t.ref).toBeDefined();
      const known = new Map(table!.columns.map((c) => [c.ref, c]));
      for (const name of new Set(t.rows.flatMap((row) => Object.keys(row).filter((k) => !k.startsWith("@"))))) {
        const column = known.get(name);
        expect(column, `${t.ref}.${name}`).toBeDefined();
        expect(["formula", "rollup", "copy"].filter((rule) => column!.rules?.[rule] !== undefined), `${t.ref}.${name}`).toEqual([]);
      }
    }
  });

  it("keeps literal dates: nothing moves with the day it is added", () => {
    expect(readFileSync(new URL("../../seeds/hr.sample.json", import.meta.url), "utf8")).not.toMatch(/"@(day|week|month|ago|in|byClock)"/);
  });

  it.skipIf(DIST === undefined || !existsSync(DIST))("is a bundle the engine accepts for this manifest", async () => {
    const { sampleBundleIssues, sampleBundleSchema } = (await import(/* @vite-ignore */ pathToFileURL(DIST as string).href)) as {
      sampleBundleIssues: (bundle: unknown, manifest: unknown) => unknown[];
      sampleBundleSchema: { parse: (value: unknown) => unknown };
    };
    expect(sampleBundleIssues(sampleBundleSchema.parse(bundle), buildManifest())).toEqual([]);
  });
});

describe("Foundry, as the generator wrote it", () => {
  it("holds the 48 people, 455 requests and 2,514 day rows the figures quote", () => {
    expect([rowsOf("employees").length, rowsOf("leave_requests").length, rowsOf("leave_days").length]).toEqual([48, 455, 2514]);
  });

  it("stores no `taken`, on a request or a day (LV8)", () => {
    for (const ref of ["leave_requests", "leave_days"]) {
      expect(rowsOf(ref).filter((r) => r["status"] === "taken" || r["state"] === "taken"), ref).toEqual([]);
    }
  });

  it("charges every lot to the figure the generator worked out", () => {
    const out = new Map<string, number>();
    const add = (label: string, units: number) => out.set(label, (out.get(label) ?? 0) + units);
    for (const c of rowsOf("leave_day_lots")) add(labelOf(c["lot_id"]), c["units"] as number);
    for (const e of rowsOf("leave_entries")) add(labelOf(e["lot_id"]), e["out_units"] as number);
    for (const lot of WORLD.lots) expect((lot["amount"] as number) - (out.get(`lot:${lot["id"]}`) ?? 0), lot["id"] as string).toBe(lot["left"]);
  });

  it("gives a displaced day back only where HR confirmed it (LV1)", () => {
    const displaced = rowsOf("leave_days").filter((d) => d["state"] === "displaced");
    expect(displaced).toHaveLength(4);
    for (const d of displaced) expect([d["live"], d["returned_at"]]).toEqual([null, "2026-07-13T08:30:00.000Z"]);
  });

  it("gives each request event the state the engine leaves the request in, a give-up's three included (S23)", () => {
    expect(TO_STATE).toMatchObject({ "change-asked": "approved", "cancel-asked": "approved", "cancel-approved": "cancelled", "cancel-declined": "approved" });
    const events = (sampleBundle().tables.find((t) => t.ref === "request_events")?.rows ?? []) as Record<string, unknown>[];
    expect(events.filter((e) => e["to_state"] === null || e["to_state"] === undefined).map((e) => e["kind"])).toEqual([]);
  });

  it("names the events of HR's leaver and opening runs, and which keep the row's own state (S33)", () => {
    expect(TO_STATE).toMatchObject({ "leaving-closed": "closed", "leaving-change-closed": "approved", "brought-over": "approved" });
    expect(AS_IT_WAS).toEqual(["leaving-ended", "leaving-undone"]);
    for (const kind of AS_IT_WAS) expect(TO_STATE[kind], kind).toBeUndefined();
  });

  it("keeps every word the leave runs store in a column wide enough for it (S33)", () => {
    // Closure days and the days a leaving or a go-live releases; a closure's loan and what was taken before go-live.
    const stored: Record<string, string[]> = {
      "leave_days.kind": ["leave", "holiday", "closure"],
      "leave_days.state": ["closed", "opening"],
      "leave_entries.kind": ["advance", "opening"],
      "request_events.kind": [...Object.keys(TO_STATE), ...AS_IT_WAS],
      "request_events.to_state": Object.values(TO_STATE),
    };
    for (const [name, words] of Object.entries(stored)) {
      const [ref, col] = name.split(".") as [string, string];
      const column = TABLES.find((t) => t.ref === ref)!.columns.find((c) => c.ref === col)!;
      expect([column.type, column.enum], name).toEqual(["text", undefined]);
      for (const word of words) expect(word.length, `${name} ${word}`).toBeLessThanOrEqual(column.maxLength!);
    }
  });

  it("keeps the HR step as a step, and a change as a proposal on an approved row", () => {
    const of = (state: string) => WORLD.requests.find((r) => r["state"] === state)!;
    expect(storedStatus(of("hr"))).toBe("pending");
    expect(storedStatus(of("change"))).toBe("approved");
    const row = rowsOf("leave_requests").find((r) => r["@label"] === `request:${of("change")["code"]}`)!;
    expect(row["proposal_first_day"]).toBe("2026-12-15");
  });

  it("proves a carried day with a yearly notice (LV4)", () => {
    const marcus = rowsOf("expiry_notices").find((n) => n["source_year"] === 2025)!;
    expect([marcus["kind"], marcus["at_risk"], marcus["carry_units"], marcus["carry_until"]]).toEqual(["yearly", 0, 3000, "2026-03-31"]);
  });

  it("names each sent notice's e-mail, with the relay's stamp on it, except Gethin's bounced one (S29)", () => {
    const mail = new Map(rowsOf("outbox").map((m) => [m["@label"], m]));
    const notices = rowsOf("expiry_notices");
    expect(mail.size).toBe(notices.filter((n) => n["sent_at"] !== null).length);
    const gethin = WORLD.people.find((p) => p["id"] === "gethin")!;
    const undelivered: string[] = [];
    for (const n of notices) {
      if (n["sent_at"] === null) {
        expect(n["outbox_id"]).toBeNull();
        continue;
      }
      const m = mail.get(labelOf(n["outbox_id"]))!;
      expect([m["kind"], m["sent_at"], m["body_override"]]).toEqual(["leave-expiry", n["sent_at"], n["text"]]);
      if (m["relay_accepted_at"] === null) undelivered.push(`${String(m["status"])} ${String(m["to_address"])}`);
      else expect([m["status"], m["relay_accepted_at"], m["error"]]).toEqual(["sent", n["sent_at"], null]);
    }
    expect(undelivered).toEqual([`failed ${String(gethin["email"])}`]);
  });

  it("hides a task until its day, and has announced Callum's leaving", () => {
    const tasks = rowsOf("checklist_tasks");
    expect(tasks.filter((t) => t["visibility"] === "hidden").every((t) => (t["visible_from"] as string) > WORLD.now.iso)).toBe(true);
    expect(rowsOf("checklists").filter((c) => c["announced"] === "yes").map((c) => c["kind"])).toEqual(["leaving"]);
  });

  it("gives Callum, and only Callum, his last day as left_on, as an applied leaving leaves it (S41, Found 43)", () => {
    const left = rowsOf("employees").filter((p) => p["left_on"] !== null).map((p) => [p["@label"], p["left_on"]]);
    const cases = rowsOf("leaving_cases").map((c) => [labelOf(c["employee_id"]), c["last_day"]]);
    expect(left).toEqual([["person:callum", "2026-11-27"]]);
    expect(left).toEqual(cases);
  });

  it("names one of Holiday Calendars' day sets at every place: England and Wales, and Germany's national one (Found 34)", () => {
    const places = rowsOf("locations").map((l) => [l["name"], l["country"], l["region"]]);
    expect(places).toEqual([
      ["Sheffield", "GB", "england-and-wales"],
      ["Hamburg", "DE", null],
      ["Remote (England)", "GB", "england-and-wales"],
    ]);
    const seeds = join(process.env["ADD_ONS_REPO"] ?? "", "packages/holiday-calendars/seeds/holidays.json");
    if (!existsSync(seeds)) return;
    const sets = new Set((JSON.parse(readFileSync(seeds, "utf8")) as { country: string; region: string | null }[]).map((h) => `${h.country}/${h.region ?? ""}`));
    for (const [name, country, region] of places) expect(sets.has(`${String(country)}/${String(region ?? "")}`), String(name)).toBe(true);
  });

  it("leans no lapse on an unseen notice, and gives Maya's due one the year end's due-by (S42, Found 46)", () => {
    const year = WORLD.notices.filter((n) => n["year"] === 2026 && n["kind"] === "yearly");
    const unseen = year.filter((n) => n["seenAt"] === null).map((n) => String(n["person"]));
    // 9 sent and never seen, Gethin's bounce and Maya's due one.
    expect(unseen).toHaveLength(11);
    expect(year.filter((n) => n["state"] === "seen")).toHaveLength(34);
    const maya = year.find((n) => n["person"] === "maya")!;
    expect([maya["expires"], maya["dueBy"], maya["carryUnits"]]).toEqual(["2026-12-31", "2026-10-02", 0]);
    expect(year.filter((n) => n["state"] === "failed").map((n) => n["person"])).toEqual(["gethin"]);
    expect(year.filter((n) => n["state"] === "due").map((n) => n["person"])).toEqual(["maya"]);
    // Every one who would lapse (figures.md, the year close, Lotte and Sibel until HR records their reasons) saw theirs.
    for (const who of ["jules", "marcus", "bea", "grace", "greta", "lotte", "tobias", "sibel", "luca", "ines"]) expect(unseen, who).not.toContain(who);
  });

  it("makes a receipt for everyone a policy version reaches", () => {
    const version = (slug: string, v: number) => rowsOf("read_receipts").filter((r) => labelOf(r["version_id"]) === `version:${slug}:${String(v)}`);
    const latest = WORLD.handbook.find((h) => h["id"] === "time-off")!["versions"][1];
    expect(version("time-off", 3)).toHaveLength(latest["audience"]);
    expect(version("time-off", 3).filter((r) => r["state"] === "unread")).toHaveLength(9);
  });

  it("reads a Sheffield wall time across the clock change", () => {
    expect([londonToUtc("2026-07-13T09:30"), londonToUtc("2026-11-17T09:40")]).toEqual(["2026-07-13T08:30:00.000Z", "2026-11-17T09:40:00.000Z"]);
  });
});
