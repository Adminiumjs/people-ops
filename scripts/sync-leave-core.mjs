#!/usr/bin/env node
/**
 * Re-vendor `src/leave-core/` from the Adminium product checkout.
 *
 * ── WHY THIS IS ITS OWN SCRIPT ─────────────────────────────────────────────
 * The demo counts days with the same code the server does, so a visitor can
 * never be told a different figure. That code is `packages/manifest/src/leave/`.
 * It cannot travel with the validator: `sync-manifest-validator.mjs` treats
 * every import as one flat name in one folder, so a `./leave/x.js` import in
 * `schema.ts`'s graph would abort the sync in all fifteen app repos. And shipped
 * code may not import `src/testing/`, so the demo could not read that copy.
 *
 * ── WHAT IT COPIES, AND THE ONLY EDITS IT MAKES ────────────────────────────
 * `leave/*.ts` and the flat `leave-shape.ts`, side by side in `src/leave-core/`:
 *
 *   1. The SPDX line becomes a provenance header naming the source path.
 *   2. `../leave-shape.js` becomes `./leave-shape.ts`.
 *   3. Every other relative `.js` specifier becomes `.ts`.
 *
 * Anything else is a refusal: a package import (zod included), a path outside
 * the copied set, a folder inside `leave/`, or an import in `leave-shape.ts`,
 * which imports nothing. A copy that is subtly wrong is worse than a stale one.
 *
 *   node scripts/sync-leave-core.mjs [--check]
 *
 * `--check` writes nothing and exits non-zero if any copy is out of date.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const product = process.env.ADMINIUM_REPO ?? join(repo, '..', 'adminium');
const dest = join(repo, 'src', 'leave-core');
const check = process.argv.includes('--check');

const SHAPE = 'packages/manifest/src/leave-shape.ts';
const CORE = 'packages/manifest/src/leave';

if (!existsSync(product)) {
  console.info(`[sync-leave-core] no Adminium checkout at ${product}. Clone it beside this repo or set ADMINIUM_REPO. Nothing to do.`);
  process.exit(0);
}

function abort(message) {
  console.error(`✖ ${message}\n  Nothing was written.`);
  process.exit(1);
}

const coreDir = join(product, CORE);
if (!existsSync(coreDir) || !existsSync(join(product, SHAPE))) abort(`${product} has no ${CORE}/ and ${SHAPE}: is it an engine with the leave word?`);

const entries = readdirSync(coreDir, { withFileTypes: true });
const inner = entries.find((entry) => entry.isDirectory());
if (inner !== undefined) abort(`${CORE}/${inner.name}/ is a folder: the core is one flat directory.`);
const coreFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.ts')).map((entry) => entry.name).sort();
if (coreFiles.includes('leave-shape.ts')) abort(`${CORE}/leave-shape.ts would overwrite the shape: rename it.`);

/** [source path, name in src/leave-core/] */
const FILES = [[SHAPE, 'leave-shape.ts'], ...coreFiles.map((name) => [`${CORE}/${name}`, name])];
const VENDORED = new Set(FILES.map(([, base]) => base));

// TypeScript's own scanner: it sees every import form and ignores comments and strings.
const { default: ts } = await import('typescript');
const specifiersOf = (text) => ts.preProcessFile(text, true, true).importedFiles.map((file) => file.fileName);

function vendor(srcRel, base) {
  const text = readFileSync(join(product, srcRel), 'utf8');
  for (const spec of specifiersOf(text)) {
    if (base === 'leave-shape.ts') throw new Error(`${srcRel} imports "${spec}": the shape imports nothing.`);
    if (spec === '../leave-shape.js') continue;
    const match = /^\.\/([^/]+)\.js$/.exec(spec);
    if (match === null) throw new Error(`${srcRel} imports "${spec}": the core imports only itself and ../leave-shape.js.`);
    if (!VENDORED.has(`${match[1]}.ts`)) throw new Error(`${srcRel} imports "${spec}", which is not one of the core's files.`);
  }
  const header =
    `/*\n * VENDORED VERBATIM from ${srcRel}.\n` +
    ' * Never hand-edit this copy: change the monorepo package and re-run\n' +
    ' * `node scripts/sync-leave-core.mjs`.\n' +
    ' *\n' +
    ' * The only edits are import specifiers: `../leave-shape.js` becomes\n' +
    ' * `./leave-shape.ts`, and `.js` becomes `.ts`.\n */';
  let out = text.replace(/^\/\/ SPDX-License-Identifier:[^\n]*\n/, `${header}\n`);
  if (out === text) out = `${header}\n${text}`;
  out = out.replace(/(['"])\.\.\/leave-shape\.js\1/g, "$1./leave-shape.ts$1");
  return out.replace(/(['"])(\.\/[^'"/]+)\.js\1/g, '$1$2.ts$1');
}

const next = new Map();
for (const [srcRel, base] of FILES) {
  try {
    next.set(base, vendor(srcRel, base));
  } catch (error) {
    abort(error.message);
  }
}

let stale = 0;
const sources = new Map(FILES.map(([srcRel, base]) => [base, srcRel]));
if (!check) mkdirSync(dest, { recursive: true });
for (const [base, text] of next) {
  const path = join(dest, base);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (current === text) continue;
  stale += 1;
  if (check) console.error(`✖ ${base} is out of date with ${sources.get(base)}`);
  else {
    writeFileSync(path, text);
    console.log(`↻ ${base}  ← ${sources.get(base)}`);
  }
}
// A file the core no longer has must not linger: the demo could keep importing it.
for (const name of existsSync(dest) ? readdirSync(dest) : []) {
  if (next.has(name) || !name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
  stale += 1;
  if (check) console.error(`✖ ${name} is no longer in the core`);
  else {
    rmSync(join(dest, name));
    console.log(`✖ ${name}  removed: no longer in the core`);
  }
}

if (stale === 0) console.log('✓ the vendored leave core matches the product.');
else if (check) {
  console.error('\nRun `node scripts/sync-leave-core.mjs` to re-vendor.');
  process.exit(1);
}
