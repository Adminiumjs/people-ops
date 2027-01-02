/** The types of leave a company starts with, and adding them where there are none. */
import { describe, expect, it } from "vitest";

import { LEAVE_TYPES } from "../../../../leave-types.ts";
import { buildManifest } from "../../../../manifest/build.ts";
import { WORLD } from "../../../../sample/foundry.ts";
import type { DeskDoor } from "../../../door.ts";
import { addMissingTypes, missingTypes } from "./types.ts";

function doorWith(rows: { id: number; code: string }[], refuse?: string) {
  const made: unknown[] = [];
  const create = (table: string, values: { code: string }) => {
    if (values.code === refuse) return Promise.resolve({ ok: false, refusal: { status: 403, code: "FORBIDDEN", message: "", details: null } });
    made.push([table, values.code]);
    return Promise.resolve({ ok: true, value: { id: 9, ...values } });
  };
  return { door: { rows: () => Promise.resolve(rows), hr: { create } } as unknown as DeskDoor, made };
}

describe("the types of leave", () => {
  it("come with the install, each under the label the sample's rows name", () => {
    const seeds = (buildManifest() as { seeds: { table: string; rows: Record<string, unknown>[] }[] }).seeds.find((s) => s.table === "leave_types")!;
    expect(seeds.rows.map((r) => [r["@label"], r["code"]])).toEqual(["annual", "sick", "parental", "unpaid", "toil"].map((code) => [`type:${code}`, code]));
  });

  it("are the ones the sample company counts by", () => {
    const sample = WORLD.types.map((t) => [t["id"], t["name"], t["short"], t["icon"], t["color"], t["kind"], t["visibility"], t["reasonField"]]);
    expect(LEAVE_TYPES.map((t) => [t.code, t.name, t.short_name, t.icon, t.color, t.kind, t.visibility, t.asks_reason])).toEqual(sample);
  });

  it("are added where a company has none, and only the missing ones", async () => {
    const none = doorWith([]);
    expect(await addMissingTypes(none.door)).toBeNull();
    expect(none.made).toEqual(LEAVE_TYPES.map((t) => ["leave_types", t.code]));
    const some = doorWith([{ id: 1, code: "annual" }, { id: 2, code: "sick" }, { id: 3, code: "toil" }]);
    expect(missingTypes([{ id: 1, code: "annual" }] as never).map((t) => t.code)).toEqual(["sick", "parental", "unpaid", "toil"]);
    await addMissingTypes(some.door);
    expect(some.made).toEqual([["leave_types", "parental"], ["leave_types", "unpaid"]]);
  });

  it("go on past one that somebody else added at the same moment", async () => {
    const rows = [{ id: 1, code: "annual" }, { id: 2, code: "sick" }, { id: 3, code: "toil" }];
    const made: string[] = [];
    const create = (_table: string, values: { code: string }) => {
      if (values.code !== "parental") return Promise.resolve({ ok: true, value: made.push(values.code) });
      rows.push({ id: 4, code: "parental" });
      return Promise.resolve({ ok: false, refusal: { status: 409, code: "UNIQUE_VIOLATION", message: "", details: null } });
    };
    expect(await addMissingTypes({ rows: () => Promise.resolve([...rows]), hr: { create } } as unknown as DeskDoor)).toBeNull();
    expect(made).toEqual(["unpaid"]);
  });

  it("say so when one is refused", async () => {
    const out = await addMissingTypes(doorWith([], "parental").door);
    expect(out).toMatchObject({ ok: false, refusal: { code: "FORBIDDEN" } });
  });
});
