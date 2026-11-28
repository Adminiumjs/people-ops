/**
 * The website's demo card for People Ops (R6): which of the desk's screens and
 * which sample people the card offers, as data. The Vite config reads it and
 * the fleet's `demo-emit.ts` writes `dist/demo.json` from it on `build:demo`
 * only; `src/demoBridge.ts` answers to the same ids. Plain data, no DOM.
 *
 * Screens come from `DESK_NAV` (their view, icon and label), so the card can
 * never name a screen the desk lacks. Approvals is Jonas's: the card shows it
 * while the app says Jonas is the person.
 */
import { APP_KEY } from "../surface-nav.ts";
import { DESK_NAV } from "../desk/nav.ts";
import { GROUPS } from "../desk/i18n/all.ts";
import { LANGS, type Words } from "../desk/i18n/group.ts";
import { PERSONAS, type Persona } from "./personas.ts";

/** The folder under `/demo/` the website serves the demo from; the app itself is at `/demo/people-ops/app/`. */
export const DEMO_DIR = "people-ops";

/** The card's screens, by `DESK_NAV` id, and the person a screen is for when it is not everyone's. */
const SCREENS: readonly { id: string; persona?: Persona }[] = [{ id: "home" }, { id: "timeoff" }, { id: "approvals", persona: "jonas" }, { id: "me" }, { id: "docs" }];

export const CARD_SCREENS = SCREENS.map(({ id, persona }) => {
  const entry = DESK_NAV.find((one) => one.id === id);
  if (entry === undefined) throw new Error(`demo card: no desk screen "${id}"`);
  return { id: entry.id, view: entry.view, icon: entry.icon, side: entry.side, labelKey: entry.labelKey, ...(persona === undefined ? {} : { persona }) };
});

export const CARD_PERSONAS = PERSONAS.map((id) => ({ id, labelKey: `demo.persona.${id}`, who: { labelKey: `demo.who.${id}` } }));

export const DEMO_CARD = {
  appKey: APP_KEY,
  dir: DEMO_DIR,
  frames: ["phone", "desktop"] as ("phone" | "desktop")[],
  screens: CARD_SCREENS,
  personas: CARD_PERSONAS,
  note: { labelKey: "demo.note" },
};

/** The desk's eight bundles, flattened by language tag: `{ "de-DE": { "shell.nav.home": "Start", … }, … }`. */
export const CARD_MESSAGES: Record<string, Record<string, string>> = Object.fromEntries(
  LANGS.map((tag, at) => [tag, Object.fromEntries(Object.values(GROUPS).flatMap((words) => Object.entries(words as Record<string, Words>).map(([key, all]) => [key, all[at]!])))]),
);
