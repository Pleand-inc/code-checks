import assert from "node:assert/strict";
import { test } from "node:test";

import {
  linesOfTheParts,
  partsInTheLines,
} from "code-checks/scripts/parts-of-the-check";

function linesOf(text: string) {
  return text.split("\n");
}

test("the parts of a check are written as a heading with their count and a line for each path", () => {
  assert.equal(
    linesOfTheParts(["scripts/a.ts", "scripts/b.ts"]),
    "The parts of this check, 2:\nscripts/a.ts\nscripts/b.ts",
  );
});

test("the parts that the check writes are read back from the lines of its output, and the lines before and after them are not", () => {
  assert.deepEqual(
    partsInTheLines(
      linesOf(
        `before\n${linesOfTheParts(["scripts/a.ts", "scripts/b.ts"])}\nafter`,
      ),
    ),
    ["scripts/a.ts", "scripts/b.ts"],
  );
});

test("the parts of a check of ten parts or more are read back, each of them", () => {
  const paths = Array.from(
    { length: 12 },
    (_, index) => `scripts/part-${index}.ts`,
  );
  assert.deepEqual(
    partsInTheLines(
      linesOf(`${linesOfTheParts(paths)}\nThe tests of scripts/a.ts, 0:`),
    ),
    paths,
  );
});

test("lines without the heading of the parts, or with its words inside a longer line, name no part", () => {
  for (const lines of [
    ["scripts/a.ts"],
    ["before The parts of this check, 1:", "scripts/a.ts"],
    ["The parts of this check, 1: after", "scripts/a.ts"],
  ]) {
    assert.deepEqual(partsInTheLines(lines), []);
  }
});
