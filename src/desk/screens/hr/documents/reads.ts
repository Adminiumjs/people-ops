/**
 * Company documents' reads and writes through the door, as HR makes them.
 * The contract runs these same functions over real sessions.
 *
 * PUBLISHING A VERSION, in this order: the file goes up first (it belongs to
 * no row yet, so only its uploader reads it); the version is made as a draft
 * holding it, which attaches it; the draft is published (the server stamps
 * the day); then everyone in the audience gets a receipt, so nobody is asked
 * to read a version they cannot open yet. A publish that stops after the
 * draft is finished by the next one; one that stops before every receipt is
 * made shows as people not asked yet, which "Ask them to read it" makes.
 */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, Made } from "../../../hr/door.ts";
import type { Day } from "../../../time.ts";
import { text, type Id, type Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { audienceOf, confidentialOf, firstToShow, notAsked, NEW_POLICY, policiesOf, publishedOf, readersOf, slugFor, type Confidential, type ConfidentialForm, type Policy, type PublishForm, type Published, type Reader } from "./model.ts";

export interface HandbookRead {
  policies: Policy[];
  first: Policy | null;
  /** Everyone a newly published version is for (their `employees` keys). */
  audience: string[];
  /** Per policy, the people in the audience with no receipt for its newest version. */
  notAsked: Record<string, string[]>;
  readers: Map<string, Reader>;
}

/** The sample's people, by the people door's answer: never asked to read anything. */
async function sampleOf(door: DeskDoor, employees: readonly Row[]): Promise<Set<string>> {
  if (employees.length === 0) return new Set();
  const access = await hrOf(door).access(employees.map((e) => String(e.id)));
  return new Set(access.filter((a) => a.state === "sample").map((a) => a.row));
}

export async function readHandbook(door: DeskDoor, today: Day): Promise<HandbookRead> {
  const [handbook, versions, receipts, employees, employment, positions, departments] = await Promise.all([
    door.rows("handbook"),
    door.rows("handbook_versions"),
    door.rows("read_receipts"),
    door.rows("employees"),
    door.rows("employment"),
    door.rows("positions"),
    door.rows("departments"),
  ]);
  const readers = readersOf(employees, positions, departments);
  const policies = policiesOf(handbook, versions, receipts, readers);
  const audience = audienceOf(employment, today, await sampleOf(door, employees));
  const missing = Object.fromEntries(policies.filter((p) => p.latest !== null).map((p) => [String(p.id), notAsked(audience, p.latest!.id, receipts)]));
  return { policies, first: firstToShow(policies), audience, notAsked: missing, readers };
}

export type PublishOutcome =
  | { ok: true; policyId: Id; versionId: Id; version: number; asked: number; notAsked: number }
  | { ok: false; stage: "policy" | "file" | "version" | "publish"; code: string; fields: string[] };

const fieldsOf = (details: Readonly<Record<string, unknown>>): string[] => Object.keys((details["fields"] as Record<string, unknown> | undefined) ?? {});

/** Receipts for whoever in `people` has none for this version. A refused row never stops the next. */
export async function askToRead(door: DeskDoor, versionId: Id, people: readonly string[]): Promise<HrResult<{ asked: number; refused: number }>> {
  if (people.length === 0) return { ok: true, value: { asked: 0, refused: 0 } };
  const hr = hrOf(door);
  let left = [...people];
  let asked = 0;
  // A row the call ran out of time for answers NOT_RUN and goes again, twice at most.
  for (let round = 0; round < 3 && left.length > 0; round += 1) {
    const made = await hr.createMany("read_receipts", left.map((employee_id) => ({ version_id: versionId, employee_id })));
    if (!made.ok) return made;
    asked += made.value.filter((m) => m.ok).length;
    left = made.value.filter((m: Made) => !m.ok && m.code === "NOT_RUN").map((m) => left[m.index]!);
  }
  return { ok: true, value: { asked, refused: people.length - asked } };
}

/**
 * A new version, published and asked for: of a policy, or of a new one made
 * here, for the audience `read` found. A new policy's key is one the
 * handbook does not hold yet.
 */
export async function publishVersion(door: DeskDoor, read: HandbookRead, form: PublishForm): Promise<PublishOutcome> {
  const hr = hrOf(door);
  let policy = read.policies.find((p) => String(p.id) === form.policy) ?? null;
  if (form.policy === NEW_POLICY || policy === null) {
    const title = form.title.trim();
    const made = await hr.create("handbook", { title, slug: slugFor(title, read.policies.map((p) => p.slug ?? "")) });
    if (!made.ok) return { ok: false, stage: "policy", code: made.refusal.code, fields: fieldsOf(made.refusal.details) };
    policy = { id: made.value.id, title, slug: text(made.value["slug"]), latest: null, draft: null, next: 1, audience: 0, read: 0, waiting: [] };
  }
  let ref: string | null = null;
  if (form.file !== null) {
    const up = await hr.uploadFile("handbook_versions", "file", form.file, form.file.name);
    if (!up.ok) return { ok: false, stage: "file", code: up.refusal.code, fields: fieldsOf(up.refusal.details) };
    ref = up.value.ref;
  }
  const values = { summary: form.summary.trim(), ...(ref === null ? {} : { file: ref }) };
  // A draft left by a publish that stopped is finished, not made again: the number is the policy's.
  const draft =
    policy.draft === null
      ? await hr.create("handbook_versions", { handbook_id: policy.id, version: policy.next, ...values })
      : await hr.save("handbook_versions", policy.draft.id, values);
  if (!draft.ok) return { ok: false, stage: "version", code: draft.refusal.code, fields: fieldsOf(draft.refusal.details) };
  const published = await hr.save("handbook_versions", draft.value.id, { state: "published" }, { state: draft.value["state"] ?? "draft" });
  if (!published.ok) return { ok: false, stage: "publish", code: published.refusal.code, fields: fieldsOf(published.refusal.details) };
  const asked = await askToRead(door, published.value.id, read.audience);
  const done = asked.ok ? asked.value.asked : 0;
  return { ok: true, policyId: policy.id, versionId: published.value.id, version: Number(published.value["version"] ?? policy.next), asked: done, notAsked: read.audience.length - done };
}

// ── the confidential area (D34) ─────────────────────────────────────────────

export interface ConfidentialRead {
  rows: Confidential[];
  /** Who a document may be about: everyone HR reads, by name. */
  people: Reader[];
}

/** Every open of a confidential document is logged by Adminium first, a list included: this read is one. */
export async function readConfidential(door: DeskDoor, today: Day): Promise<ConfidentialRead> {
  const [rows, employees, positions, departments] = await Promise.all([door.rows("confidential_documents"), door.rows("employees"), door.rows("positions"), door.rows("departments")]);
  const readers = readersOf(employees, positions, departments);
  return { rows: confidentialOf(rows, readers, today), people: [...readers.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}

export type AddOutcome = { ok: true; row: Row } | { ok: false; stage: "file" | "row"; code: string; fields: string[] };

/** A confidential document: its file first, then its row holding it. */
export async function addConfidential(door: DeskDoor, form: ConfidentialForm, today: Day): Promise<AddOutcome> {
  const hr = hrOf(door);
  if (form.file === null) return { ok: false, stage: "file", code: "VALIDATION_FAILED", fields: ["file"] };
  const up = await hr.uploadFile("confidential_documents", "file", form.file, form.file.name);
  if (!up.ok) return { ok: false, stage: "file", code: up.refusal.code, fields: fieldsOf(up.refusal.details) };
  const made = await hr.create("confidential_documents", { employee_id: form.employeeId, kind: form.kind, title: form.title.trim(), added_on: today, expires_on: form.expiresOn === "" ? null : form.expiresOn, file: up.value.ref });
  if (!made.ok) return { ok: false, stage: "row", code: made.refusal.code, fields: fieldsOf(made.refusal.details) };
  return { ok: true, row: made.value };
}

// ── the handbook as anyone reads it (S25) ───────────────────────────────────

/** Each policy's newest published version: what a starter reads before day one, and anyone after. */
export async function readPublished(door: DeskDoor): Promise<Published[]> {
  const [handbook, versions] = await Promise.all([door.rows("handbook"), door.rows("handbook_versions")]);
  return publishedOf(handbook, versions);
}

