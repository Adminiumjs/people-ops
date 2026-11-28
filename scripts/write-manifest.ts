/**
 * `npm run manifest`: write `manifest.json` again from `src/manifest/`.
 *
 * It refuses a label still in English only (`src/manifest/words.ts` holds the
 * seven other languages): the drift test holds the same.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { manifestText } from "../src/manifest/build.ts";
import { untranslated } from "../src/manifest/labels.ts";

const file = join(import.meta.dirname, "..", "manifest.json");
writeFileSync(file, manifestText());
const english = untranslated();
if (english.length > 0) {
  console.error(`[manifest] ${String(english.length)} labels have no translation in src/manifest/words.ts:\n  ${english.join("\n  ")}`);
  process.exitCode = 1;
}
console.info("[manifest] wrote manifest.json");
