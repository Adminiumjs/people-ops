/**
 * Me, Documents and My first weeks: the person's own rows, read and written
 * through `/data` as their role allows (`roles.ts`): their private details
 * (`writable`: phone, e-mails, address, emergency contact), a receipt's
 * `state: read`, a task of theirs `done`, and a new ask to HR. Nothing here is
 * written to any row but their own.
 */
import type { DeskDoor, Me } from "../../door.ts";
import type { Day } from "../../time.ts";
import { num, same, text, type Id, type Row } from "../../wire.ts";
import { readPattern } from "../home/reads.ts";
import type { PatternView } from "../home/model.ts";

const mine = (id: Id) => ({ column: "employee_id", op: "eq" as const, value: id });
const yes = (value: unknown): boolean => value === true || value === 1 || value === "1";

/** The columns of `employee_private` a person may change (`MY_DETAILS`). */
export const MY_DETAILS = ["phone", "home_address", "emergency_relation", "emergency_phone", "personal_email"] as const;
export type MyDetail = (typeof MY_DETAILS)[number];

export interface MeFacts {
  private: Row | null;
  manager: Row | null;
  pattern: PatternView | null;
  asks: Row[];
  covers: Row[];
}

export async function readMeFacts(door: DeskDoor, me: Me, today: Day): Promise<MeFacts> {
  const managerId = me.employee["manager_id"];
  const [privateRows, manager, pattern, asks, covers] = await Promise.all([
    door.rows("employee_private", { where: mine(me.employee.id), limit: 1 }),
    managerId === null || managerId === undefined ? Promise.resolve(null) : door.row("employees", managerId as Id),
    readPattern(door, me.employee.id, today).catch(() => null),
    door.rows("asks", { where: mine(me.employee.id), order: "asked_at.desc" }).catch(() => [] as Row[]),
    door.rows("covers").catch(() => [] as Row[]),
  ]);
  const userId = door.who().id;
  return { private: privateRows[0] ?? null, manager, pattern, asks, covers: covers.filter((c) => userId !== null && c["for_user_id"] === userId && (text(c["to_day"]) ?? "") >= today) };
}

/** Only what changed is sent, with what the row showed, so a change made since is refused rather than overwritten. */
export function changedDetails(row: Row, draft: Partial<Record<MyDetail, string>>): { values: Record<string, string | null>; seen: Record<string, unknown> } {
  const values: Record<string, string | null> = {};
  const seen: Record<string, unknown> = {};
  for (const key of MY_DETAILS) {
    if (!(key in draft)) continue;
    const next = (draft[key] ?? "").trim();
    const before = text(row[key]) ?? "";
    if (next === before) continue;
    values[key] = next === "" ? null : next;
    seen[key] = row[key] ?? null;
  }
  return { values, seen };
}

export const saveDetails = (door: DeskDoor, row: Row, values: Record<string, unknown>, seen: Record<string, unknown>): Promise<Row> => door.saveOwn("employee_private", row.id, values, { seen });

/** A question to HR about one fact of the contract (P1b-F2, ruled A): a row HR answers. */
export const askHr = (door: DeskDoor, me: Me, about: string, body: string): Promise<Row> => door.createOwn("asks", { employee_id: me.employee.id, about, body: body.trim() });

// ── documents and policies ──────────────────────────────────────────────────

export interface PolicyCard {
  /** The version shown: the policy's newest published one. */
  versionId: Id;
  /** The person's receipt for that version, when HR asked them to read it (AP-20); null for a policy they may read and weren't asked to. */
  receipt: Row | null;
  title: string;
  version: number;
  summary: string | null;
  publishedOn: string | null;
  readAt: string | null;
  /** The version's file, through Adminium's file door; null when it has none. */
  href: string | null;
}

export interface DocsFacts {
  documents: Row[];
  policies: PolicyCard[];
}

/**
 * The newest published version of every policy the person may read (S36), a
 * starter's included (S25): read or not where they hold a receipt for it, and
 * with neither where they weren't asked to (comp 1736-1741).
 */
export function policyCards(receipts: readonly Row[], versions: readonly Row[], books: readonly Row[]): PolicyCard[] {
  const newest = new Map<string, Row>();
  for (const version of versions) {
    if (version["state"] !== "published") continue;
    const book = String(version["handbook_id"]);
    const held = newest.get(book);
    if (held === undefined || (num(version["version"]) ?? 0) > (num(held["version"]) ?? 0)) newest.set(book, version);
  }
  return [...newest.entries()].flatMap(([book, version]) => {
    const title = text(books.find((b) => String(b.id) === book)?.["title"]);
    if (title === null) return [];
    const receipt = receipts.find((r) => same(r["version_id"], version.id)) ?? null;
    return [
      {
        versionId: version.id,
        receipt,
        title,
        version: num(version["version"]) ?? 0,
        summary: text(version["summary"]),
        publishedOn: text(version["published_on"]),
        readAt: receipt !== null && receipt["state"] === "read" ? text(receipt["read_at"]) : null,
        href: fileUrl(version["file"]),
      },
    ];
  });
}

export async function readDocs(door: DeskDoor, me: Me): Promise<DocsFacts> {
  // A starter reads no receipts (`read_receipts` reads as empty), and every published version all the same.
  const [documents, receipts, versions, books] = await Promise.all([
    door.rows("documents", { where: mine(me.employee.id), order: "added_on.desc" }),
    door.rows("read_receipts", { where: mine(me.employee.id) }),
    door.rows("handbook_versions", { where: { column: "state", op: "eq", value: "published" } }),
    door.rows("handbook"),
  ]);
  return { documents, policies: policyCards(receipts, versions, books) };
}

/** "I've read this": the receipt says `read`, and only from `unread`. Never "accepted" or "signed". */
export const markRead = (door: DeskDoor, receipt: Row): Promise<Row> => door.saveOwn("read_receipts", receipt.id, { state: "read" }, { seen: { state: receipt["state"] } });

/**
 * A file's own address, opened by Adminium, which logs it and judges who may.
 * A file column stores Adminium's content URL (`file.ref` `url`, S36); a bare
 * file id is read too. Anything else is no file of Adminium's, and opens nothing.
 */
export const fileUrl = (file: unknown): string | null => {
  const ref = text(file);
  if (ref === null) return null;
  const id = /^file_[0-9A-HJKMNP-TV-Z]{26}$/.test(ref) ? ref : (/\/api\/v1\/files\/(file_[0-9A-HJKMNP-TV-Z]{26})\/content\/?$/.exec(ref)?.[1] ?? null);
  return id === null ? null : `/api/v1/files/${id}/content`;
};

// ── first weeks ─────────────────────────────────────────────────────────────

export interface FirstFacts {
  list: Row | null;
  tasks: Row[];
  buddy: Row | null;
  buddyJob: string | null;
}

/** The person's joining checklist, the tasks the server shows them so far, and their buddy. */
export async function readFirst(door: DeskDoor, me: Me): Promise<FirstFacts> {
  const lists = await door.rows("checklists", { where: { and: [mine(me.employee.id), { column: "kind", op: "eq", value: "joining" }] } });
  const list = lists[0] ?? null;
  if (list === null) return { list, tasks: [], buddy: null, buddyJob: null };
  const tasks = (await door.rows("checklist_tasks", { where: { column: "checklist_id", op: "eq", value: list.id } })).filter((t) => t["shown"] === undefined || yes(t["shown"]));
  const buddyId = list["buddy_id"];
  const buddy = buddyId === null || buddyId === undefined ? null : await door.row("employees", buddyId as Id).catch(() => null);
  const position = buddy === null || buddy["position_id"] === null || buddy["position_id"] === undefined ? null : await door.row("positions", buddy["position_id"] as Id).catch(() => null);
  return { list, tasks, buddy, buddyJob: text(position?.["name"]) };
}

export const isDone = (task: Row): boolean => yes(task["done"]);

/** A task the person may tick: one assigned to them (`assignee_user_id`), while its list is open. */
export const isMine = (task: Row, userId: string | null): boolean => userId !== null && task["assignee_user_id"] === userId;

export const tickTask = (door: DeskDoor, task: Row): Promise<Row> => door.saveOwn("checklist_tasks", task.id, { done: true }, { seen: { done: task["done"] ?? false } });

/** The groups in the order they come, each with its tasks. */
export function taskGroups(tasks: readonly Row[]): { name: string; tasks: Row[] }[] {
  const out: { name: string; tasks: Row[] }[] = [];
  const sorted = [...tasks].sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || (text(a["due_on"]) ?? "").localeCompare(text(b["due_on"]) ?? ""));
  for (const task of sorted) {
    const name = text(task["group_name"]) ?? "";
    const held = out.find((g) => g.name === name);
    if (held === undefined) out.push({ name, tasks: [task] });
    else held.tasks.push(task);
  }
  return out;
}
