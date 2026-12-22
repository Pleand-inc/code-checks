import assert from "node:assert/strict";
import { test } from "node:test";

import {
  endOf,
  nextPlace,
  placeAfter,
  textBetween,
} from "code-checks/scripts/moves-of-a-place";
import { place } from "code-checks/values/places";

test("the end of a text and of a list is the place after its last item, and 0 when it is empty", () => {
  assert.deepEqual([endOf("abc"), endOf(["a", "b"]), endOf("")], [3, 2, 0]);
});

test("the place after a passed text or list lies its length on", () => {
  assert.deepEqual(
    [placeAfter(place.of(4), "abc"), placeAfter(place.of(4), ["a", "b"])],
    [7, 6],
  );
});

test("the next place is one on", () => {
  assert.equal(nextPlace(place.of(4)), 5);
});

test("the text between two places holds the first and not the last", () => {
  assert.equal(textBetween("abcdef", place.of(1), place.of(3)), "bc");
});
