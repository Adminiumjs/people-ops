/**
 * One screen group's words: each key with its eight languages, in the fixed
 * order of `LANGS`. The tuple makes a missing language a type error, and the
 * parity test holds the blanks and the plural forms.
 *
 * A value with `|` is a plural: one form per plural rule of that language, in
 * CLDR's order (`one|other`; Czech `one|few|other`; Arabic
 * `zero|one|two|few|many|other`; Chinese one form), filled with `{count}`.
 */
export const LANGS = ["en-US", "de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"] as const;

export type Words = readonly [en: string, de: string, fr: string, cs: string, da: string, zhCN: string, zhTW: string, ar: string];

export const group = <const K extends string>(words: Record<K, Words>): Record<K, Words> => words;
