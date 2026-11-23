/**
 * What the desk draws for each answer about who is signed in. A person with no
 * row, and a read that failed, each get their own screen, and neither shows a
 * menu, a name or a figure.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { DeskApp } from "./DeskApp.tsx";
import type { DeskDoor, DeskRole, Me } from "./door.ts";
import { DeskProvider } from "./env.tsx";
import type { DeskState, Session, View } from "./store.ts";

const shown = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
// A server render reads a store's first state, so the state under test is handed to the screen here.
vi.mock("./store.ts", async (original) => {
  const real = await original<typeof import("./store.ts")>();
  const useDesk = Object.assign((pick: (s: DeskState) => unknown) => pick({ ...real.useDesk.getState(), ...shown.state } as DeskState), real.useDesk);
  return { ...real, useDesk };
});

const NOW = Date.parse("2026-11-17T09:40:00Z");
const maya: Me = {
  employee: { id: 7, name: "Maya Torres", tint: "#b0836a" },
  employment: { id: 1, start_date: "2022-04-19" },
  location: { id: 2, name: "Hamburg", time_zone: "Europe/Berlin" },
  position: { id: 3, name: "Industrial Designer" },
  zone: "Europe/Berlin",
  company: "Foundry",
};
const noa: Me = { ...maya, employee: { id: 8, name: "Noa Lindqvist" }, employment: { id: 2, start_date: "2026-11-23" }, location: { id: 1, name: "Sheffield", time_zone: "Europe/London" }, position: { id: 4, name: "Junior Fabricator" }, zone: "Europe/London" };

const door = (roles: DeskRole[]) =>
  ({
    who: () => ({ id: "u1", name: "Account name", email: "a@foundry.example", roles, can: () => true }),
    facts: () => ({ zone: "Europe/London", connectionId: "c1", appName: "People Ops", addOns: [], modules: null }),
    now: () => NOW,
  }) as unknown as DeskDoor;

const drawn = (session: Session, roles: DeskRole[] = ["employee"], view: View | null = null) => {
  shown.state = { session, view };
  return renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: door(roles) }}>
        <DeskApp />
      </DeskProvider>
    </I18nProvider>,
  ).replace(/<!-- -->/g, "");
};

describe("before the person is known", () => {
  it("shows a loading state, and no menu", () => {
    const html = drawn({ kind: "loading" });
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("pd-side");
  });

  it("E05: says the account isn't linked, offers sign out, and shows no chrome", () => {
    const html = drawn({ kind: "unlinked" });
    expect(html).toContain("isn&#x27;t linked to a person yet");
    expect(html).toContain("Ask HR.");
    expect(html).toContain("Sign out");
    expect(html).not.toContain("pd-side");
    expect(html).not.toContain('class="pd-bar"');
  });

  it("E06: says it can't reach People Ops and shows nothing else", () => {
    const html = drawn({ kind: "failed", retrying: false, stillOff: false });
    expect(html).toContain("can&#x27;t reach People Ops");
    expect(html).toContain("Try again");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("pd-side");
    expect(html).not.toContain("Maya");
    expect(html).not.toContain("Foundry");
  });

  it("E06: while trying again the button says so and can't be pressed twice", () => {
    const html = drawn({ kind: "failed", retrying: true, stillOff: false });
    expect(html).toContain("Trying again");
    expect(html).toMatch(/<button[^>]*disabled/);
  });

  it("E06: says it keeps trying after a press came back empty", () => {
    expect(drawn({ kind: "failed", retrying: false, stillOff: true })).toContain("We keep trying in the background");
  });
});

describe("the chrome", () => {
  it("draws the brand, the five items, the person and the top line on their own clock", () => {
    const html = drawn({ kind: "ready", me: maya });
    expect(html).toContain("Foundry People");
    for (const label of ["Home", "Time off", "Calendar", "People", "Me"]) expect(html).toContain(`>${label}<`);
    expect(html).toContain("Maya Torres");
    expect(html).toContain("Industrial Designer");
    expect(html).toContain("Tue 17 Nov 2026");
    expect(html).toContain("Hamburg");
    expect(html).not.toContain("Approvals");
  });

  it("gives a joiner three items and lands them on My first weeks", () => {
    const html = drawn({ kind: "ready", me: noa }, ["starter"]);
    expect(html).toContain("My first weeks");
    expect(html).toContain("Documents");
    for (const label of ["Time off", "Calendar", "People"]) expect(html).not.toContain(`>${label}<`);
    expect(html).not.toContain("You can&#x27;t open this page");
  });
});

describe("a page that can't be opened", () => {
  it("E07: tells an employee to ask HR", () => {
    const html = drawn({ kind: "ready", me: maya }, ["employee"], "approvals");
    expect(html).toContain("You can&#x27;t open this page");
    expect(html).toContain("ask HR");
    expect(html).toContain("Back to Home");
  });

  it("E07: tells a joiner it opens on their first day, with the date, and sends them to My first weeks (P1a-F22)", () => {
    const html = drawn({ kind: "ready", me: noa }, ["starter"], "home");
    expect(html).toContain("This page opens on your first day");
    expect(html).toContain("You start on Mon 23 Nov 2026");
    expect(html).toContain("Open My first weeks");
    expect(html).not.toContain("ask HR");
    expect(html).not.toContain("Back to Home");
  });

  it("E08: says the page clocked out, with its 404", () => {
    const html = drawn({ kind: "ready", me: maya }, ["employee"], "notfound");
    expect(html).toContain("404");
    expect(html).toContain("This page clocked out");
    expect(html).toContain("Back to Home");
  });

  it("E08: gives a joiner a way back that exists", () => {
    const html = drawn({ kind: "ready", me: noa }, ["starter"], "notfound");
    expect(html).toContain("Open My first weeks");
    expect(html).not.toContain("Back to Home");
  });
});
