import assert from "node:assert/strict";
import { test } from "node:test";

import { day } from "code-checks/values/day";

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
