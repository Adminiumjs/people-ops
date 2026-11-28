/**
 * Company documents (comp D33, D34) as pure answers: each policy's newest
 * published version and who has read it, who has not, who was never asked,
 * the next version's number, and the confidential area's rows.
 *
 * A policy's audience is a receipt row per person (AP-20): whoever holds one
 * is asked to read that version, and the receipt's `state` says whether they
 * have. The screen counts receipts; it never decides who has read anything.
 */
import { addDays, type Day } from "../../../time.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

/** How soon an expiring confidential document is drawn in warning (comp 1385). */
export const SOON_DAYS = 75;

export interface Version {
  id: Id;
  version: number;
  summary: string | null;
  publishedOn: Day | null;
  /** The file's own address on Adminium, or null when the version has none. */
  href: string | null;
}

export interface Reader {
  employeeId: string;
  name: string;
  tint: string | null;
  team: string | null;
}

export interface Policy {
  id: Id;
  title: string;
  slug: string | null;
  /** The newest published version; null when none is published yet. */
  latest: Version | null;
  /** A draft newer than `latest` (a publish that stopped half way), which the next publish finishes. */
  draft: Version | null;
  /** The next version's number: one past every version this policy has, drafts too. */
  next: number;
  /** Receipts for `latest`: everyone asked, and whoever has not read it yet. */
  audience: number;
  read: number;
  waiting: Reader[];
}

/** A file column's value as a same-origin address: an id, or Adminium's own content URL. A link to anywhere else is not ours to open. */
export function fileHref(value: unknown): string | null {
  const ref = text(value);
  if (ref === null) return null;
  const id = /^file_[0-9A-HJKMNP-TV-Z]{26}$/.test(ref) ? ref : (/\/api\/v1\/files\/(file_[0-9A-HJKMNP-TV-Z]{26})\/content\/?$/.exec(ref)?.[1] ?? null);
  return id === null ? null : `/api/v1/files/${id}/content`;
}

const versionOf = (row: Row): Version => ({ id: row.id, version: num(row["version"]) ?? 1, summary: text(row["summary"]), publishedOn: dayOf(row["published_on"]), href: fileHref(row["file"]) });
const byVersion = (a: Row, b: Row) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0);

/** Who a person is to HR on this screen: their name and their team, by their position. */
export function readersOf(employees: readonly Row[], positions: readonly Row[], departments: readonly Row[]): Map<string, Reader> {
  const team = new Map(positions.map((p) => [String(p.id), text(departments.find((d) => same(d.id, p["department_id"]))?.["name"])]));
  return new Map(employees.map((e) => [String(e.id), { employeeId: String(e.id), name: text(e["name"]) ?? "", tint: text(e["tint"]), team: team.get(String(e["position_id"] ?? "")) ?? null }]));
}

/** Every policy, the newest first by its latest publishing, then by title. */
export function policiesOf(handbook: readonly Row[], versions: readonly Row[], receipts: readonly Row[], readers: ReadonlyMap<string, Reader>): Policy[] {
  return handbook
    .map((h): Policy => {
      const mine = versions.filter((v) => same(v["handbook_id"], h.id)).sort(byVersion);
      const published = mine.find((v) => v["state"] === "published");
      const draft = mine.find((v) => v["state"] !== "published" && (published === undefined || (num(v["version"]) ?? 0) > (num(published["version"]) ?? 0)));
      const asked = published === undefined ? [] : receipts.filter((r) => same(r["version_id"], published.id));
      const unread = asked.filter((r) => r["state"] !== "read");
      return {
        id: h.id,
        title: text(h["title"]) ?? "",
        slug: text(h["slug"]),
        latest: published === undefined ? null : versionOf(published),
        draft: draft === undefined ? null : versionOf(draft),
        next: (num(mine[0]?.["version"]) ?? 0) + 1,
        audience: asked.length,
        read: asked.length - unread.length,
        waiting: unread
          .map((r) => readers.get(String(r["employee_id"])) ?? null)
          .filter((r): r is Reader => r !== null)
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    })
    .sort((a, b) => (b.latest?.publishedOn ?? "").localeCompare(a.latest?.publishedOn ?? "") || a.title.localeCompare(b.title));
}

/** The policy whose waiting list opens first: the one most people still have to read. */
export function firstToShow(policies: readonly Policy[]): Policy | null {
  return [...policies].filter((p) => p.latest !== null).sort((a, b) => b.waiting.length - a.waiting.length)[0] ?? policies[0] ?? null;
}

/**
 * Who a published version is for: everyone at work, from their first day.
 * A starter before day one reads the handbook but is not asked to confirm it
 * (S25, lane D: no receipt for the starter); someone who has left is not
 * asked. Sample people are never asked: a receipt of ours would hang off a
 * row the sample takes away again.
 */
export function audienceOf(employment: readonly Row[], today: Day, sample: ReadonlySet<string>): string[] {
  return employment
    .filter((e) => {
      const status = String(e["status"] ?? "");
      if (status === "active" || status === "leaving") return true;
      const start = dayOf(e["start_date"]);
      return status === "joining" && start !== null && start <= today;
    })
    .map((e) => String(e["employee_id"]))
    .filter((id) => !sample.has(id))
    .filter((id, i, all) => all.indexOf(id) === i);
}

/** People in the audience with no receipt for this version yet: they started since, or a publish stopped before asking them. */
export function notAsked(audience: readonly string[], versionId: Id, receipts: readonly Row[]): string[] {
  const asked = new Set(receipts.filter((r) => same(r["version_id"], versionId)).map((r) => String(r["employee_id"])));
  return audience.filter((id) => !asked.has(id));
}

/** A short key for a new policy, from its title: plain letters and digits, and a number after it when the key is taken. */
export function slugFor(title: string, taken: readonly string[]): string {
  const base =
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "policy";
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) if (!used.has(`${base}-${String(n)}`)) return `${base}-${String(n)}`;
}

export interface PublishForm {
  /** A policy's key, or `NEW_POLICY`. */
  policy: string;
  title: string;
  summary: string;
  file: File | null;
}

export const NEW_POLICY = "+new";

export type PublishProblem = "title" | "summary";

export function publishProblems(form: PublishForm): PublishProblem[] {
  const out: PublishProblem[] = [];
  if (form.policy === NEW_POLICY && form.title.trim() === "") out.push("title");
  if (form.summary.trim() === "") out.push("summary");
  return out;
}

// ── the confidential area (D34) ─────────────────────────────────────────────

export interface Confidential {
  id: Id;
  title: string;
  kind: string;
  person: string;
  addedOn: Day | null;
  expiresOn: Day | null;
  /** Expires within `SOON_DAYS` of today (or has). */
  soon: boolean;
  href: string | null;
}

/** The confidential documents, the soonest to expire first and those that never expire last (comp 1382). */
export function confidentialOf(rows: readonly Row[], names: ReadonlyMap<string, Reader>, today: Day): Confidential[] {
  const limit = addDays(today, SOON_DAYS);
  return rows
    .map((r) => {
      const expiresOn = dayOf(r["expires_on"]);
      return { id: r.id, title: text(r["title"]) ?? "", kind: String(r["kind"] ?? ""), person: names.get(String(r["employee_id"]))?.name ?? "", addedOn: dayOf(r["added_on"]), expiresOn, soon: expiresOn !== null && expiresOn <= limit, href: fileHref(r["file"]) };
    })
    .sort((a, b) => (a.expiresOn ?? "9").localeCompare(b.expiresOn ?? "9") || a.person.localeCompare(b.person));
}

export const CONFIDENTIAL_KINDS = ["right-to-work", "medical-letter"] as const;
export type ConfidentialKind = (typeof CONFIDENTIAL_KINDS)[number];

export interface ConfidentialForm {
  employeeId: string;
  kind: ConfidentialKind;
  title: string;
  expiresOn: string;
  file: File | null;
}

export type ConfidentialProblem = "person" | "title" | "file";

export function confidentialProblems(form: ConfidentialForm): ConfidentialProblem[] {
  const out: ConfidentialProblem[] = [];
  if (form.employeeId === "") out.push("person");
  if (form.title.trim() === "") out.push("title");
  if (form.file === null) out.push("file");
  return out;
}

// ── the handbook as a starter reads it (S25) ────────────────────────────────

export interface Published {
  id: Id;
  title: string;
  version: Version;
}

/** Each policy's newest version the reader can see. A starter's grants reach only published ones, so that is what this reads. */
export function publishedOf(handbook: readonly Row[], versions: readonly Row[]): Published[] {
  return handbook
    .map((h) => {
      const newest = versions.filter((v) => same(v["handbook_id"], h.id) && v["state"] === "published").sort(byVersion)[0];
      return newest === undefined ? null : { id: h.id, title: text(h["title"]) ?? "", version: versionOf(newest) };
    })
    .filter((p): p is Published => p !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}
