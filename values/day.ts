import { plain } from "code-checks/values/kind";
import { type Days, days } from "code-checks/values/places";
import { type TextKind, textKindOf } from "code-checks/values/text";

const FORM_OF_A_DAY = /^\d{4}-\d{2}-\d{2}/;

const MIDNIGHT = "T00:00:00.000Z";

const MILLISECONDS_IN_A_DAY = 86_400_000;

function isOfTheCalendar(text: string) {
  const start = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(start.getTime()) && start.toISOString().startsWith(text);
}

export const day = textKindOf(["day"], {
  holds: (text) => FORM_OF_A_DAY.test(text) && isOfTheCalendar(text),
});

export type Day = TextKind<typeof day>;

export function dayAfter(start: Day, count: Days) {
  const moment = new Date(
    Date.parse(start) + plain(count) * MILLISECONDS_IN_A_DAY,
  );
  return day.of(moment.toISOString().replace(MIDNIGHT, ""));
}

export function daysFrom(first: Day, last: Day) {
  return days.of(
    (Date.parse(last) - Date.parse(first)) / MILLISECONDS_IN_A_DAY,
  );
}
