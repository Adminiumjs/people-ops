/**
 * The door against the manifest: the table list and the column spellings are
 * written out by hand for the type checker, and these hold them to the file.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { DAYS, MOMENTS, YES_NO } from "./columns.ts";

const manifest = JSON.parse(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")) as {
  requiredSchema: { tables: { ref: string; columns: { ref: string; type: string }[] }[] };
};
const tables = manifest.requiredSchema.tables;
const doorSource = readFileSync(new URL("./door.ts", import.meta.url), "utf8");

const ofType = (type: string) =>
  Object.fromEntries(
    tables.flatMap((t) => {
      const columns = t.columns.filter((c) => c.type === type).map((c) => c.ref);
      return columns.length === 0 ? [] : [[t.ref, columns] as const];
    }),
  );

describe("the door and the manifest", () => {
  it("names every table of the manifest", () => {
    const named = doorSource.slice(doorSource.indexOf("export type Table"), doorSource.indexOf("export type OwnTable")).match(/"(\w+)"/g)?.map((n) => n.slice(1, -1)) ?? [];
    expect(named).toEqual(tables.map((t) => t.ref));
    expect(named).toHaveLength(43);
  });

  it("knows every moment, day and yes/no column", () => {
    expect(MOMENTS).toEqual(ofType("timestamptz"));
    expect(DAYS).toEqual(ofType("date"));
    expect(YES_NO).toEqual(ofType("bool"));
  });

  it("lets no leave table be written through /data", () => {
    const own = doorSource.slice(doorSource.indexOf("export type OwnTable"), doorSource.indexOf("export type Action"));
    for (const table of ["leave_requests", "leave_days", "leave_lots", "leave_entries", "sick_records", "notices", "expiry_notices", "covers"]) expect(own).not.toContain(`"${table}"`);
  });
});
