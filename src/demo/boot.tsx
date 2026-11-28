/*
 * The website demo's start (T08): the real desk over Foundry's sample, held in
 * the page at Tuesday 17 November 2026, 9:40. `?who=` says whose desk it is:
 * Maya (an employee), Jonas (a manager) or Priya (HR). Nothing is saved: every
 * leave move is refused as a sample person's is, and a person's own save and
 * every save of HR's says the demo saves nothing. HR's screens read the sample
 * as the install writes it (`seeds/hr.sample.json`). No request reaches a
 * server: both files are the page's own.
 *
 * Served from `/demo/people-ops/app/`, inside the website's demo card
 * (`src/demoBridge.ts` speaks to it; `dist/demo.json` describes it); the desk
 * keeps its own address in the query, never in the path, so the website's
 * static host needs no rewrites.
 */
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";

import "../desk/desk.css";

import { attachDemoBridge } from "../demoBridge.ts";
import { I18nProvider, useI18n } from "../i18n/index.tsx";
import { isLocaleTag } from "../i18n/locales.ts";
import worldUrl from "../sample/foundry-sample.json?url";
import seedUrl from "../../seeds/hr.sample.json?url";
import { DeskApp } from "../desk/DeskApp.tsx";
import { DeskProvider, startSession } from "../desk/env.tsx";
import { entryForPathOf, PERSONAS, personaOf } from "./personas.ts";
import { go, type View } from "../desk/store.ts";
import { installedOf, type SampleSeed } from "./installed.ts";
import { FakeDoor, type FakeWorld } from "./sampleDoor.ts";
import { fakeQuote } from "./sampleQuote.ts";

/** The language the card last asked for, applied once the page's provider is up. */
let asked: string | null = null;
const askListeners = new Set<() => void>();

function CardLocale() {
  const { setLocale } = useI18n();
  useEffect(() => {
    const apply = () => {
      if (asked !== null && isLocaleTag(asked)) setLocale(asked);
    };
    apply();
    askListeners.add(apply);
    return () => void askListeners.delete(apply);
  }, [setLocale]);
  return null;
}

export async function bootDemo(mount: HTMLElement): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const who = personaOf(params.get("who"));
  const [world, seed] = (await Promise.all([fetch(worldUrl), fetch(seedUrl)].map(async (got) => (await got).json()))) as [FakeWorld, SampleSeed];
  const door = new FakeDoor({ world, viewer: who, quote: fakeQuote(world, who), readOnly: true, installed: installedOf(seed) });
  const view = entryForPathOf(params.get("view"));
  if (view !== null) go(view as View);
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <CardLocale />
        <DeskProvider env={{ door, signedOut: () => window.location.assign(`?who=${PERSONAS[0]}`) }}>
          <DeskApp />
        </DeskProvider>
      </I18nProvider>
    </StrictMode>,
  );
  attachDemoBridge({
    persona: who,
    roles: () => door.who().roles,
    setLocale: (tag) => {
      asked = tag;
      for (const listener of askListeners) listener();
    },
  });
  await startSession(door);
}
