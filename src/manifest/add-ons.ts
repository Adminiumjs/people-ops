/**
 * The add-ons this app works better with. It needs none: without Holiday
 * Calendars HR types a place's public holidays into Places and days, and
 * without Staff rota nobody plans shifts here.
 *
 * Staff rota is told that somebody is away, and from when until when
 * (`AWAY`, in `tables/leave.ts`): never the leave type, the state, or a word
 * of why. It has no place to put one.
 *
 * Holiday Calendars holds each country's public holidays in its own
 * `holidays` table. HR's role reads it (`HOLIDAY_READS`, in `roles.ts`), and
 * Places and days writes the app's own `days` rows from what HR picks, each
 * naming the holiday it came from (`days.holiday_id`). The add-on never writes
 * an app's table, and every count reads the app's own rows.
 *
 * The range names the add-ons' release that first attaches to People's 0.2.0
 * line (CR-HOL-2), not the 0.1.x one.
 */
import { l } from "./labels.ts";

export const ADD_ONS_RANGE = "^1.0.38";

export const HOLIDAY_CALENDARS = "holiday-calendars";

export const STAFF_ROTA = "staff-rota";

/** The add-ons' release whose rota shows nobody how an absence came about. */
export const STAFF_ROTA_RANGE = "^1.0.69";

export const ADD_ONS = {
  suggests: [
    {
      key: HOLIDAY_CALENDARS,
      range: ADD_ONS_RANGE,
      checked: true,
      reason: l("Fill each place's public holidays from its country's calendar, instead of typing them."),
    },
    {
      key: STAFF_ROTA,
      range: STAFF_ROTA_RANGE,
      reason: l("Shows in the staff rota that somebody is away, and from when until when. Never why."),
    },
  ],
};

/** HR's hold on the add-on's holidays: read, never written by the app. */
export const HOLIDAY_READS = [{ addOn: HOLIDAY_CALENDARS, table: "holidays", actions: ["read"] }];
