/*
 * Entry point: which of the app's starts this bundle runs.
 *
 *   the staff build   the desk, on the signed-in person's session;
 *   the demo build    Foundry held in the page, for the website's demo card;
 *   anything else     a build with an API address set. This app has no
 *                     standalone side, so it says so and shows no data: there
 *                     is no silent fall back to the demo.
 *
 * Each start is a dynamic import behind a flag `surface.ts` folds at build
 * time, so a bundle carries only its own.
 */

import "./styles/tokens.css";
import "./styles/base.css";

import { DEMO, SURFACE_SIDE } from "./surface.ts";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root — check index.html");

async function boot(mount: HTMLElement): Promise<void> {
  if (SURFACE_SIDE === "staff") {
    const { bootDesk } = await import("./desk/boot.tsx");
    bootDesk(mount);
    return;
  }
  if (DEMO) {
    const { bootDemo } = await import("./demo/boot.tsx");
    bootDemo(mount);
    return;
  }
  mount.textContent = "People Ops runs inside Adminium. Install it there to open this desk.";
}

void boot(container);
