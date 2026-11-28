/** Places and days' reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, Made } from "../../../hr/door.ts";
import type { Id, Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { filledRow, holidayOf, missingHolidays, typedRow, type CalendarSet, type DayForm, type Holiday } from "./model.ts";

export const HOLIDAY_CALENDARS = "holiday-calendars";

export interface PlacesRead {
  places: Row[];
  days: Row[];
  years: Row[];
  blocked: Row[];
  limits: Row[];
  departments: Row[];
  /** The add-on's public holidays; null when Holiday Calendars is not attached, so HR types them. */
  holidays: Holiday[] | null;
}

/** The add-on's public holidays, or null when it is not attached here. A refusal is an error: the screen says it can't reach them. */
export async function readHolidays(door: DeskDoor): Promise<Holiday[] | null> {
  const out = await hrOf(door).addOnRows(HOLIDAY_CALENDARS, "holidays");
  if (out === null) return null;
  if (!out.ok) throw new Error(out.refusal.message);
  return out.value.map(holidayOf).filter((h): h is Holiday => h !== null);
}

export async function readPlaces(door: DeskDoor): Promise<PlacesRead> {
  const [places, days, years, blocked, limits, departments, holidays] = await Promise.all([
    door.rows("locations"),
    door.rows("days"),
    door.rows("calendar_years"),
    door.rows("blocked_days"),
    door.rows("absence_limits"),
    door.rows("departments"),
    readHolidays(door),
  ]);
  return { places, days, years, blocked, limits, departments, holidays };
}

/**
 * A place's year filled from Holiday Calendars: every public holiday the
 * calendar lacks, one `days` row each naming its holiday. A day already on the
 * calendar is never written twice. Each row is judged on its own.
 */
export async function fillYear(door: DeskDoor, place: Row, holidays: readonly Holiday[], days: readonly Row[], year: number, only?: ReadonlySet<string>): Promise<HrResult<Made[]>> {
  const wanted = missingHolidays(place, holidays, days, year).filter((h) => only === undefined || only.has(h.id));
  if (wanted.length === 0) return { ok: true, value: [] };
  return hrOf(door).createMany("days", wanted.map((h) => filledRow(place.id, h)));
}

/** A day HR types on a place's calendar. */
export const addDay = (door: DeskDoor, placeId: Id, form: DayForm): Promise<HrResult<Row>> => hrOf(door).create("days", typedRow(placeId, form));

export const removeDay = (door: DeskDoor, id: Id): Promise<HrResult<null>> => hrOf(door).remove("days", id);

/** A place names one of the add-on's day sets exactly: its region becomes the set's own key, or none (S43 d). */
export const useCalendar = (door: DeskDoor, place: Row, set: CalendarSet): Promise<HrResult<Row>> => hrOf(door).save("locations", place.id, { region: set.region }, { region: place["region"] ?? null });
