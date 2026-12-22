import assert from "node:assert/strict";
import { test } from "node:test";

import {
  column,
  cores,
  countOfPaths,
  countOfProcesses,
  depth,
  entryNumber,
  nodeId,
  percent,
} from "code-checks/scripts/kinds-of-numbers";

const KINDS = [
  { made: countOfProcesses, taken: [0, 4], refused: [-1, 1.5, Infinity] },
  { made: cores, taken: [0, 6.1, -0.2], refused: [Number.NaN, Infinity] },
  { made: percent, taken: [0, 24, 100], refused: [-1, Infinity] },
  { made: entryNumber, taken: [1, 12], refused: [0, 1.5, Infinity] },
  { made: column, taken: [1, 80], refused: [0, 1.5, Infinity] },
  { made: nodeId, taken: [0, 7], refused: [-1, 1.5, Infinity] },
  { made: countOfPaths, taken: [0, 3], refused: [-1, 1.5, Infinity] },
  { made: depth, taken: [0, 2], refused: [-1, 1.5, Infinity] },
];

for (const { made, taken, refused } of KINDS) {
  test(`the kind ${made.names.join(" ")} takes ${taken.join(", ")} and refuses ${refused.join(", ")}`, () => {
    assert.deepEqual(
      [...taken, ...refused].filter((value) => made.is(value)),
      taken,
    );
  });
}

test("no two kinds of code-checks have the same names", () => {
  assert.equal(
    new Set(KINDS.map(({ made }) => made.names.join(" "))).size,
    KINDS.length,
  );
});
