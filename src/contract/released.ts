/**
 * The RELEASED People package an update starts from: the published tarball's
 * own bytes, refused unless they hash to what `RELEASES.json` recorded when it
 * was published.
 *
 * The contract never downloads it: `CONTRACT_FROM_TARBALL` names the file,
 * fetched once from `https://downloads.adminium.dev/apps/hr/hr-<version>.tgz`.
 *
 * Tests only; nothing that ships imports it.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import type { Bundle } from "./harness.ts";

/** The release the update contract starts from: the first an install can be updated from (`updatesFrom`). */
export const RELEASED_FROM = "0.2.0";

/** Where it is published. */
export const RELEASED_URL = `https://downloads.adminium.dev/apps/hr/hr-${RELEASED_FROM}.tgz`;

const TARBALL = process.env["CONTRACT_FROM_TARBALL"] ?? "";

/** What the ledger recorded for a release: its integrity, or null when it has no row. */
export function ledgerIntegrity(version: string): string | null {
  const ledger = JSON.parse(readFileSync(new URL("../../RELEASES.json", import.meta.url), "utf8")) as { releases: { version: string; integrity: string }[] };
  return ledger.releases.find((r) => r.version === version)?.integrity ?? null;
}

/** Why the released package cannot be used here, or null when it can. */
export function releasedMissing(): string | null {
  if (TARBALL === "") return `CONTRACT_FROM_TARBALL is not set (curl -fo hr-${RELEASED_FROM}.tgz ${RELEASED_URL})`;
  if (!existsSync(TARBALL)) return `no file at CONTRACT_FROM_TARBALL (${TARBALL})`;
  if (ledgerIntegrity(RELEASED_FROM) === null) return `RELEASES.json has no row for ${RELEASED_FROM}`;
  return null;
}

/** One file of an npm-shaped tarball (`package/<path>`), or null. */
export function tarMember(gz: Buffer, path: string): Buffer | null {
  const tar = gunzipSync(gz);
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) return null;
    const name = header.subarray(0, 100).toString("latin1").replace(/\0.*$/s, "");
    const prefix = header.subarray(345, 500).toString("latin1").replace(/\0.*$/s, "");
    const size = parseInt(header.subarray(124, 136).toString("latin1").replace(/\0.*$/s, "").trim() || "0", 8);
    const full = prefix === "" ? name : `${prefix}/${name}`;
    if (full === `package/${path}`) return Buffer.from(tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

/**
 * The released package, as published: its bytes, their integrity, and the key
 * and version its own manifest says. Throws when the bytes are not the ones
 * the ledger recorded.
 */
export function releasedBundle(): Bundle & { key: string; version: string; manifest: string } {
  const buffer = readFileSync(TARBALL);
  const integrity = `sha512-${createHash("sha512").update(buffer).digest("base64")}`;
  const recorded = ledgerIntegrity(RELEASED_FROM);
  if (integrity !== recorded) throw new Error(`${TARBALL} is not the released ${RELEASED_FROM}: it hashes to ${integrity}, RELEASES.json recorded ${String(recorded)}`);
  const manifest = tarMember(buffer, "manifest.json");
  if (manifest === null) throw new Error(`${TARBALL} has no manifest.json`);
  const parsed = JSON.parse(manifest.toString("utf8")) as { key: string; version: string };
  if (parsed.version !== RELEASED_FROM) throw new Error(`${TARBALL}'s manifest says ${parsed.version}, not ${RELEASED_FROM}`);
  return { buffer, integrity, key: parsed.key, version: parsed.version, manifest: manifest.toString("utf8") };
}

/** The last release before this build: what a company has today. Its manifest and sample are read from its tag. */
export const LAST_RELEASE = "0.2.2";

/** The last release as its tag holds it, with stand-in pages (`appBundle`), or null when the tag is not in this clone. */
export function lastRelease(): { manifest: string; sample: string } | null {
  const file = (path: string) => execFileSync("git", ["show", `v${LAST_RELEASE}:${path}`], { cwd: new URL("../../", import.meta.url), stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
  try {
    const manifest = file("manifest.json");
    const { sampleData } = JSON.parse(manifest) as { sampleData?: { file: string } };
    return { manifest, sample: sampleData === undefined ? "" : file(sampleData.file) };
  } catch {
    return null;
  }
}
