/**
 * Me, Documents, What this app records and My first weeks, E37-E40: only what
 * changed is sent, with what the row showed; a policy is read once, never
 * "accepted"; a person ticks only their own tasks.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { DeskProvider } from "../env.tsx";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import type { Row } from "../wire.ts";
import { DocumentsView, FirstView, RecordsView } from "./Documents.tsx";
import { changedDetails, fileUrl, isMine, policyCards, readDocs, readFirst, taskGroups } from "./me/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const door = (viewer: string) => new FakeDoor({ world, viewer });
const words = (node: ReactNode, viewer = "maya") =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: door(viewer) }}>{node}</DeskProvider>
    </I18nProvider>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .replace(/ ([,.])/g, "$1")
    .trim();
const meOf = async (viewer: string) => {
  const s = await door(viewer).standing();
  if (s.state !== "linked") throw new Error("unlinked");
  return s.me;
};

describe("E37: my details", () => {
  const row: Row = { id: 5, phone: "+49 40 5550 105", home_address: "Elbchaussee 1", emergency_relation: "Parent", emergency_phone: "+49 40 5550 305", personal_email: null };

  it("sends only what changed, with what the row showed, and a blank as nothing", () => {
    expect(changedDetails(row, { phone: "+49 40 5550 105", home_address: " Elbchaussee 2 ", personal_email: "" })).toEqual({ values: { home_address: "Elbchaussee 2" }, seen: { home_address: "Elbchaussee 1" } });
    expect(changedDetails(row, { emergency_phone: "" })).toEqual({ values: { emergency_phone: null }, seen: { emergency_phone: "+49 40 5550 305" } });
    expect(changedDetails(row, {})).toEqual({ values: {}, seen: {} });
  });

  it("keeps the emergency contact as two fields (P1b-F26)", () => {
    expect(Object.keys(changedDetails(row, { emergency_relation: "Sister", emergency_phone: "+49 1" }).values)).toEqual(["emergency_relation", "emergency_phone"]);
  });
});

describe("E38: documents and policies", () => {
  it("lists the person's own documents and every published policy (S36)", async () => {
    const docs = await readDocs(door("felix"), await meOf("felix"));
    expect(docs.policies.map((p) => p.title).sort()).toEqual(world.handbook.map((h) => h.title).sort());
    const shown = words(<DocumentsView docs={docs} />, "felix");
    expect(shown).toContain("Policies to read");
    expect(shown).not.toMatch(/accepted|signed/i);
  });

  it("an unread policy has the button; a read one its stamp from the receipt (P1b-F30)", () => {
    const versions: Row[] = [{ id: "v3", handbook_id: "h", version: 3, state: "published", published_on: "2026-11-09", summary: "Booking rules." }];
    const books: Row[] = [{ id: "h", title: "Time off policy" }];
    const unread = policyCards([{ id: "r1", version_id: "v3", state: "unread", read_at: null }], versions, books);
    expect(words(<DocumentsView docs={{ documents: [], policies: unread }} />)).toContain("I've read this");
    const read = policyCards([{ id: "r1", version_id: "v3", state: "read", read_at: "2026-11-14T10:00:00Z" }], versions, books);
    const shown = words(<DocumentsView docs={{ documents: [], policies: read }} />);
    expect(shown).toContain("Read on Sat 14 Nov, version 3");
    expect(shown).toContain("No documents yet.");
  });

  it("shows the newest published version of every policy, with no button where nobody asked (S36)", () => {
    const versions: Row[] = [
      { id: "v2", handbook_id: "h", version: 2, state: "published", published_on: "2026-01-09" },
      { id: "v3", handbook_id: "h", version: 3, state: "published", published_on: "2026-11-09" },
      { id: "v4", handbook_id: "h", version: 4, state: "draft" },
      { id: "s1", handbook_id: "s", version: 1, state: "published", published_on: "2025-03-01" },
    ];
    const books: Row[] = [{ id: "h", title: "Time off policy" }, { id: "s", title: "Workshop safety rules" }];
    // A receipt for an older version asks nothing of the newest.
    const cards = policyCards([{ id: "r1", version_id: "v2", state: "unread" }], versions, books);
    expect(cards.map((c) => [c.title, c.version, c.receipt])).toEqual([["Time off policy", 3, null], ["Workshop safety rules", 1, null]]);
    expect(words(<DocumentsView docs={{ documents: [], policies: cards }} />)).not.toContain("I've read this");
  });

  it("opens a file through Adminium's file door: the stored URL or a bare id, and nothing else (S36)", () => {
    const id = "file_01M7VVVW3R0PNECDNFCQ1P5PFY";
    expect(fileUrl(`/api/v1/files/${id}/content`)).toBe(`/api/v1/files/${id}/content`);
    expect(fileUrl(`https://people.example/api/v1/files/${id}/content`)).toBe(`/api/v1/files/${id}/content`);
    expect(fileUrl(id)).toBe(`/api/v1/files/${id}/content`);
    expect(fileUrl("https://elsewhere.example/a.pdf")).toBeNull();
    expect(fileUrl("f_1")).toBeNull();
    expect(fileUrl(null)).toBeNull();
  });
});

describe("E39: what this app records", () => {
  it("without the server's statement, guesses no periods or readers, and says the one thing always true", () => {
    const shown = words(<RecordsView statement={null} />);
    expect(shown).toContain("The person who runs this server can technically open everything.");
    expect(shown).toContain("appears here once");
    expect(shown).not.toContain("Ask HR for the period");
  });

  it("with it (S24 e), shows each record with the server's own words for who sees it and how long", () => {
    const statement = {
      app: "hr",
      name: "People Ops",
      locale: "en-US",
      at: "2026-11-28T09:00:00.000Z",
      classes: [],
      tables: [{ ref: "leave_requests", label: "Your time off", words: { readers: "You, your manager and HR.", keep: "Six years after the year it ends.", notes: ["Colleagues see only Away."] } }],
      server: [{ key: "sign-ins", words: { what: "Sign-ins", readers: "You and the operator.", keep: "30 days." } }],
      always: [{ key: "operator", text: "The operator can open everything, and every opening of a private file is logged." }],
    };
    const shown = words(<RecordsView statement={statement} />);
    for (const said of ["Your time off", "Who sees it", "You, your manager and HR.", "How long", "Six years after the year it ends.", "Colleagues see only Away.", "Kept by Adminium itself", "Sign-ins", "30 days.", "every opening of a private file is logged"]) expect(shown).toContain(said);
    // The server's always-true lines replace the desk's own.
    expect(shown).not.toContain("can technically open everything");
    expect(shown).not.toContain("appears here once");
  });
});

describe("E40: my first weeks", () => {
  it("Noa: the tasks shown so far, grouped, and her buddy", async () => {
    const first = await readFirst(door("noa"), await meOf("noa"));
    expect(first.list).not.toBeNull();
    expect(first.buddy?.["name"]).toBe("Rosa Delgado");
    expect(taskGroups(first.tasks).length).toBeGreaterThan(0);
    const shown = words(<FirstView first={first} onTicked={() => {}} />, "noa");
    expect(shown).toContain("Your buddy");
    // The ring counts only what is shown, and says so (P1b-F31; the rest isn't readable before its day).
    expect(shown).toMatch(/\d+ of \d+ shown so far are done/);
  });

  it("a task is the person's to tick only when it is assigned to them (P1b-F34)", () => {
    expect(isMine({ id: 1, assignee_user_id: "user-noa" }, "user-noa")).toBe(true);
    expect(isMine({ id: 1, assignee_user_id: "user-rosa" }, "user-noa")).toBe(false);
    expect(isMine({ id: 1, assignee_user_id: "user-noa" }, null)).toBe(false);
  });
});
