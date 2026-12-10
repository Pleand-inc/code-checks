import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  holdsASurvivor,
  keepTheReportOfTheRunsIn,
  PATH_OF_THE_REPORT,
  reportIn,
  reportOfARunIn,
  survivorsIn,
} from "code-checks/scripts/mutation-survivors";
import { writeFilesIn } from "code-checks/scripts/repository-of-a-test";

const SOURCE_OF_A = "const a = 1;\nconst b = a + 2;\n";

const SOURCE_OF_B = "export const c = true;\n";

function mutantWith(status: string, startColumn: number) {
  return {
    id: `${status}-${startColumn}`,
    mutatorName: "StringLiteral",
    status,
    location: {
      start: { line: 2, column: startColumn },
      end: { line: 2, column: startColumn + 5 },
    },
  };
}

function folderWith(files: Record<string, string>) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "code-checks-report-")));
  writeFilesIn(root, files);
  return root;
}

function reportWith(
  files: Record<string, { source: string; mutants: unknown[] }>,
) {
  return JSON.stringify({ schemaVersion: "1", thresholds: {}, files });
}

test("each mutant that survived, had no test or ran out of time in a file as the report holds it gives the range of its location, and a killed one gives none", () => {
  const root = folderWith({
    "scripts/a.ts": SOURCE_OF_A,
    "scripts/b.ts": SOURCE_OF_B,
    [PATH_OF_THE_REPORT]: reportWith({
      "scripts/a.ts": {
        source: SOURCE_OF_A,
        mutants: [mutantWith("Survived", 11), mutantWith("Killed", 1)],
      },
      "scripts/b.ts": {
        source: SOURCE_OF_B,
        mutants: [mutantWith("NoCoverage", 3), mutantWith("Timeout", 7)],
      },
    }),
  });
  assert.deepEqual(survivorsIn(root, reportIn(root)), {
    names: [
      "scripts/a.ts:2:10-2:15",
      "scripts/b.ts:2:2-2:7",
      "scripts/b.ts:2:6-2:11",
    ],
    gone: [],
  });
});

test("a file that changed since the report is given whole, a file that is gone is named apart, and a report under an absolute path is read from the folder", () => {
  const root = folderWith({ "scripts/a.ts": "changed\n" });
  writeFilesIn(root, {
    [PATH_OF_THE_REPORT]: reportWith({
      [join(root, "scripts/a.ts")]: {
        source: SOURCE_OF_A,
        mutants: [mutantWith("Timeout", 1)],
      },
      "scripts/gone.ts": {
        source: SOURCE_OF_B,
        mutants: [mutantWith("Survived", 1)],
      },
    }),
  });
  assert.deepEqual(survivorsIn(root, reportIn(root)), {
    names: ["scripts/a.ts"],
    gone: ["scripts/gone.ts"],
  });
});

test("a report of killed mutants alone gives nothing to run and holds no survivor, also for a file that changed or is gone", () => {
  const root = folderWith({
    "scripts/a.ts": "changed\n",
    [PATH_OF_THE_REPORT]: reportWith({
      "scripts/a.ts": {
        source: SOURCE_OF_A,
        mutants: [mutantWith("Killed", 1)],
      },
      "scripts/gone.ts": {
        source: SOURCE_OF_A,
        mutants: [mutantWith("Killed", 1)],
      },
    }),
  });
  assert.deepEqual(survivorsIn(root, reportIn(root)), { names: [], gone: [] });
  assert.equal(holdsASurvivor(reportIn(root)), false);
});

for (const status of ["Survived", "NoCoverage", "Timeout"]) {
  test(`a report with a mutant of the status ${status}, beside a file of killed mutants alone, holds a survivor`, () => {
    const root = folderWith({
      [PATH_OF_THE_REPORT]: reportWith({
        "scripts/b.ts": {
          source: SOURCE_OF_B,
          mutants: [mutantWith("Killed", 1)],
        },
        "scripts/a.ts": {
          source: SOURCE_OF_A,
          mutants: [mutantWith(status, 1)],
        },
      }),
    });
    assert.equal(holdsASurvivor(reportIn(root)), true);
  });
}

for (const [what, files] of [
  ["no report", {}],
  ["a report that is no JSON", { [PATH_OF_THE_REPORT]: "{" }],
  ["a report without files of mutants", { [PATH_OF_THE_REPORT]: "{}" }],
  [
    "a report of a mutant of a status that StrykerJS does not give",
    {
      [PATH_OF_THE_REPORT]: reportWith({
        "scripts/a.ts": {
          source: SOURCE_OF_A,
          mutants: [mutantWith("Dead", 1)],
        },
      }),
    },
  ],
] as const) {
  test(`${what} cannot be read`, () => {
    assert.throws(
      () => reportIn(folderWith(files)),
      /^Error: no report to read: reports\/mutation\/mutation\.json$/,
    );
  });
}

test("the report of three runs holds the files of every run, a file of a later run in place of the same file of an earlier one, and the other fields of the last run as they were", () => {
  const root = folderWith({});
  const reportOf = (files: Record<string, unknown>, version: string) => {
    writeFilesIn(root, {
      [PATH_OF_THE_REPORT]: JSON.stringify({ schemaVersion: version, files }),
    });
    return reportOfARunIn(root);
  };
  const first = reportOf({ "scripts/a.ts": 1, "scripts/b.ts": 1 }, "1");
  const second = reportOf({ "scripts/b.ts": 2 }, "2");
  const third = reportOf({ "scripts/c.ts": 3 }, "3");
  keepTheReportOfTheRunsIn(root, [first, second, third]);
  assert.equal(
    readFileSync(join(root, PATH_OF_THE_REPORT), "utf8"),
    JSON.stringify({
      files: { "scripts/a.ts": 1, "scripts/b.ts": 2, "scripts/c.ts": 3 },
      schemaVersion: "3",
    }),
  );
});
