/** The demo's HR door (T08): HR's screens read the sample as installed, and every save is the demo's refusal. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { installedOf, type SampleSeed } from "./installed.ts";
import { FakeDoor, type FakeWorld } from "./sampleDoor.ts";
import { readSettings, readStatement, saveSettings } from "../desk/screens/hr/settings/reads.ts";
import { formOf } from "../desk/screens/hr/settings/model.ts";
import { readPeople } from "../desk/screens/hr/people/reads.ts";
import { readSetupFacts } from "../desk/screens/hr/start/reads.ts";

const world = JSON.parse(readFileSync(new URL("../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const seed = JSON.parse(readFileSync(new URL("../../seeds/hr.sample.json", import.meta.url), "utf8")) as SampleSeed;
const installed = installedOf(seed);
const priya = () => new FakeDoor({ world, viewer: "priya", readOnly: true, installed });

describe("the sample as installed", () => {
  it("reads every table of the seed, each id the world's own where the world has the row", () => {
    expect(Object.keys(installed).sort()).toEqual(seed.tables.map((t) => t.ref).sort());
    expect(installed.employees!.map((e) => e.id).sort()).toEqual(world.people.map((p) => p.id).sort());
    expect(installed.leave_requests!.map((r) => r.id).sort()).toEqual(world.requests.map((r) => r.code).sort());
    // References are ids, never the seed's markers.
    expect(JSON.stringify(installed)).not.toMatch(/"@(ref|label|person)"/);
    expect(installed.documents![0]!["employee_id"]).toBe("arthur");
    // A person's one-to-one rows take the person's id.
    expect(installed.employment!.find((e) => e.id === "maya")?.["employee_id"]).toBe("maya");
  });

  it("gives the world's rows the columns the world leaves out, and keeps the world's values", async () => {
    const employees = await priya().rows("employees");
    const maya = employees.find((e) => e.id === "maya")!;
    expect(maya).toHaveProperty("left_on");
    expect(maya["user_id"]).toBe("user-maya");
    expect((await priya().rows("leaving_cases")).length).toBe(1);
  });
});

describe("HR's door in the demo", () => {
  it("is there, and says every sample person is a sample person (S27 a)", async () => {
    const door = priya();
    expect(door.who().roles).toContain("hr");
    const read = await readPeople(door);
    expect(read.people.length).toBe(world.people.length);
    expect(new Set(read.people.map((p) => p.access?.state))).toEqual(new Set(["sample"]));
  });

  it("answers Get started's checks from the sample, by the engine's rules", async () => {
    const got = await readSetupFacts(priya());
    if (!got.ok) throw new Error(got.refusal.message);
    const onBooks = installed.employees!.filter((e) => e["left_on"] === null || String(e["left_on"]) >= world.now.iso).length;
    expect([got.value.asOf, got.value.people, got.value.sample]).toEqual([world.now.iso, onBooks, onBooks]);
    expect(got.value.places.map((p) => p.id).sort()).toEqual(world.locations.map((l) => l.id).sort());
    expect(got.value.policyGroups.every((g) => !g.defaultUnconfirmed)).toBe(true);
    expect(got.value.types).toBe(world.types.length);
  });

  it("reads the settings row with every switch at its default, and saves nothing", async () => {
    const door = priya();
    const row = (await readSettings(door))!;
    const before = formOf(row);
    expect(before.on).toEqual({ time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false });
    await expect(saveSettings(door, row, before, { ...before, company: "Elsewhere" })).rejects.toMatchObject({ code: "DEMO_READ_ONLY" });
    expect((await readSettings(door))!["company_name"]).toBe(world.company.name);
    const statement = await readStatement(door, "en-US");
    expect(statement.ok).toBe(false);
  });

  it("refuses every write as the demo's", async () => {
    const hr = priya().hr;
    const refused = { code: "DEMO_READ_ONLY" };
    await expect(hr.create("departments", { name: "X" })).rejects.toMatchObject(refused);
    await expect(hr.save("settings", 1, { company_name: "X" })).rejects.toMatchObject(refused);
    await expect(hr.remove("positions", "x")).rejects.toMatchObject(refused);
    await expect(hr.invite([{ row: "maya" }])).rejects.toMatchObject(refused);
    await expect(hr.runs.preview({ kind: "close", year: 2026 })).rejects.toMatchObject(refused);
    await expect(hr.importing.upload("a,b")).rejects.toMatchObject(refused);
    await expect(hr.report.ask("2026-01-01", "2026-01-31")).rejects.toMatchObject(refused);
    expect(await hr.addOnRows("holiday-calendars", "holidays")).toBeNull();
  });
});
