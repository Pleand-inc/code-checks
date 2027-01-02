import assert from "node:assert/strict";
import { test } from "node:test";

import { day, dayAfter, daysFrom } from "code-checks/values/day";
import { days } from "code-checks/values/places";

test("a day is made from a day of the calendar, 29 February of a leap year among them", () => {
  assert.deepEqual(
    [day.of("2026-12-22"), day.of("2028-02-29")],
    ["2026-12-22", "2028-02-29"],
  );
});

test("a day throws for a day that the calendar does not have, another form and a newline", () => {
  for (const text of [
    "",
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-12-32",
    "2026-12-00",
    "2100-02-29",
    "2026-1-2",
    "26-12-22",
    "2026/12/22",
    "2026-12-22T00:00:00Z",
    "2026-12-22\n",
  ])
    assert.throws(() => day.of(text), new RangeError("not day"));
});

test("a day throws for a day of the calendar whose year has a sign and six digits", () => {
  assert.throws(() => day.of("+012026-12-22"), new RangeError("not day"));
});

test("the day a number of days after another goes over the end of a month and of a year, and back for a number under 0", () => {
  assert.deepEqual(
    [
      dayAfter(day.of("2026-12-31"), days.of(1)),
      dayAfter(day.of("2028-02-28"), days.of(1)),
      dayAfter(day.of("2027-01-01"), days.of(-1)),
      dayAfter(day.of("2026-12-22"), days.of(0)),
    ],
    ["2027-01-01", "2028-02-29", "2026-12-31", "2026-12-22"],
  );
});

test("the days from one day to another are counted with their sign", () => {
  assert.deepEqual(
    [
      daysFrom(day.of("2026-12-31"), day.of("2027-01-02")),
      daysFrom(day.of("2027-01-02"), day.of("2026-12-31")),
      daysFrom(day.of("2026-12-31"), day.of("2026-12-31")),
    ],
    [2, -2, 0],
  );
});
