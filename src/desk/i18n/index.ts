/**
 * The desk's words, in the eight languages. Each screen group keeps its own
 * file under `groups/`; `all.ts` lists them.
 *
 * A count picks its plural by `|`, in the order each language's rules give.
 * In a right-to-left page a filled-in value is isolated, so a name or a figure
 * keeps its own direction inside the sentence.
 */
import { useMemo } from "react";

import { useI18n, type LocaleTag } from "../../i18n/index.tsx";
import { GROUPS } from "./all.ts";
import { LANGS, type Words } from "./group.ts";

export type { DeskKey } from "./all.ts";
import type { DeskKey } from "./all.ts";
export type DeskT = (key: DeskKey, params?: Record<string, string | number>, count?: number) => string;

const ALL: Readonly<Record<string, Words>> = Object.assign({}, ...Object.values(GROUPS)) as Record<string, Words>;

/** A rule with no form of its own here (French `many`, Czech `many`) takes the last form. */
export const PLURAL_ORDER: Record<LocaleTag, Intl.LDMLPluralRule[]> = {
  "en-US": ["one", "other"],
  "de-DE": ["one", "other"],
  "fr-FR": ["one", "other"],
  "da-DK": ["one", "other"],
  "cs-CZ": ["one", "few", "other"],
  "zh-CN": ["other"],
  "zh-TW": ["other"],
  "ar-EG": ["zero", "one", "two", "few", "many", "other"],
};

export function makeDeskT(locale: LocaleTag): DeskT {
  const at = LANGS.indexOf(locale);
  const rules = new Intl.PluralRules(locale);
  const rtl = locale.startsWith("ar");
  return (key, params, count) => {
    const words = ALL[key];
    let raw: string = words?.[at] ?? words?.[0] ?? key;
    if (count !== undefined && raw.includes("|")) {
      const variants = raw.split("|");
      const form = PLURAL_ORDER[locale].indexOf(rules.select(count));
      raw = variants[form === -1 ? variants.length - 1 : Math.min(form, variants.length - 1)]!;
    }
    const all = count === undefined ? params : { count, ...params };
    if (all === undefined) return raw;
    return raw.replace(/\{(\w+)\}/g, (whole: string, name: string) => {
      if (!(name in all)) return whole;
      const value = String(all[name]);
      return rtl ? `⁨${value}⁩` : value;
    });
  };
}

/** A refusal as the engine answers it: its code and its English words. */
export interface Refused {
  code?: string;
  wireCode?: string;
  message: string;
}

/**
 * Why the engine refused, in the reader's language (T09). The engine says it in English only, naming the
 * person or the year: English keeps those words, every other language says the same by the code. An
 * unknown code keeps the engine's words.
 */
export function makeWhy(locale: LocaleTag): (refused: Refused) => string {
  const t = makeDeskT(locale);
  return (refused) => {
    if (locale === "en-US") return refused.message;
    const key = `refusal.${refused.wireCode ?? refused.code ?? ""}`;
    return key in ALL ? t(key as DeskKey) : refused.message;
  };
}

export function useWhy(): (refused: Refused) => string {
  const { locale } = useI18n();
  return useMemo(() => makeWhy(locale), [locale]);
}

export function useDeskT(): DeskT {
  const { locale } = useI18n();
  return useMemo(() => makeDeskT(locale), [locale]);
}
