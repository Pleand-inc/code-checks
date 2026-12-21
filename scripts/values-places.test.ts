import assert from "node:assert/strict";
import { test } from "node:test";

import type { Maker } from "code-checks/values/kind";
import { at, days, place, placed } from "code-checks/values/places";

function resultsOf(maker: Maker<unknown>, values: number[]) {
  return values.map((value) => {
    try {
      return maker.of(value);
    } catch (error) {
      return error instanceof RangeError ? error.message : "another error";
    }
  });
}

test("a place throws for −1 and for 0.5, and is made from 3", () => {
  assert.deepEqual(resultsOf(place, [-1, 0.5, 3]), [
    "place: -1",
    "place: 0.5",
    3,
  ]);
});

test("a number of days is made from −7 and from 7, and throws for 0.5", () => {
  assert.deepEqual(resultsOf(days, [-7, 7, 0.5]), [-7, 7, "days: 0.5"]);
});

test("an item is read at a place of its list, and none past the last", () => {
  const list = ["first", "second"];
  assert.deepEqual(
    [at(list, place.of(1)), at(list, place.of(2))],
    ["second", undefined],
  );
});

test("the items of a list are placed at their places", () => {
  assert.deepEqual(placed(["a", "b"]), [
    { item: "a", place: 0 },
    { item: "b", place: 1 },
  ]);
});
