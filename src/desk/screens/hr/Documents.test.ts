/** Company documents (D33, D34) and the handbook as a starter reads it (S25), as pure answers; and HR's door for them. */
import { describe, expect, it } from "vitest";

import { makeHr, type HrWire } from "../../hr/door.ts";
import type { Row } from "../../wire.ts";
import { audienceOf, confidentialOf, confidentialProblems, fileHref, firstToShow, NEW_POLICY, notAsked, policiesOf, publishedOf, publishProblems, readersOf, slugFor } from "./documents/model.ts";

const row = (id: number, more: Record<string, unknown>): Row => ({ id, ...more });
const FILE = "file_01JQ4ZK8Y2M3N4P5Q6R7S8T9VW";

const people = [row(1, { name: "Alice Real", position_id: 1 }), row(2, { name: "Bob Real", position_id: 2 }), row(3, { name: "Carl Real", position_id: 1, tint: "#123456" })];
const readers = readersOf(people, [row(1, { department_id: 1 }), row(2, { department_id: 2 })], [row(1, { name: "Workshop" }), row(2, { name: "Design" })]);

describe("company documents (D33)", () => {
  it("opens a file only through Adminium's own content address", () => {
    expect(fileHref(FILE)).toBe(`/api/v1/files/${FILE}/content`);
    expect(fileHref(`https://hr.example/api/v1/files/${FILE}/content`)).toBe(`/api/v1/files/${FILE}/content`);
    expect(fileHref("https://elsewhere.example/policy.pdf")).toBeNull();
    expect(fileHref("file_not-a-real-id")).toBeNull();
    expect(fileHref(null)).toBeNull();
  });

  it("shows each policy's newest published version, who was asked and who has read it", () => {
    const out = policiesOf(
      [row(1, { title: "Time off", slug: "time-off" }), row(2, { title: "Safety", slug: "safety" }), row(3, { title: "New one", slug: "new-one" })],
      [
        row(10, { handbook_id: 1, version: 2, state: "published", published_on: "2026-01-05" }),
        row(11, { handbook_id: 1, version: 3, state: "published", published_on: "2026-11-09", summary: "Christmas", file: FILE }),
        row(12, { handbook_id: 1, version: 4, state: "draft" }),
        row(20, { handbook_id: 2, version: 5, state: "published", published_on: "2026-02-02" }),
        row(30, { handbook_id: 3, version: 1, state: "draft" }),
      ],
      [row(1, { version_id: 11, employee_id: 1, state: "read" }), row(2, { version_id: 11, employee_id: 3, state: "unread" }), row(3, { version_id: 11, employee_id: 2, state: "unread" }), row(4, { version_id: 10, employee_id: 2, state: "unread" }), row(5, { version_id: 20, employee_id: 1, state: "read" })],
      readers,
    );
    expect(out.map((p) => p.title)).toEqual(["Time off", "Safety", "New one"]);
    const [timeOff, safety, fresh] = out;
    expect(timeOff).toMatchObject({ latest: { id: 11, version: 3, summary: "Christmas", publishedOn: "2026-11-09", href: `/api/v1/files/${FILE}/content` }, draft: { id: 12, version: 4 }, next: 5, audience: 3, read: 1 });
    // Version 2's unread receipt is not counted: only the newest version is asked about.
    expect(timeOff!.waiting.map((w) => [w.name, w.team])).toEqual([["Bob Real", "Design"], ["Carl Real", "Workshop"]]);
    expect(safety).toMatchObject({ draft: null, next: 6, audience: 1, read: 1, waiting: [] });
    expect(fresh).toMatchObject({ latest: null, draft: { version: 1 }, next: 2, audience: 0 });
    expect(firstToShow(out)?.title).toBe("Time off");
    expect(firstToShow([])).toBeNull();
  });

  it("asks everyone at work from their first day, and never a starter before it, a leaver or a sample person", () => {
    const employment = [
      row(1, { employee_id: 1, status: "active" }),
      row(2, { employee_id: 2, status: "leaving" }),
      row(3, { employee_id: 3, status: "joining", start_date: "2026-12-07" }),
      row(4, { employee_id: 4, status: "joining", start_date: "2026-11-30" }),
      row(5, { employee_id: 5, status: "left" }),
      row(6, { employee_id: 6, status: "active" }),
    ];
    expect(audienceOf(employment, "2026-11-30", new Set(["6"]))).toEqual(["1", "2", "4"]);
    expect(audienceOf(employment, "2026-12-07", new Set())).toEqual(["1", "2", "3", "4", "6"]);
    expect(notAsked(["1", "2", "4"], 11, [row(1, { version_id: 11, employee_id: 1 }), row(2, { version_id: 10, employee_id: 2 })])).toEqual(["2", "4"]);
  });

  it("keys a new policy from its title, and never twice", () => {
    expect(slugFor("Working from home", [])).toBe("working-from-home");
    expect(slugFor("Équipe & sécurité!", [])).toBe("equipe-securite");
    expect(slugFor("Time off", ["time-off", "time-off-2"])).toBe("time-off-3");
    expect(slugFor("سياسة", [])).toBe("policy");
  });

  it("asks for a line on what changed, and a title for a new policy", () => {
    expect(publishProblems({ policy: "1", title: "", summary: "  ", file: null })).toEqual(["summary"]);
    expect(publishProblems({ policy: NEW_POLICY, title: " ", summary: "First", file: null })).toEqual(["title"]);
    expect(publishProblems({ policy: "1", title: "", summary: "Christmas", file: null })).toEqual([]);
  });
});

describe("the confidential area (D34)", () => {
  it("lists the soonest to expire first, warns within 75 days, and those that never expire last", () => {
    const out = confidentialOf(
      [row(1, { employee_id: 1, title: "Right-to-work check", kind: "right-to-work", expires_on: "2028-02-16" }), row(2, { employee_id: 2, title: "Health letter", kind: "medical-letter", expires_on: null, file: FILE }), row(3, { employee_id: 3, title: "Right-to-work check", kind: "right-to-work", expires_on: "2027-01-22" })],
      readers,
      "2026-11-17",
    );
    expect(out.map((d) => [d.person, d.soon, d.href !== null])).toEqual([["Carl Real", true, false], ["Alice Real", false, false], ["Bob Real", false, true]]);
  });

  it("asks who, a title and the file", () => {
    expect(confidentialProblems({ employeeId: "", kind: "right-to-work", title: " ", expiresOn: "", file: null })).toEqual(["person", "title", "file"]);
  });
});

describe("the handbook as a starter reads it (S25)", () => {
  it("is each policy's newest published version, by title", () => {
    const out = publishedOf([row(1, { title: "Time off" }), row(2, { title: "Draft only" }), row(3, { title: "Code of conduct" })], [row(10, { handbook_id: 1, version: 2, state: "published" }), row(11, { handbook_id: 1, version: 3, state: "published" }), row(12, { handbook_id: 2, version: 1, state: "draft" }), row(13, { handbook_id: 3, version: 1, state: "published", file: FILE })]);
    expect(out.map((p) => [p.title, p.version.version, p.version.href !== null])).toEqual([["Code of conduct", 1, true], ["Time off", 3, false]]);
  });
});

describe("HR's door for documents", () => {
  const wire = (calls: { method: string; path: string; body?: unknown; type?: string }[], answer: (path: string, body: unknown) => unknown): HrWire => ({
    connection: async () => "conn_1",
    table: (t) => `hr_${t}`,
    get: async <T,>(path: string) => answer(path, undefined) as T,
    send: async <T,>(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) => (calls.push({ method, path, body }), answer(path, body) as T),
    shaped: (_t, r) => r,
    forget: () => {},
    upload: async <T,>(path: string, body: string | Blob, type?: string) => (calls.push({ method: "UPLOAD", path, body, type }), answer(path, body) as T),
    addOnTable: () => null,
  });

  it("makes many rows one by one, 500 a call, and says which were refused", async () => {
    const calls: { method: string; path: string; body?: unknown }[] = [];
    const hr = makeHr(wire(calls, (_p, body) => ({ results: (body as { creates: unknown[] }).creates.map((_c, i) => (i === 1 ? { index: i, ok: false, error: { code: "NOT_RUN" } } : { index: i, ok: true, data: { id: i } })) })));
    const rows = Array.from({ length: 501 }, (_x, i) => ({ version_id: 11, employee_id: i }));
    const out = await hr.createMany("read_receipts", rows);
    expect(calls.map((c) => [c.method, c.path, (c.body as { creates: unknown[] }).creates.length])).toEqual([["POST", "/api/v1/data/conn_1/hr_read_receipts/one-by-one", 500], ["POST", "/api/v1/data/conn_1/hr_read_receipts/one-by-one", 1]]);
    expect(out.ok && out.value.filter((m) => !m.ok).map((m) => [m.index, m.code])).toEqual([[1, "NOT_RUN"]]);
  });

  it("uploads a file for a column in its own type, and hands back the value the column takes", async () => {
    const calls: { method: string; path: string; type?: string }[] = [];
    const hr = makeHr(wire(calls, () => ({ data: { id: FILE, filename: "rules.pdf" }, ref: `https://hr.example/api/v1/files/${FILE}/content` })));
    const out = await hr.uploadFile("handbook_versions", "file", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "rules.pdf");
    expect(out).toEqual({ ok: true, value: { id: FILE, filename: "rules.pdf", ref: `https://hr.example/api/v1/files/${FILE}/content` } });
    expect(calls[0]).toMatchObject({ method: "UPLOAD", path: "/api/v1/files?filename=rules.pdf&connectionId=conn_1&table=hr_handbook_versions&column=file", type: "application/pdf" });
  });
});
