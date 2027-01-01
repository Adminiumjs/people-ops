/**
 * `manifest.json` is what the modules write, and the labels left in English
 * are the ones listed: a test that reads the manifest as a stranger would.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LEAVE_COLUMNS, LEAVE_KEPT_KEYS, LEAVE_MIN } from "../leave-core/leave-shape.ts";
import { ADD_ONS_RANGE, HOLIDAY_CALENDARS, STAFF_ROTA, STAFF_ROTA_RANGE } from "./add-ons.ts";
import { AUTOMATIONS, JOINING_RULE } from "./automations.ts";
import { buildManifest, manifestText, MIN_ADMINIUM, UPDATES_FROM, VERSION } from "./build.ts";
import { untranslated } from "./labels.ts";
import { PERSON_IMPORT } from "./person-import.ts";
import { NOT_SWEPT, RECORD_CLASSES } from "./record-classes.ts";
import { CONFIDENTIAL_SWITCH, ROLES, STAFF_ACCOUNTS, SWITCHES } from "./roles.ts";
import { RULE_MAILS } from "./rule-mails.ts";
import { TABLES } from "./tables/index.ts";
import { AWAY } from "./tables/leave.ts";

describe("manifest.json", () => {
  it("is what the modules write", () => {
    expect(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")).toBe(manifestText());
  });

  it("has every label in all eight languages (T09)", () => {
    buildManifest();
    expect(untranslated()).toEqual([]);
  });

  it("is 0.2.3, on the engine it is tested on, and refuses an update from the old example", () => {
    expect([VERSION, MIN_ADMINIUM, UPDATES_FROM]).toEqual(["0.2.4", "0.4.34", ">=0.2.0"]);
    // Never below the engine that first reads the leave words.
    const [a, b] = [MIN_ADMINIUM, LEAVE_MIN].map((v) => v.split(".").map(Number));
    expect(a![0]! * 1e6 + a![1]! * 1e3 + a![2]! >= b![0]! * 1e6 + b![1]! * 1e3 + b![2]!).toBe(true);
  });
});

describe("the tables", () => {
  it("are the 43 the plan counts, each named once", () => {
    expect(TABLES).toHaveLength(43);
    expect(new Set(TABLES.map((t) => t.ref)).size).toBe(43);
  });

  it("give the leave word a real table for every key", () => {
    const word = TABLES.find((t) => t.ref === "leave_requests")?.leave as { tables: Record<string, string | undefined> };
    for (const [key, ref] of Object.entries(word.tables)) expect(TABLES.some((t) => t.ref === ref), key).toBe(true);
  });
});

describe("the rules that need no core (AP-8, AP-20)", () => {
  const table = (ref: string) => TABLES.find((t) => t.ref === ref)!;
  const rules = (ref: string, name: string) => table(ref).columns.find((c) => c.ref === name)?.rules as Record<string, any>;

  it("works a task's dates out from its checklist, and nobody types them", () => {
    expect(rules("checklist_tasks", "anchor_date")["copy"]).toEqual({ via: "checklist_id", from: "anchor_date", mode: "always", follow: true });
    for (const [name, days] of [["due_on", "offset_days"], ["visible_from", "visible_offset_days"]] as const) {
      expect(rules("checklist_tasks", name)["stamp"].set).toEqual({ addDays: { date: "anchor_date", days } });
      expect(rules("checklist_tasks", name)["stamp"].strict).toBe(true);
    }
  });

  it("shows a task only once its day has come and, on a leaving list, once it is announced", () => {
    expect(table("checklist_tasks").states?.["timed"]).toEqual([{ from: "hidden", to: "visible", at: { column: "visible_from", time: "00:00" } }]);
    expect(rules("checklist_tasks", "announced")["copy"].follow).toBe(true);
    expect(rules("checklist_tasks", "shown")["formula"]).toEqual({ if: [{ and: [{ eq: ["visibility", "visible"] }, { or: [{ eq: ["list_kind", "joining"] }, { eq: ["announced", "yes"] }] }] }, 1, 0] });
  });

  it("can't take an announcement or a reading back", () => {
    expect(table("checklists").states?.["moves"]).toEqual({ no: ["yes"], yes: [] });
    expect(table("read_receipts").states?.["moves"]).toEqual({ unread: ["read"], read: [] });
    expect(rules("read_receipts", "read_by")["stamp"]).toMatchObject({ set: "user-id", strict: true });
  });

  it("stamps the welcome once, on the server's clock", () => {
    expect(rules("employment", "welcomed_at")["stamp"]).toMatchObject({ set: "now", strict: true });
  });
});

describe("named access and record classes", () => {
  const isAboutAPerson = (t: (typeof TABLES)[number]) => t.columns.some((c) => ["employee_id", "person_user_id", "for_user_id"].includes(c.ref) || c.rules?.["personal"] === true);

  it("closes every table to a wildcard grant", () => {
    expect(TABLES.filter((t) => t.access !== "named").map((t) => t.ref)).toEqual([]);
  });

  it("logs every open of a confidential document, and of nothing else", () => {
    expect(TABLES.filter((t) => t.readLog !== undefined).map((t) => [t.ref, t.readLog?.subject])).toEqual([["confidential_documents", "employee_id"]]);
  });

  it("marks the leave type personal wherever a table holds it", () => {
    for (const t of TABLES) {
      const type = t.columns.find((c) => c.ref === "leave_type_id");
      if (type !== undefined) expect(type.rules?.["personal"], t.ref).toBe(true);
    }
  });

  it("gives every table about a person a class, or a stated reason for none (P6-F17)", () => {
    const classed = new Set(RECORD_CLASSES.flatMap((c) => c.tables));
    const missing = TABLES.filter((t) => isAboutAPerson(t) && !classed.has(t.ref) && NOT_SWEPT[t.ref] === undefined).map((t) => t.ref);
    expect(missing).toEqual([]);
    for (const ref of Object.keys(NOT_SWEPT)) expect(classed.has(ref), ref).toBe(false);
  });

  it("keeps through an erasure only what the law keeps (P6-F21)", () => {
    expect(RECORD_CLASSES.filter((c) => c.law !== undefined).map((c) => c.key)).toEqual(["time-off", "expiry-notices", "confidential-documents"]);
  });
});

describe("the outbox", () => {
  const manifest = buildManifest() as unknown as {
    outbox: { kinds: Record<string, string>; classes: Record<string, string>; recipient: { via: string; table: string } };
    emailTemplates: { key: string; locales: Record<string, { subject: string }> }[];
  };

  it("sends a change of terms or a recount to the person, in plain words (B10's `adjusted`)", () => {
    expect(manifest.outbox.kinds["leave-adjusted"]).toBe("hr-leave-adjusted");
    expect(manifest.outbox.classes["leave-adjusted"]).toBe("service");
    expect(manifest.outbox.recipient).toMatchObject({ via: "employee_id", table: "employees" });
    const template = manifest.emailTemplates.find((t) => t.key === "hr-leave-adjusted");
    expect(template?.locales["en-US"]?.subject).toBe("Your time off has been updated");
  });

  it("tells of a report's end as of the report: in plain words that name no sickness (S22 b)", () => {
    expect(manifest.outbox.kinds["leave-sick-ended"]).toBe("hr-leave-sick-ended");
    expect(manifest.outbox.classes["leave-sick-ended"]).toBe("service");
    for (const kind of ["leave-sick-reported", "leave-sick-ended"]) {
      const template = manifest.emailTemplates.find((t) => t.key === `hr-${kind}`) as unknown as { name: Record<string, string>; locales: Record<string, { subject: string; blocks: { data: { paras: string[] } }[] }> };
      const words = [template.name["en-US"], template.locales["en-US"]!.subject, ...template.locales["en-US"]!.blocks.flatMap((b) => b.data.paras)].join(" ");
      expect(words, kind).not.toMatch(/\b(sick|ill|illness|unwell|doctor|certificate|medical)\b/i);
    }
  });

  it("has a template for every kind and every rule's mail, and no template nothing sends", () => {
    const rules = (manifest as unknown as { automations: { graph: { nodes: { action?: { templateKey?: string } }[] } }[] }).automations;
    const sent = rules.flatMap((rule) => rule.graph.nodes.flatMap((n) => (n.action?.templateKey === undefined ? [] : [n.action.templateKey])));
    expect(manifest.emailTemplates.map((t) => t.key).sort()).toEqual([...Object.values(manifest.outbox.kinds), ...sent].sort());
    expect([...sent].sort()).toEqual([...RULE_MAILS].sort());
  });
});

describe("the expiry notice", () => {
  const expiry = TABLES.find((t) => t.ref === "expiry_notices")!;
  const column = (ref: string) => expiry.columns.find((c) => c.ref === ref) as Record<string, unknown> | undefined;

  it("holds the words as sent in 1000 characters, as the engine's fixture writes them", () => {
    expect(column("text")?.["maxLength"]).toBe(1000);
  });

  // S29: the engine reads the relay's stamp through `outbox_id`, and its shape no longer names a stamp of its own here.
  it("has no relay stamp of its own: the stamp is the outbox row's", () => {
    expect(Object.keys(LEAVE_COLUMNS.expiry)).not.toContain("relay_accepted_at");
    expect(column("relay_accepted_at")).toBeUndefined();
    expect(column("outbox_id")).toBeDefined();
  });
});

describe("every e-mail column (S27 e)", () => {
  it("is checked as an address on every write", () => {
    const mail = TABLES.flatMap((t) => t.columns.filter((c) => c.semantic === "email" || /e_?mail/.test(c.ref) || c.ref === "reply_to").map((c) => [`${t.ref}.${c.ref}`, c] as const));
    expect(mail.map(([name]) => name).sort()).toEqual(["employee_private.personal_email", "employees.work_email", "outbox.to_address", "settings.reply_to"]);
    for (const [name, c] of mail) expect(c.rules?.["validation"], name).toEqual({ format: "email" });
  });
});

describe("every required text column a person types into (S30)", () => {
  // Written by the engine or the leave rules, never typed: a kind, a state, a posting key, a run line's hash.
  const ENGINE_WRITTEN = [
    "expiry_notices.kind", "expiry_notices.post_key", "leave_days.kind", "leave_days.state", "leave_entries.kind", "leave_entries.post_key",
    "leave_lots.state", "notices.kind", "notices.post_key", "period_run_lines.hash", "period_run_lines.outcome", "period_runs.kind",
    "period_runs.state", "request_events.kind",
  ];
  const blankRefused = (c: (typeof TABLES)[number]["columns"][number]) => (c.rules?.["validation"] as { minLength?: number } | undefined)?.minLength === 1;

  it("refuses a blank: every required text column is checked or written by the engine", () => {
    const required = TABLES.flatMap((t) => t.columns.filter((c) => c.type === "text" && c.nullable !== true && c.role !== "pk").map((c) => [`${t.ref}.${c.ref}`, c] as const));
    expect(required.filter(([, c]) => !blankRefused(c)).map(([name]) => name).sort()).toEqual(ENGINE_WRITTEN);
  });

  it("checks a note's words too, which may be emptied when its period ends", () => {
    const body = TABLES.find((t) => t.ref === "request_notes")!.columns.find((c) => c.ref === "body")!;
    expect([body.nullable, blankRefused(body)]).toEqual([true, true]);
  });

  it("adds no other check to the columns it holds", () => {
    for (const t of TABLES) for (const c of t.columns) if (blankRefused(c)) expect(Object.keys(c.rules?.["validation"] as object), `${t.ref}.${c.ref}`).toEqual(["minLength"]);
  });
});

describe("the people file (A6, S15u)", () => {
  const manifest = buildManifest() as { personImport: typeof PERSON_IMPORT };
  const tableOf = (ref: string) => TABLES.find((t) => t.ref === ref)!;
  const leaveTables = (tableOf("leave_requests") as { leave?: { tables: Record<string, string> } }).leave!.tables;
  // The request table and every table only Adminium keeps; the setup tables the rules merely read are not leave's.
  const LEAVE = new Set(["leave_requests", ...LEAVE_KEPT_KEYS.map((k) => leaveTables[k]!)]);
  const columnOf = (table: string, ref: string) => tableOf(table).columns.find((c) => c.ref === ref)!;

  it("is carried by the shipped manifest, rooted where the door's people are", () => {
    expect(manifest.personImport).toEqual(PERSON_IMPORT);
    expect(PERSON_IMPORT.root).toBe(STAFF_ACCOUNTS.table);
  });

  it("writes no table of leave and fills no account column", () => {
    const written = [PERSON_IMPORT.root, ...PERSON_IMPORT.parts.map((p) => p.table)];
    const looked = [...PERSON_IMPORT.find, ...PERSON_IMPORT.findOrCreate].flatMap((l) => [l.table, ...("within" in l ? [l.within.table] : [])]);
    for (const ref of [...written, ...looked]) expect(LEAVE.has(ref), ref).toBe(false);
    const identity = (table: string) => new Set((tableOf(table).belongs ?? []).flatMap((b) => ("identity" in b && b.identity === true ? [b.column] : [])));
    for (const part of PERSON_IMPORT.parts) expect(identity(part.table).has(part.via), part.table).toBe(false);
    for (const key of PERSON_IMPORT.keys) expect(identity("employees").has(key), key).toBe(false);
  });

  it("starts the terms on the file's date or the first day, finds a work pattern, and makes a new position in its team", () => {
    expect(PERSON_IMPORT.parts.find((p) => p.table === "employment_terms")).toEqual({ table: "employment_terms", via: "employee_id", firstFrom: "valid_from" });
    expect(tableOf("employment_terms").unique).toContainEqual(["employee_id", "valid_from"]);
    expect(PERSON_IMPORT.find.map((l) => l.table)).toContain("work_patterns");
    expect(PERSON_IMPORT.findOrCreate.map((l) => l.table)).toEqual(["positions"]);
    expect(PERSON_IMPORT.findOrCreate[0]!.within).toEqual({ column: "department_id", table: "departments", by: "name" });
    for (const l of [...PERSON_IMPORT.find, ...PERSON_IMPORT.findOrCreate, PERSON_IMPORT.findOrCreate[0]!.within]) expect(columnOf(l.table, l.by).unique, `${l.table}.${l.by}`).toBe(true);
  });
});

describe("a joiner's checklist from the template (S25, S28)", () => {
  const tableOf = (ref: string) => TABLES.find((t) => t.ref === ref)!;
  const columnOf = (table: string, ref: string) => tableOf(table).columns.find((c) => c.ref === ref);
  const rule = AUTOMATIONS.find((r) => r.key === JOINING_RULE)!;

  it("gives a list made with a template the template's tasks, and no other table that word", () => {
    expect(tableOf("checklists").fromTemplate).toEqual({ column: "template_id", tasks: "template_tasks", children: "checklist_tasks", copy: ["group_name", "title", "position", "offset_days", "visible_offset_days"] });
    expect(TABLES.filter((t) => t.fromTemplate !== undefined).map((t) => t.ref)).toEqual(["checklists"]);
  });

  it("copies only columns both tables hold, each never empty on the task, so no copy is refused", () => {
    for (const ref of tableOf("checklists").fromTemplate!.copy) {
      const from = columnOf("template_tasks", ref)!;
      const to = columnOf("checklist_tasks", ref)!;
      expect([from.type, from.nullable], ref).toEqual([to.type, undefined]);
      expect(to.nullable, ref).toBeUndefined();
    }
    expect(columnOf("template_tasks", "visible_offset_days")?.default).toBe(0);
  });

  it("makes the joining list when a joiner's employment is made, from the template Settings names, dated the first day", () => {
    expect(buildManifest()["automations"]).toEqual(AUTOMATIONS);
    expect(AUTOMATIONS.map((r) => r.key)).toEqual([JOINING_RULE, "policy-to-read", "first-day-welcome", "task-assigned"]);
    expect(rule.trigger).toEqual({ kind: "record", event: "created", table: "employment", when: [{ left: { field: "status" }, op: "is", right: "joining" }] });
    const [, step] = rule.graph.nodes;
    expect(step !== undefined && "action" in step ? step.action : undefined).toEqual({
      kind: "record.create",
      table: "checklists",
      values: { employee_id: "{{record.employee_id}}", kind: "joining", anchor_date: { daysAfter: { column: "start_date", days: 0 } }, template_id: { setting: { table: "settings", column: "joining_template_id" } } },
    });
    expect(columnOf("settings", "joining_template_id")).toMatchObject({ type: "fk", references: "checklist_templates", nullable: true });
  });
});

describe("Holiday Calendars (T10, CR-HOL-2)", () => {
  const manifest = buildManifest() as {
    addOns: { requires?: unknown[]; suggests: { key: string; range: string; reason: { "en-US": string } }[] };
    roles: { key: string; tables?: { addOn: string; table: string; actions: string[] }[] }[];
  };

  it("is suggested, never required, from the release that attaches to People 0.2.0", () => {
    expect(manifest.addOns.requires).toBeUndefined();
    expect(manifest.addOns.suggests.map((s) => [s.key, s.range])).toEqual([[HOLIDAY_CALENDARS, ADD_ONS_RANGE], [STAFF_ROTA, STAFF_ROTA_RANGE]]);
    expect(ADD_ONS_RANGE).toBe("^1.0.38");
    expect(manifest.addOns.suggests[0]!.reason["en-US"]).not.toBe("");
  });

  it("is read by HR alone, read and nothing else, on its holidays table", () => {
    const holding = manifest.roles.filter((r) => r.tables !== undefined);
    expect(holding.map((r) => r.key)).toEqual(["hr"]);
    expect(holding[0]!.tables).toEqual([{ addOn: HOLIDAY_CALENDARS, table: "holidays", actions: ["read"] }]);
  });

  it("is what a company day links to, a link the day stands without", () => {
    const column = TABLES.find((t) => t.ref === "days")!.columns.find((c) => c.ref === "holiday_id")!;
    expect(column).toMatchObject({ type: "int", nullable: true, rules: { addOnLink: { addOn: HOLIDAY_CALENDARS, table: "holidays" } } });
    expect(column.references).toBeUndefined();
    const links = TABLES.flatMap((t) => t.columns.filter((c) => c.rules?.["addOnLink"] !== undefined).map((c) => `${t.ref}.${c.ref}`));
    expect(links).toEqual(["days.holiday_id"]);
  });
});

describe("Staff rota is told that somebody is away, and nothing of why", () => {
  const requests = TABLES.find((t) => t.ref === "leave_requests")!;

  it("hands on whose row it is and the days, and no other column", () => {
    expect(TABLES.filter((t) => t.postings !== undefined).map((t) => t.ref)).toEqual(["leave_requests"]);
    expect(requests.postings).toEqual([AWAY]);
    expect(AWAY.map).toEqual({ employee: "employee_id", who: "staff_ref", first_day: "first_day", last_day: "last_day", first_part: "first_part", last_part: "last_part" });
  });

  it("does so when a request counts, and takes it back when it is taken back; a closed one stays", () => {
    const states = (requests.states as { moves: Record<string, unknown> }).moves;
    const [on, back] = [AWAY.post.on.to, AWAY.reverse.on.to];
    expect(Object.keys(states).filter((state) => !on.includes(state) && !back.includes(state)).sort()).toEqual(["closed", "declined", "pending"]);
    expect(AWAY.onChange).toBe("repost");
  });

  it("keeps no name on the request, and shows the reference on it to nobody", () => {
    expect(requests.columns.filter((c) => /name|email/.test(c.ref))).toEqual([]);
    const reading = ROLES.flatMap((r) => (r as unknown as { limits?: Record<string, { readable?: string[] }> }).limits?.["leave_requests"]?.readable ?? []);
    expect(reading).toContain("employee_id");
    expect(reading).not.toContain("staff_ref");
  });
});

describe("the go-live day (lane F's Found 27)", () => {
  it("is a date Settings keeps, empty until HR sets it, which only HR reads and writes", () => {
    const settings = TABLES.find((t) => t.ref === "settings")!;
    expect(settings.columns.find((c) => c.ref === "go_live")).toMatchObject({ type: "date", nullable: true });
    expect(settings.columns.find((c) => c.ref === "go_live")?.default).toBeUndefined();
    const roles = (buildManifest() as { roles: { key: string; permissions?: string[]; limits?: Record<string, { readable?: string[]; writable?: string[] }> }[] }).roles;
    const writers = roles.filter((r) => r.permissions?.includes("table:@settings:update"));
    // The Confidential role writes its area's switch alone (S45); of the rest, only HR writes the go-live day.
    expect(writers.filter((r) => r.limits?.["settings"]?.writable?.includes("go_live") !== false).map((r) => r.key)).toEqual(["hr"]);
    expect(roles.find((r) => r.key === "hr")!.limits?.["settings"]?.writable).toContain("go_live");
    for (const role of roles.filter((r) => r.key !== "hr" && r.permissions?.includes("table:@settings:read"))) {
      expect(role.limits?.["settings"]?.readable, role.key).toBeDefined();
      expect(role.limits?.["settings"]?.readable, role.key).not.toContain("go_live");
    }
  });
});

describe("what's switched on (S45, P2b-F20)", () => {
  type Limit = { readable?: string[]; writable?: string[] };
  const roles = (buildManifest() as { roles: { key: string; permissions?: string[]; limits?: Record<string, Limit> }[] }).roles;
  const settings = TABLES.find((t) => t.ref === "settings")!;

  it("is five switches, on but for the Absence by team report, with one Absence switch only", () => {
    expect(SWITCHES.map((ref) => settings.columns.find((c) => c.ref === ref)).map((c) => [c?.ref, c?.type, c?.default, c?.nullable])).toEqual([
      ["time_in_lieu_on", "bool", true, undefined],
      ["checklists_on", "bool", true, undefined],
      ["company_documents_on", "bool", true, undefined],
      ["confidential_area_on", "bool", true, undefined],
      ["absence_by_team_on", "bool", false, undefined],
    ]);
    expect(TABLES.flatMap((t) => t.columns.filter((c) => /absence/.test(c.ref) && c.type === "bool").map((c) => `${t.ref}.${c.ref}`))).toEqual(["settings.absence_by_team_on"]);
  });

  it("is read by everyone who reads the settings", () => {
    for (const role of roles.filter((r) => r.permissions?.includes("table:@settings:read"))) {
      const readable = role.limits?.["settings"]?.readable;
      if (readable !== undefined) expect(readable, role.key).toEqual(expect.arrayContaining(SWITCHES));
    }
  });

  it("lets HR turn every switch but the confidential area's, which only the Confidential role turns", () => {
    const hr = roles.find((r) => r.key === "hr")!;
    expect(hr.permissions).toContain("table:@settings:read");
    expect(hr.limits?.["settings"]?.readable).toBeUndefined();
    expect(hr.limits?.["settings"]?.writable).toEqual(expect.arrayContaining(SWITCHES.filter((s) => s !== CONFIDENTIAL_SWITCH)));
    expect(hr.limits?.["settings"]?.writable).not.toContain(CONFIDENTIAL_SWITCH);
    const confidential = roles.find((r) => r.key === "confidential")!;
    expect(confidential.permissions).toEqual(expect.arrayContaining(["table:@settings:read", "table:@settings:update"]));
    expect(confidential.limits?.["settings"]?.writable).toEqual([CONFIDENTIAL_SWITCH]);
    const writers = roles.filter((r) => r.permissions?.includes("table:@settings:update")).map((r) => r.key);
    expect(writers).toEqual(["hr", "confidential"]);
    for (const role of roles.filter((r) => r.permissions?.includes("table:@settings:update"))) expect(role.limits?.["settings"]?.writable, role.key).toBeDefined();
  });
});

describe("the expiry notice of confidential documents (S39, M16)", () => {
  const manifest = buildManifest() as {
    outbox: { kinds: Record<string, string>; classes: Record<string, string>; columns: Record<string, string> };
    emailTemplates: { key: string; locales: { "en-US": { subject: string; blocks: { data: { paras: string[] } }[] } } }[];
    roles: { key: string; permissions?: string[]; limits?: Record<string, { readable?: string[] }> }[];
  };

  it("is on the one read-logged table, by its expiry date, over the Overview's 90 days", () => {
    expect(TABLES.filter((t) => t.expiryNotice !== undefined).map((t) => [t.ref, t.expiryNotice])).toEqual([["confidential_documents", { column: "expires_on", days: 90 }]]);
    const table = TABLES.find((t) => t.ref === "confidential_documents")!;
    expect(table.readLog).toBeDefined();
    expect(table.columns.find((c) => c.ref === "expires_on")?.type).toBe("date");
  });

  it("goes out as records-expiring, once per count and date, the count kept in a text column wide enough", () => {
    expect(manifest.outbox.kinds["records-expiring"]).toBe("hr-records-expiring");
    expect(manifest.outbox.classes["records-expiring"]).toBe("service");
    expect([manifest.outbox.columns["repeatKey"], manifest.outbox.columns["was"]]).toEqual(["repeat_key", "was"]);
    const was = TABLES.find((t) => t.ref === "outbox")!.columns.find((c) => c.ref === "was")!;
    expect([was.type, was.nullable]).toEqual(["text", true]);
    expect(was.maxLength).toBeGreaterThanOrEqual(1000);
  });

  it("says no name, title or kind, and keeps the count from HR, who reads no confidential document", () => {
    const mail = manifest.emailTemplates.find((t) => t.key === "hr-records-expiring")!;
    const words = `${mail.locales["en-US"].subject} ${mail.locales["en-US"].blocks.flatMap((b) => b.data.paras).join(" ")}`;
    expect(words).not.toMatch(/right to work|medical|passport|visa/i);
    // T08's template reads the two figures and the reader's own first name, and nothing of a document.
    for (const [, name] of words.matchAll(/\{\{([^}]*)\}\}/g)) expect(["expiring.count", "expiring.first", "recipient.first_name", "appName"]).toContain(name);
    const hr = manifest.roles.find((r) => r.key === "hr")!;
    expect(hr.permissions).toContain("table:@outbox:read");
    expect(hr.limits?.["outbox"]?.readable).not.toContain("was");
    expect(hr.limits?.["outbox"]?.readable).toContain("repeat_key");
    expect(hr.permissions).not.toContain("table:@confidential_documents:read");
  });
});
