/**
 * Import, steps 2 and 3: what a company brings over from its previous records
 * (comp D25, D26; leave.md B13). Each person's annual leave left on the
 * go-live day, and leave already agreed from then on, go to the engine's
 * `opening` run: previewed (posting nothing), then applied one person at a
 * time, asking nobody and telling nobody.
 *
 * The files are read here only to say which row is whose: a person is found
 * by work e-mail, staff number or name, exactly as written. Every figure the
 * screens show (what the year gives, what was taken, before and after) is the
 * run line's; the engine refuses whatever it can't bring over.
 */
import type { RunLine } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { num, text, type Row } from "../../../wire.ts";

// ── a CSV, read as text ─────────────────────────────────────────────────────

/** A small CSV reader: quotes, doubled quotes, commas, semicolons or tabs. */
export function parseCsv(body: string): { headers: string[]; rows: string[][] } {
  const first = body.split(/\r?\n/)[0] ?? "";
  const delimiter = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') (field += '"', (i += 1));
      else if (c === '"') quoted = false;
      else field += c;
      continue;
    }
    if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) (record.push(field), (field = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && body[i + 1] === "\n") i += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || record.length > 0) (record.push(field), records.push(record));
  const [head = [], ...rest] = records.filter((r) => r.some((one) => one.trim() !== ""));
  return { headers: head.map((h) => h.trim()), rows: rest.map((r) => r.map((one) => one.trim())) };
}

// ── which column is which ───────────────────────────────────────────────────

export type BalanceTarget = "person" | "left";
export type AgreedTarget = "person" | "type" | "first" | "last" | "firstPart" | "lastPart";

const PERSON = ["email", "e-mail", "work email", "work e-mail", "mail", "staff number", "staff ref", "ref", "personalnummer", "name", "full name", "person", "employee", "mitarbeiter", "nom", "jméno", "navn", "姓名", "الاسم"];
const GUESS: Record<BalanceTarget | AgreedTarget, readonly string[]> = {
  person: PERSON,
  left: ["days left", "left", "balance", "remaining", "days", "resturlaub", "rest", "resttage", "übrig", "saldo", "jours restants", "zbývá", "restferie", "剩余", "剩餘", "المتبقي"],
  type: ["type", "leave type", "kind", "art", "urlaubsart", "type de congé", "druh", "fraværstype", "类型", "類型", "النوع"],
  first: ["first day", "from", "start", "start date", "von", "erster tag", "beginn", "du", "od", "fra", "开始", "開始", "من"],
  last: ["last day", "to", "end", "end date", "until", "bis", "letzter tag", "ende", "au", "do", "til", "结束", "結束", "إلى"],
  firstPart: ["first part", "from part", "first half", "start part"],
  lastPart: ["last part", "to part", "last half", "end part"],
};

const norm = (h: string) => h.trim().toLowerCase().replace(/[_\s]+/g, " ");

/** The first header of each target, by its words; a target is taken once. */
export function guessColumns<T extends BalanceTarget | AgreedTarget>(headers: readonly string[], targets: readonly T[]): Record<T, string | null> {
  const out = Object.fromEntries(targets.map((t) => [t, null])) as Record<T, string | null>;
  const used = new Set<string>();
  for (const target of targets) {
    const hit = headers.find((h) => !used.has(h) && GUESS[target].includes(norm(h))) ?? null;
    if (hit !== null) used.add(hit);
    out[target] = hit;
  }
  return out;
}

// ── a row's person and values ───────────────────────────────────────────────

export type PersonMatch = { id: string; name: string } | "none" | "many";

/** A person by their work e-mail, staff number or name, exactly as written (case and spaces aside). */
export function personOf(value: string, employees: readonly Row[]): PersonMatch {
  const v = value.trim().toLowerCase();
  if (v === "") return "none";
  const by = (column: string) => employees.filter((e) => (text(e[column]) ?? "").trim().toLowerCase() === v);
  for (const column of ["work_email", "staff_ref", "name", "preferred_name"]) {
    const hits = by(column);
    if (hits.length === 1) return { id: String(hits[0]!.id), name: text(hits[0]!["name"]) ?? "" };
    if (hits.length > 1) return "many";
  }
  return "none";
}

/** Days written as `12.5` or `12,5`, as thousandths of a day. Null when it is not a number of days, or below nothing. */
export function unitsOf(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  const units = Math.round(Number(v) * 1000);
  return Number.isFinite(units) ? units : null;
}

/** A day as `YYYY-MM-DD`, `DD.MM.YYYY` or `DD/MM/YYYY`. Null otherwise. */
export function dayOfText(value: string): string | null {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(v);
  if (m === null) return null;
  const [, d, mo, y] = m;
  return `${y!}-${mo!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
}

/** A part of a day: the whole day when empty. */
export function partOf(value: string): "full" | "am" | "pm" | null {
  const v = value.trim().toLowerCase();
  if (v === "" || v === "full" || v === "whole" || v === "ganz") return "full";
  if (["am", "morning", "vormittag", "matin", "dopoledne", "formiddag", "上午", "صباحًا"].includes(v)) return "am";
  if (["pm", "afternoon", "nachmittag", "après-midi", "odpoledne", "eftermiddag", "下午", "مساءً"].includes(v)) return "pm";
  return null;
}

export interface RowProblem {
  /** As the comp counts rows: the header is row 1. */
  row: number;
  key: DeskKey;
  params: Record<string, string | number>;
}

export interface Balance {
  employee_id: string;
  left: number;
}

/** Each row's person and days left, or why it can't be read. A person written twice is a problem, not a sum. */
export function balancesFrom(rows: readonly string[][], headers: readonly string[], columns: Record<BalanceTarget, string | null>, employees: readonly Row[]): { balances: Balance[]; problems: RowProblem[] } {
  const at = (name: string | null) => (name === null ? -1 : headers.indexOf(name));
  const [who, left] = [at(columns.person), at(columns.left)];
  const balances: Balance[] = [];
  const problems: RowProblem[] = [];
  const seen = new Set<string>();
  rows.forEach((cells, i) => {
    const row = i + 2;
    const value = cells[who] ?? "";
    const person = personOf(value, employees);
    if (person === "none") return void problems.push({ row, key: "opening.issue.nobody", params: { row, value } });
    if (person === "many") return void problems.push({ row, key: "opening.issue.many", params: { row, value } });
    const units = unitsOf(cells[left] ?? "");
    if (units === null) return void problems.push({ row, key: "opening.issue.days", params: { row, value: cells[left] ?? "" } });
    if (seen.has(person.id)) return void problems.push({ row, key: "opening.issue.twice", params: { row, name: person.name } });
    seen.add(person.id);
    balances.push({ employee_id: person.id, left: units });
  });
  return { balances, problems };
}

export interface Agreed {
  employee_id: string;
  type: string;
  first_day: string;
  last_day: string;
  first_part: "full" | "am" | "pm";
  last_part: "full" | "am" | "pm";
}

/** A type by its code or name (annual leave when the column is left out); never sickness, which is reported, not agreed. */
export function typeOf(value: string, types: readonly Row[]): string | null {
  const v = value.trim().toLowerCase();
  const pick = v === "" ? types.find((t) => t["code"] === "annual") : types.find((t) => [text(t["code"]), text(t["name"]), text(t["short_name"])].some((one) => one?.toLowerCase() === v));
  return pick === undefined || pick["code"] === "sick" ? null : String(pick["code"] ?? pick.id);
}

export function agreedFrom(rows: readonly string[][], headers: readonly string[], columns: Record<AgreedTarget, string | null>, employees: readonly Row[], types: readonly Row[]): { agreed: Agreed[]; problems: RowProblem[] } {
  const at = (name: string | null) => (name === null ? -1 : headers.indexOf(name));
  const cell = (cells: readonly string[], name: string | null) => (at(name) < 0 ? "" : (cells[at(name)] ?? ""));
  const agreed: Agreed[] = [];
  const problems: RowProblem[] = [];
  rows.forEach((cells, i) => {
    const row = i + 2;
    const value = cell(cells, columns.person);
    const person = personOf(value, employees);
    if (person === "none") return void problems.push({ row, key: "opening.issue.nobody", params: { row, value } });
    if (person === "many") return void problems.push({ row, key: "opening.issue.many", params: { row, value } });
    const type = typeOf(cell(cells, columns.type), types);
    if (type === null) return void problems.push({ row, key: "opening.issue.type", params: { row, value: cell(cells, columns.type) } });
    const [first, last] = [dayOfText(cell(cells, columns.first)), dayOfText(cell(cells, columns.last))];
    if (first === null || last === null) return void problems.push({ row, key: "opening.issue.date", params: { row } });
    if (last < first) return void problems.push({ row, key: "opening.issue.order", params: { row } });
    const [fp, lp] = [partOf(cell(cells, columns.firstPart)), partOf(cell(cells, columns.lastPart))];
    if (fp === null || lp === null) return void problems.push({ row, key: "opening.issue.part", params: { row } });
    agreed.push({ employee_id: person.id, type, first_day: first, last_day: last, first_part: fp, last_part: lp });
  });
  return { agreed, problems };
}

// ── the run's lines ─────────────────────────────────────────────────────────

export interface OpeningLine {
  id: string;
  person: string;
  name: string;
  /** `previewed`, `done`, `undone`, `changed`, `error`: the server's word. */
  outcome: string;
  error: string | null;
  goLive: string;
  balance: { year: number; gives: number; left: number; taken: number } | null;
  agreed: { code: string; first: string; last: string; units: number }[];
  /** The person's year as it reads on go-live, now and once applied. Thousandths of a day. */
  before: number | null;
  after: number | null;
}

const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);

export function viewOf(line: RunLine): OpeningLine {
  const f = line.figures;
  const b = f["balance"] as Record<string, unknown> | null | undefined;
  return {
    id: line.id,
    person: line.employee_id,
    name: line.name,
    outcome: line.outcome,
    error: line.error,
    goLive: String(f["goLive"] ?? ""),
    balance: b === null || b === undefined || typeof b !== "object" ? null : { year: num(b["year"]) ?? 0, gives: num(b["gives"]) ?? 0, left: num(b["left"]) ?? 0, taken: num(b["taken"]) ?? 0 },
    agreed: list(f["agreed"]).map((a) => ({ code: String(a["code"] ?? ""), first: String(a["first_day"] ?? ""), last: String(a["last_day"] ?? ""), units: num(a["units"]) ?? 0 })),
    before: num(f["before"]),
    after: num(f["after"]),
  };
}

export const toApply = (lines: readonly OpeningLine[]): OpeningLine[] => lines.filter((l) => l.outcome === "previewed");
export const applied = (lines: readonly OpeningLine[]): OpeningLine[] => lines.filter((l) => l.outcome === "done");
export const refused = (lines: readonly OpeningLine[]): OpeningLine[] => lines.filter((l) => l.outcome === "error" || l.outcome === "changed");
