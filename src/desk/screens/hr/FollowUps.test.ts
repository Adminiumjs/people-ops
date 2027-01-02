import { describe, expect, it } from "vitest";

import { figuresOf } from "./start/reads.ts";
import { askedDayOf, coverIdOf, coveringOf, lineIdOf, needsLook, owedOf, peopleOf, lostLeaveOf, stillOffOf, waitedOf } from "./followups/model.ts";

const employees = [
  { id: 1, name: "Bob Real", user_id: "u-bob" },
  { id: 2, name: "Mia Real", user_id: "u-mia" },
  { id: 3, name: "Hana Real", user_id: "u-hana" },
  { id: 4, name: "Carl Real", user_id: "u-carl" },
  { id: 5, name: "Rex Real", user_id: null },
];
const p = peopleOf(employees);
const notice = (id: number, kind: string, more: Record<string, unknown>) => ({ id, kind, employee_id: 1, person_user_id: "u-hana", request_id: null, post_key: "", at: "2026-11-18T06:00:12.000Z", ...more });

describe("follow-ups", () => {
  it("reads the keys the job writes", () => {
    expect(askedDayOf("still-off:12@2026-11-17:-:7:yours")).toBe("2026-11-17");
    expect(coverIdOf("covering:cover-9:-:u-carl:cover")).toBe("9");
    expect(lineIdOf("days-owed:leaving-31:-:5:yours")).toBe("31");
    expect([askedDayOf("x"), coverIdOf("x"), lineIdOf("x")]).toEqual([null, null, null]);
  });

  it("lists each request still waiting once, with everyone told it waited (M03)", () => {
    const requests = [
      { id: 10, employee_id: 1, status: "pending", first_day: "2026-12-14", last_day: "2026-12-15", asked_at: "2026-11-13T10:00:00Z" },
      { id: 11, employee_id: 1, status: "approved", first_day: "2026-12-20", last_day: "2026-12-20", asked_at: "2026-11-13T10:00:00Z" },
    ];
    const notices = [notice(1, "waited", { request_id: 10 }), notice(2, "waited", { request_id: 10, person_user_id: "u-carl", at: "2026-11-18T06:00:13.000Z" }), notice(3, "waited", { request_id: 11 }), notice(4, "asked", { request_id: 10 })];
    expect(waitedOf(notices, requests, p)).toEqual([{ requestId: "10", person: "Bob Real", first: "2026-12-14", last: "2026-12-15", askedAt: "2026-11-13T10:00:00Z", wentUpAt: "2026-11-18T06:00:12.000Z", told: ["Hana Real", "Carl Real"] }]);
  });

  it("says whether a person asked 'still off?' has answered (M11)", () => {
    const requests = [
      { id: 20, employee_id: 1, status: "reported", first_day: "2026-11-16", last_day: "2026-11-17" },
      { id: 21, employee_id: 2, status: "reported", first_day: "2026-11-12", last_day: "2026-11-19" },
      { id: 22, employee_id: 4, status: "closed", first_day: "2026-11-10", last_day: "2026-11-12" },
    ];
    const notices = [
      notice(1, "still-off", { request_id: 20, post_key: "still-off:20@2026-11-17:-:1:yours" }),
      notice(2, "still-off", { request_id: 21, post_key: "still-off:21@2026-11-13:-:2:yours", at: "2026-11-14T06:00:00Z" }),
      notice(3, "still-off", { request_id: 22, post_key: "still-off:22@2026-11-12:-:4:yours", at: "2026-11-13T06:00:00Z" }),
    ];
    expect(stillOffOf(notices, requests, p).map((s) => [s.person, s.askedAbout, s.state, s.lastNow])).toEqual([
      ["Bob Real", "2026-11-17", "unanswered", "2026-11-17"],
      ["Mia Real", "2026-11-13", "extended", "2026-11-19"],
      ["Carl Real", "2026-11-12", "back", "2026-11-12"],
    ]);
  });

  it("shows covers running, starting today or within the week, and when the cover was told (M12)", () => {
    const covers = [
      { id: 9, for_user_id: "u-mia", cover_user_id: "u-carl", from_day: "2026-11-18", to_day: "2026-11-20" },
      { id: 8, for_user_id: "u-mia", cover_user_id: "u-bob", from_day: "2026-11-23", to_day: "2026-11-24" },
      { id: 7, for_user_id: "u-mia", cover_user_id: "u-bob", from_day: "2026-12-07", to_day: "2026-12-08" },
      { id: 6, for_user_id: "u-hana", cover_user_id: "u-carl", from_day: "2026-11-10", to_day: "2026-11-17" },
    ];
    const notices = [notice(1, "covering", { post_key: "covering:cover-9:-:u-carl:cover", person_user_id: "u-carl" })];
    expect(coveringOf(covers, notices, p, "2026-11-18").map((c) => [c.cover, c.forName, c.when, c.toldAt])).toEqual([
      ["Carl Real", "Mia Real", "today", "2026-11-18T06:00:12.000Z"],
      ["Bob Real", "Mia Real", "soon", null],
    ]);
  });

  it("lists the sick reports that fell on booked days nobody gave back, never the reader's own (LV1)", () => {
    const day = (id: number, employee_id: number, on: string, returned_at: string | null = null) => ({ id, employee_id, day: on, state: "displaced", returned_at });
    const reports = [
      { id: 50, employee_id: 1, status: "closed", first_day: "2026-11-09", last_day: "2026-11-11" },
      { id: 51, employee_id: 3, status: "reported", first_day: "2026-11-16", last_day: "2026-11-17" },
      { id: 52, employee_id: 2, status: "withdrawn", first_day: "2026-11-16", last_day: "2026-11-17" },
    ];
    const days = [day(1, 1, "2026-11-10"), day(2, 1, "2026-11-10"), day(3, 1, "2026-11-11", "2026-11-12T09:00:00Z"), day(4, 1, "2026-11-20"), day(5, 3, "2026-11-16"), day(6, 2, "2026-11-16")];
    expect(lostLeaveOf(days, reports, p, "u-hana")).toEqual([{ requestId: "50", person: "Bob Real", days: ["2026-11-10"] }]);
    expect(lostLeaveOf(days, reports, p, "u-carl").map((one) => one.requestId)).toEqual(["51", "50"]);
  });

  it("gives a leaver's annual figure from the run line and how the e-mail went (M17)", () => {
    const lines = [{ id: 31, figures: JSON.stringify({ lastDay: "2026-11-18", statement: [{ code: "toil", difference: 1000 }, { code: "annual", difference: 2500 }] }) }];
    const notices = [notice(5, "days-owed", { employee_id: 5, person_user_id: null, post_key: "days-owed:leaving-31:-:5:yours" })];
    const outbox = [{ id: 40, notice_id: 5, status: "failed" }];
    const owed = owedOf(notices, lines, outbox, p, figuresOf);
    expect(owed).toEqual([{ noticeId: "5", person: "Rex Real", lastDay: "2026-11-18", difference: 2500, toldAt: "2026-11-18T06:00:12.000Z", mail: "failed" }]);
    expect(owedOf(notices, [], [], p, figuresOf)[0]).toMatchObject({ lastDay: null, difference: null, mail: "none" });
    expect(needsLook({ waited: [], stillOff: [], lost: [], covering: [], owed })).toBe(1);
  });
});
