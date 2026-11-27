/**
 * Real people beside the sample, each signed in as themselves: the identities
 * the read and write matrices ask about. A person gets their account through
 * the app's own door, so their role is the one the door gives.
 *
 * Tests only; nothing that ships imports it.
 */
import { randomBytes } from "node:crypto";

import { Caller, ok } from "./harness.ts";
import { CLOCK, type Row, type Stand } from "./stand.ts";

export interface Person {
  caller: Caller;
  userId: string;
  employeeId: string;
  privateId: string;
}

export interface Company {
  alice: Person;
  bob: Person;
  mia: Person;
  carl: Person;
  sue: Person;
  hana: Person;
  cora: Person;
  hazel: Person;
  rex: Person;
  viewer: Caller;
  editor: Caller;
  admin: Caller;
  wildcard: Caller;
  tableIds: Record<string, string>;
  /** Everyone who is a person of the company, by name. */
  people: Record<string, Person>;
  /** The accounts that are not people of the company, by name. */
  outsiders: Record<string, Caller>;
}

const password = () => `${randomBytes(18).toString("base64url")}Aa1!`;

export async function makeCompany(stand: Stand, engine: string): Promise<Company> {
  const { staff, server } = stand;
  // Sign-ins and resets share five a minute: each person moves the clock on past it.
  let clock = CLOCK;
  const nextMinute = async () => {
    clock += 61_000;
    await server.setClock(clock);
  };
  const first = async (ref: string, match: (row: Row) => boolean) => (await stand.rows(ref)).find(match)!;
  const position = await first("positions", () => true);
  const location = await first("locations", (l) => l["name"] === "Sheffield");
  const pattern = await first("work_patterns", (p) => p["share"] === 1000);
  const roleList = ok(await staff.get<{ roles: { id: string; name: string; key?: string }[] }>("/api/v1/roles")).roles;
  const roleId = (name: RegExp) => {
    const found = roleList.find((r) => name.test(r.name) || name.test(r.key ?? ""));
    if (found === undefined) throw new Error(`no role ${String(name)} in ${JSON.stringify(roleList.map((r) => r.name))}`);
    return found.id;
  };

  const person = async (key: string, options: { manager?: Person; start?: string; extra?: RegExp[] } = {}): Promise<Person> => {
    await nextMinute();
    const start = options.start ?? "2024-01-08";
    const name = key.replace(/^./, (c) => c.toUpperCase());
    const row = await stand.create("employees", { name: `${name} Real`, position_id: position["id"], location_id: location["id"], manager_id: options.manager?.employeeId ?? null, listed: true });
    await stand.create("employment", { employee_id: row["id"], start_date: start, status: start > "2026-11-17" ? "joining" : "active" });
    await stand.create("employment_terms", { employee_id: row["id"], valid_from: start, pattern_id: pattern["id"], share: 1000, location_id: location["id"] });
    const own = await stand.create("employee_private", { employee_id: row["id"], phone: "+44 7700 900999", home_address: `Private of ${key}` });
    const signInName = `${key}-${engine}`;
    const invited = ok(await staff.post<{ results: { outcome: string; reason?: string; userId?: string; slip?: { token: string } }[] }>("/api/v1/apps/hr/people/invite", { rows: [{ row: String(row["id"]), signInName, deliver: "slip" }] })).results[0]!;
    if (invited.outcome !== "invited" || invited.slip === undefined || invited.userId === undefined) throw new Error(`invite ${key}: ${JSON.stringify(invited)}`);
    const secret = password();
    ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.slip.token, newPassword: secret }));
    if (options.extra !== undefined) {
      const held = ok(await staff.get<{ roles?: { id: string }[]; user?: { roles?: { id: string }[] } }>(`/api/v1/users/${invited.userId}`));
      const current = (held.user?.roles ?? held.roles ?? []).map((r) => r.id);
      ok(await staff.put(`/api/v1/users/${invited.userId}/roles`, { roleIds: [...current, ...options.extra.map(roleId)] }));
    }
    await nextMinute();
    const caller = new Caller(server.base, { origin: server.base });
    await caller.signInToScreens(signInName, secret, "hr");
    return { caller, userId: invited.userId, employeeId: String(row["id"]), privateId: String(own["id"]) };
  };

  const outsider = async (key: string, id: string): Promise<Caller> => {
    await nextMinute();
    const email = `${key}.${engine}@foundry-staff.dev`;
    const invited = ok(await staff.post<{ invite: { token: string } }>("/api/v1/users", { email, name: key, roleIds: [id] }), 201);
    const secret = password();
    ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: secret }));
    await nextMinute();
    const caller = new Caller(server.base, { origin: server.base });
    await caller.signIn(email, secret);
    return caller;
  };

  // Carl leads Mia: he is the one who may cover for her, and the next person up from her reports.
  const carl = await person("carl");
  const mia = await person("mia", { manager: carl });
  const alice = await person("alice", { manager: mia });
  const bob = await person("bob", { manager: mia });
  const sue = await person("sue", { start: "2026-12-07" });
  const hana = await person("hana", { extra: [/^hr$/i] });
  const cora = await person("cora", { extra: [/^confidential/i] });
  const hazel = await person("hazel", { extra: [/^hr$/i, /^confidential/i] });
  const rex = await person("rex", { extra: [/^hr$/i, /^record keeper$/i] });
  const viewer = await outsider("viewer", roleId(/^viewer$/i));
  const editor = await outsider("editor", roleId(/^editor$/i));
  const admin = await outsider("admin", roleId(/^admin$/i));
  const everything = ok(await staff.post<{ id?: string; role?: { id: string } }>("/api/v1/roles", { name: "Everything", cloneFromRoleId: roleId(/^admin$/i) }), 201);
  const wildcard = await outsider("wildcard", everything.role?.id ?? everything.id!);

  const schema = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${stand.connectionId}/schema`));
  const tableIds = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith("hr_")).map((t) => [t.name.slice(3), t.id]));
  return {
    alice, bob, mia, carl, sue, hana, cora, hazel, rex, viewer, editor, admin, wildcard, tableIds,
    people: { alice, bob, mia, carl, sue, hana, cora, hazel, rex },
    outsiders: { viewer, editor, admin, wildcard },
  };
}
