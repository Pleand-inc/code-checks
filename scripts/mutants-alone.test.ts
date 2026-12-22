import assert from "node:assert/strict";
import { test } from "node:test";

import { column } from "code-checks/scripts/kinds-of-numbers";
import {
  filesAfterTheRunAlone,
  placesOutOfTimeIn,
  rangesOutOfTimeIn,
} from "code-checks/scripts/mutants-alone";
import type {
  FileOfARun,
  MutantOfAReport,
} from "code-checks/scripts/mutation-survivors";
import { line } from "code-checks/values/places";

const SOURCE = "const a = b ? 1 : 2;\nconst c = d;\n";

const MUTANT = {
  id: "1",
  mutatorName: "ConditionalExpression",
  replacement: "true",
  status: "Timeout",
  location: {
    start: { line: line.of(1), column: column.of(11) },
    end: { line: line.of(1), column: column.of(12) },
  },
} satisfies MutantOfAReport;

const ELSEWHERE = {
  start: { line: line.of(2), column: column.of(11) },
  end: { line: line.of(2), column: column.of(12) },
};

function fileOf(path: string, mutants: MutantOfAReport[]) {
  return {
    name: `/a-folder/${path}`,
    path,
    file: { source: SOURCE, language: "typescript", mutants },
  } satisfies FileOfARun;
}

function statusesOf(files: FileOfARun[]) {
  return files.map(({ path, file }) => [
    path,
    ...file.mutants.map(({ status }) => status),
  ]);
}

test("the mutants of a run that ran out of time are named by their place and their mutator, and give the range of their location once for two mutants of one location", () => {
  const files = [
    fileOf("scripts/a.ts", [
      MUTANT,
      { ...MUTANT, replacement: "false" },
      { ...MUTANT, status: "Killed", location: ELSEWHERE },
    ]),
    fileOf("scripts/b.ts", [{ ...MUTANT, status: "Survived" }]),
  ];
  assert.deepEqual(placesOutOfTimeIn(files), [
    "scripts/a.ts:1:11 ConditionalExpression",
    "scripts/a.ts:1:11 ConditionalExpression",
  ]);
  assert.deepEqual(rangesOutOfTimeIn(files), ["scripts/a.ts:1:10-1:11"]);
});

test("a run without a mutant that ran out of time names no place and gives no range", () => {
  const files = [fileOf("scripts/a.ts", [{ ...MUTANT, status: "Survived" }])];
  assert.deepEqual(placesOutOfTimeIn(files), []);
  assert.deepEqual(rangesOutOfTimeIn(files), []);
});

for (const status of ["Killed", "Survived", "Timeout"] as const) {
  test(`a mutant that ran out of time and that the run alone reports as ${status} has that status, and the file keeps its name and what else it holds`, () => {
    const first = [fileOf("scripts/a.ts", [{ ...MUTANT, duration: 3 }])];
    const alone = [fileOf("scripts/a.ts", [{ ...MUTANT, id: "9", status }])];
    assert.deepEqual(filesAfterTheRunAlone(first, alone), {
      files: [fileOf("scripts/a.ts", [{ ...MUTANT, duration: 3, status }])],
      leftOut: [],
    });
  });
}

const OTHER_BY = {
  location: { ...MUTANT, location: ELSEWHERE },
  mutator: { ...MUTANT, mutatorName: "EqualityOperator" },
  replacement: { ...MUTANT, replacement: "false" },
} satisfies Record<string, MutantOfAReport>;

for (const [what, other] of Object.entries(OTHER_BY)) {
  test(`of two mutants of a file that ran out of time and differ in the ${what} alone, each has the status that the run alone gives it`, () => {
    const alone = [
      fileOf("scripts/a.ts", [
        { ...other, status: "Survived" },
        { ...MUTANT, status: "Killed" },
      ]),
    ];
    assert.deepEqual(
      statusesOf(
        filesAfterTheRunAlone([fileOf("scripts/a.ts", [MUTANT, other])], alone)
          .files,
      ),
      [["scripts/a.ts", "Killed", "Survived"]],
    );
  });

  test(`a run alone that reports only a mutant that differs in the ${what} leaves the mutant out, which is named and keeps its status`, () => {
    const first = [fileOf("scripts/a.ts", [MUTANT])];
    const alone = [fileOf("scripts/a.ts", [{ ...other, status: "Killed" }])];
    assert.deepEqual(filesAfterTheRunAlone(first, alone), {
      files: first,
      leftOut: ["scripts/a.ts:1:11 ConditionalExpression"],
    });
  });
}

test("of two mutants that ran out of time and differ in the file alone, each has the status that the run alone gives it", () => {
  const first = [
    fileOf("scripts/a.ts", [MUTANT]),
    fileOf("scripts/b.ts", [MUTANT]),
  ];
  const alone = [
    fileOf("scripts/b.ts", [{ ...MUTANT, status: "Survived" }]),
    fileOf("scripts/a.ts", [{ ...MUTANT, status: "Killed" }]),
  ];
  assert.deepEqual(statusesOf(filesAfterTheRunAlone(first, alone).files), [
    ["scripts/a.ts", "Killed"],
    ["scripts/b.ts", "Survived"],
  ]);
});

test("a run alone that reports the mutant in another file alone, or reports no file, leaves the mutant out", () => {
  const first = [fileOf("scripts/a.ts", [MUTANT])];
  const elsewhere = [fileOf("scripts/b.ts", [{ ...MUTANT, status: "Killed" }])];
  for (const alone of [elsewhere, []]) {
    assert.deepEqual(filesAfterTheRunAlone(first, alone).leftOut, [
      "scripts/a.ts:1:11 ConditionalExpression",
    ]);
  }
});

test("a mutant that the first run judged keeps its status, in the range of the run alone where that run gives it another, and outside the ranges and in a file that the run alone does not report", () => {
  const judged = { ...MUTANT, replacement: "false", status: "Killed" } as const;
  const outside = {
    ...MUTANT,
    status: "Survived",
    location: ELSEWHERE,
  } as const;
  const first = [
    fileOf("scripts/a.ts", [MUTANT, judged, outside]),
    fileOf("scripts/b.ts", [outside]),
  ];
  const alone = [
    fileOf("scripts/a.ts", [MUTANT, { ...judged, status: "Survived" }]),
  ];
  assert.deepEqual(filesAfterTheRunAlone(first, alone), {
    files: first,
    leftOut: [],
  });
});
