import assert from "node:assert/strict";
import { test } from "node:test";

import { kindOf, type Maker, plain, quotientIn } from "code-checks/values/kind";
import {
  anyNumber,
  count,
  finite,
  fromZero,
  upToOne,
} from "code-checks/values/sets";

const metres = kindOf(["length", "metres"], finite);
const grams = kindOf(["weight", "grams"], fromZero);
const degrees = kindOf(["temperature", "degrees"], finite);
const apples = kindOf(["count", "apples"], count);
const filled = kindOf(["part", "filled"], upToOne);
const onAnAxis = kindOf(["axis"], anyNumber);
const even = kindOf(["even"], {
  names: [],
  holds: (value) => value % 2 === 0,
});

type Given = Parameters<Maker<unknown>["of"]>[0];

function resultOf(maker: Maker<unknown>, value: Given) {
  try {
    return maker.of(value);
  } catch (error) {
    return error instanceof RangeError ? error.message : "another error";
  }
}

test("a number of a kind is the number it was made from, as JSON, to typeof and by plain", () => {
  const length = metres.of(11_000);
  assert.deepEqual(
    [JSON.stringify(length), typeof length, plain(length)],
    ["11000", "number", 11_000],
  );
});

test("numbers outside the set of a kind each throw an error with the names of the kind, a colon and the number", () => {
  assert.deepEqual(
    [
      resultOf(apples, -1),
      resultOf(apples, 0.5),
      resultOf(grams, -0.5),
      resultOf(filled, 1.5),
      resultOf(filled, -0.1),
      resultOf(degrees, Number.NaN),
      resultOf(degrees, Number.POSITIVE_INFINITY),
      resultOf(degrees, Number.NEGATIVE_INFINITY),
    ],
    [
      "count apples: -1",
      "count apples: 0.5",
      "weight grams: -0.5",
      "part filled: 1.5",
      "part filled: -0.1",
      "temperature degrees: NaN",
      "temperature degrees: Infinity",
      "temperature degrees: -Infinity",
    ],
  );
});

test("numbers inside the set of a kind are made", () => {
  assert.deepEqual(
    [
      resultOf(apples, 0),
      resultOf(apples, 3),
      resultOf(grams, 0),
      resultOf(grams, 0.5),
      resultOf(degrees, 900.5),
      resultOf(degrees, -900.5),
      resultOf(filled, 0),
      resultOf(filled, 1),
      resultOf(onAnAxis, Number.NaN),
      resultOf(onAnAxis, Number.POSITIVE_INFINITY),
    ],
    [0, 3, 0, 0.5, 900.5, -900.5, 0, 1, Number.NaN, Number.POSITIVE_INFINITY],
  );
});

const ofAnything = kindOf(["anything"], { names: [], holds: () => true });

test("a kind tells a number of its set, and tells neither a number outside it nor a text, though its set holds anything", () => {
  assert.deepEqual(
    [apples.is(3), apples.is(-1), apples.is("3"), ofAnything.is("3")],
    [true, false, false, false],
  );
});

test("the bare number of a value that is no number throws an error that names what the value is", () => {
  assert.throws(() => {
    Reflect.apply(plain, undefined, ["text"]);
  }, new TypeError("not a number: string"));
});

test("a kind of a set that the test makes is made from a number of that set, and throws for another", () => {
  assert.deepEqual([resultOf(even, 4), resultOf(even, 3)], [4, "even: 3"]);
});

test("a fraction written with an exponent throws where a kind of whole numbers is made from it", () => {
  assert.equal(resultOf(apples, 1e-7), "count apples: 1e-7");
});

test("a sum of no number is 0, of 1,000 and 2,000 is 3,000, and one past the largest number throws", () => {
  const largest = degrees.of(Number.MAX_VALUE);
  assert.deepEqual(
    [degrees.sum([]), degrees.sum([degrees.of(1000), degrees.of(2000)])],
    [0, 3000],
  );
  assert.throws(
    () => degrees.sum([largest, largest]),
    new RangeError("temperature degrees: Infinity"),
  );
});

test("the sum of the parts 0.75 and 0.5 throws an error that names the kind and 1.25", () => {
  assert.throws(
    () => filled.sum([filled.of(0.75), filled.of(0.5)]),
    new RangeError("part filled: 1.25"),
  );
});

test("a quotient is the first number over the second in the kind that is asked for, of one kind or of two, and no value over 0", () => {
  assert.deepEqual(
    [
      quotientIn(filled, grams.of(3), grams.of(4)),
      quotientIn(filled, grams.of(3), grams.of(0)),
      quotientIn(filled, grams.of(3), metres.of(4)),
    ],
    [0.75, undefined, 0.75],
  );
});

test("a quotient outside the set of its kind throws an error that names the kind and the quotient", () => {
  assert.throws(
    () => quotientIn(filled, grams.of(4), grams.of(2)),
    new RangeError("part filled: 2"),
  );
});
