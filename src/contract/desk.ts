/**
 * The door the staff build boots, over a contract caller's session: the same
 * `AdminiumDesk`, transport and staff config the desk runs on, so a screen's
 * own reads and moves run unchanged against the contract's Adminium.
 *
 * Tests only; nothing that ships imports it.
 */
import { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { Me } from "../desk/door.ts";
import { createSessionTransport } from "../desk/transport/sessionSource.ts";
import { loadStaffConfig } from "../desk/transport/staffConnection.ts";
import type { Caller } from "./harness.ts";

export async function deskOf(caller: Caller): Promise<{ desk: AdminiumDesk; userId: string }> {
  const fetchImpl = caller.fetchAs();
  const config = () => loadStaffConfig({ hostedStaff: true, base: "/apps/hr/staff/", fetchImpl });
  const cfg = await config();
  if (cfg?.user === null || cfg?.user === undefined || cfg.csrfToken === null) throw new Error("the staff config named nobody signed in");
  const transport = createSessionTransport({
    tableOfRef: cfg.tables,
    connectionId: cfg.connectionId ?? undefined,
    installId: cfg.installId,
    staff: { csrfToken: cfg.csrfToken, timezone: cfg.timezone, timezoneSource: cfg.timezoneSource, serverTimezone: cfg.serverTimezone, currency: cfg.currency },
    refreshToken: async () => (await config())?.csrfToken ?? null,
    fetchImpl,
  });
  return { desk: new AdminiumDesk(transport, cfg, { fetchImpl }), userId: cfg.user.id };
}

/** The person this desk resolves to, as the shell resolves them before any screen. */
export async function meOf(desk: AdminiumDesk): Promise<Me> {
  const standing = await desk.standing();
  if (standing.state !== "linked") throw new Error("this account resolved to nobody");
  return standing.me;
}
