/**
 * Which screen draws each view, and what the top bar says over it.
 *
 * ADDING A SCREEN: put the component in `screens/<Name>.tsx`, add its line
 * here, and if it is new, add its entry to `DESK_NAV` in `nav.ts`.
 * A screen reads through `useEnv().door` and `useRead`, and never past them.
 */
import type { ReactNode } from "react";

import type { Me } from "../door.ts";
import type { Fmt } from "../format.ts";
import type { DeskKey, DeskT } from "../i18n/index.ts";
import type { NavView } from "../nav.ts";
import { useDesk } from "../store.ts";
import { DateFig, Fig, Latin } from "../ui.tsx";
import { text } from "../wire.ts";
import { Home, JoinerHome } from "./Home.tsx";
import { requestCode } from "./home/model.ts";
import { Request } from "./Request.tsx";
import { Sent, sentTitleKey } from "./request/Sent.tsx";
import { Calendar, CalendarSub } from "./Calendar.tsx";
import { People } from "./People.tsx";
import { Documents, FirstWeeks, Records } from "./Documents.tsx";
import { MeScreen } from "./Me.tsx";
import { TimeOff } from "./TimeOff.tsx";
import { OneRequest } from "./OneRequest.tsx";
import { Approvals, ApprovalsSub } from "./manager/Approvals.tsx";
import { Contested } from "./manager/Contested.tsx";
import { Cover } from "./manager/Cover.tsx";
import { Decide } from "./manager/Decide.tsx";
import { Team } from "./manager/Team.tsx";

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
  /** The title when it depends on what the screen holds. */
  titleOf?: () => DeskKey;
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


/**
 * E13: where a joiner lands before day one. It is on no menu (comp 1352-1354
 * lights no item for it), so it is the desk's first screen and no address.
 */
export const JOINER_LANDING: ScreenDef = { render: () => <JoinerHome />, sub: dateAndPlace };

/** One request's own address (S31): titled as a request, and back to the list it belongs to once its card says which. */
export const itemScreen = (lights: NavView | null): ScreenDef => ({ render: () => <OneRequest />, titleKey: "timeoff.item.title", ...(lights === null ? {} : { back: lights }) });

export const SCREENS: Record<NavView, ScreenDef> = {
  home: { render: () => <Home />, sub: dateAndPlace },
  timeoff: { render: () => <TimeOff /> },
  request: { render: () => <Request />, sub: ({ t }) => t("request.sub"), back: "home" },
  sent: {
    render: () => <Sent />,
    titleOf: sentTitleKey,
    sub: () => {
      const row = useDesk.getState().sent?.row;
      return row === undefined ? null : <Fig strong>{requestCode(row)}</Fig>;
    },
    back: "timeoff",
  },
  calendar: { render: () => <Calendar />, sub: ({ today }) => <CalendarSub today={today} /> },
  people: { render: () => <People /> },
  approvals: { render: () => <Approvals />, sub: () => <ApprovalsSub /> },
  decide: { render: () => <Decide />, back: "approvals" },
  contested: { render: () => <Contested />, back: "approvals" },
  team: { render: () => <Team />, sub: ({ t }) => t("mgr.t.title") },
  cover: { render: () => <Cover />, sub: ({ me }) => <Latin>{text(me.employee["name"]) ?? ""}</Latin> },
  me: { render: () => <MeScreen />, sub: ({ me }) => <Latin>{text(me.employee["name"]) ?? ""}</Latin> },
  first: { render: () => <FirstWeeks />, sub: dateAndPlace },
  docs: { render: () => <Documents />, sub: ({ t }) => t("me.docs.mine") },
  records: { render: () => <Records />, sub: ({ t }) => t("me.recordsSub"), back: "me" },
};
