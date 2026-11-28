/**
 * What the shipped desk may not reach: the fake, the sample, or the public API.
 * `vite build` only follows imports, so an import is the whole question.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("..", import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const shipped = [...files(join(SRC, "desk")), join(SRC, "main.tsx"), join(SRC, "urlSync.ts"), join(SRC, "embed.ts")].filter((path) => !/\.test\.tsx?$/.test(path) && !relative(SRC, path).startsWith(join("desk", "testing")));
const importsOf = (path: string) => [...readFileSync(path, "utf8").matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1]!);

describe("the shipped desk", () => {
  it("is a real list of files", () => {
    expect(shipped.length).toBeGreaterThan(15);
  });

  // `main.tsx` starts the demo behind a flag the staff build folds away (`surface.ts`); nothing else may reach it.
  it("imports nothing from testing/ or demo/, and no sample", () => {
    const wrong = shipped.flatMap((path) => importsOf(path).filter((name) => /testing\/|\/sample\/|foundry|seeds\//.test(name) || (!path.endsWith("main.tsx") && /(^|\/)demo\//.test(name))).map((name) => `${relative(SRC, path)}: ${name}`));
    expect(wrong).toEqual([]);
  });

  it("never speaks to the public API", () => {
    const wrong = shipped.filter((path) => /public-client|\/api\/v1\/public/.test(readFileSync(path, "utf8"))).map((path) => relative(SRC, path));
    expect(wrong).toEqual([]);
  });
});
