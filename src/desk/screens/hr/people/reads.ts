/**
 * People's reads and writes through the door, as HR makes them. The contract
 * runs these same functions over a real HR session.
 */
import type { DeskDoor } from "../../../door.ts";
import type { HrDoor, InviteResult, IssuedLink, HrResult, AccessState } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { peopleFrom, treeOf, type HrPerson, type NewPerson, type Org } from "./model.ts";

/** HR's door, or a plain error: a desk without one can't run an HR screen. */
export function hrOf(door: DeskDoor): HrDoor {
  if (door.hr === undefined) throw new Error("This desk has no HR door.");
  return door.hr;
}

export async function readOrg(door: DeskDoor): Promise<Org> {
  const [departments, positions, locations, patterns] = await Promise.all([door.rows("departments"), door.rows("positions"), door.rows("locations"), door.rows("work_patterns")]);
  return { departments, positions, locations, patterns };
}

export interface PeopleRead {
  people: HrPerson[];
  org: Org;
}

/** Everyone HR reads, with where each account stands. */
export async function readPeople(door: DeskDoor): Promise<PeopleRead> {
  const [employees, employment, org] = await Promise.all([door.rows("employees"), door.rows("employment"), readOrg(door)]);
  const access = employees.length === 0 ? [] : await hrOf(door).access(employees.map((e) => String(e.id)));
  return { people: peopleFrom(employees, employment, org, access), org };
}

/** People who have left, by name: the ones Bring back is for (P2a-F29). */
export function pastMatches(people: readonly HrPerson[], query: string): HrPerson[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return people.filter((p) => p.status === "left" && p.name.toLowerCase().includes(q));
}

export type AddOutcome = { ok: true; row: Row; invite: InviteResult } | { ok: false; stage: "create"; fields: string[]; code: string } | { ok: false; stage: "invite"; row: Row; invite: InviteResult };

/**
 * Add a person: one tree create, then one invitation line. A refused
 * invitation leaves the person added, and the screen says so: inviting them
 * again is one tap on People.
 */
export async function addPerson(door: DeskDoor, p: NewPerson, org: Org, today: string, rehireOf?: string): Promise<AddOutcome> {
  const hr = hrOf(door);
  const tree = treeOf(p, org, today);
  // A rehire's address moves with them from the row they left, inside the rehire itself (S27 b): the new row is made without it.
  const values = rehireOf === undefined ? tree.values : Object.fromEntries(Object.entries(tree.values).filter(([key]) => key !== "work_email"));
  const made = await hr.create("employees", values, tree.children);
  if (!made.ok) return { ok: false, stage: "create", code: made.refusal.code, fields: Object.keys((made.refusal.details["fields"] as Record<string, unknown> | undefined) ?? {}) };
  const row = made.value;
  const [invite] = await hr.invite([{ row: String(row.id), ...(p.noMailbox ? { signInName: p.signInName.trim(), deliver: "slip" as const } : { deliver: "mail" as const }), ...(rehireOf === undefined ? {} : { rehireOf }) }]);
  const line: InviteResult = invite ?? { row: String(row.id), outcome: "refused", reason: "OTHER" };
  return line.outcome === "refused" ? { ok: false, stage: "invite", row, invite: line } : { ok: true, row, invite: line };
}

/** Invite someone already on People who has no account. */
export async function invitePerson(door: DeskDoor, person: HrPerson, signInName: string | null): Promise<InviteResult> {
  const [result] = await hrOf(door).invite([{ row: person.id, ...(signInName === null ? { deliver: "mail" as const } : { signInName, deliver: "slip" as const }) }]);
  return result ?? { row: person.id, outcome: "refused", reason: "OTHER" };
}

export const newLink = (door: DeskDoor, person: HrPerson, deliver: "mail" | "slip"): Promise<HrResult<IssuedLink>> => hrOf(door).signInLink(person.id, deliver);

export const suspend = (door: DeskDoor, person: HrPerson): Promise<HrResult<{ state: AccessState }>> => hrOf(door).suspend(person.id);
