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
import { useDeskT, type DeskKey, type DeskT } from "../i18n/index.ts";
import type { NavView } from "../nav.ts";
import { useDesk } from "../store.ts";
import { DateFig, Fig, Latin } from "../ui.tsx";
import { text } from "../wire.ts";
import { Home, JoinerHome } from "./Home.tsx";
import { AddPerson } from "./hr/AddPerson.tsx";
import { Checklists, ChecklistsSub, Running } from "./hr/Checklists.tsx";
import { CompanyDocuments, ConfidentialArea, ConfidentialSub, DocumentsSub } from "./hr/Documents.tsx";
import { PeopleScreen, PeopleSub } from "./hr/People.tsx";
import { Import, ImportSub } from "./hr/Import.tsx";
import { Leaving, LeavingStatement, LeavingSub } from "./hr/Leaving.tsx";
import { Patterns, PatternsSub } from "./hr/Patterns.tsx";
import { Recount, RecountSub } from "./hr/Recount.tsx";
import { Reports } from "./hr/Reports.tsx";
import { Rules, RulesSub } from "./hr/Rules.tsx";
import { Settings } from "./hr/Settings.tsx";
import { CloseSub, CloseYear, NoticesLog, NoticesSub } from "./hr/Close.tsx";
import { Closure, ClosureSub } from "./hr/Closure.tsx";
import { Places, PlacesSub } from "./hr/Places.tsx";
import { Organisation, OrganisationSub } from "./hr/Organisation.tsx";
import { Slips } from "./hr/Slips.tsx";
import { GetStarted, Invite, StartSub } from "./hr/Start.tsx";
import { SmallTeam } from "./hr/SmallTeam.tsx";
import { FollowUps, FollowUpsSub } from "./hr/FollowUps.tsx";
import { requestCode } from "./home/model.ts";
import { Request } from "./Request.tsx";
import { Sent, sentTitleKey } from "./request/Sent.tsx";
import { Calendar, CalendarSub } from "./Calendar.tsx";
import { Documents, FirstWeeks, Records } from "./Documents.tsx";
import { MeScreen } from "./Me.tsx";
import { TimeOff } from "./TimeOff.tsx";
import { OneRequest } from "./OneRequest.tsx";
import { Approvals, ApprovalsSub } from "./manager/Approvals.tsx";
import { Contested } from "./manager/Contested.tsx";
import { Cover } from "./manager/Cover.tsx";
import { Decide } from "./manager/Decide.tsx";
import { Team } from "./manager/Team.tsx";
import { useHr } from "./hr/store.ts";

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
  people: { render: () => <PeopleScreen />, sub: () => <PeopleSub /> },
  approvals: { render: () => <Approvals />, sub: () => <ApprovalsSub /> },
  decide: { render: () => <Decide />, back: "approvals" },
  contested: { render: () => <Contested />, back: "approvals" },
  team: { render: () => <Team />, sub: ({ t }) => t("mgr.t.title") },
  cover: { render: () => <Cover />, sub: ({ me }) => <Latin>{text(me.employee["name"]) ?? ""}</Latin> },
  me: { render: () => <MeScreen />, sub: ({ me }) => <Latin>{text(me.employee["name"]) ?? ""}</Latin> },
  first: { render: () => <FirstWeeks />, sub: dateAndPlace },
  docs: { render: () => <Documents />, sub: ({ t }) => t("me.docs.mine") },
  records: { render: () => <Records />, sub: ({ t }) => t("me.recordsSub"), back: "me" },
  // HR (T07).
  addperson: { render: () => <AddPerson />, sub: ({ t }) => t("add.sub"), back: "people" },
  rules: { render: () => <Rules />, sub: () => <RulesSub /> },
  patterns: { render: () => <Patterns />, sub: () => <PatternsSub /> },
  recount: { render: () => <Recount />, sub: () => <RecountSub />, back: "patterns" },
  closure: { render: () => <Closure />, sub: () => <ClosureSub />, back: "places" },
  places: { render: () => <Places />, sub: () => <PlacesSub /> },
  org: { render: () => <Organisation />, sub: () => <OrganisationSub /> },
  close: { render: () => <CloseYear />, sub: () => <CloseSub /> },
  notices: { render: () => <NoticesLog />, sub: () => <NoticesSub />, back: "close" },
  settings: { render: () => <Settings />, sub: ({ me, t }) => me.company ?? t("shell.product") },
  import: { render: () => <Import />, sub: () => <ImportSub /> },
  reports: { render: () => <Reports />, sub: ({ t }) => t("reports.sub") },
  checklists: { render: () => <Checklists />, sub: () => <ChecklistsSub /> },
  handbook: { render: () => <CompanyDocuments />, sub: () => <DocumentsSub /> },
  confidential: { render: () => <ConfidentialArea />, sub: () => <ConfidentialSub />, back: "handbook" },
  running: { render: () => <Running />, titleKey: "checklists.nav", sub: ({ t }) => t("checklists.running"), back: "checklists" },
  followups: { render: () => <FollowUps />, sub: () => <FollowUpsSub /> },
  start: { render: () => <GetStarted />, sub: () => <StartSub /> },
  invite: { render: () => <Invite />, sub: ({ t }) => t("start.iv.sub"), back: "start" },
  smallteam: { render: () => <SmallTeam />, sub: ({ t }) => t("team.sub"), back: "start" },
  slips: { render: () => <Slips />, sub: () => <SlipsSub />, back: "addperson" },
  leaving: { render: () => <Leaving />, sub: () => <LeavingSub />, back: "people" },
  statement: { render: () => <LeavingStatement />, sub: () => <LeavingSub />, back: "leaving" },
};

function SlipsSub() {
  const t = useDeskT();
  const count = useHr((s) => s.slips.length);
  return <>{t("slips.sub", {}, count)}</>;
}
