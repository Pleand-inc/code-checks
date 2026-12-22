import assert from "node:assert/strict";
import { test } from "node:test";

import {
  countOfProcessesFromOne,
  idOfANode,
  numberOfAColumn,
  numberOfALine,
  numberOfAProcess,
  percentUpTo100,
  placeCountedFromZero,
  secondsOverZero,
  statusOfAnEnd,
} from "code-checks/scripts/schemas-of-numbers";

for (const [read, { schema, taken, refused }] of Object.entries({
  "a count of processes from 1": {
    schema: countOfProcessesFromOne,
    taken: [1, 12],
    refused: [0, 1.5, "4"],
  },
  "the number of a process": {
    schema: numberOfAProcess,
    taken: [1, 4021],
    refused: [0, 4.5, "4"],
  },
  "a percent up to 100": {
    schema: percentUpTo100,
    taken: [0, 30, 100],
    refused: [-1, 101, "30"],
  },
  "seconds over 0": {
    schema: secondsOverZero,
    taken: [0.05, 5],
    refused: [0, -5, "5"],
  },
  "the number of a line": {
    schema: numberOfALine,
    taken: [1, 120],
    refused: [0, 1.5, "1"],
  },
  "the number of a column": {
    schema: numberOfAColumn,
    taken: [1, 80],
    refused: [0, 1.5, "1"],
  },
  "a place counted from 0": {
    schema: placeCountedFromZero,
    taken: [0, 20],
    refused: [-1, 1.5, "0"],
  },
  "the id of a node": {
    schema: idOfANode,
    taken: [0, 7],
    refused: [-1, 1.5, "7"],
  },
  "the status of an end": {
    schema: statusOfAnEnd,
    taken: [0, 255],
    refused: [-1, 256, "0"],
  },
})) {
  test(`the schema of ${read} reads ${taken.join(", ")} as they are and refuses ${JSON.stringify(refused)}`, () => {
    assert.deepEqual(
      [...taken, ...refused].flatMap((value) => {
        const given = schema.safeParse(value);
        return given.success ? [given.data] : [];
      }),
      taken,
    );
  });
}
