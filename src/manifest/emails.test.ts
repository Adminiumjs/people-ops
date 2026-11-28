/**
 * The e-mails' own rules, held on every template in every language (T08):
 * one template per kind, the same blocks in each language, no mark left
 * unexpanded, a request's mail linking to that request's own desk address,
 * and no leave type, no sickness word and no figure anywhere (BN-14).
 */
import { describe, expect, it } from "vitest";

import { ABOUT_RECORDS, ABOUT_THE_TEAM, DOCUMENTS_LINK, EMAIL_EN, emailTemplates, emailWords, layoutOf, MINE_LINK, NOT_ONE_REQUEST, QUEUE_LINK, REQUEST_LINK, TO_THE_PERSON } from "./emails.ts";
import { LOCALES } from "./labels.ts";
import { KINDS, templateKey } from "./outbox.ts";
import { EMAIL_AR, EMAIL_CS, EMAIL_DA, EMAIL_DE, EMAIL_FR, EMAIL_ZH_CN, EMAIL_ZH_TW } from "./email-words.ts";
import { RECORD_ADDRESSES, RULE_MAILS, ruleMailWords } from "./rule-mails.ts";

type Template = { key: string; vars: string[]; name: Record<string, string>; locales: Record<string, { subject: string; preheader: string; blocks: { block: string; id: string; data: Record<string, unknown> }[]; footer: string }> };
const all = emailTemplates() as Template[];
/** The notices' templates, one per outbox kind; the rules' mails are held below. */
const templates = all.filter((t) => (KINDS as readonly string[]).map(templateKey as (kind: string) => string).includes(t.key));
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
      expect(buttons.map((b) => b.data["url"]), kind).toEqual([kind === "leave-covering" || ABOUT_THE_TEAM.has(kind) ? QUEUE_LINK : ABOUT_RECORDS.has(kind) ? DOCUMENTS_LINK : NOT_ONE_REQUEST.has(kind) ? MINE_LINK : REQUEST_LINK]);
      // Left out where the install has no public address, never sent dead.
      expect(buttons.map((b) => b.showWhen), kind).toEqual([{ var: "staff_url" }]);
      expect(REQUEST_LINK).toBe("{{staff_url}}time-off/{{request.id}}");
    }
  });

  it("tells a decider the link decides nothing, and says why each reader got it", () => {
    const en = EMAIL_EN;
    for (const kind of KINDS) {
      const all = text(layoutOf(kind, "en-US"));
      expect(all, kind).toContain(ABOUT_RECORDS.has(kind) ? en.expiring.why.replace("{APP}", "{{appName}}") : ABOUT_THE_TEAM.has(kind) ? en.weekly.why : TO_THE_PERSON.has(kind) ? en.whyYours : en.whyDecide);
      if (["leave-asked", "leave-step", "leave-change-asked", "leave-waited"].includes(kind)) expect(all, kind).toContain("The link only opens the request.");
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

describe("the daily job's mails (M03, M11, M12, M17)", () => {
  it("are declared as the engine queues them: leave-<kind>, service mail", () => {
    for (const kind of ["waited", "still-off", "covering", "days-owed"]) expect(KINDS, kind).toContain(`leave-${kind}`);
  });

  it("send the cover to their approvals and name nobody they cover for (M12)", () => {
    const covering = text(layoutOf("leave-covering", "en-US"));
    expect(covering).toContain(QUEUE_LINK);
    expect(covering).not.toContain("{{request.");
  });

  it("ask the person whether they are still away without saying why (M11), and give the leaver no figure (M17)", () => {
    const still = layoutOf("leave-still-off", "en-US");
    expect(still.subject).toBe("Are you still away?");
    expect(text(still)).toContain("{{request.last_day}}");
    expect(text(still)).toContain(REQUEST_LINK);
    const owed = layoutOf("leave-days-owed", "en-US");
    expect(owed.subject).toBe("Days owed when you leave");
    expect(text(owed)).not.toMatch(/\{\{(request|units|balance|figure)/);
    expect(text(owed)).not.toMatch(/\bowes\b/);
  });

  it("tell the next person up who and when, and that the link decides nothing (M03)", () => {
    const waited = text(layoutOf("leave-waited", "en-US"));
    expect(waited).toContain("{{request.person_user_id.name}}");
    expect(waited).toContain(REQUEST_LINK);
    expect(waited).toContain(EMAIL_EN.whyDecide);
  });
});

describe("the weekly team note (M18, S53)", () => {
  it("is declared as the engine queues it, and opens the queue", () => {
    expect(KINDS).toContain("leave-weekly");
    const weekly = layoutOf("leave-weekly", "en-US");
    expect(weekly.subject).toBe("Your weekly team note");
    expect(text(weekly)).toContain(QUEUE_LINK);
    // About a team, never one request: no request's fields, and the person reading is the manager.
    expect(text(weekly)).not.toContain("{{request.");
    expect(TO_THE_PERSON.has("leave-weekly")).toBe(false);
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

describe("the confidential holders' expiry notice (M16, S39)", () => {
  const all16 = (tag: string) => layoutOf("records-expiring", tag as never);

  it("reads the count and the first date, and nothing of a document or a request", () => {
    const vars = templates.find((t) => t.key === templateKey("records-expiring"))!.vars;
    expect(vars).toEqual(["appName", "expiring.count", "expiring.first", "expiring.many", "expiring.one", "recipient.first_name", "staff_url"]);
    expect(text(all16("en-US"))).not.toMatch(/\{\{(request|notice|expiry)\./);
  });

  it("draws one heading and one intro for a count of one, the others for more", () => {
    const shown = all16("en-US").blocks.map((b) => [b.id, b.showWhen?.var ?? null]);
    expect(shown).toEqual([["heading", "expiring.one"], ["heading-many", "expiring.many"], ["intro", "expiring.one"], ["intro-many", "expiring.many"], ["leaves-out", null], ["open", "staff_url"], ["why", null]]);
  });

  it("says, in every language, that it leaves names and kinds out on purpose, and opens Documents", () => {
    expect(text(all16("en-US"))).toContain("This e-mail leaves out names and kinds on purpose.");
    expect(all16("en-US").subject).toBe("Confidential documents expiring: {{expiring.count}}, the first on {{expiring.first}}");
    for (const tag of LOCALES) {
      const layout = all16(tag);
      expect(text(layout), tag).toContain(emailWords()[tag].expiring.leavesOut);
      expect(layout.subject, tag).toContain("{{expiring.count}}");
      expect(layout.subject, tag).toContain("{{expiring.first}}");
      expect(layout.blocks.find((b) => b.block === "email.button")?.data["url"], tag).toBe(DOCUMENTS_LINK);
    }
  });
});

/** Every string of a language's words beside English's, by its path. */
function pairs(en: unknown, other: unknown, path = ""): [string, string, unknown][] {
  if (typeof en === "string") return [[path, en, other]];
  return Object.entries(en as Record<string, unknown>).flatMap(([key, value]) => pairs(value, (other as Record<string, unknown> | undefined)?.[key], `${path}.${key}`));
}
const marks = (text: string) => [...new Set(text.match(/\{[A-Z]+\}/g) ?? [])].sort();

describe("the e-mails' words (T09)", () => {
  const NOTICES = { "de-DE": EMAIL_DE, "fr-FR": EMAIL_FR, "da-DK": EMAIL_DA, "cs-CZ": EMAIL_CS, "ar-EG": EMAIL_AR, "zh-CN": EMAIL_ZH_CN, "zh-TW": EMAIL_ZH_TW };
  const RULES = ruleMailWords();

  it.each(Object.keys(NOTICES))("has every string in %s, with English's marks", (tag) => {
    for (const [en, other] of [[EMAIL_EN, NOTICES[tag as keyof typeof NOTICES]], [RULES["en-US"], RULES[tag as keyof typeof RULES]]] as const) {
      for (const [path, english, words] of pairs(en, other)) {
        expect(typeof words === "string" && words.trim() !== "", `${tag}${path}`).toBe(true);
        expect(marks(words as string), `${tag}${path}`).toEqual(marks(english));
      }
    }
  });

  it("says Sie in German, never du", () => {
    const german = JSON.stringify([EMAIL_DE, RULES["de-DE"]]);
    expect(german.match(/\b(du|dich|dir|dein\w*|Du|Dich|Dir|Dein\w*)\b/g) ?? []).toEqual([]);
  });
});
