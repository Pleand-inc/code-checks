import assert from "node:assert/strict";
import { test } from "node:test";

import * as sets from "code-checks/values/sets";
import {
  anyNumber,
  count,
  finite,
  fromZero,
  upToOne,
  whole,
} from "code-checks/values/sets";

const ends = [
  -1,
  -0.5,
  0,
  0.5,
  1,
  1.5,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

test("of −1, −0.5, 0, 0.5, 1, 1.5, NaN, Infinity and −Infinity, any number holds the nine, the finite numbers the first six, the whole numbers −1, 0 and 1, the numbers from 0 the four from 0, the whole numbers from 0 the two 0 and 1, and the numbers from 0 to 1 the three 0, 0.5 and 1", () => {
  assert.deepEqual(
    [anyNumber, finite, whole, fromZero, count, upToOne].map(({ holds }) =>
      ends.filter((value) => holds(value)),
    ),
    [
      ends,
      [-1, -0.5, 0, 0.5, 1, 1.5],
      [-1, 0, 1],
      [0, 0.5, 1, 1.5],
      [0, 1],
      [0, 0.5, 1],
    ],
  );
});

test("the set of any number does not hold a text", () => {
  assert.equal(Reflect.apply(anyNumber.holds, undefined, ["text"]), false);
});

test("each set names what its numbers are: from 0, whole, and up to 1 with from 0", () => {
  assert.deepEqual(
    [anyNumber, finite, whole, fromZero, count, upToOne].map(
      ({ names }) => names,
    ),
    [
      [],
      [],
      ["whole"],
      ["fromZero"],
      ["whole", "fromZero"],
      ["fromZero", "upToOne"],
    ],
  );
});

test("the file of the sets exports the six sets and no other value", () => {
  assert.deepEqual(Object.keys(sets).toSorted(), [
    "anyNumber",
    "count",
    "finite",
    "fromZero",
    "upToOne",
    "whole",
  ]);
});
