#!/usr/bin/env node
/**
 * Re-vendor `src/desk/hr/limit-words.ts` from the Adminium product checkout.
 *
 * ── WHY ────────────────────────────────────────────────────────────────────
 * What a country's preset does not model (S50 b, D19) is the engine's words:
 * the setup read answers them per policy group, in the reader's language. But
 * HR picks a country BEFORE any group of it exists (Leave rules' new group,
 * the small-team setup), and the demo has no engine. So the desk keeps a copy
 * of the very same sentences, taken from the engine's catalogue
 * (`packages/i18n/locales/<tag>/email.json`, `leaveLimits`), never written by
 * hand. Where a group exists, the screens show the setup read's own words.
 *
 *   node scripts/sync-limit-words.mjs [--check]
 *
 * `--check` writes nothing and exits non-zero if the copy is out of date.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const product = process.env.ADMINIUM_REPO ?? join(repo, '..', 'adminium');
const dest = join(repo, 'src', 'desk', 'hr', 'limit-words.ts');
const check = process.argv.includes('--check');

/** The desk's eight languages, in `LANGS` order. */
const TAGS = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'zh-CN', 'zh-TW', 'ar-EG'];
/** The catalogue's group name for each preset key. */
const PRESETS = { englandWales: 'england-wales', germany: 'germany', us: 'us', france: 'france', denmark: 'denmark', czechia: 'czechia' };

if (!existsSync(product)) {
  console.info(`[sync-limit-words] no Adminium checkout at ${product}. Clone it beside this repo or set ADMINIUM_REPO. Nothing to do.`);
  process.exit(0);
}

function abort(message) {
  console.error(`✖ ${message}\n  Nothing was written.`);
  process.exit(1);
}

const words = {};
for (const tag of TAGS) {
  const path = join(product, 'packages', 'i18n', 'locales', tag, 'email.json');
  if (!existsSync(path)) abort(`${path} is missing: is it an engine with the presets' limits (S50 b)?`);
  const limits = JSON.parse(readFileSync(path, 'utf8'))['leaveLimits'];
  if (limits === undefined) abort(`${tag}/email.json has no leaveLimits`);
  for (const [group, preset] of Object.entries(PRESETS)) {
    const one = limits[group];
    if (one === undefined || typeof one !== 'object') abort(`${tag}/email.json has no leaveLimits.${group}`);
    const sentences = Object.values(one);
    if (sentences.some((s) => typeof s !== 'string' || s.trim() === '')) abort(`${tag}/email.json leaveLimits.${group} has a blank`);
    const english = words[preset]?.['en-US'];
    if (english !== undefined && english.length !== sentences.length) abort(`${tag} has ${sentences.length} limits for ${preset}, English ${english.length}`);
    (words[preset] ??= {})[tag] = sentences;
  }
  for (const group of Object.keys(limits)) if (!(group in PRESETS)) abort(`leaveLimits.${group} is a preset this desk does not offer yet: add it to PRESETS`);
}

const header =
  '/*\n * VENDORED from the engine\'s catalogue (packages/i18n/locales/<tag>/email.json,\n' +
  ' * `leaveLimits`). Never hand-edit this copy: change the engine and re-run\n' +
  ' * `node scripts/sync-limit-words.mjs`.\n' +
  ' *\n' +
  ' * What each country\'s preset does not model (S50 b, D19), one plain sentence\n' +
  ' * each, in the desk\'s eight languages, in the order the preset states them.\n */\n';
const body =
  'import type { LocaleTag } from "../../i18n/locales.ts";\n\n' +
  `export type LimitPreset = ${Object.values(PRESETS).map((p) => JSON.stringify(p)).join(' | ')};\n\n` +
  `export const LIMIT_WORDS: Readonly<Record<LimitPreset, Readonly<Record<LocaleTag, readonly string[]>>>> = ${JSON.stringify(words, null, 2)};\n`;
const text = header + body;

const current = existsSync(dest) ? readFileSync(dest, 'utf8') : null;
if (current === text) {
  console.log('✓ the limit words match the engine.');
  process.exit(0);
}
if (check) {
  console.error(`✖ src/desk/hr/limit-words.ts is out of date with ${product}`);
  process.exit(1);
}
writeFileSync(dest, text);
console.log('↻ src/desk/hr/limit-words.ts  ← packages/i18n/locales/*/email.json leaveLimits');
