/**
 * HR's door over Foundry's sample, for the website's demo (T08): HR's screens
 * show the sample and save nothing. It answers HR's reads as the real door
 * does for an install holding only the sample, worked out from the same rows
 * the demo's door reads, and refuses every write with `DEMO_READ_ONLY`, so a
 * screen's save says this is a demo and nothing changes. No request leaves
 * the page.
 *
 * Reads, as the engine answers them:
 *  - `access`: every sample person reads as `sample`, never "no account", and
 *    may not be sent a link (S27 a).
 *  - `setup`: Get started's checks, by the engine's own rules (`figures.ts`
 *    `setup`): who is on the books today, the four gaps, each place's
 *    confirmed years, each group of rules, how many patterns and types.
 *  - `addOnRows`: no add-on is attached to the demo, as `facts().addOns` says.
 *  - `recordsStatement`: the engine works it out from live grants, which a page
 *    holds none of: refused, so Settings says it can't be read here.
 *  - `runs.read`: the sample holds no run, so nothing asks for one.
 */
import { statutoryFloorOf } from "../leave-core/floors.ts";
import type { Table } from "../desk/door.ts";
import type { HrDoor, PersonAccess, SetupFacts, SetupGap } from "../desk/hr/door.ts";
import { ApiError, type Row } from "../desk/wire.ts";

/** The demo's one answer to a write: nothing is saved. */
export const DEMO_READ_ONLY = "DEMO_READ_ONLY";
export const demoRefusal = (): ApiError => new ApiError(403, DEMO_READ_ONLY, "This demo shows the sample and saves nothing.");
const refuse = (): Promise<never> => Promise.reject(demoRefusal());

/** As the engine names a gap: how many, and the first 50 by name. */
const NAMED = 50;
const gap = (people: readonly Row[]): SetupGap => ({ count: people.length, people: people.slice(0, NAMED).map((p) => ({ id: String(p.id), name: String(p["name"] ?? "") })) });
const text = (value: unknown): string | null => (value === null || value === undefined || value === "" ? null : String(value));
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function sampleHr(rows: (table: Table) => Promise<Row[]>, today: () => string): HrDoor {
  async function setup(): Promise<SetupFacts> {
    const day = today();
    const [employees, terms, locations, years, groups, policies, patternDays, types] = await Promise.all(
      (["employees", "employment_terms", "locations", "calendar_years", "policy_groups", "leave_policies", "pattern_days", "leave_types"] as const).map((t) => rows(t)),
    );
    const people = employees!.filter((p) => text(p["left_on"]) === null || String(p["left_on"]) >= day).sort((a, b) => byId({ id: String(a.id) }, { id: String(b.id) }));
    const working = (p: Row) => terms!.some((t) => String(t["employee_id"]) === String(p.id) && (text(t["valid_to"]) === null || String(t["valid_to"]) >= day));
    const year = Number(day.slice(0, 4));
    const confirmed = (place: Row, y: number) => years!.some((c) => String(c["location_id"]) === String(place.id) && Number(c["year"]) === y && text(c["confirmed_at"]) !== null);
    return {
      asOf: day,
      people: people.length,
      // Every person of this install is the sample's.
      sample: people.length,
      gaps: {
        noManager: gap(people.filter((p) => text(p["manager_id"]) === null)),
        noPattern: gap(people.filter((p) => !working(p))),
        noLocation: gap(people.filter((p) => text(p["location_id"]) === null)),
        noSignIn: gap(people.filter((p) => text(p["user_id"]) === null && text(p["work_email"]) === null)),
      },
      places: locations!
        .map((place) => ({ id: String(place.id), name: String(place["name"] ?? place.id), zone: String(place["time_zone"] ?? ""), policyGroup: text(place["policy_group_id"]), years: [year, year + 1].map((y) => ({ year: y, confirmed: confirmed(place, y) })) }))
        .sort(byId),
      policyGroups: groups!
        .map((g) => {
          const preset = text(g["preset"]);
          return { id: String(g.id), preset, policies: policies!.filter((p) => String(p["policy_group_id"]) === String(g.id)).length, defaultUnconfirmed: (preset === "us" || statutoryFloorOf(preset) !== null) && text(g["days_per_year"]) === null };
        })
        .sort(byId),
      patterns: new Set(patternDays!.map((d) => String(d["pattern_id"]))).size,
      types: types!.length,
      linked: people.filter((p) => text(p["user_id"]) !== null).length,
    };
  }

  return {
    create: refuse,
    save: refuse,
    remove: refuse,
    createMany: refuse,
    uploadFile: refuse,
    access: (keys) =>
      rows("employees").then((employees) =>
        keys.filter((key) => employees.some((e) => String(e.id) === key)).map((row): PersonAccess => ({ row, state: "sample", signInName: null, linkLive: false, linkExpiresAt: null, mayIssue: false, why: "SAMPLE_PERSON" })),
      ),
    invite: refuse,
    suspend: refuse,
    signInLink: refuse,
    claimMe: refuse,
    sendNotice: refuse,
    freshNotice: refuse,
    report: { ask: refuse, state: refuse, downloadUrl: refuse },
    importing: { upload: refuse, open: refuse, preview: refuse, run: refuse, job: refuse },
    setup: async () => ({ ok: true, value: await setup() }),
    addOnRows: () => Promise.resolve(null),
    // The demo's settings keep every switch at its default, and Absence by team starts off (D35): the engine's refusal.
    absenceByTeam: () => Promise.resolve({ ok: false, refusal: { code: "LEAVE_TEAM_REPORT_OFF", reason: null, status: 403, message: "Absence by team is switched off.", details: {} } }),
    recordsStatement: () => Promise.resolve({ ok: false, refusal: { code: DEMO_READ_ONLY, reason: null, status: 403, message: "This demo has no records statement: Adminium works it out from an install's grants.", details: {} } }),
    runs: { preview: refuse, read: refuse, apply: refuse, undo: refuse },
  };
}

