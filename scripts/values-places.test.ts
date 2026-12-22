import assert from "node:assert/strict";
import { test } from "node:test";

import { type Maker, plain } from "code-checks/values/kind";
import { at, days, line, place, placed } from "code-checks/values/places";

type Given = Parameters<Maker<unknown>["of"]>[0];

function resultsOf(maker: Maker<unknown>, values: Given[]) {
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

test("a line is made from 1 and from 120", () => {
  assert.deepEqual(resultsOf(line, [1, 120]), [1, 120]);
});

test("a line throws for 0, a number under 0, a fraction and NaN, with its name and the number", () => {
  assert.deepEqual(resultsOf(line, [0, -1, 1.5, Number.NaN]), [
    "line: 0",
    "line: -1",
    "line: 1.5",
    "line: NaN",
  ]);
});

test("the lines of a text are made from the indexes plus 1, and the text is read at each line less 1", () => {
  const items = "first\nsecond\nthird".split("\n");
  const lines = items.map((_, index) => line.of(index + 1));
  assert.deepEqual(
    [lines, lines.map((where) => items[plain(where) - 1])],
    [
      [1, 2, 3],
      ["first", "second", "third"],
    ],
  );
});
