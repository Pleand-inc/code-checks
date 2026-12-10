import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  checkIn,
  COMMAND,
  filesOfTheList,
  mutatedNamesOf,
  mutateIn,
  PART_A,
  PART_B,
  recordedRunIn,
  recordIn,
  REPORTS_OF_THE_RUNS,
  repositoryOfTheCheck,
  reportWith,
  SOURCE_OF_A,
  STRYKER,
} from "code-checks/scripts/mutation-check-of-a-test";
import { FOLDER_OF_THE_RECORDS } from "code-checks/scripts/mutation-records";
import { reportIn } from "code-checks/scripts/mutation-survivors";
import type { MutantOfAReport } from "code-checks/scripts/mutation-survivors";
import {
  statusAtTheEndOf,
  WAITS_AND_ENDS_BY_ITSELF,
  writtenBeforeTheEnd,
} from "code-checks/scripts/process-of-a-test";
import {
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const COMMAND_OF_A = `node --test --test-skip-pattern="a test left out" "scripts/a.test.ts"`;

const HELPER = {
  ...PART_A,
  path: "scripts/helper.ts",
  layer: "H",
  owns: [],
};

test("the check prints the chosen test files and starts the StrykerJS of code-checks with the arguments of the caller and a command of those files alone: the parts of the check and the tests that own them, printed before StrykerJS", () => {
  const root = repositoryOfTheCheck({
    "scripts/b.test.ts": 'import { x } from "a-repository/scripts/a";\n',
  });
  const check = checkIn(root, [
    "--mutate",
    "scripts/a.ts",
    "--concurrency",
    "2",
  ]);
  assert.equal(check.status, 0, check.stderr);
  assert.ok(
    check.stdout.startsWith(
      "The parts of this check, 1:\nscripts/a.ts\nThe tests of scripts/a.ts, 1:\nscripts/a.test.ts\nwhat StrykerJS prints\n",
    ),
    check.stdout,
  );
  assert.deepEqual(check.argumentsOfStryker(), [
    "run",
    "--mutate",
    "scripts/a.ts",
    "--concurrency",
    "2",
    "--commandRunner.command",
    COMMAND_OF_A,
  ]);
});

test("without --mutate the check runs the code files that the branch changed, and no other part", () => {
  const root = repositoryOfTheCheck();
  writeFileSync(join(root, "scripts/a.ts"), "export const x = 2;\n");
  const check = checkIn(root, []);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /^The parts of this check, 1:\nscripts\/a\.ts\n/);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 3), [
    "run",
    "--mutate",
    "scripts/a.ts",
  ]);
});

test("each file without an entry is named on a line of its own, ends the check with the status 2 and starts no StrykerJS", () => {
  const check = checkIn(repositoryOfTheCheck(), [
    "--mutate",
    "scripts/a.ts,scripts/foo.ts,scripts/bar.ts",
  ]);
  assert.equal(check.status, 2);
  assert.equal(
    check.stderr,
    "scripts/foo.ts: no entry of parts/ names it\nscripts/bar.ts: no entry of parts/ names it\n",
  );
  assert.equal(check.started(), false);
});

test("in a repository without parts/entries/all.ts, a file named in --mutate is named, ends the check with the status 2 and starts no StrykerJS", () => {
  const root = repositoryOfTheCheck();
  rmSync(join(root, "parts/entries/all.ts"));
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(check.status, 2);
  assert.match(check.stderr, /scripts\/a\.ts/);
  assert.equal(check.started(), false);
});

test("a pattern of --mutate gives the files that it matches without the test files, and a path that starts with ./ is read without it", () => {
  const root = repositoryOfTheCheck(
    filesOfTheList([PART_A, { ...PART_B, owns: PART_A.owns }]),
  );
  const check = checkIn(root, ["--mutate", "scripts/*.ts,./scripts/a.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(mutatedNamesOf(check), "scripts/a.ts,scripts/b.ts");
});

test("a part without owners is named with M-1 and is not given to StrykerJS, beside a part that has owners", () => {
  const root = repositoryOfTheCheck({
    "scripts/helper.ts": "",
    ...filesOfTheList([PART_A, HELPER]),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/helper.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(
    check.stdout,
    /^kept out by M-1, no test owns it: scripts\/helper\.ts$/m,
  );
  assert.equal(mutatedNamesOf(check), "scripts/a.ts");
});

test("only parts without owners are named with M-1, the check says that no part is left, ends with 0 and starts no StrykerJS", () => {
  const root = repositoryOfTheCheck({
    "scripts/helper.ts": "",
    ...filesOfTheList([HELPER]),
  });
  const check = checkIn(root, ["--mutate", "scripts/helper.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(
    check.stdout,
    "kept out by M-1, no test owns it: scripts/helper.ts\nno part is left to run\n",
  );
  assert.equal(check.started(), false);
});

test("the check ends with the status of StrykerJS", () => {
  assert.equal(
    checkIn(repositoryOfTheCheck(), ["--mutate", "scripts/a.ts"], "3").status,
    3,
  );
});

test("a command of the configuration that does not end with the patterns of the test files starts nothing, and ends with the status 2 and the reason", () => {
  const root = repositoryOfTheCheck({
    "stryker.config.json": JSON.stringify({
      commandRunner: { command: 'node --test "scripts/a.test.ts"' },
    }),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(check.status, 2);
  assert.match(
    check.stderr,
    /does not end with the patterns of the test files\n$/,
  );
  assert.equal(check.started(), false);
});

const STAND_IN_THAT_WAITS = `#!${process.execPath}
process.on("SIGTERM", () => {
  process.getBuiltinModule("node:fs").writeFileSync("signal-of-stryker", "SIGTERM");
  process.exit(143);
});
process.getBuiltinModule("node:fs").writeFileSync("arguments-of-stryker.json", "[]");
${WAITS_AND_ENDS_BY_ITSELF}
`;

test("a signal to the check reaches StrykerJS, the check ends with its status, and keeps no record", async () => {
  const root = repositoryOfTheCheck();
  writeFileSync(join(root, STRYKER), STAND_IN_THAT_WAITS);
  const check = spawn(
    process.execPath,
    [mutateIn(root), "--mutate", "scripts/a.ts"],
    {
      cwd: root,
    },
  );
  assert.equal(
    await writtenBeforeTheEnd(check, join(root, "arguments-of-stryker.json")),
    true,
  );
  check.kill("SIGTERM");
  const status = await statusAtTheEndOf(check);
  assert.equal(status, 143);
  assert.equal(
    readFileSync(join(root, "signal-of-stryker"), "utf8"),
    "SIGTERM",
  );
  assert.equal(recordIn(root, "scripts/a.ts"), undefined);
});

const GIT_THAT_SIGNALS_THE_CHECK = `#!${process.execPath}
process.kill(process.ppid, "SIGTERM");
console.log("${"0".repeat(40)}");
`;

test("a signal to the check after StrykerJS ended is not passed on: it ends the check, which keeps no record", () => {
  const root = repositoryOfTheCheck();
  writeFilesIn(root, { "bin/git": GIT_THAT_SIGNALS_THE_CHECK });
  chmodSync(join(root, "bin", "git"), 0o755);
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(check.started(), true);
  assert.equal(check.signal, "SIGTERM");
  assert.equal(recordIn(root, "scripts/a.ts"), undefined);
});

test("a recorded part whose file the branch changed reaches StrykerJS as the range of its changed lines, in the place of --mutate", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  const check = checkIn(root, ["--concurrency", "2", "-m", "scripts/a.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 5), [
    "run",
    "--concurrency",
    "2",
    "--mutate",
    "scripts/a.ts:1-1",
  ]);
});

test("two recorded parts whose files the branch changed reach StrykerJS each in its own run as the range of its own changed lines", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  recordedRunIn(root, "scripts/b.ts");
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  writeFileSync(join(root, "scripts/b.ts"), "changed\n");
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(
    check.argumentsOfEachRun().map((words) => words[2]),
    ["scripts/a.ts:1-1", "scripts/b.ts:1-1"],
  );
});

function withoutAMergeBase(root: string) {
  gitOfATestIn(root, ["update-ref", "-d", "refs/remotes/origin/develop"]);
}

test("a file to narrow without a merge base ends the check with the status 2 and the message of git, and starts no StrykerJS", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  withoutAMergeBase(root);
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(check.status, 2);
  assert.match(check.stderr, /^git merge-base HEAD origin\/develop: /);
  assert.equal(check.started(), false);
});

test("without a merge base and with nothing to narrow, a recorded part named with a range reaches StrykerJS as named", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  withoutAMergeBase(root);
  const check = checkIn(root, ["--mutate", "scripts/a.ts:1-2"]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(mutatedNamesOf(check), "scripts/a.ts:1-2");
});

test("without a merge base a check without --mutate ends with the status 2 and the message of git, and starts no StrykerJS", () => {
  const root = repositoryOfTheCheck();
  withoutAMergeBase(root);
  const check = checkIn(root, []);
  assert.equal(check.status, 2);
  assert.match(check.stderr, /^git merge-base HEAD origin\/develop: /);
  assert.equal(check.started(), false);
});

function mutantsWith(statuses: MutantOfAReport["status"][]) {
  return statuses.map((status, index) => ({
    id: String(index + 1),
    mutatorName: "StringLiteral",
    status,
    location: {
      start: { line: 1, column: 14 },
      end: { line: 1, column: 20 },
    },
  }));
}

function reportOfSurvivorsIn(
  root: string,
  statuses: MutantOfAReport["status"][],
  goneFiles: string[] = [],
) {
  writeFilesIn(root, {
    "reports/mutation/mutation.json": reportWith({
      "scripts/a.ts": { source: SOURCE_OF_A, mutants: mutantsWith(statuses) },
      ...Object.fromEntries(
        goneFiles.map((path) => [
          path,
          { source: SOURCE_OF_A, mutants: mutantsWith(["Survived"]) },
        ]),
      ),
    }),
  });
}

test("--survivors gives StrykerJS the ranges of the survivors of the report, and names a file that is gone, for a part whose owner changed since its record", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  reportOfSurvivorsIn(root, ["Survived", "Killed"], ["scripts/gone.ts"]);
  writeFileSync(
    join(root, "scripts/a.test.ts"),
    'import { x } from "a-repository/scripts/a";\nx;\n',
  );
  const check = checkIn(root, ["--survivors"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 3), [
    "run",
    "--mutate",
    "scripts/a.ts:1:13-1:19",
  ]);
  assert.match(check.stdout, /^gone since the report: scripts\/gone\.ts$/m);
});

test("--survivors gives a file that changed since the report the lines that the branch changed in it, when its part has a record", () => {
  const root = repositoryOfTheCheck();
  recordedRunIn(root, "scripts/a.ts");
  reportOfSurvivorsIn(root, ["Survived"]);
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  const check = checkIn(root, ["--survivors"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 3), [
    "run",
    "--mutate",
    "scripts/a.ts:1-1",
  ]);
});

test("--survivors with a report of killed mutants alone says so, ends with 0 and starts no StrykerJS", () => {
  const root = repositoryOfTheCheck();
  reportOfSurvivorsIn(root, ["Killed"]);
  const check = checkIn(root, ["--survivors"]);
  assert.equal(check.status, 0);
  assert.equal(
    check.stdout,
    "no mutant of the report survived, had no test or ran out of time\n",
  );
  assert.equal(check.started(), false);
});

for (const [what, callerArguments, message] of [
  [
    "without a report",
    ["--survivors"],
    /^no report to read: reports\/mutation\/mutation\.json$/m,
  ],
  ["with --mutate", ["--survivors", "--mutate", "scripts/a.ts"], /^usage: /m],
  ["with -m", ["-m", "scripts/a.ts", "--survivors"], /^usage: /m],
] as const) {
  test(`--survivors ${what} ends with the status 2 and the reason, and starts no StrykerJS`, () => {
    const root = repositoryOfTheCheck();
    rmSync(join(root, "reports/mutation/mutation.json"));
    const check = checkIn(root, [...callerArguments]);
    assert.equal(check.status, 2);
    assert.match(check.stderr, message);
    assert.equal(check.started(), false);
  });
}

for (const [what, statuses, statusOfStryker, named] of [
  ["a survivor after a run that ends with 0", ["Survived"], "0", true],
  [
    "a mutant with no test after a run that ends with 0",
    ["NoCoverage"],
    "0",
    true,
  ],
  [
    "a mutant that ran out of time after a run that ends with 0",
    ["Timeout"],
    "0",
    true,
  ],
  ["killed mutants alone", ["Killed"], "0", false],
  ["a survivor after a run that ends with 3", ["Survived"], "3", false],
] as const) {
  test(`a report with ${what} ${named ? "ends" : "does not end"} the check with the run of the survivors`, () => {
    const root = repositoryOfTheCheck();
    reportOfSurvivorsIn(root, [...statuses]);
    const check = checkIn(root, ["--mutate", "scripts/a.ts"], statusOfStryker);
    assert.equal(check.stdout.endsWith("pnpm run mutate --survivors\n"), named);
  });
}

test("a StrykerJS that code-checks does not hold ends the check with the status 2 and the reason", () => {
  const root = repositoryOfTheCheck();
  rmSync(join(root, STRYKER));
  const check = spawnSync(
    process.execPath,
    [mutateIn(root), "--mutate", "scripts/a.ts"],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(check.status, 2);
  assert.match(
    check.stderr,
    /^stryker: spawn \S+\/node_modules\/\.bin\/stryker ENOENT$/m,
  );
  assert.equal(existsSync(join(root, FOLDER_OF_THE_RECORDS)), false);
});

const TWO_PARTS_WITH_TWO_OWNERS = {
  ...filesOfTheList([
    { ...PART_A, owns: ["scripts/b.test.ts", "scripts/a.test.ts"] },
    PART_B,
  ]),
  "scripts/b.test.ts":
    'import { x } from "a-repository/scripts/a";\nimport { y } from "a-repository/scripts/b";\n',
};

function commandOfTheTests(tests: string) {
  return COMMAND.replace('"lint/**/*.test.ts" "scripts/**/*.test.ts"', tests);
}

test("two parts with different owners are judged in two runs, each by its own owners named once and sorted, after the parts of the check are printed once", () => {
  const root = repositoryOfTheCheck(TWO_PARTS_WITH_TWO_OWNERS);
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(
    check.argumentsOfEachRun().map((words) => [words[2], words.at(-1)]),
    [
      [
        "scripts/a.ts",
        commandOfTheTests('"scripts/a.test.ts" "scripts/b.test.ts"'),
      ],
      ["scripts/b.ts", commandOfTheTests('"scripts/b.test.ts"')],
    ],
  );
  assert.ok(
    check.stdout.startsWith(
      "The parts of this check, 2:\nscripts/a.ts\nscripts/b.ts\nThe tests of scripts/a.ts, 2:\nscripts/a.test.ts\nscripts/b.test.ts\nwhat StrykerJS prints\nThe tests of scripts/b.ts, 1:\nscripts/b.test.ts\nwhat StrykerJS prints\n",
    ),
    check.stdout,
  );
});

test("two parts with the same owners are judged in one run, whose line of tests names both parts", () => {
  const root = repositoryOfTheCheck(
    filesOfTheList([PART_A, { ...PART_B, owns: PART_A.owns }]),
  );
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(check.argumentsOfEachRun().length, 1);
  assert.match(
    check.stdout,
    /^The tests of scripts\/a\.ts, scripts\/b\.ts, 1:\nscripts\/a\.test\.ts$/m,
  );
});

test("the report of the check joins the files of the report of each run, and the counts of all the runs are printed once", () => {
  const root = repositoryOfTheCheck({
    ...TWO_PARTS_WITH_TWO_OWNERS,
    [REPORTS_OF_THE_RUNS]: JSON.stringify([
      reportWith({
        "scripts/a.ts": {
          source: SOURCE_OF_A,
          mutants: mutantsWith(["Survived"]),
        },
      }),
      reportWith({
        "scripts/b.ts": { source: "", mutants: mutantsWith(["Killed"]) },
      }),
    ]),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(Object.keys(reportIn(root).files), [
    "scripts/a.ts",
    "scripts/b.ts",
  ]);
  assert.ok(
    check.stdout.endsWith(
      "what StrykerJS prints\nkilled: 1\nneeds a check: 0\nstays as a known kind: 0\nneeds an act: 1\nThe mutants that need an act:\nscripts/a.ts:1:14 Survived StringLiteral\npnpm run mutate --survivors\n",
    ),
    check.stdout,
  );
});

test("a run that ends otherwise than with 0 ends the check with its status, keeps no record of its parts, and runs no part of a later group", () => {
  const root = repositoryOfTheCheck(TWO_PARTS_WITH_TWO_OWNERS);
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"], "3");
  assert.equal(check.status, 3);
  assert.equal(check.argumentsOfEachRun().length, 1);
  assert.equal(recordIn(root, "scripts/a.ts"), undefined);
  assert.equal(recordIn(root, "scripts/b.ts"), undefined);
});

test("a later run that ends otherwise than with 0 keeps no record of the parts of an earlier run that ended with 0", () => {
  const root = repositoryOfTheCheck({
    ...TWO_PARTS_WITH_TWO_OWNERS,
    [REPORTS_OF_THE_RUNS]: JSON.stringify([
      reportWith({
        "scripts/a.ts": {
          source: SOURCE_OF_A,
          mutants: mutantsWith(["Killed"]),
        },
      }),
    ]),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"], "0,3");
  assert.equal(check.status, 3);
  assert.equal(check.argumentsOfEachRun().length, 2);
  assert.equal(recordIn(root, "scripts/a.ts"), undefined);
  assert.equal(recordIn(root, "scripts/b.ts"), undefined);
});

test("a part without a record named with a range reaches StrykerJS as its whole file", () => {
  const check = checkIn(repositoryOfTheCheck(), [
    "--mutate",
    "scripts/a.ts:1-1",
  ]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(mutatedNamesOf(check), "scripts/a.ts");
});
