/**
 * The manifest's labels in the seven languages beside English, by their
 * English text. A label not here is written in English alone and listed in
 * `untranslated-labels.json`; the translation round (plan 81, T09) fills this.
 */
import type { Translation } from "./labels.ts";

export const WORDS: Record<string, Translation> = {};
