/**
 * `manifest.json`, assembled from the modules beside this file. The file is
 * checked in; `npm run manifest` writes it and the drift test holds the two
 * together.
 */
import { SAMPLE_PEOPLE } from "../sample/foundry.ts";
import { ADD_ONS } from "./add-ons.ts";
import { AUTOMATIONS } from "./automations.ts";
import { emailTemplates } from "./emails.ts";
import { OUTBOX } from "./outbox.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { PERSON_IMPORT } from "./person-import.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { RECORD_ADDRESSES } from "./rule-mails.ts";
import { ROLES, STAFF_ACCOUNTS } from "./roles.ts";
import { TABLES } from "./tables/index.ts";

/** Release 3 of the rework, a patch (every app release is one): the first licensed under MIT. The manifest alone carries an app's version (`package.json`'s is never read). */
export const VERSION = "0.2.2";

/**
 * The engine release that first reads release 2's words (the leave word's
 * `absenceByTeam`, the weekly note's outbox kind, France, Denmark and
 * Czechia): the next engine patch after 0.3.80, never below the release that
 * first reads the leave words (`LEAVE_MIN`, the engine's own).
 */
export const MIN_ADMINIUM = "0.3.81";

/** 0.1.x kept its tables unprefixed and in another shape: it cannot be updated in place. */
export const UPDATES_FROM = ">=0.2.0";

export const STAFF_ROUTES = { home: "/" };

/** The one row a new company starts with. Who sees an absence starts narrow (Q16). */
const SEEDS = [{ table: "settings", rows: [{ away_scope: "team" }] }];

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: "hr",
    name: "People Ops",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.hr.desc",
      fallback: "Time off, a people directory, joining and leaving checklists and company documents, with every rule decided by your own database.",
    },
    categories: ["internal-tools"],
    compatibility: {
      minAdminiumVersion: MIN_ADMINIUM,
      updatesFrom: UPDATES_FROM,
      engines: ["sqlite", "postgres", "mysql"],
    },
    capabilities: ["email-delivery", "file-storage"],
    addOns: ADD_ONS,
    frontends: [{ side: "staff", kind: "spa", entry: "index.html", placement: "internal", routes: STAFF_ROUTES, records: RECORD_ADDRESSES }],
    navGroups: NAV_GROUPS,
    requiredSchema: { prefixed: true, tables: TABLES },
    seeds: SEEDS,
    pages: pages(),
    roles: ROLES,
    staffAccounts: STAFF_ACCOUNTS,
    personImport: PERSON_IMPORT,
    recordClasses: RECORD_CLASSES,
    outbox: OUTBOX,
    emailTemplates: emailTemplates(),
    automations: AUTOMATIONS,
    sampleData: { file: "seeds/hr.sample.json", people: SAMPLE_PEOPLE },
  };
}

/** The file's text: two-space JSON and a final newline. */
export function manifestText(): string {
  return `${JSON.stringify(buildManifest(), null, 2)}\n`;
}
