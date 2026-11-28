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
import { Request, type RequestProps } from "../screens/Request.tsx";
import { SCREENS } from "../screens/index.tsx";
import { stepsOf, type DeciderName, type TypeCode } from "../screens/request/model.ts";
import { go, useDesk, type View } from "../store.ts";
import type { LeaveAsk } from "../leave.ts";
import type { Row } from "../wire.ts";
import { FakeDoor, type FakeState, type FakeWorld } from "../../demo/sampleDoor.ts";
import { fakeQuote } from "../../demo/sampleQuote.ts";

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

/** The comp's own filled-in states (comp 1084-1088). `rq=E23` shows the year refusal for Maya, the block for a Workshop viewer. */
const SCENARIOS: Readonly<Record<string, { f: string; t: string; fp?: "am"; type?: TypeCode }>> = {
  E16: { f: "2026-12-22", t: "2026-12-24" },
  E17: { f: "2026-12-23", t: "2026-12-28" },
  E18: { f: "2026-12-21", t: "2026-12-24" },
  E19: { f: "2026-12-22", t: "2026-12-22", fp: "am" },
  E20: { f: "2026-11-20", t: "2026-11-20" },
  E21: { f: "2026-12-29", t: "2027-01-05" },
  E22: { f: "2027-03-08", t: "2027-03-17" },
  E23: { f: "2028-01-03", t: "2028-01-04" },
  "E23-block": { f: "2026-12-07", t: "2026-12-08" },
  E24: { f: "2027-01-11", t: "2027-01-15", type: "parental" },
  overlap: { f: "2027-02-15", t: "2027-02-16" },
};

function initialFor(name: string | null): RequestProps["initial"] {
  const one = name === null ? undefined : SCENARIOS[name];
  if (one === undefined) return undefined;
  return { ...(one.type === undefined ? {} : { code: one.type }), pick: { from: one.f, to: one.t, picking: false }, parts: { first: one.fp ?? "full", last: "full" } };
}

/** `sent=pending|two|second|approved|recorded|discreet|note`: E25 as each reply would draw it. */
function showSent(name: string, world: FakeWorld, who: string): void {
  const mgr = world.people.find((p) => p.id === who)?.mgr ?? "jonas";
  const person = world.people.find((p) => p.id === mgr);
  const names = new Map<string, DeciderName>([[`user-${mgr}`, { name: person?.name ?? mgr, isManager: true, tint: person?.tint ?? null }]]);
  const row = (status: string, step: number | null, more: Partial<Row> = {}): Row => ({ id: "LR-1456", number: 1456, status, step, first_day: "2026-12-22", last_day: "2026-12-24", units: 3000, asked_at: "2026-11-17T09:40:00Z", updated_at: "2026-11-17T09:40:00Z", ...more });
  const one = stepsOf([{ step: 1, userId: `user-${mgr}` }]);
  const two = stepsOf([{ step: 1, userId: `user-${mgr}` }, { step: 2, role: "hr" }]);
  const base = { code: "annual" as TypeCode, discreet: false, names, noteSaved: null, note: "" };
  const shapes = {
    pending: { ...base, row: row("pending", 1), steps: one },
    two: { ...base, row: row("pending", 1, { last_day: "2027-03-17", first_day: "2027-03-08", units: 8000 }), steps: two },
    second: { ...base, row: row("pending", 2, { last_day: "2027-03-17", first_day: "2027-03-08", units: 8000 }), steps: two },
    approved: { ...base, code: "parental" as TypeCode, discreet: true, row: row("approved", null, { first_day: "2027-01-11", last_day: "2027-01-15", units: 5000 }), steps: [] },
    recorded: { ...base, row: row("recorded", null), steps: [] },
    discreet: { ...base, code: "parental" as TypeCode, discreet: true, row: row("pending", 1, { first_day: "2027-01-11", last_day: "2027-01-15", units: 5000 }), steps: one },
    note: { ...base, row: row("pending", 1), steps: one, noteSaved: false, note: "Back for the stock take." },
  } as const;
  const sent = shapes[name as keyof typeof shapes];
  if (sent === undefined) return;
  useDesk.setState({ sent: { ...sent, steps: [...sent.steps] } });
  go("sent");
}

async function start(mount: HTMLElement): Promise<void> {
  const world = (await (await fetch(worldUrl)).json()) as FakeWorld;
  // `story=back`: E14, the morning after a sick report was ended.
  if (params.get("story") === "back") world.requests = world.requests.filter((r) => r.state !== "reported");
  let made = 1455;
  const door = new FakeDoor({
    world,
    viewer,
    state,
    quote: fakeQuote(world, viewer),
    verbs: {
      request: (ask: LeaveAsk) => {
        made += 1;
        const code = String(ask.leave_type_id);
        const status = code === "parental" ? "approved" : "pending";
        const quote = fakeQuote(world, viewer)(ask);
        return Promise.resolve({ ok: true as const, value: { id: `new-${String(made)}`, number: made, ...ask, status, step: status === "pending" ? 1 : null, units: Math.round(Number(quote.days) * 1000), asked_at: `${world.now.iso}T${world.now.time}:00Z`, updated_at: `${world.now.iso}T${world.now.time}:00Z` } });
      },
      addNote: (id, body) => Promise.resolve({ ok: true as const, value: { id: `note-${String(id)}`, request_id: id, body } }),
    },
  });
  SCREENS.request = { ...SCREENS.request, render: () => <Request initial={initialFor(params.get("rq"))} /> };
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
  const sentName = params.get("sent");
  if (sentName !== null) showSent(sentName, world, viewer);
}

void start(document.getElementById("root")!);
