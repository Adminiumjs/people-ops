/** The points to check: whole in every language, about places there are, in the shape Adminium takes. */
import { describe, expect, it } from "vitest";

import { LOCALE_TAGS, type LocaleTag } from "../i18n/locales.ts";
import { LEAVE_TYPES } from "../leave-types.ts";
import { buildManifest } from "../manifest/build.ts";
import { RECORD_CLASSES } from "../manifest/record-classes.ts";
import { POINTS_TO_CHECK } from "./points-to-check.ts";

const { list, repository } = POINTS_TO_CHECK;
const TEXTS = ["title", "does", "why", "choice"] as const;
const manifest = buildManifest() as unknown as {
  points: unknown;
  emailTemplates: { key: string }[];
  requiredSchema: { tables: { ref: string; columns: { ref: string; default?: unknown; rules?: { validation?: { max?: number } } }[] }[] };
};
const column = (name: string) => {
  const [table, ref] = name.split(".");
  return manifest.requiredSchema.tables.find((t) => t.ref === table)?.columns.find((c) => c.ref === ref);
};

/** No fright, and no promise: not what it costs to be wrong, nor that somebody checked it or nobody need to. */
const NEVER = /\bpenalt|\bfines?\b|strafe|\bbu(ß|ss)geld|pénalit|\bamende|\bbøde|\bpokut|غرامة|罚款|罰款|(no|without an?) (lawyer|tax advis|accountant)|(keinen|ohne) (Anwalt|Steuerberat)|guarantee that|legally (safe|compliant)|rechtssicher|—/i;

describe("the points to check", () => {
  it("are each named once, with who to ask, and nothing Adminium does not take", () => {
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(100);
    expect(new Set(list.map((p) => p.key)).size).toBe(list.length);
    for (const p of list) {
      expect(p.key).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(Number.isInteger(p.rev) && p.rev >= 1, p.key).toBe(true);
      expect(["lawyer", "tax"], p.key).toContain(p.ask);
      for (const code of p.countries ?? []) expect(code, p.key).toMatch(/^[A-Z]{2}$/);
      expect(Object.keys(p).filter((k) => !["key", "rev", "ask", "countries", "where", ...TEXTS].includes(k)), p.key).toEqual([]);
    }
  });

  it("are written in the eight languages, within the length Adminium takes, with no fright and no promise", () => {
    for (const p of list) {
      for (const field of TEXTS) {
        expect(Object.keys(p[field]).sort(), `${p.key} ${field}`).toEqual([...LOCALE_TAGS].sort());
        for (const tag of LOCALE_TAGS as readonly LocaleTag[]) {
          const text = p[field][tag];
          const at = `${p.key} ${field} ${tag}`;
          expect(text.trim(), at).toBe(text);
          expect(text.length, at).toBeGreaterThan(0);
          expect(text.length, at).toBeLessThanOrEqual(field === "title" ? 120 : 1000);
          expect(text, at).not.toMatch(NEVER);
          if (tag !== "en-US") expect(text, at).not.toBe(p[field]["en-US"]);
        }
      }
    }
  });

  it("are about an e-mail or a setting there is", () => {
    for (const p of list) {
      expect((p.where ?? []).length, p.key).toBeLessThanOrEqual(6);
      for (const where of p.where ?? []) {
        const [kind, name = ""] = where.split(":");
        if (kind === "email") expect(manifest.emailTemplates.map((t) => t.key), where).toContain(name);
        else {
          expect(kind, where).toBe("setting");
          expect(column(name), where).toBeDefined();
        }
      }
    }
  });

  it("are in the manifest, suggested to this app's repository", () => {
    expect(manifest.points).toEqual(POINTS_TO_CHECK);
    expect(repository).toBe("https://github.com/Adminiumjs/people-ops");
  });

  it("say what the app does", () => {
    const says = (key: string, field: (typeof TEXTS)[number], words: string) => expect(list.find((p) => p.key === key)![field]["en-US"], key).toContain(words);
    const columnsOf = (ref: string) => manifest.requiredSchema.tables.find((t) => t.ref === ref)!.columns.map((c) => c.ref);
    // What a decision is needed for, and what is only recorded.
    expect(LEAVE_TYPES.filter((type) => type.needs_approval).map((type) => type.code)).toEqual(["annual", "unpaid", "toil"]);
    expect(LEAVE_TYPES.filter((type) => type.visibility === "discreet").map((type) => type.code)).toEqual(["sick", "parental"]);
    says("protected-leave", "does", "sick and parental leave are only recorded");
    // The report by team is off, colleagues see who is away in their own team.
    expect([column("settings.absence_by_team_on")!.default, column("settings.away_scope")!.default ?? "team"]).toEqual([false, "team"]);
    // No hours worked and no pay, anywhere.
    for (const table of manifest.requiredSchema.tables) for (const ref of columnsOf(table.ref)) expect(ref, `${table.ref}.${ref}`).not.toMatch(/salary|wage|iban|tax|national_id|clock|diagnos/);
    // How long things are kept.
    const keep = Object.fromEntries(RECORD_CLASSES.map((c) => [c.key, `${String(c.keep.n)} ${c.keep.unit}`]));
    expect([keep["time-off"], keep["policy-reads"], keep["personal-documents"], keep["employment-records"]]).toEqual(Array(4).fill("6 years"));
    expect([keep["confidential-documents"], keep["checklists"], keep["request-notes"]]).toEqual(["2 years", "2 years", "12 months"]);
    says("confidential-files", "does", "two years after the person left");
    says("leave-records", "does", "six years after those days expired");
  });

  it("name what the e-mails keep to themselves: no type of leave, no sickness", () => {
    for (const mail of manifest.emailTemplates as { key: string; locales: Record<string, unknown> }[]) {
      if (!/sick-reported|leave-asked|leave-decided/.test(mail.key)) continue;
      expect(JSON.stringify(mail.locales["en-US"]), mail.key).not.toMatch(/\bsick|ill\b|parental|leave_type|type\.name/i);
    }
  });
});
