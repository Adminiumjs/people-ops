/**
 * The vendored leave core: what the demo counts with. It matches the engine
 * when one is beside it, and on every machine it reaches for nothing outside
 * itself, so the page can never carry a second set of rules.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../../scripts/sync-leave-core.mjs", import.meta.url));
const ENGINE = process.env["ADMINIUM_REPO"];
const COPIES = readdirSync(HERE).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));

const run = (repo: string) => spawnSync(process.execPath, [SCRIPT, "--check"], { encoding: "utf8", env: { ...process.env, ADMINIUM_REPO: repo } });

describe("the copy", () => {
  it("holds the shape and the core's index", () => {
    expect(COPIES).toEqual(expect.arrayContaining(["index.ts", "leave-shape.ts"]));
  });

  it("imports only its own files", () => {
    for (const name of COPIES) {
      for (const { fileName } of ts.preProcessFile(readFileSync(join(HERE, name), "utf8"), true, true).importedFiles) {
        expect(fileName, name).toMatch(/^\.\/[^/]+\.ts$/);
        expect(COPIES, `${name} imports ${fileName}`).toContain(fileName.slice(2));
      }
    }
  });

  it.skipIf(!ENGINE)("matches the engine", () => {
    const result = run(ENGINE as string);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });
});

describe("the sync refuses", () => {
  const roots: string[] = [];
  afterAll(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  });

  function engine(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), "leave-core-"));
    roots.push(root);
    const src = join(root, "packages", "manifest", "src");
    mkdirSync(join(src, "leave"), { recursive: true });
    writeFileSync(join(src, "leave-shape.ts"), files["leave-shape.ts"] ?? "export const A = 1;\n");
    for (const [name, text] of Object.entries(files)) {
      if (name === "leave-shape.ts") continue;
      mkdirSync(join(src, "leave", name, ".."), { recursive: true });
      writeFileSync(join(src, "leave", name), text);
    }
    return root;
  }

  it.each([
    ["a package", { "a.ts": "import { z } from 'zod';\nexport const b = z;\n" }, '"zod"'],
    ["a file beside the core", { "a.ts": "export { x } from '../formula.js';\n" }, '"../formula.js"'],
    ["a dynamic import", { "a.ts": "export const b = () => import('node:fs');\n" }, '"node:fs"'],
    ["a neighbour that is not there", { "a.ts": "import './gone.js';\n" }, '"./gone.js"'],
    ["an import in the shape", { "leave-shape.ts": "import './x.js';\n", "a.ts": "export {};\n" }, "the shape imports nothing"],
    ["a folder in the core", { "deep/a.ts": "export {};\n" }, "one flat directory"],
  ])("%s", (_name, files, named) => {
    const result = run(engine(files as Record<string, string>));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(named);
  });
});
