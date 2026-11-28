/*
 * The website demo's start (T08): the real desk over Foundry's sample, held in
 * the page at Tuesday 17 November 2026, 9:40. `?who=` says whose desk it is:
 * Maya (an employee), Jonas (a manager) or Priya (HR). Nothing is saved: every
 * leave move is refused as a sample person's is, and a person's own save says
 * the demo saves nothing. No request reaches a server.
 *
 * Served from `/demo/people-ops/app/`; the desk keeps its own address in the
 * query, never in the path, so the website's static host needs no rewrites.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "../desk/desk.css";

import { I18nProvider } from "../i18n/index.tsx";
import worldUrl from "../sample/foundry-sample.json?url";
import { DeskApp } from "../desk/DeskApp.tsx";
import { DeskProvider, startSession } from "../desk/env.tsx";
import { entryForPathOf, PERSONAS, personaOf } from "./personas.ts";
import { go, type View } from "../desk/store.ts";
import { FakeDoor, type FakeWorld } from "./sampleDoor.ts";
import { fakeQuote } from "./sampleQuote.ts";

export async function bootDemo(mount: HTMLElement): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const who = personaOf(params.get("who"));
  const world = (await (await fetch(worldUrl)).json()) as FakeWorld;
  const door = new FakeDoor({ world, viewer: who, quote: fakeQuote(world, who), readOnly: true });
  const view = entryForPathOf(params.get("view"));
  if (view !== null) go(view as View);
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <DeskProvider env={{ door, signedOut: () => window.location.assign(`?who=${PERSONAS[0]}`) }}>
          <DeskApp />
        </DeskProvider>
      </I18nProvider>
    </StrictMode>,
  );
  await startSession(door);
}
