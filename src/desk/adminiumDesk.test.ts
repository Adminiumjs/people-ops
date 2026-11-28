/** Who the signed-in person is, over the session transport: linked, not linked, and a read that failed. */
import { describe, expect, it } from "vitest";

import { AdminiumDesk } from "./adminiumDesk.ts";
import { createSessionTransport } from "./transport/sessionSource.ts";
import type { StaffConfig } from "./transport/staffConnection.ts";
import { ApiError } from "./wire.ts";

const config = (over: Partial<StaffConfig> = {}): StaffConfig => ({
  connectionId: "c1",
  installId: "i1",
  appName: "People Ops",
  tables: { employees: "hr_employees", employment: "hr_employment", locations: "hr_locations", positions: "hr_positions", settings: "hr_settings" },
  settings: {},
  timezone: "Europe/London",
  timezoneSource: "operator",
  serverTimezone: "UTC",
  currency: null,
  now: null,
  user: { id: "u-maya", name: "Maya Torres", email: "maya@foundry.example" },
  csrfToken: "tok",
  publicKeys: {},
  access: { tables: { employees: ["read"], employment: ["read"], locations: ["read"], positions: ["read"], settings: ["read"] }, roles: [{ slug: "hr-employee", name: "Employee" }, { slug: "crm-rep", name: "Rep" }] },
  addOns: {},
  sharedTables: {},
  modules: null,
  locale: null,
  dir: null,
  ...over,
});

type Answer = { status: number; body: unknown };
const json = ({ status, body }: Answer) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function door(answer: (path: string) => Answer, cfg = config()) {
  const seen: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const path = String(input);
    seen.push(path);
    return json(answer(path));
  }) as typeof fetch;
  const transport = createSessionTransport({ tableOfRef: cfg.tables, connectionId: "c1", installId: "i1", staff: { csrfToken: "tok", timezone: "Europe/London", serverTimezone: "UTC" }, fetchImpl, sleep: () => Promise.resolve() });
  return { desk: new AdminiumDesk(transport, cfg), seen };
}

const maya = { id: 7, name: "Maya Torres", location_id: 2, position_id: 3 };
const ok = (data: unknown): Answer => ({ status: 200, body: { data } });

describe("the door's standing", () => {
  it("finds the person's row through their own employment row, and reads their zone from their location", async () => {
    const { desk, seen } = door((path) => {
      if (path.endsWith("/hr_employees/7")) return ok(maya);
      if (path.includes("/hr_employment?")) return ok([{ id: 1, employee_id: 7, person_user_id: "u-maya", start_date: "2022-04-19T00:00:00.000Z", welcomed: 1 }]);
      if (path.endsWith("/hr_locations/2")) return ok({ id: 2, name: "Hamburg", time_zone: "Europe/Berlin" });
      if (path.endsWith("/hr_positions/3")) return ok({ id: 3, name: "Industrial Designer" });
      if (path.includes("/hr_settings?")) return ok([{ id: 1, company_name: "Foundry" }]);
      return { status: 500, body: {} };
    });
    const got = await desk.standing();
    expect(got.state).toBe("linked");
    if (got.state !== "linked") return;
    expect(got.me.zone).toBe("Europe/Berlin");
    expect(got.me.company).toBe("Foundry");
    expect(got.me.position?.["name"]).toBe("Industrial Designer");
    expect(got.me.employment?.["start_date"]).toBe("2022-04-19");
    expect(got.me.employment?.["welcomed"]).toBe(true);
    const asked = decodeURIComponent(seen.find((p) => p.includes("/hr_employment?"))!);
    expect(asked).toContain('"column":"person_user_id"');
    expect(asked).toContain('"value":"u-maya"');
    // S18: never a filter on `employees.user_id`, which a person's grants don't read.
    expect(seen.some((p) => decodeURIComponent(p).includes('"column":"user_id"'))).toBe(false);
  });

  it("keeps only this app's roles", () => {
    const { desk } = door(() => ok([]));
    expect(desk.who().roles).toEqual(["employee"]);
  });

  it("is not linked when no row names the account", async () => {
    const { desk } = door(() => ok([]));
    await expect(desk.standing()).resolves.toEqual({ state: "unlinked" });
  });

  it("is not linked when the person's grants don't reach the table, and asks for nothing", async () => {
    const { desk, seen } = door(() => ok([]), config({ access: { tables: {}, roles: [] } }));
    await expect(desk.standing()).resolves.toEqual({ state: "unlinked" });
    expect(seen).toEqual([]);
  });

  it("throws on a failed read, so the desk says it can't reach People Ops", async () => {
    const { desk } = door(() => ({ status: 503, body: { error: { code: "UNAVAILABLE", message: "down" } } }));
    await expect(desk.standing()).rejects.toBeInstanceOf(ApiError);
  });

  it("does not call a masked identity column 'not linked'", async () => {
    const { desk } = door(() => ({ status: 403, body: { error: { code: "COLUMN_FORBIDDEN", message: "masked" } } }));
    await expect(desk.standing()).rejects.toMatchObject({ code: "COLUMN_FORBIDDEN" });
  });

  it("does not call an own employment row whose person can't be read 'not linked'", async () => {
    const { desk } = door((path) => (path.includes("/hr_employment?") ? ok([{ id: 1, employee_id: 7 }]) : { status: 403, body: { error: { code: "FORBIDDEN", message: "no" } } }));
    await expect(desk.standing()).rejects.toMatchObject({ status: 403 });
  });

  it("does not call a missing table 'not linked'", async () => {
    const { desk } = door(() => ({ status: 404, body: { error: { code: "NOT_FOUND", message: "no table" } } }));
    await expect(desk.standing()).rejects.toMatchObject({ status: 404 });
  });

  it("falls back to the connection's zone for a person with no location", async () => {
    const { desk } = door((path) => (path.endsWith("/hr_employees/7") ? ok({ id: 7, name: "Sam", location_id: null, position_id: null }) : path.includes("/hr_employment?") ? ok([{ id: 1, employee_id: 7 }]) : ok([])));
    const got = await desk.standing();
    expect(got.state === "linked" && got.me.zone).toBe("Europe/London");
  });
});

describe("the door's rows", () => {
  it("reads a table this person holds no grant on as empty, without asking", async () => {
    const { desk, seen } = door(() => ok([]));
    await expect(desk.rows("leave_requests")).resolves.toEqual([]);
    expect(seen).toEqual([]);
  });

  it("answers null for a row that isn't there for this person", async () => {
    const { desk } = door(() => ({ status: 404, body: { error: { code: "NOT_FOUND", message: "no" } } }));
    await expect(desk.row("employees", 9)).resolves.toBeNull();
  });
});

describe("what this app records (E39, S24 e)", () => {
  const statement = { app: "hr", name: "People Ops", locale: "de-DE", at: "2026-11-28T09:00:00.000Z", classes: [], tables: [{ ref: "leave_requests", label: "Anträge", words: { readers: "Du, deine Führungskraft und HR.", keep: "Sechs Jahre.", notes: [] } }], server: [], always: [{ key: "operator", text: "Die Person, die diesen Server betreibt …" }] };

  it("asks for the statement in the reader's language, and answers it as it came", async () => {
    const { desk, seen } = door((path) => (path.includes("records-statement") ? ok(statement) : { status: 404, body: {} }));
    await expect(desk.recordsStatement("de-DE")).resolves.toEqual(statement);
    expect(seen.some((path) => path.endsWith("/api/v1/apps/hr/records-statement?locale=de-DE"))).toBe(true);
  });

  it("answers null on an Adminium without the statement, so Records says the list is to come", async () => {
    const { desk } = door(() => ({ status: 404, body: { error: { code: "NOT_FOUND", message: "Not found." } } }));
    await expect(desk.recordsStatement("en-US")).resolves.toBeNull();
  });

  it("throws when the server fails, so Records says it can't reach Adminium", async () => {
    const { desk } = door(() => ({ status: 500, body: { error: { code: "INTERNAL", message: "No." } } }));
    await expect(desk.recordsStatement("en-US")).rejects.toBeDefined();
  });
});
