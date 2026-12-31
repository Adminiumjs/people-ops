/**
 * The column makers every table module uses, and the shapes they make.
 *
 * Who decides a column is said where it is declared: Adminium (a copy, a
 * stamp, a rollup, a timed move), the leave rules (`leave-shape.ts`), or a
 * person through a role's lists. A column that holds something about a person
 * is marked `personal` by `mine`, so the export and erase paths know it.
 */
import { l, type Labels } from "./labels.ts";

export type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "bool" | "enum" | "date" | "timestamptz" | "fk" | "json";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean | Record<string, unknown>;
  maxLength?: number;
  unique?: true;
  index?: true;
  hidden?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  private?: true;
  unique?: string[][];
  indexes?: string[][];
  states?: Record<string, unknown>;
  belongs?: Record<string, unknown>[];
  leave?: Record<string, unknown>;
  /** What a row hands to an add-on's ledger, and when. */
  postings?: Record<string, unknown>[];
  access?: "named";
  readLog?: { subject: string };
  /** The holders of a read-logged table are told, with a count and the first date only, that its rows run out (S39). */
  expiryNotice?: { column: string; days: number };
  /** A row created with `column` filled gets the template's `tasks` as its `children` rows, in the same write (S28). */
  fromTemplate?: { column: string; tasks: string; children: string; copy: string[] };
  columns: Column[];
}

export const id: Column = { ref: "id", type: "int", role: "pk" };
export const opt = { nullable: true } as const;

export function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
export function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
export function bool(ref: string, label: string, value: boolean, more: Partial<Column> = {}): Column {
  return { ref, type: "bool", default: value, label: l(label), ...more };
}
export function fk(ref: string, references: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "fk", references, label: l(label), ...more };
}
export function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
export function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}
export function json(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "json", label: l(label), ...more };
}
/** A staff account: a person's sign-in, never a typed name. Empty until they have one. */
export function staff(ref: string, label: string, more: Partial<Column> = {}): Column {
  const { rules, ...rest } = more;
  return { ref, type: "text", maxLength: 36, nullable: true, label: l(label), rules: { staff: true, ...rules }, ...rest };
}
/** An enum, each value labelled, with tones where a list shows it as a chip. */
export function choice(ref: string, label: string, values: Record<string, string>, more: Partial<Column> & { tones?: Record<string, Tone> } = {}): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}
/** The same column, marked as personal data whatever its name suggests. */
export function mine(column: Column): Column {
  return { ...column, rules: { ...column.rules, personal: true } };
}
/** The same column, held to an e-mail address on every write (the engine's `validation.format`). Empty stays allowed. */
export function address(column: Column): Column {
  return { ...column, rules: { ...column.rules, validation: { format: "email" } } };
}
/**
 * The same column, never left blank by a write: `""` and spaces are refused (the engine's `validation.minLength`,
 * judged on the trimmed text). An empty column of a nullable table stays empty; only a typed blank is refused (S30).
 */
export function filled(column: Column): Column {
  const validation = (column.rules?.["validation"] ?? {}) as Record<string, unknown>;
  return { ...column, rules: { ...column.rules, validation: { ...validation, minLength: 1 } } };
}
/** The same column, its earlier values kept for the audit log only. */
export function audited(column: Column): Column {
  return { ...column, rules: { ...column.rules, history: "audit" } };
}
/**
 * Whose row this is: the account of the person a link names, kept in step when
 * they get or lose one. Own-only tables read this column and never walk a `via`.
 */
export function personOf(via = "employee_id", from = "user_id"): Column {
  return staff("person_user_id", "Person's account", { rules: { copy: { via, from, mode: "always", follow: true } } });
}
/** The one way a person's row belongs to them: named, and left alone by a hand-over. */
export const MINE = [{ column: "person_user_id", identity: true }];
/** A table's two names. */
export const named = (one: string, many: string) => ({ label: l(one), labelPlural: l(many) });
