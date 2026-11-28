/**
 * Every word group of the desk. A new screen group is a file in `groups/` and
 * one line here. Keys are prefixed with their group, and the parity test
 * refuses a key two groups share.
 */
import { home } from "./groups/home.ts";
import { me } from "./groups/me.ts";
import { mgr } from "./groups/mgr.ts";
import { people } from "./groups/people.ts";
import { request } from "./groups/request.ts";
import { shell } from "./groups/shell.ts";
import { sick } from "./groups/sick.ts";
import { status } from "./groups/status.ts";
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
} as const;

type Groups = typeof GROUPS;
/** Every key of every group: a module of plain data, so the Vite config may read it. */
export type DeskKey = { [G in keyof Groups]: keyof Groups[G] & string }[keyof Groups];
