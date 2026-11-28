/**
 * The desk's shell (comp 216-253, 919-925): the 222 px sidebar with the person
 * at its foot, the top bar with the title and one line, the screen, the phone's
 * five-item bottom bar, the toasts and one polite live region.
 *
 * Which items show comes from the roles a person holds; what they may reach is
 * Adminium's to judge. Inside the dashboard its sidebar and header name the
 * section, so the desk draws neither twice.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { isEmbedded } from "../embed.ts";
import { retrySession, useEnv, useMe, useSignOut } from "./env.tsx";
import { useFmt, useZone } from "./format.ts";
import { useDeskT } from "./i18n/index.ts";
import { barFor, canOpen, COUNTED, DESK_NAV, firstViewFor, labelKeyOf, litViewOf, navKind, sidebarFor, type NavView } from "./nav.ts";
import { badgeOf } from "./screens/manager/model.ts";
import { itemScreen, JOINER_LANDING, SCREENS } from "./screens/index.tsx";
import { useIdleSignOut } from "./screens/me/shared.ts";
import { OverlayHost } from "./screens/Overlays.tsx";
import { Welcome } from "./screens/Welcome.tsx";
import { LoadingScreen, NoAccessScreen, NotFoundScreen, OfflineScreen, UnlinkedScreen } from "./screens/Status.tsx";
import { go, useDesk, type View } from "./store.ts";
import { dayIn } from "./time.ts";
import { FOCUSABLE, Icon, Latin, PersonTile } from "./ui.tsx";
import { text } from "./wire.ts";

const entryOf = (view: NavView) => DESK_NAV.find((entry) => entry.view === view)!;

function Shell() {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const fmt = useFmt();
  const zone = useZone();
  const view = useDesk((s) => s.view);
  const [, tick] = useState(0);
  // The date in the top bar turns over at the person's midnight.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const { roles } = door.who();
  // Sections the company switched off in Settings (S45): on no menu, and refused at their address.
  const off = me.off ?? [];
  const shown: View = view ?? firstViewFor(roles, off);
  // A joiner with no address yet lands on E13, which no menu item stands for.
  const landing = view === null && navKind(roles) === "joiner";
  // E04: once, from day one, until the person finishes it (their own `welcomed` stamp).
  const welcomedHere = useDesk((s) => s.welcomed);
  const welcoming = view === null && !landing && me.employment !== null && me.employment["welcomed"] === false && !welcomedHere;
  // The queue's count on Approvals, from its first page (the server's badge, "99+" past a hundred). Read again after any write.
  const decides = roles.includes("manager") || roles.includes("hr");
  const stamp = useDesk((s) => s.stamp);
  const badge = useDesk((s) => s.badge);
  useEffect(() => {
    if (!decides) return;
    let live = true;
    door.leave.queue().then(
      (page) => live && useDesk.setState({ badge: badgeOf(page.badge) }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [decides, stamp, door]);
  // The screen scrolls inside <main>. With nothing to focus in it (a screen of text), a keyboard could not
  // scroll it, so it takes a tab stop of its own then, and only then (WCAG 2.1.1).
  const scroller = useRef<HTMLElement>(null);
  useEffect(() => {
    const main = scroller.current;
    if (main === null || typeof MutationObserver === "undefined") return;
    const check = () => {
      const empty = main.querySelector(FOCUSABLE) === null;
      if (empty) main.setAttribute("tabindex", "0");
      else main.removeAttribute("tabindex");
    };
    check();
    const watch = new MutationObserver(check);
    watch.observe(main, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  const signOut = useSignOut();
  useIdleSignOut(useCallback(() => void signOut("idle"), [signOut]));
  // One request's own address opens for anyone signed in: its card says whether it is theirs to see (S31).
  const opening = useDesk((s) => s.opening);
  const barred = shown !== "notfound" && shown !== "item" && !canOpen(shown, roles, off);
  const screen = landing ? JOINER_LANDING : shown === "notfound" || barred ? null : shown === "item" ? itemScreen(opening?.lights ?? null) : SCREENS[shown];
  const lit = shown === "item" ? (opening?.lights ?? null) : litViewOf(shown);

  const name = text(me.employee["name"]) ?? door.who().name;
  const tint = text(me.employee["tint"]);
  const jobTitle = text(me.position?.["name"]);
  const brand = me.company !== null ? t("shell.brand", { company: me.company }) : (door.facts().appName ?? t("shell.product"));
  const letter = [...(me.company ?? door.facts().appName ?? t("shell.product"))][0] ?? "";

  const titleKey = screen === null || landing ? null : (screen.titleOf?.() ?? screen.titleKey ?? (shown === "item" ? null : labelKeyOf(shown)));
  const today = dayIn(door.now(), zone);
  const sub = screen?.sub?.({ t, fmt, me, today }) ?? null;
  const framed = isEmbedded();
  const joiner = navKind(roles) === "joiner";
  const start = text(me.employment?.["start_date"]);
  const startDay = start === null ? null : fmt.date(start);
  const home = () => go(firstViewFor(roles, off));

  const navButton = (item: NavView, className: string, iconSize: number) => {
    const entry = entryOf(item);
    const count = COUNTED.includes(item) ? badge : null;
    const label = t(entry.labelKey);
    return (
      <button key={item} type="button" className={className} aria-current={!landing && lit === item ? "page" : undefined} aria-label={count === null ? undefined : t("mgr.badge", { label, n: count })} onClick={() => go(item)}>
        <span className="pd-nav-icon">
          <Icon name={entry.icon} size={iconSize} />
          {count !== null && className === "pd-bar-item" && (
            <bdi aria-hidden="true" className="pd-nav-count pd-nav-count--bar">
              {count}
            </bdi>
          )}
        </span>
        <span className={className === "pd-bar-item" ? "pd-bar-label" : "pd-nav-label"}>{label}</span>
        {count !== null && className !== "pd-bar-item" && (
          <bdi aria-hidden="true" className="pd-nav-count">
            {count}
          </bdi>
        )}
      </button>
    );
  };

  return (
    <>
      {!framed && (
        <aside className="pd-side">
          <div className="pd-brand">
            <span className="pd-logo" aria-hidden="true">
              {letter}
            </span>
            <span className="pd-brand-name">{brand}</span>
          </div>
          <nav aria-label={t("shell.nav.menu")}>
            {sidebarFor(roles, off).map((group) => (
              <div key={group.labelKey} className="pd-nav-group">
                <div className="pd-eyebrow">{t(group.labelKey)}</div>
                <div className="pd-nav-list">{group.views.map((item) => navButton(item, "pd-nav-item", 18))}</div>
              </div>
            ))}
          </nav>
          <div className="pd-foot">
            <PersonTile name={name} tint={tint} size={34} />
            <span className="pd-foot-text">
              <span className="pd-foot-name">
                <Latin>{name}</Latin>
              </span>
              {jobTitle !== null && <span className="pd-foot-role">{jobTitle}</span>}
            </span>
          </div>
        </aside>
      )}
      <div className="pd-column">
        <header className="pd-top">
          {screen?.back !== undefined && (
            <button type="button" className="pd-back" aria-label={t("shell.back")} onClick={() => go(screen.back!)}>
              <Icon name="arrow-left" flip />
            </button>
          )}
          <div className="pd-top-text">
            {!framed && (
              <div role="heading" aria-level={1} className="pd-top-title">
                {titleKey === null ? brand : t(titleKey)}
              </div>
            )}
            {sub !== null && <div className="pd-top-sub">{sub}</div>}
          </div>
          {!framed && (
            <span className="pd-top-tile">
              <PersonTile name={name} tint={tint} size={36} />
            </span>
          )}
        </header>
        <main ref={scroller} className="pd-main" id="main">
          <div className="pd-main-inner">
            {welcoming ? <Welcome onDone={() => useDesk.setState({ welcomed: true })} /> : landing ? screen!.render() : shown === "notfound" ? <NotFoundScreen joiner={joiner} onHome={home} /> : barred ? <NoAccessScreen joiner={joiner} startDay={startDay} onHome={home} /> : screen!.render()}
          </div>
        </main>
        {!framed && (
          <nav className="pd-bar" aria-label={t("shell.nav.menu")}>
            {barFor(roles, off).map((item) => navButton(item, "pd-bar-item", 21))}
          </nav>
        )}
      </div>
      <OverlayHost />
    </>
  );
}

export function DeskApp() {
  const { door } = useEnv();
  const session = useDesk((s) => s.session);
  const said = useDesk((s) => s.said);
  const saidN = useDesk((s) => s.saidN);
  const toasts = useDesk((s) => s.toasts);
  const theme = useDesk((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === null) root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
  }, [theme]);
  return (
    <div className="pd-root pd-app">
      <div aria-live="polite" className="pd-sr-only">
        <span key={saidN}>{said}</span>
      </div>
      {session.kind === "loading" && <LoadingScreen />}
      {session.kind === "unlinked" && <UnlinkedScreen />}
      {session.kind === "failed" && <OfflineScreen busy={session.retrying} stillOff={session.stillOff} onRetry={() => void retrySession(door)} />}
      {session.kind === "ready" && <Shell />}
      <div className="pd-toasts">
        {toasts.map((one) => (
          <div key={one.id} className="pd-toast" aria-hidden="true">
            <Icon name={one.tone === "pos" ? "check" : "cloud-off"} size={15} />
            <span>{one.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
