/**
 * The demo build's side of the website's demo card (R6): the card says which
 * screen, person, language and theme to show; the page says where it is.
 * DEMO BUILD ONLY: `demo/boot.tsx` imports it, and `main.tsx` imports that
 * behind the build-time `DEMO` flag, so no staff bundle carries the protocol.
 *
 * The person is the page's `?who=`: switching to another reloads the page as
 * them (their desk is a session of its own), and the card is told `hello`
 * again. A screen the person can't open (Approvals for Maya) opens as the
 * person the card names for it. Messages are accepted only from the parent
 * window at this origin and protocol version, and posted only to this origin.
 */
import { DEMO_MESSAGE_PREFIX, isDemoMessage, type DemoMessage, type DemoTheme } from "./demo-types.ts";
import { CARD_SCREENS } from "./demo/card.ts";
import { personaOf, type Persona } from "./demo/personas.ts";
import { canOpen, DESK_NAV, firstViewFor, litViewOf } from "./desk/nav.ts";
import type { DeskRole } from "./desk/door.ts";
import { closeOverlay, go, useDesk, type View } from "./desk/store.ts";
import { APP_KEY } from "./surface-nav.ts";

export interface BridgeHost {
  /** Whose desk the page shows. */
  persona: Persona;
  /** The roles the session resolved to; empty until it has. */
  roles: () => readonly DeskRole[];
  /** Asks the page's language to change. */
  setLocale: (tag: string) => void;
}

const framed = (): boolean => window.parent !== window;

function post(message: DemoMessage): void {
  if (framed()) window.parent.postMessage(message, window.location.origin);
}

const systemTheme = (): DemoTheme => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

/** The card's screen id for a desk view: the menu item it lights (Request lights Time off). */
export function screenOf(view: string): string {
  const lit = litViewOf(view);
  return CARD_SCREENS.find((one) => one.view === lit)?.id ?? DESK_NAV.find((one) => one.view === lit)?.id ?? lit;
}

/** The page's address for this person, opening on one screen (`?view=` is the desk's path). */
export const addressFor = (persona: string, path?: string): string => `?who=${encodeURIComponent(persona)}${path === undefined ? "" : `&view=${encodeURIComponent(path)}`}`;

export function attachDemoBridge(host: BridgeHost): { report: () => void } {
  let queued = false;
  const report = (): void => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const view = useDesk.getState().view ?? firstViewFor(host.roles());
      post({
        type: `${DEMO_MESSAGE_PREFIX}state` as "adminium:demo:state",
        dv: 1,
        screen: screenOf(view),
        persona: host.persona,
        mode: null,
        online: true,
        toggles: {},
        locale: document.documentElement.lang || "en-US",
        theme: useDesk.getState().theme ?? systemTheme(),
        overlay: useDesk.getState().overlay !== null,
      });
    });
  };

  const switchTo = (persona: string, path?: string): void => {
    window.location.replace(addressFor(personaOf(persona), path));
  };

  const goScreen = (screen: string): void => {
    const card = CARD_SCREENS.find((one) => one.id === screen);
    const entry = DESK_NAV.find((one) => one.id === screen);
    if (entry === undefined) return;
    const roles = host.roles();
    if (card?.persona !== undefined && card.persona !== host.persona && roles.length > 0 && !canOpen(entry.view, roles)) {
      switchTo(card.persona, entry.path);
      return;
    }
    closeOverlay();
    go(entry.view as View);
  };

  const apply = (message: DemoMessage): void => {
    switch (message.type) {
      case "adminium:demo:init":
      case "adminium:demo:set":
        if (message.theme !== undefined) useDesk.setState({ theme: message.theme });
        if (message.locale !== undefined) host.setLocale(message.locale);
        if (message.persona !== undefined && personaOf(message.persona) !== host.persona) {
          switchTo(message.persona);
          return;
        }
        if (message.type === "adminium:demo:init" && message.screen !== undefined) goScreen(message.screen);
        break;
      case "adminium:demo:go":
        goScreen(message.screen);
        break;
      case "adminium:demo:reset":
        switchTo(host.persona);
        return;
      default:
        break;
    }
    report();
  };

  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== window.location.origin || !isDemoMessage(event.data)) return;
    apply(event.data);
  });
  useDesk.subscribe(report);
  new MutationObserver(report).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-theme"] });
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", report);
  post({ type: `${DEMO_MESSAGE_PREFIX}hello` as "adminium:demo:hello", dv: 1, appKey: APP_KEY });
  return { report };
}
