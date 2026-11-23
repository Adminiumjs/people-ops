/**
 * Which screen draws each view, and what the top bar says over it.
 *
 * ADDING A SCREEN: put the component in `screens/<Name>.tsx`, replace its
 * `soon()` line here, and if it is new, add its entry to `DESK_NAV` in `nav.ts`.
 * A screen reads through `useEnv().door` and `useRead`, and never past them.
 */
import type { ReactNode } from "react";

import type { Me } from "../door.ts";
import type { Fmt } from "../format.ts";
import { useDeskT, type DeskKey, type DeskT } from "../i18n/index.ts";
import type { NavView } from "../nav.ts";
import { DateFig, Latin } from "../ui.tsx";
import { text } from "../wire.ts";
import { Home, JoinerHome } from "./Home.tsx";

export interface TopLineFacts {
  t: DeskT;
  fmt: Fmt;
  me: Me;
  /** Today on the person's own clock. */
  today: string;
}

export interface ScreenDef {
  render: () => ReactNode;
  /** The top bar's title. Absent: the screen's name in the menu. */
  titleKey?: DeskKey;
  /** The line under the title. */
  sub?: (facts: TopLineFacts) => ReactNode;
  /** Where the top bar's back button goes. Absent: no back button. */
  back?: NavView;
}

/** "Tue 17 Nov 2026 · Hamburg" (comp 245, 1362). */
function dateAndPlace({ fmt, me, today }: TopLineFacts): ReactNode {
  const place = text(me.location?.["name"]);
  return (
    <>
      <DateFig>{fmt.date(today)}</DateFig>
      {place !== null && (
        <>
          {" · "}
          <Latin>{place}</Latin>
        </>
      )}
    </>
  );
}

function Soon() {
  const t = useDeskT();
  return <p className="pd-soon">{t("shell.soon")}</p>;
}
const soon = (more: Partial<ScreenDef> = {}): ScreenDef => ({ render: () => <Soon />, ...more });

/**
 * E13: where a joiner lands before day one. It is on no menu (comp 1352-1354
 * lights no item for it), so it is the desk's first screen and no address.
 */
export const JOINER_LANDING: ScreenDef = { render: () => <JoinerHome />, sub: dateAndPlace };

export const SCREENS: Record<NavView, ScreenDef> = {
  home: { render: () => <Home />, sub: dateAndPlace },
  timeoff: soon(),
  calendar: soon(),
  people: soon(),
  approvals: soon(),
  me: soon({ sub: ({ me }) => <Latin>{text(me.employee["name"]) ?? ""}</Latin> }),
  first: soon({ sub: dateAndPlace }),
  docs: soon(),
};
