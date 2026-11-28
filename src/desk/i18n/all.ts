/**
 * Every word group of the desk. A new screen group is a file in `groups/` and
 * one line here. Keys are prefixed with their group, and the parity test
 * refuses a key two groups share.
 */
import { add } from "./groups/add.ts";
import { checklists } from "./groups/checklists.ts";
import { close } from "./groups/close.ts";
import { closure } from "./groups/closure.ts";
import { demo } from "./groups/demo.ts";
import { docs } from "./groups/docs.ts";
import { follow } from "./groups/follow.ts";
import { home } from "./groups/home.ts";
import { hr } from "./groups/hr.ts";
import { importing } from "./groups/import.ts";
import { leaving } from "./groups/leaving.ts";
import { me } from "./groups/me.ts";
import { mgr } from "./groups/mgr.ts";
import { opening } from "./groups/opening.ts";
import { org } from "./groups/org.ts";
import { patterns } from "./groups/patterns.ts";
import { places } from "./groups/places.ts";
import { people } from "./groups/people.ts";
import { recount } from "./groups/recount.ts";
import { refusal } from "./groups/refusal.ts";
import { reports } from "./groups/reports.ts";
import { request } from "./groups/request.ts";
import { rules } from "./groups/rules.ts";
import { shell } from "./groups/shell.ts";
import { settings } from "./groups/settings.ts";
import { sick } from "./groups/sick.ts";
import { slips } from "./groups/slips.ts";
import { start } from "./groups/start.ts";
import { status } from "./groups/status.ts";
import { team } from "./groups/team.ts";
import { timeoff } from "./groups/timeoff.ts";

export const GROUPS = {
  shell,
  status,
  home,
  request,
  sick,
  timeoff,
  people,
  me,
  mgr,
  hr,
  add,
  slips,
  rules,
  close,
  settings,
  checklists,
  patterns,
  recount,
  reports,
  import: importing,
  docs,
  leaving,
  closure,
  opening,
  start,
  follow,
  team,
  places,
  org,
  refusal,
  demo,
} as const;

type Groups = typeof GROUPS;
/** Every key of every group: a module of plain data, so the Vite config may read it. */
export type DeskKey = { [G in keyof Groups]: keyof Groups[G] & string }[keyof Groups];
