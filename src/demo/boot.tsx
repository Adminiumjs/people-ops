/*
 * The website demo's start. A placeholder until the demo is built (plan 81,
 * T08): Foundry will be held in the page, and it holds nothing yet.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { I18nProvider } from "../i18n/index.tsx";

export function bootDemo(mount: HTMLElement): void {
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <main style={{ padding: "2rem", fontFamily: "var(--font-sans)" }}>
          <h1>Foundry People</h1>
          <p>This demo is being rebuilt.</p>
        </main>
      </I18nProvider>
    </StrictMode>,
  );
}
