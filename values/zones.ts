import { type Day, day } from "code-checks/values/day";
import { hoursOfADay, oneOf } from "code-checks/values/hours";
import { type TextKind, textKindOf } from "code-checks/values/text";

const MILLISECONDS_IN_A_DAY = 86_400_000;

const FORM_OF_A_DAY_AND_ITS_TIME = "sv-SE";

const LENGTH_OF_A_DAY = "2026-12-22".length;

const START_OF_THE_HOUR = "2026-12-22 ".length;

const END_OF_THE_HOUR = "2026-12-22 23".length;

const hourOfADay = oneOf(hoursOfADay);

function isKnown(name: string) {
  try {
    return Intl.DateTimeFormat("en", { timeZone: name }) !== undefined;
  } catch {
    return false;
  }
}

export const timeZone = textKindOf(["timeZone"], { holds: isKnown });

export type TimeZone = TextKind<typeof timeZone>;

export function zoneOfThisComputer() {
  return timeZone.of(Intl.DateTimeFormat().resolvedOptions().timeZone);
}

const writers = new Map<TimeZone, Intl.DateTimeFormat>();

function writerOf(zone: TimeZone) {
  const writer =
    writers.get(zone) ??
    new Intl.DateTimeFormat(FORM_OF_A_DAY_AND_ITS_TIME, {
      timeZone: zone,
      dateStyle: "short",
      timeStyle: "medium",
    });
  writers.set(zone, writer);
  return writer;
}

function clockIn(zone: TimeZone, moment: Date) {
  return writerOf(zone).format(moment);
}

export function dayIn(zone: TimeZone, moment: Date) {
  return day.of(clockIn(zone, moment).slice(0, LENGTH_OF_A_DAY));
}

export function hourIn(zone: TimeZone, moment: Date) {
  const hour = hourOfADay(
    Number(clockIn(zone, moment).slice(START_OF_THE_HOUR, END_OF_THE_HOUR)),
  );
  if (hour === undefined) throw new RangeError("not an hour of a day");
  return hour;
}

function aheadOfUtc(zone: TimeZone, moment: Date) {
  const clock = clockIn(zone, moment).replace(" ", "T");
  return Date.parse(`${clock}Z`) - moment.getTime();
}

export function startOfTheDay(zone: TimeZone, asked: Day) {
  const midnightOfUtc = Date.parse(asked);
  const start = [-MILLISECONDS_IN_A_DAY, MILLISECONDS_IN_A_DAY]
    .map((away) => aheadOfUtc(zone, new Date(midnightOfUtc + away)))
    .toSorted((one, other) => other - one)
    .map((ahead) => new Date(midnightOfUtc - ahead))
    .find((moment) => dayIn(zone, moment) === asked);
  if (start === undefined) throw new RangeError(`${zone} has no ${asked}`);
  return start;
}
