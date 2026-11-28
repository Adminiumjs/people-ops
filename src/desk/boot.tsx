/**
 * The staff build's start: the desk served by Adminium at `/apps/hr/staff/`,
 * riding the signed-in person's session.
 *
 * It reads the staff `surface-config.json` (who is signed in, the tables' real
 * names, the zone, the person's language), opens the door over the session,
 * resolves the person to their row, and draws the desk. Nobody signed in goes
 * to Adminium's sign-in and comes back. A server that does not answer the config
 * is "We can't reach People Ops": the desk never guesses a database and never
 * shows sample data. Every screen's address is kept in step with the URL, and,
 * inside the dashboard, with the host's sidebar, theme and language.
 */
import { StrictMode, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "./desk.css";

import { connectToHost } from "../embed.ts";
import { I18nProvider, useI18n } from "../i18n/index.tsx";
import { resolveLocale } from "../i18n/locales.ts";
import { AdminiumDesk, APP_KEY } from "./adminiumDesk.ts";
import { DeskApp } from "./DeskApp.tsx";
import { DeskProvider, startSession, type DeskEnv } from "./env.tsx";
import { DESK_NAV, itemEntry, itemIdOf, itemPath, sectionOf } from "./nav.ts";
import { OfflineScreen } from "./screens/Status.tsx";
import { currentView, go, openRequest, useDesk, type View } from "./store.ts";
import { createSessionTransport } from "./transport/sessionSource.ts";
import { loadStaffConfig } from "./transport/staffConnection.ts";

/** The language to show: the host's last word, or the one the person chose in Adminium. */
let hostLocale: string | null = null;
const localeListeners = new Set<() => void>();

function HostLocale() {
  const { setLocale } = useI18n();
  useEffect(() => {
    const apply = () => {
      if (hostLocale !== null) setLocale(resolveLocale([hostLocale]));
    };
    apply();
    localeListeners.add(apply);
    return () => void localeListeners.delete(apply);
  }, [setLocale]);
  return null;
}

function render(mount: HTMLElement, tree: ReactNode): void {
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <HostLocale />
        {tree}
      </I18nProvider>
    </StrictMode>,
  );
}

export async function bootDesk(mount: HTMLElement): Promise<void> {
  const cfg = await loadStaffConfig();
  if (cfg === null) {
    render(
      mount,
      <div className="pd-root pd-app">
        <OfflineScreen busy={false} stillOff={false} onRetry={() => window.location.reload()} />
      </div>,
    );
    return;
  }
  if (cfg.user === null || cfg.csrfToken === null) {
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    return;
  }
  if (cfg.appName !== null) document.title = cfg.appName;
  hostLocale = cfg.locale;
  const transport = createSessionTransport({
    tableOfRef: cfg.tables,
    connectionId: cfg.connectionId ?? undefined,
    installId: cfg.installId,
    staff: { csrfToken: cfg.csrfToken, timezone: cfg.timezone, timezoneSource: cfg.timezoneSource, serverTimezone: cfg.serverTimezone, currency: cfg.currency },
    refreshToken: async () => (await loadStaffConfig())?.csrfToken ?? null,
  });
  const said = cfg.now === undefined || cfg.now === null ? Number.NaN : Date.parse(cfg.now);
  const door = new AdminiumDesk(transport, cfg, { skew: Number.isNaN(said) ? 0 : said - Date.now() });

  const { attachUrlSync, entryForPath, pathUnderBase, surfaceBase } = await import("../urlSync.ts");
  const env: DeskEnv = {
    door,
    // Signed out, the next person signs in to the desk's own address, never to the screen this person was on.
    // `why=idle` asks the sign-in page for E41's line; it shows nothing of the person who left.
    signedOut: (why) => window.location.assign(`/login?next=${encodeURIComponent(surfaceBase(window.location.pathname, import.meta.env.BASE_URL))}${why === "idle" ? "&why=idle" : ""}`),
  };
  let bridge: { navigated: (path: string) => void } | null = null;
  // One request's own address (a mail's link, S31) is kept as an entry of its own, so the sync neither drops the id nor rewrites it.
  const base = surfaceBase(window.location.pathname, import.meta.env.BASE_URL);
  const deep = itemIdOf(pathUnderBase(window.location.pathname, base));
  const nav = deep === null ? DESK_NAV : [...DESK_NAV, itemEntry(deep)];
  const sync = attachUrlSync({ nav, side: "staff", go: (view) => (view === "item" && deep !== null ? openRequest(deep) : go(view as View)), current: () => (useDesk.getState().view === "item" && useDesk.getState().opening?.id !== deep ? "" : currentView()), onPath: (path) => bridge?.navigated(path) });
  /** An address no screen answers is E08, not a silent stay on the last screen. */
  const applyPath = (path: string): void => {
    const item = itemIdOf(path);
    // A row a rule's mail links to opens its section, at the section's own address.
    const section = sectionOf(path);
    if (section !== null) {
      window.history.replaceState(window.history.state, "", `${base}${section}${window.location.search}`);
      sync.applyPath(section);
    } else if (item !== null && item !== deep) {
      // Another request, asked for by the host: open it and keep its address.
      openRequest(item);
      window.history.replaceState(window.history.state, "", `${base}${itemPath(item)}${window.location.search}`);
    } else if (path !== "" && entryForPath(DESK_NAV, path) === null && item === null) go("notfound");
    else sync.applyPath(path);
  };
  applyPath(sync.path());
  bridge = await connectToHost(APP_KEY, "staff", sync.path(), {
    onTheme: (theme) => useDesk.setState({ theme }),
    onLocale: (locale) => {
      hostLocale = locale;
      for (const listener of localeListeners) listener();
    },
    onPath: applyPath,
  });
  useDesk.subscribe(sync.reflect);

  render(
    mount,
    <DeskProvider env={env}>
      <DeskApp />
    </DeskProvider>,
  );
  await startSession(door);
}
