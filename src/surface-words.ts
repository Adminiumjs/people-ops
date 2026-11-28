/**
 * The words `surface.json` carries, in the eight languages: the desk's own
 * section names, from its word groups. Read by the Vite config, so it imports
 * nothing that needs a browser.
 */
import { GROUPS } from "./desk/i18n/all.ts";
import { LANGS, type Words } from "./desk/i18n/group.ts";

const all: Record<string, Words> = Object.assign({}, ...Object.values(GROUPS));

export const SURFACE_MESSAGES: Record<string, Record<string, string>> = Object.fromEntries(
  LANGS.map((tag, index) => [tag, Object.fromEntries(Object.entries(all).map(([key, words]) => [key, words[index]!]))]),
);
