/**
 * Foundry stood up for a contract: the BUILT Adminium booted on one engine, the
 * app installed as an operator installs it, London's clock set, and the sample
 * added at the moment the designs pin (Tuesday 17 November 2026, 9:40).
 *
 * Over HTTP only. Tests only; nothing that ships imports it.
 */
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ADD_ONS, addOnBundle, addSample, appBundle, boot, Caller, ok, type Bundle, type Engine, type Server } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";

export const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
/** Tuesday 17 November 2026, 9:40 in Sheffield, which is on UTC in November. */
export const CLOCK = Date.parse("2026-11-17T09:40:00Z");
/** The app's own prefix: every table it makes is `hr_<ref>`. */
export const PREFIX = "hr_";
/** A database name of this branch's own, so parallel runs never meet. */
export const dbName = (name: string, engine: Engine) => `p81_app_${name}_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`;
/** A port base of this lane's own: never the live CMS's 4610, and clear of the ports `fetch` refuses. */
export const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 7110);

export { ADD_ONS };

export type Row = Record<string, unknown>;

export interface Stand {
  server: Server;
  staff: Caller;
  connectionId: string;
  /** A table's data API path, by the app's ref. */
  data(ref: string): string;
  rows(ref: string): Promise<Row[]>;
  create(ref: string, values: Row): Promise<Row>;
  patch(ref: string, id: unknown, values: Row): Promise<Row>;
}

/**
 * Boot, install, set London's clock, and add the sample unless asked not to.
 * `app` installs a package as it is (a released tarball's own bytes) rather than this repo's.
 */
export async function standUp(engine: Engine, port: number, name: string, options: { sample?: boolean; clock?: number; manifest?: string; built?: boolean; app?: Bundle & { key: string; version: string } } = {}): Promise<Stand> {
  const clock = options.clock ?? CLOCK;
  const server = await boot(engine, port, clock - 60_000, { database: dbName(name, engine) });
  try {
    const staff = new Caller(server.base, { origin: server.base });
    await staff.signIn(ADMIN.email, ADMIN.password);
    let connectionId: string;
    if (engine === "sqlite") {
      const file = join(tmpdir(), `${dbName(name, engine)}-${String(port)}.db`);
      rmSync(file, { force: true });
      writeFileSync(file, "");
      connectionId = ok(await staff.post<{ id: string }>("/api/v1/connections", { name: "foundry", engine: "sqlite", dsn: `sqlite:${file}` }), 201).id;
    } else {
      connectionId = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
    }
    const addOns = ADD_ONS.map((key) => addOnBundle(key));
    for (const addOn of addOns) {
      const staged = await staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(addOn.integrity)}`, addOn.buffer);
      if (![200, 201].includes(staged.status)) throw new Error(`${addOn.key} upload: ${JSON.stringify(staged.body).slice(0, 600)}`);
    }
    const app = options.app ?? appBundle({ manifest: options.manifest ?? MANIFEST_TEXT, built: options.built === true });
    const staged = await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
    if (![200, 201].includes(staged.status)) throw new Error(`upload: ${JSON.stringify(staged.body).slice(0, 1500)}`);
    const body = { key: app.key, version: app.version, connectionId };
    const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body)).plan;
    if (!plan.installable) {
      const { problems } = plan as unknown as { problems?: unknown };
      throw new Error(`not installable: ${JSON.stringify(problems).slice(0, 3000)}`);
    }
    const installed = ok(await staff.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: addOns.map((a) => ({ key: a.key, version: a.version })) }));
    if (installed.rules.skipped.length > 0) throw new Error(`the install skipped rules: ${JSON.stringify(installed.rules.skipped).slice(0, 3000)}`);
    ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: "Europe/London" }));
    if (options.sample !== false) {
      await server.setClock(clock, true);
      await addSample(staff);
    }
    await server.setClock(clock);

    const data = (ref: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(`${PREFIX}${ref}`)}`;
    const rows = async (ref: string): Promise<Row[]> => {
      const out: Row[] = [];
      for (let offset = 0; ; offset += 200) {
        const page = ok(await staff.get<{ data: Row[] }>(`${data(ref)}?limit=200&offset=${String(offset)}`)).data;
        out.push(...page);
        if (page.length < 200) return out;
      }
    };
    const create = async (ref: string, values: Row) => {
      const reply = await staff.post<{ data: Row }>(data(ref), { values });
      if (reply.status !== 201 && reply.status !== 200) throw new Error(`create ${ref}: ${String(reply.status)} ${JSON.stringify(reply.body).slice(0, 800)}`);
      return reply.body.data;
    };
    const patch = async (ref: string, id: unknown, values: Row) => {
      const reply = await staff.patch<{ data: Row }>(`${data(ref)}/${encodeURIComponent(String(id))}`, { values });
      if (reply.status !== 200) throw new Error(`patch ${ref} ${String(id)}: ${String(reply.status)} ${JSON.stringify(reply.body).slice(0, 800)}`);
      return reply.body.data;
    };
    return { server, staff, connectionId, data, rows, create, patch };
  } catch (error) {
    await server.stop();
    throw error;
  }
}

export const num = (value: unknown) => Number(value);
