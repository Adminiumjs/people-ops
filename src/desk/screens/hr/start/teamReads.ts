/** D38's one tap, through the door, as HR makes it. The contract runs this same function. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import { dayOf, num, same, text } from "../../../wire.ts";
import { savePattern } from "../patterns/reads.ts";
import { newForm } from "../patterns/model.ts";
import { hrOf, readPeople } from "../people/reads.ts";
import { fillYear, readHolidays } from "../places/reads.ts";
import { addGroup } from "../rules/reads.ts";
import { addMissingTypes } from "../rules/types.ts";
import { addPlace, confirmYear, saveCompany, saveGoLive } from "./reads.ts";
import { PRESET_OF, placeFormOf, teamDays, teamPlan, type TeamForm, type TeamStep } from "./team.ts";

/** The names the tap gives what it makes, in the language HR set up in. */
export interface TeamNames {
  group: string;
  pattern: string;
  position: string;
}

export interface TeamDone {
  steps: TeamStep[];
  /** Public holidays filled on the new place, this year and next. Null when Holiday Calendars is not attached: HR types them. */
  holidays: number | null;
  /** People who now report to the person who set up. */
  reporting: number;
}

export type TeamResult = { ok: true; value: TeamDone } | { ok: false; step: TeamStep; message: string };

const failed = (step: TeamStep, out: HrResult<unknown>): TeamResult | null => (out.ok ? null : { ok: false, step, message: out.refusal.message });

/**
 * The tap. Reads what is there, then writes only what is missing, in Get
 * started's order, stopping at the first refusal (the next tap goes on from
 * there). The person setting up must have their own row: they are who
 * everyone reports to.
 */
export async function setUpTeam(door: DeskDoor, form: TeamForm, names: TeamNames, today: string, meId: string): Promise<TeamResult> {
  const hr = hrOf(door);
  const country = form.country === "" ? "GB" : form.country;
  const preset = PRESET_OF[country];
  const [settings, groups, places, patterns, positions, departments] = await Promise.all([
    door.rows("settings", { limit: 1 }),
    door.rows("policy_groups"),
    door.rows("locations"),
    door.rows("work_patterns"),
    door.rows("positions"),
    door.rows("departments"),
  ]);
  const row = settings[0] ?? null;
  let group = groups.find((g) => g["preset"] === preset) ?? null;
  let place = places.find((p) => (text(p["name"]) ?? "").trim().toLowerCase() === form.place.trim().toLowerCase()) ?? null;
  const steps = teamPlan(form, { company: text(row?.["company_name"]), goLive: dayOf(row?.["go_live"]), groupId: group === null ? null : String(group.id), placeId: place === null ? null : String(place.id), patterns: patterns.length, positions: positions.length });
  let pattern = patterns.find((p) => num(p["share"]) === 1000) ?? patterns[0] ?? null;
  let position = positions[0] ?? null;
  let holidays: number | null = null;
  let reporting = 0;
  const year = Number(today.slice(0, 4));

  // Nothing can be asked for without the types of leave. A new install brings them; an older one may have none.
  const types = await addMissingTypes(door);
  const noTypes = types === null ? null : failed("rules", types);
  if (noTypes !== null) return noTypes;

  for (const step of steps) {
    if (step === "company") {
      if (row === null) return { ok: false, step, message: "" };
      const out = await saveCompany(door, row, form.company);
      const bad = out === null ? null : failed(step, out);
      if (bad !== null) return bad;
    } else if (step === "goLive") {
      // Balances is left out (comp 1465): everyone starts from their allowance, from today.
      if (row === null) return { ok: false, step, message: "" };
      const fresh = (await door.rows("settings", { limit: 1 }))[0] ?? row;
      const out = await saveGoLive(door, fresh, today);
      const bad = out === null ? null : failed(step, out);
      if (bad !== null) return bad;
    } else if (step === "rules") {
      const out = await addGroup(door, names.group, preset, today);
      if (!out.ok) return { ok: false, step, message: out.refusal.message };
      group = out.value;
    } else if (step === "days") {
      const days = teamDays(form);
      if (group === null || days === null) return { ok: false, step, message: "" };
      if (num(group["days_per_year"]) !== days) {
        const out = await hr.save("policy_groups", group.id, { days_per_year: days });
        if (!out.ok) return { ok: false, step, message: out.refusal.message };
      }
    } else if (step === "place") {
      const out = await addPlace(door, placeFormOf(form, group === null ? "" : String(group.id)));
      if (!out.ok) return { ok: false, step, message: out.refusal.message };
      place = out.value;
    } else if (step === "holidays") {
      if (place === null) return { ok: false, step, message: "" };
      // A place of the same name that has no rules yet gets this country's.
      if (group !== null && (place["policy_group_id"] === null || place["policy_group_id"] === undefined)) {
        const out = await hr.save("locations", place.id, { policy_group_id: group.id });
        if (!out.ok) return { ok: false, step, message: out.refusal.message };
      }
      const list = await readHolidays(door);
      if (list !== null) {
        const days = await door.rows("days", { where: { column: "location_id", op: "eq", value: place.id } });
        holidays = 0;
        for (const y of [year, year + 1]) {
          const out = await fillYear(door, place, list, days, y);
          if (!out.ok) return { ok: false, step, message: out.refusal.message };
          holidays += out.value.filter((m) => m.ok).length;
        }
        // This year's calendar is the add-on's: confirmed by whoever tapped. Next year waits for HR (D45).
        const confirmed = await confirmYear(door, String(place.id), year);
        if (!confirmed.ok) return { ok: false, step, message: confirmed.refusal.message };
      }
    } else if (step === "week") {
      const out = await savePattern(door, null, { ...newForm(), name: names.pattern });
      if (out === null || !out.out.ok) return { ok: false, step, message: out?.out.ok === false ? out.out.refusal.message : "" };
      pattern = out.out.value ?? pattern;
    } else if (step === "team") {
      // One team, the company's, led by whoever sets up, with one position everyone can hold.
      const team = departments[0] ?? null;
      const made = team ?? (await (async () => {
        const out = await hr.create("departments", { name: form.company.trim(), lead: form.reportsToMe ? door.who().id : null });
        return out.ok ? out.value : null;
      })());
      if (made === null) return { ok: false, step, message: "" };
      const out = await hr.create("positions", { name: names.position, department_id: made.id });
      if (!out.ok) return { ok: false, step, message: out.refusal.message };
      position = out.value;
    } else {
      // Whoever sets up leads every team nobody leads yet: Add a person then offers them as everyone's manager.
      for (const d of await door.rows("departments")) {
        if (text(d["lead"]) !== null) continue;
        const out = await hr.save("departments", d.id, { lead: door.who().id });
        if (!out.ok) return { ok: false, step, message: out.refusal.message };
      }
      const { people } = await readPeople(door);
      for (const p of people) {
        if (p.access?.state === "sample" || same(p.id, meId) || p.managerId !== null || p.status === "left") continue;
        const out = await hr.save("employees", p.id, { manager_id: meId });
        if (!out.ok) return { ok: false, step, message: out.refusal.message };
        reporting += 1;
      }
    }
  }

  // Everyone already on the books works the week and is at the place unless they have their own (a small team has one of each);
  // the person setting up also takes the position.
  if (place !== null || pattern !== null) {
    const [{ people }, allTerms, employment] = await Promise.all([readPeople(door), door.rows("employment_terms"), door.rows("employment")]);
    for (const p of people) {
      if (p.access?.state === "sample" || p.status === "left") continue;
      const values: Record<string, unknown> = {};
      if (p.locationId === null && place !== null) values["location_id"] = place.id;
      if (same(p.id, meId) && p.positionId === null && position !== null) values["position_id"] = position.id;
      if (Object.keys(values).length > 0) {
        const out = await hr.save("employees", p.id, values);
        if (!out.ok) return { ok: false, step: "managers", message: out.refusal.message };
      }
      if (pattern !== null && !allTerms.some((t) => same(t["employee_id"], p.id))) {
        const job = employment.find((e) => same(e["employee_id"], p.id));
        const from = dayOf(job?.["start_date"]) ?? today;
        const out = await hr.create("employment_terms", { employee_id: p.id, valid_from: from, pattern_id: pattern.id, share: num(pattern["share"]) ?? 1000 });
        if (!out.ok) return { ok: false, step: "week", message: out.refusal.message };
      }
    }
  }
  return { ok: true, value: { steps, holidays, reporting } };
}
