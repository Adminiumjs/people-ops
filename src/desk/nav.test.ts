/** The menu each person gets, from the roles they hold (plan §4.1). */
import { describe, expect, it } from "vitest";

import { barFor, canOpen, DESK_NAV, firstViewFor, itemEntry, itemIdOf, itemPath, navKind, sectionOf, sidebarFor, staffNavFor } from "./nav.ts";
import { RECORD_ADDRESSES } from "../manifest/rule-mails.ts";
import { switchedOff, typesSwitchedOff } from "./switches.ts";

const labels = (roles: Parameters<typeof barFor>[0]) => barFor(roles).map((v) => DESK_NAV.find((e) => e.view === v)!.id);

describe("the menu by role", () => {
  it("gives an employee five flat items", () => {
    expect(labels(["employee"])).toEqual(["home", "timeoff", "calendar", "people", "me"]);
    expect(sidebarFor(["employee"]).map((g) => g.labelKey)).toEqual(["shell.nav.menu"]);
    expect(sidebarFor(["employee"])[0]!.views).toEqual(["home", "timeoff", "calendar", "people", "me"]);
  });

  it("gives a joiner exactly three, in the comp's order", () => {
    expect(labels(["starter"])).toEqual(["first", "docs", "me"]);
    expect(sidebarFor(["starter"])[0]!.views).toEqual(["first", "docs", "me"]);
    expect(firstViewFor(["starter"])).toBe("first");
    for (const view of ["home", "timeoff", "calendar", "people", "approvals"]) expect(canOpen(view, ["starter"]), view).toBe(false);
    for (const view of ["first", "docs", "me"]) expect(canOpen(view, ["starter"]), view).toBe(true);
  });

  it("gives a manager Approvals on the phone and a My team group", () => {
    expect(labels(["employee", "manager"])).toEqual(["home", "approvals", "timeoff", "calendar", "me"]);
    expect(sidebarFor(["employee", "manager"]).map((g) => g.labelKey)).toEqual(["shell.group.me", "shell.group.team"]);
    expect(sidebarFor(["employee", "manager"])[1]!.views).toEqual(["approvals", "team", "cover"]);
  });

  it("gives HR its bar, and draws no group that has no screens yet", () => {
    expect(labels(["employee", "manager", "hr", "confidential"])).toEqual(["home", "approvals", "people", "calendar", "me"]);
    // HR's Approvals sit under People ops with HR's own screens; My team only for HR who also manage (comp 784-786).
    expect(sidebarFor(["hr"]).map((g) => g.labelKey)).toEqual(["shell.group.me", "shell.group.ops", "shell.group.setup"]);
    expect(sidebarFor(["employee", "manager", "hr"]).map((g) => g.labelKey)).toEqual(["shell.group.me", "shell.group.team", "shell.group.ops", "shell.group.setup"]);
    expect(sidebarFor(["hr"])[1]!.views).toEqual(["approvals", "followups", "addperson", "import", "checklists", "handbook", "reports"]);
  });

  it("does not take a held role for a starter's menu", () => {
    expect(navKind(["starter", "employee"])).toBe("employee");
    expect(navKind(["starter", "manager"])).toBe("manager");
  });

  it("keeps Approvals from someone who decides nothing", () => {
    expect(canOpen("approvals", ["employee"])).toBe(false);
    expect(canOpen("approvals", ["manager"])).toBe(true);
    expect(canOpen("approvals", ["hr"])).toBe(true);
  });

  it("gives a person with no role of the app the plain menu, which grants them nothing", () => {
    expect(navKind([])).toBe("employee");
    expect(canOpen("home", [])).toBe(true);
    expect(canOpen("approvals", [])).toBe(false);
  });

  it("opens no screen it does not know", () => {
    expect(canOpen("nowhere", ["hr"])).toBe(false);
  });

  it("reads one request's own address, and no other screen's (S31)", () => {
    expect(itemIdOf("time-off/42")).toBe("42");
    expect(itemIdOf("time-off/LR-1446")).toBe("LR-1446");
    expect(itemIdOf("time-off/request")).toBeNull();
    expect(itemIdOf("time-off/sent")).toBeNull();
    expect(itemIdOf("time-off")).toBeNull();
    expect(itemIdOf("time-off/42/x")).toBeNull();
    expect(itemIdOf("time-off/%2e%2e")).toBeNull();
    expect(itemIdOf("approvals/42")).toBeNull();
    expect(itemPath("42")).toBe("time-off/42");
    expect(itemEntry("42")).toEqual({ id: "item", path: "time-off/42", view: "item", side: "staff" });
  });

  it("opens the section of a row a rule's mail links to, at every address the manifest gives", () => {
    for (const address of Object.values(RECORD_ADDRESSES)) {
      const path = address.slice(1).replace("{id}", "17");
      expect(sectionOf(path), address).not.toBeNull();
      expect(DESK_NAV.some((entry) => entry.path === sectionOf(path)), address).toBe(true);
    }
    expect(sectionOf("documents/17")).toBe("documents");
    expect(sectionOf("first-weeks/a1b2")).toBe("first-weeks");
    expect(sectionOf("documents")).toBeNull();
    expect(sectionOf("time-off/17")).toBeNull();
    expect(sectionOf("documents/17/x")).toBeNull();
    expect(sectionOf("documents/%2e%2e")).toBeNull();
  });

  it("hides a section the company switched off in Settings, and refuses its address, for every role (S45)", () => {
    for (const roles of [["starter"], ["employee"], ["manager"], ["hr"], ["hr", "manager"], ["confidential"]] as const) {
      for (const off of [["first"], ["docs"], ["first", "docs"]]) {
        expect(barFor(roles, off).filter((v) => off.includes(v)), `${roles.join("+")} ${off.join("+")}`).toEqual([]);
        expect(sidebarFor(roles, off).flatMap((g) => g.views).filter((v) => off.includes(v))).toEqual([]);
        for (const view of off) expect(canOpen(view, roles, off)).toBe(false);
        expect(off).not.toContain(firstViewFor(roles, off));
      }
    }
    // A joiner's first screen is First weeks; with Checklists off it is Documents, and with both off their own page.
    expect(firstViewFor(["starter"])).toBe("first");
    expect(firstViewFor(["starter"], ["first"])).toBe("docs");
    expect(firstViewFor(["starter"], ["first", "docs"])).toBe("me");
    expect(barFor(["starter"], ["first", "docs"])).toEqual(["me"]);
    // Nothing else moves.
    expect(barFor(["employee"], ["first", "docs"])).toEqual(barFor(["employee"]));
    expect(canOpen("records", ["employee"], ["docs"])).toBe(true);
  });

  it("hides HR's Checklists, Company documents and the confidential area with their switches, each on its own (S45)", () => {
    const hr = ["employee", "hr", "confidential"] as const;
    const ops = (off: string[]) => sidebarFor(hr, off).find((g) => g.labelKey === "shell.group.ops")!.views;
    expect(ops(["checklists", "first"])).not.toContain("checklists");
    expect(canOpen("running", hr, ["checklists"])).toBe(false);
    expect(ops(["docs", "handbook"])).not.toContain("handbook");
    // The confidential area sits under Company documents but has a switch of its own.
    expect(canOpen("confidential", hr, ["docs", "handbook"])).toBe(true);
    expect(canOpen("confidential", hr, ["confidential"])).toBe(false);
    expect(canOpen("handbook", hr, ["confidential"])).toBe(true);
    // Settings and Reports stay, whatever is off.
    for (const view of ["settings", "reports"]) expect(canOpen(view, hr, ["first", "docs", "checklists", "handbook", "confidential"]), view).toBe(true);
  });

  it("leaves every menu while off, HR's and the staff sections' included, and always offers Settings (S47)", () => {
    const off = switchedOff({ id: 1, checklists_on: false, company_documents_on: false, confidential_area_on: false });
    const hr = ["employee", "manager", "hr", "confidential"] as const;
    const everyMenu = [...sidebarFor(hr, off).flatMap((g) => g.views), ...barFor(hr, off), ...staffNavFor({ roles: hr.map((r) => ({ slug: `hr-${r}` })) }, off).map((e) => e.view)];
    for (const hidden of ["first", "docs", "checklists", "running", "handbook", "confidential"]) expect(everyMenu, hidden).not.toContain(hidden);
    expect(everyMenu).toContain("settings");
    expect(staffNavFor({ roles: [{ slug: "hr-hr" }] }).map((e) => e.view)).toContain("checklists");
  });

  it("reads Time in lieu as a type switched off, never as a section (S47)", () => {
    expect(typesSwitchedOff({ id: 1, time_in_lieu_on: false })).toEqual(["toil"]);
    expect([undefined, { id: 1 }, { id: 1, time_in_lieu_on: null }, { id: 1, time_in_lieu_on: 1 }].map((row) => typesSwitchedOff(row))).toEqual([[], [], [], []]);
    expect(switchedOff({ id: 1, time_in_lieu_on: 0 })).toEqual([]);
  });

  it("reads a switch as off only when settings says so: unread, unset or absent is on (S45)", () => {
    expect(switchedOff(undefined)).toEqual([]);
    expect(switchedOff({ id: 1 })).toEqual([]);
    expect(switchedOff({ id: 1, checklists_on: null, company_documents_on: true })).toEqual([]);
    expect(switchedOff({ id: 1, checklists_on: 0, company_documents_on: 1 })).toEqual(["first", "checklists"]);
    expect(switchedOff({ id: 1, checklists_on: true, company_documents_on: false, confidential_area_on: false })).toEqual(["docs", "handbook", "confidential"]);
  });
});
