/**
 * "SET UP IN ONE GO", FOR A SMALL TEAM (T07 D38; P2b-F8, F9; Q15).
 *
 * A new company, no sample: the owner, Pia, holds HR and her own row, and one
 * colleague, Ola, is on the books with no manager. Pia's one tap
 * (`screens/hr/start/teamReads.ts`, the screen's own function) names the
 * company, makes England and Wales' rules, a place in Sheffield, fills its
 * public holidays from Holiday Calendars (attached beside People on every
 * stand) for this year and next, confirms this year, makes a Monday-to-Friday
 * week, one team she leads with one position, and makes everyone report to
 * her. Get started then reads the first five steps done, from the server. A
 * second tap writes nothing twice. Add a person then offers Pia as a new
 * person's manager. A second country (the US) asks its own figure.
 * SOURCE engines; the meta store (accounts) is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { leadOf } from "../desk/screens/hr/people/model.ts";
import { readPeople } from "../desk/screens/hr/people/reads.ts";
import { doneOf } from "../desk/screens/hr/start/model.ts";
import { readStart } from "../desk/screens/hr/start/reads.ts";
import { addMissingTypes } from "../desk/screens/hr/rules/types.ts";
import { mintKey } from "../desk/screens/request/model.ts";
import { sendReport } from "../desk/screens/sick/reads.ts";
import { EMPTY_TEAM, teamProblems, type TeamForm } from "../desk/screens/hr/start/team.ts";
import { setUpTeam } from "../desk/screens/hr/start/teamReads.ts";
import { deskOf, meOf } from "./desk.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { ADMIN, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the small team's contract must run here, and cannot: ${why}`);

const DB = "lane_f_team";
const TODAY = "2026-11-17";
const NAMES = { group: "England and Wales", pattern: "Monday to Friday", position: "Team member" };
const day = (value: unknown) => String(value).slice(0, 10);
const key = (value: unknown) => String(value);

describe.skipIf(why !== null)(`a small team, set up in one go${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let staff: Caller;
      let pia: AdminiumDesk;
      let piaRow: string;
      let piaUser: string;
      let olaRow: string;
      const form: TeamForm = { ...EMPTY_TEAM, company: "Kiln & Co", country: "GB", place: "Sheffield", days: "33", reportsToMe: true };
      const count = async (ref: string) => (await stand.rows(ref)).length;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 250 + index * PORTS_PER_ENGINE, DB, { sample: false });
        staff = new Caller(stand.server.base, { origin: stand.server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        // Pia and Ola, as an operator puts a new company's first people in: no place, no position, nothing else yet.
        const made = async (name: string, start: string) => ok(await staff.post<{ data: Row }>(stand.data("employees"), { values: { name, listed: true }, children: { employment: [{ values: { start_date: start, status: "active" } }] } }), 201).data;
        const piaMade = await made(`Pia Owner ${engine}`, "2024-03-01");
        olaRow = key((await made(`Ola First ${engine}`, "2025-06-02")).id);
        piaRow = key(piaMade.id);
        const invited = ok(await staff.post<{ results: { userId?: string; slip?: { token: string } }[] }>("/api/v1/apps/hr/people/invite", { rows: [{ row: piaRow, signInName: `pia-${engine}`, deliver: "slip" }] })).results[0]!;
        piaUser = invited.userId!;
        const secret = "Pia-small-team-password-1!";
        ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: invited.slip!.token, newPassword: secret }));
        const roles = ok(await staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const held = ok(await staff.get<{ roles?: { id: string }[]; user?: { roles?: { id: string }[] } }>(`/api/v1/users/${piaUser}`));
        const current = (held.user?.roles ?? held.roles ?? []).map((r) => r.id);
        ok(await staff.put(`/api/v1/users/${piaUser}/roles`, { roleIds: [...current, roles.find((r) => /^hr$/i.test(r.name))!.id] }));
        const caller = new Caller(stand.server.base, { origin: stand.server.base });
        await caller.signInToScreens(`pia-${engine}`, secret, "hr");
        pia = (await deskOf(caller)).desk;
        await meOf(pia);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("starts with nothing set up, and Holiday Calendars' table named to HR's desk", async () => {
        const r = await readStart(pia);
        if (!r.ok) throw new Error(JSON.stringify(r.refusal));
        const done = doneOf(r.value.facts);
        expect([done.you, done.places, done.hol, done.week, done.rules]).toEqual([false, false, false, false, false]);
        expect(await count("locations")).toBe(0);
        expect(pia.facts().addOns).toContain("holiday-calendars");
      });

      it("does Get started's first five steps in one tap, from the server's own figures (D38)", async () => {
        const out = await setUpTeam(pia, form, NAMES, TODAY, piaRow);
        if (!out.ok) throw new Error(JSON.stringify(out));
        expect(out.value.steps).toEqual(["company", "goLive", "rules", "days", "place", "holidays", "week", "team", "managers"]);
        // England and Wales' public holidays, 2026 and 2027: eight each.
        expect(out.value.holidays).toBe(16);
        // Ola reports to Pia now.
        expect(out.value.reporting).toBe(1);

        const [settings] = await stand.rows("settings");
        // Balances is left out: everyone starts from their allowance from today, the go-live day.
        expect([settings!["company_name"], day(settings!["go_live"])]).toEqual(["Kiln & Co", TODAY]);
        const [group, ...moreGroups] = await stand.rows("policy_groups");
        expect(moreGroups).toEqual([]);
        expect(group!["preset"]).toBe("england-wales");
        // S44: the days a year are asked in every country, and saved on the group (33: 25 plus the 8 public holidays).
        expect(Number(group!["days_per_year"])).toBe(33);
        expect((await stand.rows("leave_policies")).filter((p) => key(p["policy_group_id"]) === key(group!.id))).toHaveLength(1);
        const [place] = await stand.rows("locations");
        expect([place!["name"], place!["country"], place!["region"], place!["time_zone"], key(place!["policy_group_id"])]).toEqual(["Sheffield", "GB", "england-and-wales", "Europe/London", key(group!.id)]);
        const days = (await stand.rows("days")).filter((d) => key(d["location_id"]) === key(place!.id));
        expect(days).toHaveLength(16);
        // Each day names the holiday it came from; Christmas is the add-on's own row.
        expect(days.every((d) => d["kind"] === "holiday" && d["source"] === "holiday-calendars" && d["holiday_id"] !== null)).toBe(true);
        const holidays = ok(await staff.get<{ data: Row[] }>(`/api/v1/data/${stand.connectionId}/holiday_calendars_holidays?limit=200`)).data;
        const christmas = holidays.find((h) => h["country"] === "GB" && day(h["day"]) === "2026-12-25")!;
        expect(key(days.find((d) => day(d["day"]) === "2026-12-25")?.["holiday_id"])).toBe(key(christmas.id));
        // 2026 confirmed by Pia; 2027 waits for HR (D45).
        const years = (await stand.rows("calendar_years")).filter((y) => key(y["location_id"]) === key(place!.id));
        expect(years.map((y) => [Number(y["year"]), y["confirmed_by"]])).toEqual([[2026, piaUser]]);
        // A Monday-to-Friday week, full time.
        const [pattern] = await stand.rows("work_patterns");
        expect([pattern!["name"], Number(pattern!["share"]), Number(pattern!["weeks"])]).toEqual(["Monday to Friday", 1000, 1]);
        expect((await stand.rows("pattern_days")).filter((d) => key(d["pattern_id"]) === key(pattern!.id)).map((d) => d["weekday"]).sort()).toEqual(["fri", "mon", "thu", "tue", "wed"]);
        // One team, the company's, led by Pia, with one position.
        const [team] = await stand.rows("departments");
        expect([team!["name"], team!["lead"]]).toEqual(["Kiln & Co", piaUser]);
        const [position] = await stand.rows("positions");
        expect([position!["name"], key(position!["department_id"])]).toEqual(["Team member", key(team!.id)]);
        // Pia is one of the team: at the place, in the position, on the week, with nobody above her (Q15: hers are recorded).
        const piaNow = (await stand.rows("employees")).find((e) => key(e.id) === piaRow)!;
        expect([key(piaNow["location_id"]), key(piaNow["position_id"]), piaNow["manager_id"]]).toEqual([key(place!.id), key(position!.id), null]);
        const terms = (await stand.rows("employment_terms")).filter((t) => key(t["employee_id"]) === piaRow);
        expect(terms.map((t) => [day(t["valid_from"]), key(t["pattern_id"]), Number(t["share"])])).toEqual([["2024-03-01", key(pattern!.id), 1000]]);
        const ola = (await stand.rows("employees")).find((e) => key(e.id) === olaRow)!;
        expect([key(ola["manager_id"]), key(ola["location_id"]), ola["position_id"]]).toEqual([piaRow, key(place!.id), null]);
        // Ola works the week too, from her first day.
        expect((await stand.rows("employment_terms")).filter((t) => key(t["employee_id"]) === olaRow).map((t) => [day(t["valid_from"]), key(t["pattern_id"])])).toEqual([["2025-06-02", key(pattern!.id)]]);

        // Get started reads the five steps done, from the server.
        const r = await readStart(pia);
        if (!r.ok) throw new Error(JSON.stringify(r.refusal));
        const done = doneOf(r.value.facts);
        expect([done.you, done.places, done.hol, done.week, done.rules, done.bal]).toEqual([true, true, true, true, true, true]);
      });

      it("refuses a days-a-year figure below the law's least, in plain words (S44)", async () => {
        const [group] = await stand.rows("policy_groups");
        const low = await pia.hr.save("policy_groups", group!.id as string, { days_per_year: 25 });
        expect(low.ok).toBe(false);
        if (low.ok) return;
        expect([low.refusal.status, low.refusal.code]).toEqual([422, "VALIDATION_FAILED"]);
        expect(low.refusal.message).toMatch(/5\.6 weeks/);
        expect(Number((await stand.rows("policy_groups"))[0]!["days_per_year"])).toBe(33);
        // The law's least itself is taken, and the form's own figure put back.
        expect((await pia.hr.save("policy_groups", group!.id as string, { days_per_year: 28 })).ok).toBe(true);
        expect((await pia.hr.save("policy_groups", group!.id as string, { days_per_year: 33 })).ok).toBe(true);
      });

      it("writes nothing twice when tapped again", async () => {
        const before = await Promise.all(["policy_groups", "leave_policies", "locations", "days", "calendar_years", "work_patterns", "pattern_days", "departments", "positions", "employment_terms"].map(count));
        const out = await setUpTeam(pia, form, NAMES, TODAY, piaRow);
        if (!out.ok) throw new Error(JSON.stringify(out));
        expect(out.value.steps).toEqual(["days", "holidays", "managers"]);
        expect([out.value.holidays, out.value.reporting]).toEqual([0, 0]);
        expect(await Promise.all(["policy_groups", "leave_policies", "locations", "days", "calendar_years", "work_patterns", "pattern_days", "departments", "positions", "employment_terms"].map(count))).toEqual(before);
      });

      it("offers Pia as a new person's manager on Add a person, as the lead of the position's team", async () => {
        const read = await readPeople(pia);
        const [position] = await stand.rows("positions");
        expect(leadOf(key(position!.id), read.org, read.people)).toBe(piaRow);
      });

      it("asks the US its own figure, and makes its rules with it (S15g)", async () => {
        const us: TeamForm = { ...form, country: "US", place: "Austin", zone: "America/Chicago", days: "15" };
        const out = await setUpTeam(pia, us, { ...NAMES, group: "United States" }, TODAY, piaRow);
        if (!out.ok) throw new Error(JSON.stringify(out));
        expect(out.value.steps).toEqual(["rules", "days", "place", "holidays", "managers"]);
        const group = (await stand.rows("policy_groups")).find((g) => g["preset"] === "us")!;
        expect(Number(group["days_per_year"])).toBe(15);
        const austin = (await stand.rows("locations")).find((l) => l["name"] === "Austin")!;
        expect([austin["country"], austin["time_zone"], key(austin["policy_group_id"])]).toEqual(["US", "America/Chicago", key(group.id)]);
        const days = (await stand.rows("days")).filter((d) => key(d["location_id"]) === key(austin.id));
        expect(days.length).toBe(out.value.holidays);
        expect(days.some((d) => day(d["day"]) === "2026-11-26")).toBe(true);
      });

      it("sets up France, Denmark and Czechia with their own rules, figure, zone and public holidays (release 2)", async () => {
        for (const [country, preset, place, zone, holiday] of [
          ["FR", "france", "Lyon", "Europe/Paris", "2026-12-25"],
          ["DK", "denmark", "Aarhus", "Europe/Copenhagen", "2026-12-25"],
          ["CZ", "czechia", "Brno", "Europe/Prague", "2026-12-24"],
        ] as const) {
          // Below the law's least never reaches the engine; the country's default is taken.
          expect(teamProblems({ ...form, country, place, days: country === "CZ" ? "19" : "24" }, []), country).toEqual(["days"]);
          const out = await setUpTeam(pia, { ...form, country, place, days: "25" }, { ...NAMES, group: place }, TODAY, piaRow);
          if (!out.ok) throw new Error(`${country}: ${JSON.stringify(out)}`);
          expect(out.value.steps, country).toContain("rules");
          const group = (await stand.rows("policy_groups")).find((g) => g["preset"] === preset)!;
          expect(Number(group["days_per_year"]), country).toBe(25);
          const row = (await stand.rows("locations")).find((l) => l["name"] === place)!;
          expect([row["country"], row["region"] ?? null, row["time_zone"], key(row["policy_group_id"])], country).toEqual([country, null, zone, key(group.id)]);
          const days = (await stand.rows("days")).filter((d) => key(d["location_id"]) === key(row.id));
          expect(days.length, country).toBe(out.value.holidays);
          expect(days.some((d) => day(d["day"]) === holiday), country).toBe(true);
        }
      });

      it("lets a company that never took the sample ask for time off and report sick, and gives an older one the types it lacks", async () => {
        const standing = await pia.standing();
        if (standing.state !== "linked") throw new Error(standing.state);
        const codes = async () => (await stand.rows("leave_types")).map((t) => String(t["code"])).sort();
        const ask = async (code: string, first: string) => {
          const type = (await pia.rows("leave_types")).find((t) => t["code"] === code)!;
          return pia.leave.request({ employee_id: standing.me.employee.id, leave_type_id: type.id, first_day: first, last_day: first, first_part: "full", last_part: "full" }, mintKey());
        };
        expect(await codes()).toEqual(["annual", "parental", "sick", "toil", "unpaid"]);
        expect((await ask("annual", "2026-12-08")).ok).toBe(true);
        expect((await sendReport(pia, standing.me, TODAY, mintKey())).ok).toBe(true);

        // A company set up before the types came with the install has none of them.
        for (const t of await stand.rows("leave_types")) if (["parental", "toil", "unpaid"].includes(String(t["code"]))) expect((await staff.send("DELETE", `${stand.data("leave_types")}/${key(t.id)}`)).status).toBeLessThan(300);
        expect(await codes()).toEqual(["annual", "sick"]);
        expect(await addMissingTypes(pia)).toBeNull();
        expect(await codes()).toEqual(["annual", "parental", "sick", "toil", "unpaid"]);
        expect((await ask("unpaid", "2026-12-10")).ok).toBe(true);
        // Nothing twice.
        expect(await addMissingTypes(pia)).toBeNull();
        expect(await codes()).toHaveLength(5);
      });
    });
  });
});
