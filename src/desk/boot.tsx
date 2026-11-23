/*
 * The staff desk's start. A placeholder until the desk is built (plan 81, T05):
 * it says what this page is and reaches for no data.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { I18nProvider } from "../i18n/index.tsx";

export function bootDesk(mount: HTMLElement): void {
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <main style={{ padding: "2rem", fontFamily: "var(--font-sans)" }}>
          <h1>People</h1>
          <p>This desk is being rebuilt.</p>
        </main>
      </I18nProvider>
    </StrictMode>,
  );
}
