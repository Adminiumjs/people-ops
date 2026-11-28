/**
 * `surface.json` (T08): the staff side's sections, in eight languages, from
 * the module the desk routes with; and the sections a person is offered,
 * filtered by the roles the server says they hold.
 */
import { describe, expect, it } from "vitest";

import { buildSurfaceJson } from "../surface-emit.ts";
import { deskRolesOf, staffNavFor } from "./desk/nav.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./surface-nav.ts";
import { SURFACE_MESSAGES } from "./surface-words.ts";

const access = (...slugs: string[]) => ({ roles: slugs.map((slug) => ({ slug, name: slug })) });
const opts = { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: SURFACE_MESSAGES };

describe("surface.json", () => {
  it("lists the staff side's own sections, each labelled in all eight languages", () => {
    const doc = buildSurfaceJson("staff", opts);
    expect([doc.appKey, doc.side]).toEqual(["hr", "staff"]);
    expect(doc.nav.map((n) => n.path)).toEqual([
      ...["home", "time-off", "calendar", "people", "approvals", "team", "cover", "me", "first-weeks", "documents"],
      // HR's own (T07).
      ...["people/add", "setup/leave-rules", "setup/work-patterns", "setup/places", "setup/organisation", "setup/close-year", "setup/settings"],
      ...["people/import", "people/reports", "people/checklists", "people/documents", "people/follow-ups", "setup/get-started"],
    ]);
    for (const item of doc.nav) expect(Object.keys(item.labels).sort()).toEqual(Object.keys(SURFACE_MESSAGES).sort());
    expect(doc.nav.find((n) => n.path === "time-off")?.labels["de-DE"]).toBeTruthy();
  });

  it("writes nothing for a customer side: People Ops has none", () => {
    expect(buildSurfaceJson("customer", opts).nav).toEqual([]);
  });

  it("offers each person the sections their roles open, from the server's word", () => {
    const paths = (...slugs: string[]) => staffNavFor(access(...slugs)).map((e) => e.path);
    expect(paths("hr-employee")).toEqual(["home", "time-off", "calendar", "people", "me", "first-weeks", "documents"]);
    expect(paths("hr-employee", "hr-manager")).toContain("approvals");
    expect(paths("hr-starter")).toEqual(["me", "first-weeks", "documents"]);
    expect(paths("hr-employee", "hr-hr")).toContain("setup/settings");
    expect(paths("hr-employee", "hr-manager")).not.toContain("setup/settings");
    // A role of another app grants nothing here.
    expect(deskRolesOf(access("bookings-manager", "hr-hr"))).toEqual(["hr"]);
    expect(staffNavFor(null).map((e) => e.path)).not.toContain("approvals");
  });
});
