/**
 * `manifest.json`, assembled from the modules beside this file. The file is
 * checked in; `npm run manifest` writes it and the drift test holds the two
 * together.
 */
import { LEAVE_TYPES } from "../leave-types.ts";
import { POINTS_TO_CHECK } from "../legal/points-to-check.ts";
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

/** Release 4 of the rework, a patch (every app release is one): time off reaches the staff rota. The manifest alone carries an app's version (`package.json`'s is never read). */
export const VERSION = "0.2.4";

/**
 * The engine release this version is tested on. The word it needs is a
 * request that hands its days to an add-on (`leave.ts`, `AWAY`): an older
 * engine refuses the posting, or never tells it of a decision.
 */
export const MIN_ADMINIUM = "0.4.34";

/** 0.1.x kept its tables unprefixed and in another shape: it cannot be updated in place. */
export const UPDATES_FROM = ">=0.2.0";

export const STAFF_ROUTES = { home: "/" };

/** What a new company starts with: one settings row, in which who sees an absence starts narrow (Q16), and the types of leave. The sample's rows point at the types by their label. */
const SEEDS = [
  { table: "settings", rows: [{ away_scope: "team" }] },
  { table: "leave_types", rows: LEAVE_TYPES.map((type) => ({ "@label": `type:${type.code}`, ...type })) },
];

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
    points: POINTS_TO_CHECK,
    sampleData: { file: "seeds/hr.sample.json", people: SAMPLE_PEOPLE },
  };
}

/** The file's text: two-space JSON and a final newline. */
export function manifestText(): string {
  return `${JSON.stringify(buildManifest(), null, 2)}\n`;
}
