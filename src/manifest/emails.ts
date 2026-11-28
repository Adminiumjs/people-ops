/**
 * The app's e-mails (T08), one template per outbox kind, in the eight
 * languages. A language is only its words (`Words`): the layout is written once
 * below, so no language can lose a block the others have.
 *
 * Who reads which: a notice the leave engine writes goes to the people it
 * tells (`whoIsTold`). The person hears of their own request (`decided`,
 * `withdrawn`, `recorded`, `returned`, `adjusted`, the expiry notice) and,
 * from the daily job, `still-off` and `days-owed`; a cover hears `covering`;
 * whoever decides hears the rest, `waited` included. Either way:
 *
 *  - every mail about one request links to that request's own desk address
 *    (`time-off/<id>`, S31), which opens it as the reader stands to it: their
 *    own, or the decision. The link only opens; nothing decides by following it;
 *  - no template reads a leave type or says "sick" (BN-14), and none prints a
 *    balance or a figure of days: what changed and where to look;
 *  - the expiry notice is sent in the words stored when it was written (D27):
 *    the engine puts them in place of these blocks.
 *  - the weekly team note (M18) is sent in the words the engine writes for each
 *    manager, in their language; its blocks here stand only where it sends none.
 */
import { EMAIL_EN, type Words } from "./email-en.ts";
import { EMAIL_AR, EMAIL_CS, EMAIL_DA, EMAIL_DE, EMAIL_FR, EMAIL_ZH_CN, EMAIL_ZH_TW } from "./email-words.ts";
import { LOCALES, type Tag } from "./labels.ts";
import { KINDS, templateKey, type Kind } from "./outbox.ts";
import { RULE_MAILS, ruleLayout, ruleMailWords } from "./rule-mails.ts";

export { EMAIL_EN, type Words };

const MARKS: Record<string, string> = {
  "{N}": "{{recipient.first_name}}",
  // The person's account name (a `staff` column): their row's own name is personal, so no mail can print it.
  "{P}": "{{request.person_user_id.name}}",
  "{FROM}": "{{request.first_day}}",
  "{TO}": "{{request.last_day}}",
  "{NFROM}": "{{request.proposal_first_day}}",
  "{NTO}": "{{request.proposal_last_day}}",
  "{STATE}": "{{request.status.label}}",
  "{APP}": "{{appName}}",
  // M16's two figures (S39): how many confidential documents run out, and the first date. Never which.
  "{C}": "{{expiring.count}}",
  "{D}": "{{expiring.first}}",
};
const fill = (text: string) => text.replace(/\{[A-Z]+\}/g, (mark) => MARKS[mark] ?? mark);

/** One request's own desk address: it opens as the reader stands to the request (S31). */
export const REQUEST_LINK = "{{staff_url}}time-off/{{request.id}}";
/** The person's own time off, for a mail about their days rather than one request. */
export const MINE_LINK = "{{staff_url}}time-off";
/** The requests a person decides: where a cover's mail sends them (M12). */
export const QUEUE_LINK = "{{staff_url}}approvals";
/** Documents on the desk: where M16 sends a Confidential holder to see which documents run out. */
export const DOCUMENTS_LINK = "{{staff_url}}documents";

type Block = { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string }; otherwise?: string };

const para = (id: string, ...paras: string[]): Block => ({ block: "email.text", id, data: { paras: paras.map(fill) } });
const when = (variable: string, block: Block, otherwise?: string): Block => ({ ...block, showWhen: { var: variable }, ...(otherwise === undefined ? {} : { otherwise: fill(otherwise) }) });
const heading = (text: string, id = "heading"): Block => ({ block: "email.heading", id, data: { text: fill(text) } });
const button = (label: string, url: string): Block => ({ block: "email.button", id: "open", data: { label: fill(label), url } });
/** The engine fills `expiring.one` for a count of one and `expiring.many` for more: one of each pair is drawn. */
const ofCount = (one: Block, many: Block): Block[] => [when("expiring.one", one), when("expiring.many", many)];
const lines = (id: string, ...rows: { label: string; amount: string }[]): Block => ({ block: "email.tax-breakdown", id, data: { lines: rows.map((row) => ({ label: fill(row.label), amount: fill(row.amount) })) } });

/** Who and when: the request's own days. */
const days = (w: Words, withWho: boolean): Block =>
  lines("request", ...(withWho ? [{ label: w.who, amount: "{P}" }] : []), { label: w.firstDay, amount: "{FROM}" }, { label: w.lastDay, amount: "{TO}" });

/** The kinds told to the person the request is about; every other kind goes to whoever decides it. */
export const TO_THE_PERSON: ReadonlySet<Kind> = new Set(["leave-decided", "leave-withdrawn", "leave-recorded", "leave-returned", "leave-expiry", "leave-adjusted", "leave-still-off", "leave-days-owed"]);
/** The kinds about no one request: they link to the person's own time off. */
export const NOT_ONE_REQUEST: ReadonlySet<Kind> = new Set(["leave-returned", "leave-expiry", "leave-adjusted", "leave-covering", "leave-days-owed", "records-expiring"]);
/** The kinds about no one's time off: their reader holds a role, not a request (M16). */
export const ABOUT_RECORDS: ReadonlySet<Kind> = new Set(["records-expiring"]);
/** The kinds about a manager's team, not one request: they open the queue (M18). */
export const ABOUT_THE_TEAM: ReadonlySet<Kind> = new Set(["leave-weekly"]);

function blocks(kind: Kind, w: Words): Block[] {
  const k = w.kinds[kind];
  // An install with no public address has no link to give: the button is left out, never sent dead.
  const open = when("staff_url", kind === "leave-covering" ? button(w.openQueue, QUEUE_LINK) : ABOUT_THE_TEAM.has(kind) ? button(w.weekly.open, QUEUE_LINK) : ABOUT_RECORDS.has(kind) ? button(w.expiring.open, DOCUMENTS_LINK) : NOT_ONE_REQUEST.has(kind) ? button(w.openMine, MINE_LINK) : button(w.open, REQUEST_LINK));
  const why = para("why", TO_THE_PERSON.has(kind) ? w.whyYours : w.whyDecide);
  const deciding = [when("staff_url", para("link-only", w.linkOnly))];
  switch (kind) {
    case "leave-asked":
    case "leave-step":
      return [heading(k.heading), para("intro", k.intro), days(w, true), open, ...deciding, para("no-detail", w.noDetail), why];
    case "leave-change-asked":
      return [
        heading(k.heading),
        para("intro", k.intro),
        // A first day and no last is a proposal to give it up (S23).
        when("request.proposal_last_day", para("asked", w.changeLine), w.cancelLine),
        days(w, true),
        when("request.proposal_last_day", lines("instead", { label: w.askedFor, amount: "{NFROM} – {NTO}" })),
        para("stays", w.stays),
        open,
        ...deciding,
        why,
      ];
    case "leave-decided":
      return [heading(k.heading), para("intro", k.intro), days(w, false), lines("state", { label: w.now, amount: "{STATE}" }), para("read", w.readWhy), open, why];
    case "leave-cancelled":
      return [heading(k.heading), para("intro", k.intro, w.nothingToDo), days(w, true), open, why];
    case "leave-withdrawn":
      return [heading(k.heading), para("intro", k.intro), days(w, false), para("read", w.readWhy), open, why];
    case "leave-sick-reported":
    case "leave-sick-ended":
      // Who and from when: never why, never what kind.
      return [heading(k.heading), para("intro", k.intro), days(w, true), open, para("no-detail", w.noDetail), why];
    case "leave-recorded":
      return [heading(k.heading), para("intro", k.intro), days(w, false), open, why];
    case "leave-returned":
    case "leave-adjusted":
    case "leave-expiry":
      return [heading(k.heading), para("intro", k.intro), open, why];
    case "leave-waited":
      // The next person up, once the wait has run out (M03): who and when, then the decision.
      return [heading(k.heading), para("intro", k.intro), days(w, true), open, ...deciding, para("no-detail", w.noDetail), why];
    case "leave-still-off":
      // To the person (M11): never why, never what kind.
      return [heading(k.heading), para("intro", k.intro), open, para("no-detail", w.noDetail), why];
    case "leave-covering":
      // To the cover (M12): the notice names only them, so the mail names nobody else and counts nothing.
      return [heading(k.heading), para("intro", k.intro), open, why];
    case "leave-days-owed":
      // To the leaver on their last day (M17): no figure, which the notice doesn't carry.
      return [heading(k.heading), para("intro", k.intro), open, why];
    case "records-expiring":
      // To each Confidential holder (M16, S39): a count and the first date, never a name, title or kind.
      return [
        ...ofCount(heading(k.heading, "heading"), heading(w.expiring.headingMany, "heading-many")),
        ...ofCount(para("intro", k.intro), para("intro-many", w.expiring.introMany)),
        para("leaves-out", w.expiring.leavesOut),
        open,
        para("why", w.expiring.why),
      ];
    case "leave-weekly":
      // To each manager (M18, S53): the engine sends its own body (who is away, every line "Away", and what waits),
      // which takes the place of these blocks, as the expiry notice's does. Nothing here names a person or a type.
      return [heading(k.heading), para("intro", k.intro), open, para("why", w.weekly.why)];
  }
}

function layout(kind: Kind, w: Words) {
  const k = w.kinds[kind];
  return { subject: fill(k.subject), preheader: fill(k.preheader), blocks: blocks(kind, w), footer: fill(w.footer) };
}

export function emailWords(): Record<Tag, Words> {
  return {
    "en-US": EMAIL_EN,
    "de-DE": EMAIL_DE,
    "fr-FR": EMAIL_FR,
    "da-DK": EMAIL_DA,
    "cs-CZ": EMAIL_CS,
    "ar-EG": EMAIL_AR,
    "zh-CN": EMAIL_ZH_CN,
    "zh-TW": EMAIL_ZH_TW,
  };
}

/** Every `{{name}}` a template reads, and every value a block is drawn on. */
export function varsOf(content: unknown): string[] {
  const found = new Set<string>();
  for (const [, name] of JSON.stringify(content).matchAll(/\{\{([A-Za-z_][A-Za-z0-9_.]*)\}\}/g)) found.add(name!);
  // A block drawn only with a value reads it too (M16's `expiring.one` / `expiring.many`).
  for (const [, name] of JSON.stringify(content).matchAll(/"showWhen":\{"var":"([A-Za-z_][A-Za-z0-9_.]*)"\}/g)) found.add(name!);
  return [...found].filter((name) => /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)*$/.test(name) || name === "appName").sort();
}

/** The product's teal, which passes contrast on the button and on links. The sender and the name stay the workspace's. */
const BRAND = { name: "", mark: "logo", accent: "#0e7490", fromName: "", fromEmail: "" };

export function emailTemplates(): unknown[] {
  const words = emailWords();
  const of = <T>(pick: (w: Words) => T) => Object.fromEntries(LOCALES.map((tag) => [tag, pick(words[tag])]));
  const notices = KINDS.map((kind) => ({
    key: templateKey(kind),
    brand: BRAND,
    name: of((w) => w.kinds[kind].name),
    vars: varsOf(layout(kind, EMAIL_EN)),
    locales: of((w) => layout(kind, w)),
  }));
  // The rules' mails (`automations.ts`): about one row each, read as their reader reads it.
  const rules = ruleMailWords();
  const rulesMails = RULE_MAILS.map((mail) => ({
    key: mail,
    brand: BRAND,
    name: Object.fromEntries(LOCALES.map((tag) => [tag, rules[tag].mails[mail].name])),
    vars: varsOf(ruleLayout(mail, "en-US")),
    locales: Object.fromEntries(LOCALES.map((tag) => [tag, ruleLayout(mail, tag)])),
  }));
  return [...notices, ...rulesMails];
}

/** One template's layout in one language, for tests and previews. */
export const layoutOf = (kind: Kind, tag: Tag) => layout(kind, emailWords()[tag]);
