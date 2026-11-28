/**
 * The sample as the install writes it (`seeds/hr.sample.json`), for the
 * website's demo: every table's rows, with each label, reference and sample
 * person read as the ids the demo's door answers with. A labelled row's id is
 * its label after the kind (`person:maya` is `maya`), so it meets the ids the
 * demo's world already uses; a one-to-one row (a person's employment or
 * private details) takes its person's id; any other row is numbered.
 *
 * Only the demo build reaches this: the staff build never imports `demo/`.
 */
import type { Table } from "../desk/door.ts";
import type { Row } from "../desk/wire.ts";

export interface SampleSeed {
  format: string;
  app: string;
  tables: { ref: string; rows: Record<string, unknown>[] }[];
}

export type Installed = Partial<Record<Table, Row[]>>;

/** The rows a person has one of: their id is the person's. */
const ONE_TO_ONE: Partial<Record<Table, string>> = { employment: "employee_id", employee_private: "employee_id" };

const keyOf = (label: string): string => label.slice(label.indexOf(":") + 1);

/** A marker, also inside a JSON column (a request event's `askedBy`), read as the id it names. */
function resolved(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(resolved);
  if (value === null || typeof value !== "object") return value;
  const v = value as Record<string, unknown>;
  if (typeof v["@ref"] === "string") return keyOf(v["@ref"]);
  // A sample person's account, as the demo's door names it (`FakeDoor.who`).
  if (typeof v["@person"] === "string") return `user-${v["@person"]}`;
  return Object.fromEntries(Object.entries(v).map(([key, inner]) => [key, resolved(inner)]));
}

export function installedOf(seed: SampleSeed): Installed {
  const out: Installed = {};
  for (const { ref, rows } of seed.tables) {
    const table = ref as Table;
    const own = ONE_TO_ONE[table];
    out[table] = rows.map((raw, index) => {
      const values: Record<string, unknown> = {};
      for (const [column, value] of Object.entries(raw)) if (column !== "@label") values[column] = resolved(value);
      const label = raw["@label"];
      const id = typeof label === "string" ? keyOf(label) : own !== undefined ? String(values[own]) : String(index + 1);
      return { ...values, id };
    });
  }
  return out;
}
