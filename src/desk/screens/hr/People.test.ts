/**
 * People and Add a person (D18, D22), as pure answers: what a row reads as,
 * how the list filters and nests, and what the one tree create sends. The
 * routes themselves are proved in `contract/hr-people.contract.test.ts`.
 */
import { describe, expect, it } from "vitest";

import { makeHr, type HrWire, type PersonAccess } from "../../hr/door.ts";
import { makeDeskT } from "../../i18n/index.ts";
import { ApiError, type Row } from "../../wire.ts";
import { actReasonKey, addedOf, EMPTY_PERSON, filtered, inviteReasonKey, missingOf, NO_FILTER, orgTree, peopleFrom, slipOf, suggestSignInName, treeOf, whyKey, type Org } from "./people/model.ts";
import { pastMatches } from "./people/reads.ts";

const row = (id: string | number, more: Record<string, unknown>): Row => ({ id, ...more });
const org: Org = {
  departments: [row(1, { name: "Workshop" }), row(2, { name: "People" })],
  positions: [row(10, { name: "Maker", department_id: 1 }), row(11, { name: "HR Lead", department_id: 2 })],
  locations: [row(100, { name: "Sheffield" }), row(101, { name: "Hamburg" })],
  patterns: [row(7, { name: "Full time", share: 1000 }), row(8, { name: "Three days", share: 600 })],
};
const employees = [
  row(1, { name: "Priya Nair", position_id: 11, location_id: 100, manager_id: null }),
  row(2, { name: "Jonas Wilde", position_id: 10, location_id: 101, manager_id: 1, work_email: "jonas@foundry.example" }),
  row(3, { name: "Ana Lopez", preferred_name: "Annie", position_id: 10, location_id: 100, manager_id: 2 }),
  row(4, { name: "Old Hand", position_id: 10, location_id: 100, manager_id: 2, left_on: "2025-06-30" }),
];
const employment = [row(1, { employee_id: 1, status: "active", start_date: "2020-01-06" }), row(2, { employee_id: 2, status: "active" }), row(3, { employee_id: 3, status: "joining", start_date: "2026-12-01" }), row(4, { employee_id: 4, status: "left" })];
const access: PersonAccess[] = [{ row: "3", state: "invited", signInName: "ana.lopez", linkLive: true, linkExpiresAt: 1, mayIssue: true }];

describe("People as HR reads it (D18)", () => {
  const people = peopleFrom(employees, employment, org, access);

  it("joins each person to their team, place, manager, status and account", () => {
    const ana = people.find((p) => p.id === "3")!;
    expect(ana).toMatchObject({ name: "Ana Lopez", first: "Annie", position: "Maker", department: "Workshop", location: "Sheffield", manager: "Jonas Wilde", status: "joining", started: "2026-12-01", access: { state: "invited" } });
    expect(people.find((p) => p.id === "1")).toMatchObject({ first: "Priya", manager: null, access: null, email: null });
    expect(people.map((p) => p.name)).toEqual(["Ana Lopez", "Jonas Wilde", "Old Hand", "Priya Nair"]);
  });

  it("filters by team, place and status, and all three at once", () => {
    expect(filtered(people, NO_FILTER)).toHaveLength(4);
    expect(filtered(people, { ...NO_FILTER, team: "2" }).map((p) => p.id)).toEqual(["1"]);
    expect(filtered(people, { ...NO_FILTER, place: "101" }).map((p) => p.id)).toEqual(["2"]);
    expect(filtered(people, { team: "1", place: "100", status: "joining" }).map((p) => p.id)).toEqual(["3"]);
  });

  it("nests the organisation under whoever has no manager, with each person's reports counted", () => {
    expect(orgTree(people).map(({ person, depth, reports }) => [person.id, depth, reports])).toEqual([
      ["1", 0, 1],
      ["2", 1, 2],
      ["3", 2, 0],
      ["4", 2, 0],
    ]);
  });

  it("finds only people who have left, and only from two letters", () => {
    expect(pastMatches(people, "o")).toEqual([]);
    expect(pastMatches(people, "ha").map((p) => p.id)).toEqual(["4"]);
    expect(pastMatches(people, "an").map((p) => p.id)).toEqual(["4"]);
  });

  it("says why a link can't be issued, in words, with an unknown reason as the general one", () => {
    expect(whyKey(undefined)).toBeNull();
    expect(whyKey("SUSPENDED")).toBe("people.why.suspended");
    expect(whyKey("ACCESS_ENDED")).toBe("people.why.ended");
    expect(whyKey("PEOPLE_ASK_ROLES_MANAGER")).toBe("people.why.askRoles");
    expect(whyKey("SOMETHING_NEW")).toBe("people.why.askRoles");
    expect(inviteReasonKey("SIGN_IN_NAME_TAKEN")).toBe("people.refused.nameTaken");
    expect(inviteReasonKey(undefined)).toBe("people.refused.other");
  });
});

describe("the refusals of S51 and S52, in words", () => {
  it("says a mailbox gets mail, mail is off, or the address is another account's, on an invitation and on a new link", () => {
    for (const key of [inviteReasonKey, actReasonKey]) {
      expect(key("HAS_MAILBOX")).toBe("people.refused.hasMailbox");
      expect(key("MAIL_OFF")).toBe("people.refused.mailOff");
      expect(key("ADDRESS_ON_ANOTHER_ACCOUNT")).toBe("people.refused.addressTaken");
    }
    const t = makeDeskT("en-US");
    expect(t("people.refused.hasMailbox")).toMatch(/by e-mail.*no mailbox/);
    expect(t("people.refused.mailOff")).toMatch(/Mail isn't set up/);
    expect(new Set(["de-DE", "ar-EG", "zh-CN"].map((tag) => makeDeskT(tag as "de-DE")("people.refused.mailOff"))).size).toBe(3);
  });

  it("refuses every line of an invitation the server refused whole (409 HAS_MAILBOX), and nothing else", async () => {
    const sent: unknown[] = [];
    const wire = {
      send: (_method: string, path: string, body: { rows: { row: string }[] }) => {
        sent.push(path);
        if (body.rows.some((r) => r.row === "2")) return Promise.reject(new ApiError(409, "CONFLICT", "This person has a mailbox.", { reason: "HAS_MAILBOX" }));
        return Promise.resolve({ results: body.rows.map((r) => ({ row: r.row, outcome: "invited" })) });
      },
    } as unknown as HrWire;
    const hr = makeHr(wire);
    expect(await hr.invite([{ row: "1", deliver: "mail" }, { row: "2", deliver: "slip", signInName: "two" }])).toEqual([
      { row: "1", outcome: "refused", reason: "HAS_MAILBOX" },
      { row: "2", outcome: "refused", reason: "HAS_MAILBOX" },
    ]);
    expect(await hr.invite([{ row: "1", deliver: "mail" }])).toEqual([{ row: "1", outcome: "invited" }]);
    // Anything else is no refusal of the lines: it is thrown, as before.
    const failing = makeHr({ send: () => Promise.reject(new ApiError(500, "INTERNAL", "boom")) } as unknown as HrWire);
    await expect(failing.invite([{ row: "1" }])).rejects.toThrow("boom");
  });
});

describe("Add a person (D22)", () => {
  it("makes a sign-in name from the name, which HR may change", () => {
    expect(suggestSignInName("Zoë", "Ó Briain")).toBe("zoe.obriain");
    expect(suggestSignInName("  Ana ", "Lopez-Ruiz")).toBe("ana.lopezruiz");
    expect(suggestSignInName("", "")).toBe("");
  });

  it("asks for what a complete person needs before it sends anything", () => {
    expect(missingOf(EMPTY_PERSON)).toEqual(["first", "last", "email", "start", "positionId", "locationId", "patternId"]);
    expect(missingOf({ ...EMPTY_PERSON, noMailbox: true })).toContain("signInName");
    const whole = { ...EMPTY_PERSON, first: "Ana", last: "Lopez", email: "ana@x.example", start: "2026-12-01", positionId: "10", locationId: "100", patternId: "8" };
    expect(missingOf(whole)).toEqual([]);
  });

  it("sends one tree: the person, their employment, first terms and an empty private row", () => {
    const p = { ...EMPTY_PERSON, first: " Ana ", last: "Lopez", email: "ana@x.example", start: "2026-12-01", positionId: "10", locationId: "100", patternId: "8", managerId: "2" };
    expect(treeOf(p, org, "2026-11-17")).toEqual({
      values: { name: "Ana Lopez", preferred_name: "Ana", work_email: "ana@x.example", position_id: "10", location_id: "100", manager_id: "2", listed: true },
      children: {
        employment: [{ start_date: "2026-12-01", status: "joining" }],
        employment_terms: [{ valid_from: "2026-12-01", pattern_id: "8", share: 600, location_id: "100" }],
        employee_private: [{}],
      },
    });
    // From the first day on: active. With no mailbox: no address, and no manager is a null.
    const today = treeOf({ ...p, noMailbox: true, managerId: "", start: "2026-11-17" }, org, "2026-11-17");
    expect(today.values).not.toHaveProperty("work_email");
    expect(today.values.manager_id).toBeNull();
    expect(today.children.employment[0]!.status).toBe("active");
  });

  it("reads an invitation's outcome as the screen says it", () => {
    expect(addedOf({ row: "1", outcome: "invited", emailSent: true })).toEqual({ kind: "invited", mailed: true });
    expect(addedOf({ row: "1", outcome: "confirm-sent" })).toEqual({ kind: "confirm-sent" });
    expect(addedOf({ row: "1", outcome: "refused", reason: "SIGN_IN_NAME_TAKEN", suggestion: "ana.lopez2" })).toEqual({ kind: "refused", reason: "people.refused.nameTaken", suggestion: "ana.lopez2" });
    expect(addedOf(undefined)).toMatchObject({ kind: "refused" });
  });

  it("keeps a slip only when the door handed one out", () => {
    expect(slipOf({ id: 3, name: "Ana Lopez" }, "ana.lopez", { slip: { token: "t", short: "ABCD-EFGH", expiresAt: 5 } })).toEqual({ row: "3", name: "Ana Lopez", signInName: "ana.lopez", slip: { token: "t", short: "ABCD-EFGH", expiresAt: 5 } });
    expect(slipOf({ id: 3, name: "Ana Lopez" }, null, {})).toBeNull();
  });
});

describe("People's words", () => {
  it("counts people and places in each language's plural", () => {
    const en = makeDeskT("en-US");
    expect(en("people.sub", { places: en("people.places", {}, 3) }, 48)).toBe("48 people in 3 places");
    expect(en("people.hr.count", { shown: 1 }, 1)).toBe("1 of 1 person");
    const cs = makeDeskT("cs-CZ");
    expect(cs("people.reports", {}, 3)).toBe("3 podřízení");
    const ar = makeDeskT("ar-EG");
    expect(ar("people.reports", {}, 2)).toBe("مرؤوسان");
  });
});
