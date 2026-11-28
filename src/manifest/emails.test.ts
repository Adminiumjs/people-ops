/**
 * The e-mails' own rules, held on every template in every language (T08):
 * one template per kind, the same blocks in each language, no mark left
 * unexpanded, a request's mail linking to that request's own desk address,
 * and no leave type, no sickness word and no figure anywhere (BN-14).
 */
import { describe, expect, it } from "vitest";

import { EMAIL_EN, emailTemplates, emailWords, layoutOf, MINE_LINK, NOT_ONE_REQUEST, REQUEST_LINK, TO_THE_PERSON } from "./emails.ts";
import { LOCALES } from "./labels.ts";
import { KINDS, templateKey } from "./outbox.ts";
import { RECORD_ADDRESSES, RULE_MAILS } from "./rule-mails.ts";

type Template = { key: string; vars: string[]; name: Record<string, string>; locales: Record<string, { subject: string; preheader: string; blocks: { block: string; id: string; data: Record<string, unknown> }[]; footer: string }> };
const all = emailTemplates() as Template[];
/** The leave notices' templates, one per outbox kind; the rules' mails are held below. */
const templates = all.filter((t) => t.key.startsWith("hr-leave-"));
const ruleTemplates = all.filter((t) => (RULE_MAILS as readonly string[]).includes(t.key));
const text = (value: unknown) => JSON.stringify(value);

/** Words for sickness in the eight languages: never in a mail, its subject or its preview. */
const SICK = /\bsick|\bill\b|illness|krank|malad|syg|nemoc|nemocn|مرض|مريض|病/i;

describe("the e-mails", () => {
  it("has one template per outbox kind, each in all eight languages", () => {
    expect(templates.map((t) => t.key)).toEqual(KINDS.map(templateKey));
    for (const t of templates) expect(Object.keys(t.locales).sort()).toEqual([...LOCALES].sort());
  });

  it("draws the same blocks in every language, with every mark expanded", () => {
    for (const t of templates) {
      const shape = (tag: string) => t.locales[tag]!.blocks.map((b) => `${b.block}:${b.id}`);
      for (const tag of LOCALES) {
        expect(shape(tag), `${t.key} ${tag}`).toEqual(shape("en-US"));
        expect(text(t.locales[tag]), `${t.key} ${tag}`).not.toMatch(/\{[A-Z]+\}/);
        expect(t.name[tag]?.trim() ?? "", `${t.key} ${tag}`).not.toBe("");
      }
    }
  });

  it("never reads a leave type, a balance or a figure of days (BN-14)", () => {
    for (const t of templates) {
      for (const name of t.vars) expect(name, t.key).not.toMatch(/leave_type|units|balance|reason|note|sick/);
      expect(text(t.locales), t.key).not.toMatch(/\{\{[^}]*(leave_type|units|balance|sick)[^}]*\}\}/);
    }
  });

  it("never says sick, in any language, subject, preview or body", () => {
    for (const t of templates) for (const tag of LOCALES) expect(text(t.locales[tag]), `${t.key} ${tag}`).not.toMatch(SICK);
  });

  it("links a request's mail to that request's own desk address, and the rest to the person's time off (S31)", () => {
    for (const kind of KINDS) {
      const buttons = layoutOf(kind, "en-US").blocks.filter((b) => b.block === "email.button");
      expect(buttons.map((b) => b.data["url"]), kind).toEqual([NOT_ONE_REQUEST.has(kind) ? MINE_LINK : REQUEST_LINK]);
      // Left out where the install has no public address, never sent dead.
      expect(buttons.map((b) => b.showWhen), kind).toEqual([{ var: "staff_url" }]);
      expect(REQUEST_LINK).toBe("{{staff_url}}time-off/{{request.id}}");
    }
  });

  it("tells a decider the link decides nothing, and says why each reader got it", () => {
    const en = EMAIL_EN;
    for (const kind of KINDS) {
      const all = text(layoutOf(kind, "en-US"));
      expect(all, kind).toContain(TO_THE_PERSON.has(kind) ? en.whyYours : en.whyDecide);
      if (["leave-asked", "leave-step", "leave-change-asked"].includes(kind)) expect(all, kind).toContain("The link only opens the request.");
    }
  });

  it("says a give-up apart from a change of days by the stored shape (S23)", () => {
    const change = layoutOf("leave-change-asked", "en-US").blocks.find((b) => b.id === "asked") as { showWhen?: { var: string }; otherwise?: string };
    expect(change.showWhen).toEqual({ var: "request.proposal_last_day" });
    expect(change.otherwise).toBe("{{request.person_user_id.name}} asked to give this time off up.");
  });

  it("keeps every language's words filled", () => {
    for (const [tag, words] of Object.entries(emailWords())) {
      const walk = (value: unknown, path: string): void => {
        if (typeof value === "string") expect(value.trim(), `${tag} ${path}`).not.toBe("");
        else if (value !== null && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
      };
      walk(words, "");
    }
  });
});

describe("the rules' mails (M14, M15)", () => {
  it("is one template per rule mail, the same blocks in all eight languages, every mark expanded", () => {
    expect(all.map((t) => t.key)).toEqual([...KINDS.map(templateKey), ...RULE_MAILS]);
    for (const t of ruleTemplates) {
      expect(Object.keys(t.locales).sort()).toEqual([...LOCALES].sort());
      const shape = (tag: string) => t.locales[tag]!.blocks.map((b) => `${b.block}:${b.id}`);
      for (const tag of LOCALES) {
        expect(shape(tag), `${t.key} ${tag}`).toEqual(shape("en-US"));
        expect(text(t.locales[tag]), `${t.key} ${tag}`).not.toMatch(/\{[A-Z]+\}/);
        expect(t.name[tag]?.trim() ?? "", `${t.key} ${tag}`).not.toBe("");
        expect(text(t.locales[tag]), `${t.key} ${tag}`).not.toMatch(SICK);
      }
    }
  });

  it("reads only the row's own columns, a policy's title by its link, and the row's address", () => {
    const allowed = /^(record\.[a-z_]+|record\.person_user_id\.name|policy|recordUrl|appName)$/;
    for (const t of ruleTemplates) {
      for (const name of t.vars) expect(name, t.key).toMatch(allowed);
      expect(t.vars.join(" "), t.key).not.toMatch(/leave|units|balance|reason|note|employee/);
    }
  });

  it("opens the row on the desk, and leaves the button out for somebody it has no address for", () => {
    for (const t of ruleTemplates) {
      const buttons = t.locales["en-US"]!.blocks.filter((b) => b.block === "email.button") as unknown as { data: { url: string }; showWhen: unknown }[];
      expect(buttons.map((b) => [b.data.url, b.showWhen]), t.key).toEqual([["{{recordUrl}}", { var: "recordUrl" }]]);
    }
    expect(Object.keys(RECORD_ADDRESSES).sort()).toEqual(["checklist_tasks", "checklists", "handbook_versions"]);
  });
});
