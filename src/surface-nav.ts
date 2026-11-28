/**
 * The app's screens, as data, for `surface.json` (T08): the file the staff
 * build writes beside its `index.html`, which Adminium reads to list the app's
 * sections in its sidebar. Staff only: People Ops has no customer side.
 *
 * Which sections a person is offered is the desk's own menu, filtered at run
 * time by the roles `StaffConfig.access` says they hold (`staffNavFor`).
 *
 * Icons are lucide NAMES in kebab-case, never imported components: this module
 * is read by the Vite config.
 */
import { SURFACE_NAV as DESK_SECTIONS } from "./desk/nav.ts";

export const APP_KEY = "hr";

/** The app's name, as the sidebar heads its section. */
export const APP_LABEL_KEY = "shell.product";

export const SURFACE_NAV = DESK_SECTIONS;
