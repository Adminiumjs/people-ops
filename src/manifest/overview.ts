/**
 * The Overview (T08, P5): the company at a glance in Adminium's console, drawn
 * by Adminium's own widgets. Nothing on it is typed in. The leave figures come
 * from the engine's one read of them (`kind: "leave-figures"`, A10), worked out
 * on the server for the WHOLE company and answered whole or refused; the rest
 * are plain counts of the app's own tables.
 *
 * What the page never shows (D18): a leave type, a sickness, a ranking of
 * anyone, or a figure of a team under 5 people. The server drops a small team
 * (and the next smallest, when one alone is small) before the answer leaves
 * it; the teams keep a fixed order, never sorted by their figures. Away today
 * counts every absence that covers today, sick reports too, so its line names
 * no kind (P5-F3).
 *
 * Who sees it (row 30): the page is granted to `hr`, but the console opens only
 * for an account that holds a role which is not screens-only. So the owner
 * sees it, and HR who is also a Record keeper; plain HR is sent to the desk.
 * The confidential line of "Needs you" reaches a holder of that table's read
 * alone, as a bare count (P5-F8).
 *
 * Where it departs from the comp (E-D81 to E-D90 in `progress-e.md`), because
 * a card holds one figure and draws the shape it is given:
 *   1. a tile's second line ("46 active · 1 joining · 1 leaving") is a row of
 *      small tiles of its own;
 *   2. the six weeks are two lines, approved and waiting, not stacked bars;
 *   3. "Needs you" is a short table of what waits, by kind, not sentences;
 *   4. the closing groups and the weeks' series carry the engine's own keys;
 *   5. a withheld team is said once, under the card, not as a row of its own.
 */
import { l, titles as others } from "./labels.ts";

type Json = Record<string, unknown>;
type Place = [x: number, y: number, w: number, h: number];
type Figure = "tiles" | "weeks" | "months" | "by-team" | "closing" | "needs-you";

/** The request table carries the leave word: every leave figure is read through it. */
const REQUESTS = { name: "leave_requests", type: "table" };
const figures = (figure: Figure, shape: string, more: Json = {}): Json => ({ kind: "leave-figures", source: REQUESTS, shape, leave: { figure, ...more } });
const tile = (metric: string): Json => figures("tiles", "single-metric", { metric });
const query = (table: string, rest: Json): Json => ({ kind: "table-query", source: { name: table, type: "table" }, ...rest });

const count = (alias: string): Json => ({ fn: "count", alias });
const eq = (column: string, value: unknown): Json => ({ column, op: "eq", value });

/** On the books today: started or not, and not past their last day. */
const ON_THE_BOOKS: Json = { or: [{ column: "left_on", op: "is_null" }, { column: "left_on", op: "gte", day: "today" }] };

/** The confidential documents falling due: a bare count, for whoever reads that table (S39's table, P5-F8). */
export const CONFIDENTIAL = { table: "confidential_documents", column: "expires_on", days: 90 };

const COUNT = { metricFormat: "plain", deltaMode: "none", showSparkline: false };

interface Words {
  subtitle?: string;
  empty?: string;
}

function card(i: string, widget: string, [x, y, w, h]: Place, en: string, config: Json, words: Words = {}): Json {
  return {
    i,
    widget,
    x,
    y,
    w,
    h,
    config: {
      title: en,
      titles: l(en),
      ...(words.subtitle === undefined ? {} : { subtitle: words.subtitle, subtitles: others(words.subtitle) }),
      ...(words.empty === undefined ? {} : { emptyState: { titleKey: words.empty, titles: others(words.empty) } }),
      ...config,
    },
  };
}

const kpi = (i: string, place: Place, en: string, metric: string, icon: string, more: Json = {}, words: Words = {}): Json =>
  card(i, "kpi-stat-card", place, en, { ...COUNT, iconName: icon, binding: tile(metric), ...more }, words);
const small = (i: string, place: Place, en: string, metric: string, more: Json = {}): Json =>
  card(i, "kpi-stat-tile-compact", place, en, { ...COUNT, binding: tile(metric), ...more });

/** What each line of "Needs you" is, in words (the engine's `kind`). */
const NEEDS_YOU_KINDS: Record<string, string> = {
  contested: "Contested days",
  "at-hr": "Waiting at HR",
  notices: "Year-end notices",
  starts: "Starts",
  "last-day": "Last day",
  confidential: "Confidential documents falling due",
};

export const OVERVIEW_LAYOUT = {
  version: 1,
  toolbar: {
    link: { label: "Open the desk", labels: others("Open the desk"), href: "@staff", icon: "external-link" },
  },
  items: [
    // ── the four tiles ───────────────────────────────────────────────────────
    kpi("people", [0, 0, 3, 3], "People", "people", "users"),
    kpi("away-today", [3, 0, 3, 3], "Away today", "awayToday", "calendar-x", {}, { subtitle: "Everyone away today, whatever the reason" }),
    kpi("waiting", [6, 0, 3, 3], "Waiting for a decision", "waiting", "inbox", { iconTone: "warn", href: "@staff/approvals" }),
    kpi("taken", [9, 0, 3, 3], "Annual leave taken", "taken", "calendar-check", {}, { subtitle: "This year, in days" }),

    // ── their second lines (E-D81) ───────────────────────────────────────────
    small("active", [0, 3, 3, 2], "Active", "active"),
    small("joining", [3, 3, 3, 2], "Joining", "joining"),
    small("leaving", [6, 3, 3, 2], "Leaving", "leaving"),
    small("at-a-manager", [9, 3, 3, 2], "At a manager", "waitingManager"),
    small("at-hr", [0, 5, 3, 2], "At HR", "waitingHr"),
    small("changes", [3, 5, 3, 2], "Changes asked", "waitingChange"),
    small("booked", [6, 5, 3, 2], "Booked, days", "booked"),
    small("pending", [9, 5, 3, 2], "Waiting, days", "pending"),

    // ── what waits, and the weeks ahead ──────────────────────────────────────
    card("needs-you", "mini-table", [0, 7, 5, 6], "Needs you", {
      limit: 6,
      columns: [
        { name: "kind", label: "What", labels: others("What"), logicalType: "enum", enumValues: Object.keys(NEEDS_YOU_KINDS), enumLabels: NEEDS_YOU_KINDS },
        { name: "name", label: "Who", labels: others("Who") },
        { name: "day", label: "Day", labels: others("Day"), logicalType: "date" },
        { name: "count", label: "How many", labels: others("How many"), logicalType: "integer" },
      ],
      viewAllHref: "@staff",
      binding: figures("needs-you", "record-list", { confidential: CONFIDENTIAL }),
    }, { subtitle: "Open each one in the desk", empty: "Nothing waits for you" }),
    card("coming-up", "chart-multiline", [5, 7, 7, 6], "Coming up", {
      seriesLabels: true,
      binding: figures("weeks", "multi-timeseries"),
    }, { subtitle: "People away by week, approved and waiting. Counts only, no names" }),

    // ── the year so far ──────────────────────────────────────────────────────
    card("months", "chart-bar", [0, 13, 4, 6], "Annual leave by month", {
      highlight: "current",
      binding: figures("months", "timeseries"),
    }, { subtitle: "Days taken this year, this month so far" }),
    card("by-team", "chart-bar", [4, 13, 4, 6], "By team", {
      highlight: "none",
      binding: figures("by-team", "categorical"),
    }, { subtitle: "Annual leave taken this year, days. A team under 5 people is not shown", empty: "No team of 5 or more yet" }),
    // Columns, not ranking bars: the ranking card loses its labels and figures right to left (Found 49).
    card("where", "chart-bar", [8, 13, 4, 6], "Where people are", {
      highlight: "none",
      href: "@staff/people",
      binding: query("employees", { shape: "categorical", groupBy: ["location_id"], groupLabel: "location_id.name", aggregations: [count("people")], filters: [ON_THE_BOOKS], limit: 8 }),
    }, { subtitle: "People on the books, by location", empty: "No people yet" }),

    // ── the year's close, policies, checklists ───────────────────────────────
    card("closing", "chart-bar", [0, 19, 4, 6], "Closing this year", {
      highlight: "none",
      href: "@staff/setup/close-year",
      binding: figures("closing", "categorical"),
    }, { subtitle: "What happens to unused days, as things stand. Preview it in the desk", empty: "No year to close yet" }),
    card("policy-unread", "kpi-stat-card", [4, 19, 4, 3], "Policies not read yet", {
      ...COUNT,
      iconName: "clipboard-check",
      iconTone: "warn",
      href: "@staff/people/documents",
      binding: query("read_receipts", { shape: "single-metric", aggregations: [count("receipts")], filters: [eq("state", "unread"), eq("version_id.state", "published")] }),
    }, { subtitle: "People asked to read a published policy" }),
    card("notices-unseen", "kpi-stat-card", [4, 22, 4, 3], "Year-end notices not opened", {
      ...COUNT,
      iconName: "bell-ring",
      href: "@staff/setup/close-year/notices",
      binding: query("expiry_notices", { shape: "single-metric", aggregations: [count("notices")], filters: [{ column: "sent_at", op: "not_null" }, { column: "seen_at", op: "is_null" }] }),
    }, { subtitle: "Sent, and not opened by the person yet" }),
    card("checklists", "mini-table", [8, 19, 4, 6], "Checklists", {
      limit: 6,
      columns: [
        { name: "person", label: "Person", labels: others("Person") },
        { name: "kind", label: "Checklist", labels: others("Checklist"), logicalType: "enum", enumValues: ["joining", "leaving"], enumLabels: { joining: "Joining", leaving: "Leaving" } },
        { name: "open", label: "Tasks open", labels: others("Tasks open"), logicalType: "integer" },
      ],
      viewAllHref: "@staff/people/checklists/running",
      binding: query("checklists", { shape: "record-list", select: ["id", "kind", "anchor_date", "open"], lookups: ["person:employee_id.name"], filters: [{ column: "open", op: "gt", value: 0 }], orderBy: [{ column: "anchor_date", dir: "asc" }], limit: 6 }),
    }, { subtitle: "Open, the soonest first", empty: "No checklist is open" }),
  ],
};
