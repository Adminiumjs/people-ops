/**
 * Everything around leave: corrections people ask for, joining and leaving
 * checklists, documents, the handbook, the app's mail and its settings.
 *
 * A row about a person carries its own `employee_id` and `person_user_id`,
 * because a copy follows one level: the account follows the person directly,
 * never through a parent row.
 */
import { LOCALES } from "../labels.ts";
import { MINE, at, bool, choice, date, fk, id, int, mine, named, opt, personOf, staff, text, type Column, type Table } from "../columns.ts";

const FILE_RULE = { file: { accept: ["pdf", "png", "jpeg", "webp", "office", "text"], maxBytes: 26214400 } };
const file = (): Column => text("file", 255, "File", { ...opt, rules: FILE_RULE });
const LANGUAGES = Object.fromEntries(LOCALES.map((tag) => [tag, tag]));
const once = (set: string, on: unknown) => ({ stamp: { set, on, strict: true } });
const onCreate = once("now", "create");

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
      int("visible_offset_days", "Shown from, in days from the date", opt),
    ],
  },
  {
    ref: "checklists",
    ...named("Checklist", "Checklists"),
    belongs: MINE,
    columns: [
      id,
      fk("employee_id", "employees", "Person"),
      personOf(),
      fk("template_id", "checklist_templates", "Template", opt),
      choice("kind", "For", { joining: "Joining", leaving: "Leaving" }),
      date("anchor_date", "Start or last day"),
      fk("buddy_id", "employees", "Buddy", opt),
      bool("announced", "Announced", false),
    ],
  },
  {
    ref: "checklist_tasks",
    ...named("Checklist task", "Checklist tasks"),
    keyField: "title",
    belongs: MINE,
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
    columns: [id, fk("version_id", "handbook_versions", "Policy version"), fk("employee_id", "employees", "Person"), personOf()],
  },
  {
    // One row per e-mail. T08 writes the kinds, the producers and the templates.
    ref: "outbox",
    ...named("E-mail", "E-mails"),
    keyField: "kind",
    columns: [
      id,
      text("kind", 40, "Kind"),
      choice("status", "Status", { queued: "Going out", sent: "Sent", failed: "Not sent", skipped: "Skipped" }, { default: "queued", tones: { queued: "info", sent: "pos", failed: "danger", skipped: "neutral" } }),
      text("to_address", 254, "Sent to", { ...opt, semantic: "email" }),
      text("language", 16, "Language", opt),
      fk("notice_id", "notices", "Notice", opt),
      fk("request_id", "leave_requests", "Request", opt),
      fk("employee_id", "employees", "Person", opt),
      at("due_at", "Due", opt),
      at("created_at", "Created", { ...opt, role: "created_at", rules: { stamp: { set: "now", on: "create" } } }),
      at("sent_at", "Sent", opt),
      text("error", 500, "What went wrong", opt),
      text("repeat_key", 64, "Resend key", opt),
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
      text("reply_to", 254, "Reply-to address", { ...opt, semantic: "email" }),
      text("help_line", 200, "Who to ask for help", opt),
      choice("default_language", "Default language", LANGUAGES, opt),
      // Q16: people in the same team or location, unless HR opens it to everyone.
      choice("away_scope", "Who sees that a colleague is away", { team: "Same team or location", everyone: "Everyone" }, { default: "team" }),
    ],
  },
];
