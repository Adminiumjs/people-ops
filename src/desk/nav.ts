/**
 * The desk's screens, and the menu built from the roles a person holds (plan
 * §4.1). Adminium lists the same entries in its sidebar (`surface.json`). The
 * menu is what a person is offered; what they may reach is judged by Adminium
 * on every call.
 *
 * ADDING A SCREEN: one entry in `DESK_NAV`, and one line in `screens/index.tsx`.
 * It shows in a menu only if a list below names it.
 *
 * Icons are lucide NAMES in kebab-case, never imported components: the Vite
 * config reads this module.
 */
import type { SurfaceNavEntry } from "../surface-types.ts";
import type { DeskRole } from "./door.ts";
import type { DeskKey } from "./i18n/all.ts";

export type DeskNavEntry = SurfaceNavEntry<string> & {
  labelKey: DeskKey;
  icon: string;
  /** The roles this screen is for. Anyone else gets "You can't open this page". */
  opens: readonly DeskRole[];
  /** A screen on no menu of its own: the item that stays lit while it is open. */
  lights?: string;
};

const FROM_DAY_ONE: readonly DeskRole[] = ["employee", "manager", "hr"];
const DECIDERS: readonly DeskRole[] = ["manager", "hr"];
const JOINERS_TOO: readonly DeskRole[] = ["starter", "employee", "manager", "hr"];

export const DESK_NAV = [
  { id: "home", path: "home", view: "home", side: "staff", icon: "house", labelKey: "shell.nav.home", opens: FROM_DAY_ONE },
  { id: "timeoff", path: "time-off", view: "timeoff", side: "staff", icon: "calendar-range", labelKey: "shell.nav.timeoff", opens: FROM_DAY_ONE },
  { id: "request", path: "time-off/request", view: "request", side: "staff", icon: "calendar-plus", labelKey: "home.btn.request", opens: FROM_DAY_ONE, lights: "timeoff" },
  { id: "sent", path: "time-off/sent", view: "sent", side: "staff", icon: "send", labelKey: "request.sent.title", opens: FROM_DAY_ONE, lights: "timeoff" },
  { id: "calendar", path: "calendar", view: "calendar", side: "staff", icon: "calendar-days", labelKey: "shell.nav.calendar", opens: FROM_DAY_ONE },
  { id: "people", path: "people", view: "people", side: "staff", icon: "users", labelKey: "shell.nav.people", opens: FROM_DAY_ONE },
  { id: "approvals", path: "approvals", view: "approvals", side: "staff", icon: "inbox", labelKey: "shell.nav.approvals", opens: DECIDERS },
  { id: "decide", path: "approvals/request", view: "decide", side: "staff", icon: "inbox", labelKey: "mgr.decide.title", opens: DECIDERS, lights: "approvals" },
  { id: "contested", path: "approvals/contested", view: "contested", side: "staff", icon: "columns-3", labelKey: "mgr.con.title", opens: DECIDERS, lights: "approvals" },
  { id: "team", path: "team", view: "team", side: "staff", icon: "users", labelKey: "mgr.nav.team", opens: DECIDERS },
  { id: "cover", path: "cover", view: "cover", side: "staff", icon: "user-check", labelKey: "mgr.nav.cover", opens: DECIDERS },
  { id: "me", path: "me", view: "me", side: "staff", icon: "user-round", labelKey: "shell.nav.me", opens: JOINERS_TOO },
  { id: "first", path: "first-weeks", view: "first", side: "staff", icon: "list-checks", labelKey: "shell.nav.first", opens: JOINERS_TOO },
  { id: "docs", path: "documents", view: "docs", side: "staff", icon: "folder-open", labelKey: "shell.nav.docs", opens: JOINERS_TOO },
  { id: "records", path: "records", view: "records", side: "staff", icon: "shield", labelKey: "me.records", opens: JOINERS_TOO, lights: "me" },
  // HR's screens (T07).
  { id: "addperson", path: "people/add", view: "addperson", side: "staff", icon: "user-plus", labelKey: "hr.nav.addPerson", opens: ["hr"] },
  { id: "rules", path: "setup/leave-rules", view: "rules", side: "staff", icon: "scale", labelKey: "hr.nav.rules", opens: ["hr"] },
  { id: "patterns", path: "setup/work-patterns", view: "patterns", side: "staff", icon: "calendar-clock", labelKey: "hr.nav.patterns", opens: ["hr"] },
  { id: "recount", path: "setup/recount", view: "recount", side: "staff", icon: "refresh-cw", labelKey: "hr.nav.recount", opens: ["hr"], lights: "patterns" },
  { id: "places", path: "setup/places", view: "places", side: "staff", icon: "map-pin", labelKey: "places.title", opens: ["hr"] },
  { id: "org", path: "setup/organisation", view: "org", side: "staff", icon: "building-2", labelKey: "org.title", opens: ["hr"] },
  { id: "closure", path: "setup/closure", view: "closure", side: "staff", icon: "calendar-off", labelKey: "closure.title", opens: ["hr"], lights: "places" },
  { id: "close", path: "setup/close-year", view: "close", side: "staff", icon: "calendar-check", labelKey: "hr.nav.close", opens: ["hr"] },
  { id: "notices", path: "setup/close-year/notices", view: "notices", side: "staff", icon: "mail", labelKey: "hr.nav.notices", opens: ["hr"], lights: "close" },
  { id: "settings", path: "setup/settings", view: "settings", side: "staff", icon: "settings", labelKey: "hr.nav.settings", opens: ["hr"] },
  { id: "import", path: "people/import", view: "import", side: "staff", icon: "file-up", labelKey: "hr.nav.import", opens: ["hr"] },
  { id: "reports", path: "people/reports", view: "reports", side: "staff", icon: "file-bar-chart", labelKey: "hr.nav.reports", opens: ["hr"] },
  { id: "checklists", path: "people/checklists", view: "checklists", side: "staff", icon: "list-checks", labelKey: "checklists.nav", opens: ["hr"] },
  { id: "handbook", path: "people/documents", view: "handbook", side: "staff", icon: "folder-open", labelKey: "docs.title", opens: ["hr"] },
  { id: "confidential", path: "people/documents/confidential", view: "confidential", side: "staff", icon: "lock", labelKey: "docs.conf.title", opens: ["hr", "confidential"], lights: "handbook" },
  { id: "running", path: "people/checklists/running", view: "running", side: "staff", icon: "list-checks", labelKey: "checklists.running", opens: ["hr"], lights: "checklists" },
  { id: "leaving", path: "people/leaving", view: "leaving", side: "staff", icon: "door-open", labelKey: "leaving.title", opens: ["hr"], lights: "people" },
  { id: "statement", path: "people/leaving/statement", view: "statement", side: "staff", icon: "file-text", labelKey: "leaving.st.title", opens: ["hr"], lights: "people" },
  { id: "followups", path: "people/follow-ups", view: "followups", side: "staff", icon: "hourglass", labelKey: "follow.title", opens: ["hr"] },
  { id: "start", path: "setup/get-started", view: "start", side: "staff", icon: "rocket", labelKey: "start.title", opens: ["hr"] },
  { id: "invite", path: "setup/get-started/invite", view: "invite", side: "staff", icon: "send", labelKey: "start.iv.title", opens: ["hr"], lights: "start" },
  { id: "smallteam", path: "setup/get-started/small-team", view: "smallteam", side: "staff", icon: "users", labelKey: "team.title", opens: ["hr"], lights: "start" },
  { id: "slips", path: "people/slips", view: "slips", side: "staff", icon: "printer", labelKey: "hr.nav.slips", opens: ["hr"], lights: "addperson" },
] as const satisfies readonly DeskNavEntry[];

export type NavView = (typeof DESK_NAV)[number]["view"];

// ── one request's own address (S31) ─────────────────────────────────────────

/**
 * `time-off/<id>`: one request, opened by whoever it concerns (the person, a
 * decider, a cover, HR), so a mail can link to it. It is on no menu: the
 * screen reads the request's card and shows the person their own request, or
 * a decider the decision. An id is the server's, never guessed.
 */
export function itemIdOf(path: string): string | null {
  const found = /^time-off\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (found === null || DESK_NAV.some((entry) => entry.path === path)) return null;
  return found[1]!;
}

export const itemPath = (id: string): string => `time-off/${id}`;

/** The address of the one request this page was opened on, as a menu entry nobody sees: the URL keeps it on a reload. */
export const itemEntry = (id: string): SurfaceNavEntry<string> => ({ id: "item", path: itemPath(id), view: "item", side: "staff" });

// ── a row's address from a rule's mail ──────────────────────────────────────

/** The sections a rule's mail links into (`RECORD_ADDRESSES` in the manifest): a policy, a checklist, a task. */
const ROW_SECTIONS = ["documents", "first-weeks"] as const;

/**
 * `documents/<id>` or `first-weeks/<id>`: a row a rule's mail is about (a
 * policy to read, a first day, a task). The desk opens the section the row
 * is in; the id is the server's and is not read.
 */
export function sectionOf(path: string): string | null {
  const found = /^([a-z-]+)\/[A-Za-z0-9_-]{1,64}$/.exec(path);
  const section = found?.[1];
  return section !== undefined && (ROW_SECTIONS as readonly string[]).includes(section) ? section : null;
}

/** Which menu a person gets. */
export type NavKind = "joiner" | "employee" | "manager" | "hr";

/** Before day one a person holds `starter` and nothing else (E13). Someone holding no role of the app gets the plain menu. */
export function navKind(roles: readonly DeskRole[]): NavKind {
  if (roles.includes("hr")) return "hr";
  if (roles.includes("manager")) return "manager";
  if (roles.includes("employee")) return "employee";
  return roles.includes("starter") ? "joiner" : "employee";
}

/** Sections switched off in Settings (S45): on no menu, and refused at their address. Turning one off deletes nothing. */
export type Off = readonly string[];
/** The sections with a switch of their own (`switches.ts`). */
const OWN_SWITCH: readonly string[] = ["first", "docs", "checklists", "handbook", "confidential"];
const ownSwitch = (view: string) => OWN_SWITCH.includes(view);
const NONE: Off = [];
const on = (views: readonly NavView[], off: Off): NavView[] => views.filter((view) => !off.includes(view));

const BARS: Record<NavKind, readonly NavView[]> = {
  joiner: ["first", "docs", "me"],
  employee: ["home", "timeoff", "calendar", "people", "me"],
  manager: ["home", "approvals", "timeoff", "calendar", "me"],
  hr: ["home", "approvals", "people", "calendar", "me"],
};

export interface NavGroup {
  labelKey: DeskKey;
  views: readonly NavView[];
}

const MINE: readonly NavView[] = ["home", "timeoff", "calendar", "people", "me"];

/** The desktop sidebar's groups. A group with no screens yet is not drawn. */
const SIDEBARS: Record<NavKind, readonly NavGroup[]> = {
  joiner: [{ labelKey: "shell.nav.menu", views: BARS.joiner }],
  employee: [{ labelKey: "shell.nav.menu", views: MINE }],
  manager: [
    { labelKey: "shell.group.me", views: MINE },
    { labelKey: "shell.group.team", views: ["approvals", "team", "cover"] },
  ],
  // HR's Approvals sit under People ops; My team is drawn only for HR who also manage (comp 784-786).
  hr: [
    { labelKey: "shell.group.me", views: MINE },
    { labelKey: "shell.group.team", views: ["team", "cover"] },
    { labelKey: "shell.group.ops", views: ["approvals", "followups", "addperson", "import", "checklists", "handbook", "reports"] },
    { labelKey: "shell.group.setup", views: ["start", "rules", "patterns", "places", "org", "close", "settings"] },
  ],
};

const entryOf = (view: string) => DESK_NAV.find((entry) => entry.view === view);

/** The phone's bottom bar. */
export const barFor = (roles: readonly DeskRole[], off: Off = NONE): readonly NavView[] => on(BARS[navKind(roles)], off);

export const sidebarFor = (roles: readonly DeskRole[], off: Off = NONE): readonly NavGroup[] =>
  SIDEBARS[navKind(roles)]
    .map((one) => ({ ...one, views: on(one.views, off) }))
    .filter((one) => one.views.length > 0 && (navKind(roles) !== "hr" || one.labelKey !== "shell.group.team" || roles.includes("manager")));

/** The screens whose menu item carries the queue's count. */
export const COUNTED: readonly NavView[] = ["approvals"];

/** The screen a person lands on. */
export const firstViewFor = (roles: readonly DeskRole[], off: Off = NONE): NavView => barFor(roles, off)[0] ?? "me";

/** Whether this screen is for this person. Someone holding no role of the app counts as an employee here. */
export function canOpen(view: string, roles: readonly DeskRole[], off: Off = NONE): boolean {
  const entry = entryOf(view);
  // A screen under a switched-off section goes with it, unless it has a switch of its own (the confidential area under Company documents).
  if (entry === undefined || off.includes(view) || (!ownSwitch(view) && off.includes(litViewOf(view)))) return false;
  const held: readonly DeskRole[] = roles.length === 0 ? ["employee"] : roles;
  return entry.opens.some((role) => held.includes(role));
}

/**
 * The app's roles a person holds, from what the server says of them
 * (`StaffConfig.access`): Adminium names each `<app key>-<role>`. Nothing
 * else in the config is read, so the menu and the server agree on who is who.
 */
export function deskRolesOf(access: { roles: readonly { slug: string }[] } | null, appKey = "hr"): DeskRole[] {
  const prefix = `${appKey}-`;
  const held = new Set((access?.roles ?? []).map((role) => role.slug).filter((slug) => slug.startsWith(prefix)).map((slug) => slug.slice(prefix.length)));
  return DESK_ROLES.filter((role) => held.has(role));
}

const DESK_ROLES: readonly DeskRole[] = ["starter", "employee", "manager", "hr", "confidential"];

/**
 * The staff side's sections (T08), as `surface.json` lists them in Adminium's
 * sidebar: every screen with a menu item of its own. A screen that only lights
 * another (Request, Sent, a decision) is reached from inside, never listed.
 */
export const SURFACE_NAV = DESK_NAV.filter((entry) => !("lights" in entry));

/** The sections this person is offered, filtered at run time by the roles the server says they hold, and by Settings' switches (S47). */
export const staffNavFor = (access: { roles: readonly { slug: string }[] } | null, off: Off = NONE): typeof SURFACE_NAV => SURFACE_NAV.filter((entry) => canOpen(entry.view, deskRolesOf(access), off));

/** Which menu item a screen lights: its own, or the one it belongs under (comp 1354). */
export const litViewOf = (view: string): string => (entryOf(view) as DeskNavEntry | undefined)?.lights ?? view;

export const labelKeyOf = (view: string): DeskKey | null => entryOf(view)?.labelKey ?? null;
