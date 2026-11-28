/**
 * People, as HR reads them (D18), and what Add a person sends (D22). Pure:
 * every figure and state here is a row or an answer the door was handed.
 */
import type { AccessState, InviteResult, PersonAccess, Slip } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { same, text, type Id, type Row } from "../../../wire.ts";

export type Status = "joining" | "active" | "leaving" | "left";

export interface HrPerson {
  id: string;
  name: string;
  first: string;
  email: string | null;
  tint: string | null;
  positionId: string | null;
  position: string | null;
  departmentId: string | null;
  department: string | null;
  locationId: string | null;
  location: string | null;
  managerId: string | null;
  manager: string | null;
  status: Status | null;
  started: string | null;
  leftOn: string | null;
  /** Null until the people door has answered for this row. */
  access: PersonAccess | null;
  /** Their Adminium account, when the row names one (a team's `lead` names an account). */
  userId?: string | null;
}

export interface Org {
  departments: Row[];
  positions: Row[];
  locations: Row[];
  patterns: Row[];
}

const nameOf = (rows: readonly Row[], id: unknown): string | null => text(rows.find((r) => same(r.id, id))?.["name"]);

/** Each `employees` row with its employment, position, team, place and manager. */
export function peopleFrom(employees: readonly Row[], employment: readonly Row[], org: Org, access: readonly PersonAccess[]): HrPerson[] {
  return employees
    .map((e) => {
      const job = employment.find((r) => same(r["employee_id"], e.id));
      const position = org.positions.find((p) => same(p.id, e["position_id"]));
      const name = text(e["name"]) ?? "";
      const status = text(job?.["status"]);
      return {
        id: String(e.id),
        name,
        first: text(e["preferred_name"]) ?? name.split(/\s+/)[0] ?? name,
        email: text(e["work_email"]),
        tint: text(e["tint"]),
        positionId: e["position_id"] === null || e["position_id"] === undefined ? null : String(e["position_id"]),
        position: text(position?.["name"]),
        departmentId: position?.["department_id"] === null || position?.["department_id"] === undefined ? null : String(position["department_id"]),
        department: nameOf(org.departments, position?.["department_id"]),
        locationId: e["location_id"] === null || e["location_id"] === undefined ? null : String(e["location_id"]),
        location: nameOf(org.locations, e["location_id"]),
        managerId: e["manager_id"] === null || e["manager_id"] === undefined ? null : String(e["manager_id"]),
        manager: nameOf(employees, e["manager_id"]),
        status: status === "joining" || status === "active" || status === "leaving" || status === "left" ? status : null,
        started: text(job?.["start_date"]),
        leftOn: text(e["left_on"]),
        access: access.find((a) => a.row === String(e.id)) ?? null,
        userId: text(e["user_id"]),
      } satisfies HrPerson;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface Filter {
  team: string;
  place: string;
  status: string;
}

export const ALL = "all";
export const NO_FILTER: Filter = { team: ALL, place: ALL, status: ALL };

export const filtered = (people: readonly HrPerson[], f: Filter): HrPerson[] =>
  people.filter((p) => (f.team === ALL || p.departmentId === f.team) && (f.place === ALL || p.locationId === f.place) && (f.status === ALL || p.status === f.status));

/** The org view: the people at the top of the tree first, each followed by their reports. */
export function orgTree(people: readonly HrPerson[]): { person: HrPerson; depth: number; reports: number }[] {
  const byManager = new Map<string | null, HrPerson[]>();
  const ids = new Set(people.map((p) => p.id));
  for (const p of people) {
    const top = p.managerId === null || !ids.has(p.managerId) ? null : p.managerId;
    byManager.set(top, [...(byManager.get(top) ?? []), p]);
  }
  const out: { person: HrPerson; depth: number; reports: number }[] = [];
  const seen = new Set<string>();
  const walk = (id: string | null, depth: number) => {
    for (const p of byManager.get(id) ?? []) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push({ person: p, depth, reports: (byManager.get(p.id) ?? []).length });
      walk(p.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export const STATUS_KEY: Record<Status, DeskKey> = { joining: "people.status.joining", active: "people.status.active", leaving: "people.status.leaving", left: "people.status.left" };
export const STATUS_TONE: Record<Status, "info" | "warn" | "neutral"> = { joining: "info", active: "neutral", leaving: "warn", left: "neutral" };

export const ACCESS_KEY: Record<AccessState, DeskKey> = { none: "people.access.none", invited: "people.access.invited", active: "people.access.active", suspended: "people.access.suspended", sample: "people.access.sample", ended: "people.access.ended" };

/** The server's reason a sign-in link can't be issued, in words. An unknown one is shown as the general sentence. */
export function whyKey(why: string | undefined): DeskKey | null {
  switch (why) {
    case undefined:
      return null;
    case "NO_ACCOUNT":
      return "people.why.noAccount";
    case "CONFIRM_PENDING":
      return "people.why.confirmPending";
    case "SUSPENDED":
      return "people.why.suspended";
    case "ACCESS_ENDED":
      return "people.why.ended";
    default:
      return "people.why.askRoles";
  }
}

/** Why an invitation line was refused, in words. */
export function inviteReasonKey(reason: string | undefined): DeskKey {
  switch (reason) {
    case "HAS_ACCOUNT":
      return "people.refused.hasAccount";
    case "NO_ADDRESS":
      return "people.refused.noAddress";
    case "ADDRESS_NOT_USABLE":
      return "people.refused.addressNotUsable";
    case "ADDRESS_ON_ANOTHER_ACCOUNT":
      return "people.refused.addressTaken";
    case "HAS_MAILBOX":
      return "people.refused.hasMailbox";
    case "MAIL_OFF":
      return "people.refused.mailOff";
    case "SIGN_IN_NAME_TAKEN":
      return "people.refused.nameTaken";
    case "SIGN_IN_NAME_INVALID":
      return "people.refused.nameInvalid";
    case "ROW_NOT_FOUND":
      return "people.refused.notFound";
    case "SAMPLE_PERSON":
      return "people.why.sample";
    default:
      return "people.refused.other";
  }
}

/** A door act's refusal (suspend, a new link), in words. */
export function actReasonKey(reason: string | null): DeskKey {
  switch (reason) {
    case "NO_ACCOUNT":
      return "people.why.noAccount";
    case "SAMPLE_PERSON":
      return "people.why.sample";
    case "ACCOUNT_STOPPED":
      return "people.why.suspended";
    // S52: a link to somebody with a mailbox goes by mail, never on a slip; and not at all while mail is off.
    case "HAS_MAILBOX":
      return "people.refused.hasMailbox";
    case "MAIL_OFF":
      return "people.refused.mailOff";
    case "ADDRESS_ON_ANOTHER_ACCOUNT":
      return "people.refused.addressTaken";
    default:
      return "people.why.askRoles";
  }
}

/** "Ana Lopez" → "ana.lopez": a start for the sign-in name, which HR may change (comp 1235). The server judges it. */
export function suggestSignInName(first: string, last: string): string {
  return `${first.trim()}.${last.trim()}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9.]/g, "")
    .replace(/^\.+|\.+$/g, "");
}

export interface NewPerson {
  first: string;
  last: string;
  noMailbox: boolean;
  email: string;
  signInName: string;
  start: string;
  positionId: string;
  locationId: string;
  managerId: string;
  patternId: string;
}

export const EMPTY_PERSON: NewPerson = { first: "", last: "", noMailbox: false, email: "", signInName: "", start: "", positionId: "", locationId: "", managerId: "", patternId: "" };

export type NewPersonField = "first" | "last" | "email" | "signInName" | "start" | "positionId" | "locationId" | "patternId";

/** What the form still needs before it can be sent. Whether a value is acceptable is the server's to say. */
/**
 * The manager Add a person offers first for a position: the person who leads
 * its team (a team's `lead` names an account), never the new person. D38's
 * "Everyone reports to me" makes the person setting up the team's lead, so
 * everyone added after reports to them.
 */
export function leadOf(positionId: string, org: Org, people: readonly HrPerson[]): string {
  const position = org.positions.find((p) => same(p.id, positionId));
  const team = org.departments.find((d) => same(d.id, position?.["department_id"]));
  const lead = text(team?.["lead"]);
  if (lead === null) return "";
  return people.find((p) => p.userId === lead && p.status !== "left")?.id ?? "";
}

export function missingOf(p: NewPerson): NewPersonField[] {
  const out: NewPersonField[] = [];
  if (p.first.trim() === "") out.push("first");
  if (p.last.trim() === "") out.push("last");
  if (p.noMailbox ? p.signInName.trim() === "" : p.email.trim() === "") out.push(p.noMailbox ? "signInName" : "email");
  if (p.start === "") out.push("start");
  if (p.positionId === "") out.push("positionId");
  if (p.locationId === "") out.push("locationId");
  if (p.patternId === "") out.push("patternId");
  return out;
}

/**
 * The one tree create Add a person sends: the directory row with its
 * employment, its first terms and an empty private row, so the person can fill
 * in their own details. `status` is HR's own fact: joining before the first
 * day, active from it.
 */
export function treeOf(p: NewPerson, org: Org, today: string) {
  const pattern = org.patterns.find((one) => same(one.id, p.patternId));
  const share = Number(pattern?.["share"] ?? 1000);
  return {
    values: {
      name: `${p.first.trim()} ${p.last.trim()}`,
      preferred_name: p.first.trim(),
      ...(p.noMailbox ? {} : { work_email: p.email.trim() }),
      position_id: p.positionId,
      location_id: p.locationId,
      manager_id: p.managerId === "" ? null : p.managerId,
      listed: true,
    },
    children: {
      employment: [{ start_date: p.start, status: p.start > today ? "joining" : "active" }],
      employment_terms: [{ valid_from: p.start, pattern_id: p.patternId, share: Number.isFinite(share) ? share : 1000, location_id: p.locationId }],
      employee_private: [{}],
    },
  };
}

/** A slip to print: what the door handed out, kept on this page only and never stored. */
export interface SlipCard {
  row: string;
  name: string;
  signInName: string | null;
  slip: Slip;
}

export function slipOf(person: { id: Id; name: string }, signInName: string | null, result: { slip?: Slip }): SlipCard | null {
  return result.slip === undefined ? null : { row: String(person.id), name: person.name, signInName, slip: result.slip };
}

/** The outcome of one invitation line, as the screen says it. */
export type Added = { kind: "invited"; mailed: boolean } | { kind: "confirm-sent" } | { kind: "refused"; reason: DeskKey; suggestion: string | null };

export function addedOf(result: InviteResult | undefined): Added {
  if (result === undefined) return { kind: "refused", reason: "people.refused.other", suggestion: null };
  if (result.outcome === "invited") return { kind: "invited", mailed: result.emailSent === true };
  if (result.outcome === "confirm-sent") return { kind: "confirm-sent" };
  return { kind: "refused", reason: inviteReasonKey(result.reason), suggestion: result.suggestion ?? null };
}
