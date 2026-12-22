import assert from "node:assert/strict";
import { test } from "node:test";

import { hoursOfADay, minutesOfAnHour, oneOf } from "code-checks/values/hours";

test("the hours of a day are the whole numbers from 0 to 23 in their order, and the minutes of an hour from 0 to 59", () => {
  assert.deepEqual(
    [hoursOfADay, minutesOfAnHour],
    [
      Array.from({ length: 24 }, (_, index) => index),
      Array.from({ length: 60 }, (_, index) => index),
    ],
  );
});

test("a number of a list is found in it, and one outside it is not", () => {
  const hourOf = oneOf(hoursOfADay);
  assert.deepEqual([0, 23, 24, -1, 0.5].map(hourOf), [
    0,
    23,
    undefined,
    undefined,
    undefined,
  ]);
});
