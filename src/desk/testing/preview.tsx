/**
 * The dev-only visual harness: the real `DeskApp` on the typed fake door, loaded
 * from Foundry's sample at Tuesday 17 November 2026. The URL says who is
 * looking; the small bar in the corner changes it. See `preview.html`.
 */
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";

import "../../styles/tokens.css";
import "../../styles/base.css";
import "../desk.css";

import { I18nProvider, LOCALE_TAGS, useI18n, type LocaleTag } from "../../i18n/index.tsx";
import worldUrl from "../../sample/foundry-sample.json?url";
import { DeskApp } from "../DeskApp.tsx";
import { DeskProvider, startSession } from "../env.tsx";
import { DESK_NAV } from "../nav.ts";
import { go, useDesk, type View } from "../store.ts";
import { FakeDoor, type FakeState, type FakeWorld } from "./fakeDoor.ts";

const VIEWERS = ["maya", "noa", "felix", "adaeze", "jonas", "priya"];
const STATES: FakeState[] = ["ready", "unlinked", "offline"];

const params = new URLSearchParams(window.location.search);
const viewer = params.get("viewer") ?? "maya";
const state = (params.get("state") as FakeState | null) ?? "ready";
const locale = params.get("locale") as LocaleTag | null;
const theme = params.get("theme");
const viewPath = params.get("view");

function pick(key: string, value: string): void {
  const next = new URLSearchParams(window.location.search);
  next.set(key, value);
  window.location.search = next.toString();
}

function SetLocale() {
  const { setLocale } = useI18n();
  useEffect(() => {
    if (locale !== null) setLocale(locale);
  }, [setLocale]);
  return null;
}

function Bar() {
  const { locale: shown } = useI18n();
  const box = { position: "fixed", insetBlockStart: 76, insetInlineEnd: 8, zIndex: 999, maxInlineSize: "calc(100vw - 16px)", flexWrap: "wrap", display: "flex", gap: 6, padding: 6, borderRadius: 10, background: "rgba(20,20,28,.86)", color: "#fff", font: "12px system-ui" } as const;
  const select = (key: string, value: string, options: readonly string[]) => (
    <select aria-label={key} value={value} onChange={(e) => pick(key, e.target.value)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
  return (
    <div style={box} data-preview-bar="1">
      {select("viewer", viewer, VIEWERS)}
      {select("state", state, STATES)}
      {select("view", viewPath ?? "", ["", ...DESK_NAV.map((n) => n.path), "no-such-page"])}
      {select("locale", shown, LOCALE_TAGS)}
      {select("theme", theme ?? "light", ["light", "dark"])}
    </div>
  );
}

async function start(mount: HTMLElement): Promise<void> {
  const world = (await (await fetch(worldUrl)).json()) as FakeWorld;
  // `story=back`: E14, the morning after a sick report was ended.
  if (params.get("story") === "back") world.requests = world.requests.filter((r) => r.state !== "reported");
  const door = new FakeDoor({ world, viewer, state });
  if (theme === "light" || theme === "dark") useDesk.setState({ theme });
  if (viewPath !== null && viewPath !== "") {
    const entry = DESK_NAV.find((n) => n.path === viewPath);
    go((entry?.view ?? "notfound") as View);
  }
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <SetLocale />
        <DeskProvider env={{ door, signedOut: () => pick("state", "ready") }}>
          <DeskApp />
        </DeskProvider>
        {params.get("bar") !== "0" && <Bar />}
      </I18nProvider>
    </StrictMode>,
  );
  await startSession(door);
}

void start(document.getElementById("root")!);
