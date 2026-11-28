/**
 * Everything around leave: corrections people ask for, joining and leaving
 * checklists, documents, the handbook, the app's mail and its settings.
 *
 * A row about a person carries its own `employee_id` and `person_user_id`,
 * because a copy follows one level: the account follows the person directly,
 * never through a parent row.
 */
import { LOCALES } from "../labels.ts";
import { EMAIL_EN } from "../email-en.ts";
import { KINDS } from "../outbox.ts";
import { MINE, address, at, bool, choice, date, fk, id, int, mine, named, opt, personOf, staff, text, type Column, type Table } from "../columns.ts";

/** How far ahead a confidential document's expiry is told (M16) and counted on the Overview: 22 Jan 2027 is in it at the clock, 1 Mar is not. */
export const EXPIRY_NOTICE_DAYS = 90;

const FILE_RULE = { file: { accept: ["pdf", "png", "jpeg", "webp", "office", "text"], maxBytes: 26214400 } };
const file = (): Column => text("file", 255, "File", { ...opt, rules: FILE_RULE });
/** Each language by its name, as the console lists it. */
const LANGUAGES: Record<(typeof LOCALES)[number], string> = {
  "en-US": "English (US)",
  "de-DE": "German",
  "fr-FR": "French",
  "da-DK": "Danish",
  "cs-CZ": "Czech",
  "ar-EG": "Arabic",
  "zh-CN": "Chinese (Simplified)",
  "zh-TW": "Chinese (Traditional)",
};
const once = (set: string, on: unknown) => ({ stamp: { set, on, strict: true } });
const onCreate = once("now", "create");
const SHOWN = { if: [{ and: [{ eq: ["visibility", "visible"] }, { or: [{ eq: ["list_kind", "joining"] }, { eq: ["announced", "yes"] }] }] }, 1, 0] };
const ANNOUNCED = { no: "Not yet", yes: "Announced" };
/** A date worked out from the checklist's date. Moves when that date moves, and nobody types it. */
// When the list's date moves, a followed copy rewrites `anchor_date` and the stamp fires again (S15v), except on a task already done.
const fromAnchor = (days: string) => ({ stamp: { set: { addDays: { date: "anchor_date", days } }, on: ["create", { columns: ["anchor_date", days] }], strict: true, follows: { unless: "done" } } });

export const RECORD_TABLES: Table[] = [
  {
    ref: "asks",
    ...named("Correction request", "Correction requests"),
    belongs: MINE,
    states: { column: "state", initial: "open", moves: { open: ["answered"], answered: ["closed"], closed: [] } },
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      personOf(),
      text("about", 120, "About"),
      mine(text("body", 1000, "What should change")),
      choice("state", "State", { open: "Open", answered: "Answered", closed: "Closed" }, { default: "open", tones: { open: "warn", answered: "info", closed: "neutral" } }),
      mine(text("answer", 1000, "Answer", opt)),
      at("asked_at", "Asked", { ...opt, rules: onCreate }),
      staff("answered_by", "Answered by", { rules: once("user-id", { column: "state", values: ["answered"] }) }),
      at("answered_at", "Answered", { ...opt, rules: once("now", { column: "state", values: ["answered"] }) }),
    ],
  },
  {
    ref: "checklist_templates",
    ...named("Checklist template", "Checklist templates"),
    keyField: "name",
    columns: [
      id,
      text("name", 120, "Name", { semantic: "name", unique: true }),
      choice("kind", "For", { joining: "Joining", leaving: "Leaving" }),
    ],
  },
  {
    ref: "template_tasks",
    ...named("Template task", "Template tasks"),
    keyField: "title",
    columns: [
      id,
      fk("template_id", "checklist_templates", "Template"),
      text("group_name", 60, "Group"),
      text("title", 200, "Task"),
      text("assignee_role", 40, "Who does it", opt),
      int("position", "Order", { default: 0 }),
      int("offset_days", "Days from the date", { default: 0 }),
      // Never empty: a list made from the template copies it into a task's own, which is never empty either (S28).
      int("visible_offset_days", "Shown from, in days from the date", { default: 0 }),
    ],
  },
  {
    ref: "checklists",
    ...named("Checklist", "Checklists"),
    belongs: MINE,
    // A list made with a template gets the template's tasks in the same write, whichever door makes it (S28).
    fromTemplate: { column: "template_id", tasks: "template_tasks", children: "checklist_tasks", copy: ["group_name", "title", "position", "offset_days", "visible_offset_days"] },
    // `open` is what a reader's reach reads.
    // One way: once a leaving is announced it can't be taken back. A joining list has nothing to announce.
    states: { column: "announced", initial: "no", moves: { no: ["yes"], yes: [] } },
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      personOf(),
      fk("template_id", "checklist_templates", "Template", opt),
      choice("kind", "For", { joining: "Joining", leaving: "Leaving" }),
      date("anchor_date", "Start or last day"),
      fk("buddy_id", "employees", "Buddy", opt),
      choice("announced", "Announced", ANNOUNCED, { default: "no" }),
      int("open", "Open to the people on it", { ...opt, rules: { formula: { if: [{ or: [{ eq: ["kind", "joining"] }, { eq: ["announced", "yes"] }] }, 1, 0] } } }),
    ],
  },
  {
    ref: "checklist_tasks",
    ...named("Checklist task", "Checklist tasks"),
    keyField: "title",
    belongs: [...MINE, { column: "assignee_user_id" }],
    // Shown from its day by a timed move, so a late timer shows less, never more (AP-8).
    states: { column: "visibility", initial: "hidden", moves: { hidden: ["visible"], visible: [] }, timed: [{ from: "hidden", to: "visible", at: { column: "visible_from", time: "00:00" } }] },
    columns: [
      id,
      fk("checklist_id", "checklists", "Checklist"),
      fk("employee_id", "employees", "Person", { ...opt, rules: { copy: { via: "checklist_id", from: "employee_id", mode: "always" } } }),
      personOf(),
      text("group_name", 60, "Group"),
      text("title", 200, "Task"),
      int("position", "Order", { default: 0 }),
      fk("assignee_id", "employees", "Who does it", opt),
      staff("assignee_user_id", "Assignee's account", { rules: { copy: { via: "assignee_id", from: "user_id", mode: "always", follow: true } } }),
      int("offset_days", "Days from the date", { default: 0 }),
      int("visible_offset_days", "Shown from, in days from the date", { default: 0 }),
      date("anchor_date", "Start or last day", { ...opt, rules: { copy: { via: "checklist_id", from: "anchor_date", mode: "always", follow: true } } }),
      date("due_on", "Due", { ...opt, rules: fromAnchor("offset_days") }),
      date("visible_from", "Shown from", { ...opt, rules: fromAnchor("visible_offset_days") }),
      choice("visibility", "Shown yet", { hidden: "Not yet", visible: "Shown" }, { default: "hidden" }),
      choice("announced", "Announced", ANNOUNCED, { default: "no", rules: { copy: { via: "checklist_id", from: "announced", mode: "always", follow: true } } }),
      choice("list_kind", "For", { joining: "Joining", leaving: "Leaving" }, { ...opt, rules: { copy: { via: "checklist_id", from: "kind", mode: "always" } } }),
      // What a role's reach reads: this task's day has come, and a leaving list has been announced.
      int("shown", "Shown to the person", { ...opt, rules: { formula: SHOWN } }),
      int("open", "Open to whoever does it", { ...opt, rules: { formula: { if: [{ or: [{ eq: ["list_kind", "joining"] }, { eq: ["announced", "yes"] }] }, 1, 0] } } }),
      bool("done", "Done", false),
      at("done_at", "Done at", { ...opt, rules: once("now", { column: "done", values: [true] }) }),
      staff("done_by", "Done by", { rules: once("user-id", { column: "done", values: [true] }) }),
    ],
  },
  {
    ref: "documents",
    ...named("Document", "Documents"),
    keyField: "title",
    belongs: MINE,
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      personOf(),
      mine(text("title", 200, "Title")),
      choice("kind", "Kind", { contract: "Contract", certificate: "Certificate", form: "Form", letter: "Letter" }),
      file(),
      date("added_on", "Added"),
      date("expires_on", "Expires", opt),
    ],
  },
  {
    ref: "confidential_documents",
    ...named("Confidential document", "Confidential documents"),
    keyField: "title",
    // M16 (S39): each morning the Confidential holders hear how many run out within the Overview's window, never which.
    expiryNotice: { column: "expires_on", days: EXPIRY_NOTICE_DAYS },
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      mine(text("title", 200, "Title")),
      choice("kind", "Kind", { "right-to-work": "Right to work", "medical-letter": "Medical letter" }),
      file(),
      date("added_on", "Added"),
      date("expires_on", "Expires", opt),
    ],
  },
  {
    ref: "handbook",
    ...named("Policy", "Policies"),
    keyField: "title",
    columns: [id, text("slug", 60, "Short key", { unique: true }), text("title", 200, "Title", { semantic: "name" })],
  },
  {
    ref: "handbook_versions",
    ...named("Policy version", "Policy versions"),
    // Who is asked to read a version: its receipts, while unread (AP-20). M14's rule mails them.
    belongs: [{ through: { table: "read_receipts", link: "version_id", user: "person_user_id", while: { column: "state", in: ["unread"] } } }],
    unique: [["handbook_id", "version"]],
    states: { column: "state", initial: "draft", moves: { draft: ["published"], published: [] } },
    columns: [
      id,
      fk("handbook_id", "handbook", "Policy"),
      int("version", "Version"),
      text("summary", 300, "What changed", opt),
      file(),
      choice("state", "State", { draft: "Draft", published: "Published" }, { default: "draft", tones: { draft: "neutral", published: "pos" } }),
      date("published_on", "Published", { ...opt, rules: once("today", { column: "state", values: ["published"] }) }),
    ],
  },
  {
    ref: "read_receipts",
    ...named("Read receipt", "Read receipts"),
    belongs: MINE,
    unique: [["version_id", "employee_id"]],
    // A row per person is the audience (AP-20). Reading is one way, and the server says who and when.
    states: { column: "state", initial: "unread", moves: { unread: ["read"], read: [] } },
    columns: [
      id,
      fk("version_id", "handbook_versions", "Policy version"),
      fk("employee_id", "employees", "Person"),
      personOf(),
      choice("state", "State", { unread: "Not read", read: "Read" }, { default: "unread", tones: { unread: "warn", read: "pos" } }),
      at("read_at", "Read", { ...opt, rules: once("now", { column: "state", values: ["read"] }) }),
      staff("read_by", "Read by", { rules: once("user-id", { column: "state", values: ["read"] }) }),
    ],
  },
  {
    // One row per e-mail. The kinds are the leave engine's (S15n); T08 writes the designed mails.
    ref: "outbox",
    ...named("E-mail", "E-mails"),
    keyField: "kind",
    columns: [
      id,
      choice("kind", "Kind", Object.fromEntries(KINDS.map((kind) => [kind, EMAIL_EN.kinds[kind].name]))),
      choice("status", "Status", { queued: "Going out", sent: "Sent", failed: "Not sent", skipped: "Skipped" }, { default: "queued", tones: { queued: "info", sent: "pos", failed: "danger", skipped: "neutral" } }),
      address(text("to_address", 254, "Sent to", { ...opt, semantic: "email" })),
      text("language", 16, "Language", opt),
      fk("notice_id", "notices", "Notice", opt),
      fk("request_id", "leave_requests", "Request", opt),
      fk("expiry_id", "expiry_notices", "Expiry notice", opt),
      fk("employee_id", "employees", "Person", opt),
      at("due_at", "Due", opt),
      at("created_at", "Created", { ...opt, role: "created_at", rules: { stamp: { set: "now", on: "create" } } }),
      at("sent_at", "Sent", opt),
      at("relay_accepted_at", "Accepted by the mail relay", opt),
      // The words stored when an expiry notice was written, sent as they were.
      mine(text("body_override", 1000, "Words as sent", opt)),
      text("error", 500, "What went wrong", opt),
      text("repeat_key", 64, "Resend key", opt),
      // What a records-expiring mail counted, `{"count":N,"first":"YYYY-MM-DD"}` (S39): HR's read leaves it out.
      text("was", 1000, "Counted", opt),
      text("skip_reason", 40, "Why it was skipped", opt),
    ],
  },
  {
    // One row, written at install.
    ref: "settings",
    ...named("Settings", "Settings"),
    columns: [
      id,
      text("company_name", 120, "Company name", opt),
      address(text("reply_to", 254, "Reply-to address", { ...opt, semantic: "email" })),
      text("help_line", 200, "Who to ask for help", opt),
      choice("default_language", "Default language", LANGUAGES, opt),
      // Q16: people in the same team or location, unless HR opens it to everyone.
      choice("away_scope", "Who sees that a colleague is away", { team: "Same team or location", everyone: "Everyone" }, { default: "team" }),
      // The list a joiner's checklist is made from (S25, S28): the rule `joining-checklist` reads it.
      fk("joining_template_id", "checklist_templates", "Joining checklist template", opt),
      // The day the company starts keeping its leave here, asked in Get started; the opening run starts from it.
      date("go_live", "Go-live day", opt),
      // What's switched on (S45, P2b-F20): turning one off hides its screens and deletes nothing. Reports and Settings read
      // the one Absence by team switch. Confidential area is the Confidential role's and the owner's to turn (roles.ts).
      bool("time_in_lieu_on", "Time in lieu", true),
      bool("checklists_on", "Checklists", true),
      bool("company_documents_on", "Company documents", true),
      bool("confidential_area_on", "Confidential area", true),
      bool("absence_by_team_on", "Absence by team report", false),
    ],
  },
];
