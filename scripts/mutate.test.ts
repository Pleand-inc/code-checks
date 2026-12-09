import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  statusAtTheEndOf,
  WAITS_AND_ENDS_BY_ITSELF,
  writtenBeforeTheEnd,
} from "code-checks/scripts/process-of-a-test";
import {
  branchOfGitWith,
  copyOfCodeChecksWith,
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import * as z from "zod";

const argumentsOfAStart = z.array(z.string());

const COMMAND =
  'node --test --test-skip-pattern="a test left out" "lint/**/*.test.ts" "scripts/**/*.test.ts"';

const STAND_IN_FOR_STRYKER = `#!${process.execPath}
require("node:fs").writeFileSync("arguments-of-stryker.json", JSON.stringify(process.argv.slice(2)));
console.log("what StrykerJS prints");
process.exit(Number(process.env.STATUS_OF_STRYKER ?? 0));
`;

function repositoryWithCommand(command: string) {
  return branchOfGitWith({
    "package.json": JSON.stringify({ name: "a-repository" }),
    "stryker.config.json": JSON.stringify({ commandRunner: { command } }),
    "scripts/a.ts": "",
    "scripts/b.ts": "",
    "scripts/a.test.ts": 'import { x } from "a-repository/scripts/a";\n',
    "scripts/b.test.ts": 'import { x } from "a-repository/scripts/b";\n',
  });
}

function mutateOf(copy: string) {
  return join(copy, "scripts", "mutate.ts");
}

function checkIn(
  root: string,
  callerArguments: string[],
  statusOfStryker: string,
) {
  const copy = copyOfCodeChecksWith({ stryker: STAND_IN_FOR_STRYKER });
  const check = spawnSync(
    process.execPath,
    [mutateOf(copy), ...callerArguments],
    {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, STATUS_OF_STRYKER: statusOfStryker },
    },
  );
  return {
    status: check.status,
    stdout: check.stdout,
    stderr: check.stderr,
    argumentsOfStryker: () =>
      argumentsOfAStart.parse(
        JSON.parse(
          readFileSync(join(root, "arguments-of-stryker.json"), "utf8"),
        ),
      ),
  };
}

test("the check prints the chosen test files and starts the StrykerJS of code-checks with the arguments of the caller and a command of those files", () => {
  const check = checkIn(
    repositoryWithCommand(COMMAND),
    ["--mutate", "scripts/a.ts", "--concurrency", "2"],
    "0",
  );
  assert.equal(check.status, 0, check.stderr);
  assert.equal(
    check.stdout,
    "The tests of this check, 1:\nscripts/a.test.ts\nwhat StrykerJS prints\n",
  );
  assert.deepEqual(check.argumentsOfStryker(), [
    "run",
    "--mutate",
    "scripts/a.ts",
    "--concurrency",
    "2",
    "--commandRunner.command",
    'node --test --test-skip-pattern="a test left out" "scripts/a.test.ts"',
  ]);
});

test("without --mutate the check prints and runs every test file", () => {
  const check = checkIn(repositoryWithCommand(COMMAND), [], "0");
  assert.equal(
    check.stdout,
    "The tests of this check, 2:\nscripts/a.test.ts\nscripts/b.test.ts\nwhat StrykerJS prints\n",
  );
  assert.equal(
    check.argumentsOfStryker().at(-1),
    'node --test --test-skip-pattern="a test left out" "scripts/a.test.ts" "scripts/b.test.ts"',
  );
});

test("the check ends with the status of StrykerJS", () => {
  assert.equal(checkIn(repositoryWithCommand(COMMAND), [], "3").status, 3);
});

test("a command of the configuration that does not end with the patterns of the test files starts nothing, and ends with the status 2 and the reason", () => {
  const check = checkIn(
    repositoryWithCommand('node --test "scripts/a.test.ts"'),
    [],
    "0",
  );
  assert.equal(check.status, 2);
  assert.match(
    check.stderr,
    /does not end with the patterns of the test files\n$/,
  );
  assert.throws(() => check.argumentsOfStryker(), /ENOENT/);
});

const STAND_IN_THAT_WAITS = `#!${process.execPath}
process.on("SIGTERM", () => {
  require("node:fs").writeFileSync("signal-of-stryker", "SIGTERM");
  process.exit(143);
});
require("node:fs").writeFileSync("arguments-of-stryker.json", "[]");
${WAITS_AND_ENDS_BY_ITSELF}
`;

test("a signal to the check reaches StrykerJS, and the check ends with its status", async () => {
  const root = repositoryWithCommand(COMMAND);
  const copy = copyOfCodeChecksWith({ stryker: STAND_IN_THAT_WAITS });
  const check = spawn(process.execPath, [mutateOf(copy)], { cwd: root });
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
});

const SOURCE_OF_A = "export const x = 1;\n";

function fileOfAReportWith(statuses: string[]) {
  return {
    source: SOURCE_OF_A,
    mutants: statuses.map((status) => ({
      status,
      location: {
        start: { line: 1, column: 14 },
        end: { line: 1, column: 20 },
      },
    })),
  };
}

function reportOfSurvivorsIn(
  root: string,
  statuses: string[],
  goneFiles: string[] = [],
) {
  writeFilesIn(root, {
    "scripts/a.ts": SOURCE_OF_A,
    "reports/mutation/mutation.json": JSON.stringify({
      files: {
        "scripts/a.ts": fileOfAReportWith(statuses),
        ...Object.fromEntries(
          goneFiles.map((path) => [path, fileOfAReportWith(["Survived"])]),
        ),
      },
    }),
  });
}

test("a file of --mutate that the branch changed reaches StrykerJS as the range of its changed lines, in the place of --mutate", () => {
  const root = repositoryWithCommand(COMMAND);
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  const check = checkIn(
    root,
    ["--concurrency", "2", "-m", "scripts/a.ts"],
    "0",
  );
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 5), [
    "run",
    "--concurrency",
    "2",
    "--mutate",
    "scripts/a.ts:1-1",
  ]);
});

test("a file to narrow without a merge base ends the check with the status 2 and the message of git, and starts no StrykerJS", () => {
  const root = repositoryWithCommand(COMMAND);
  gitOfATestIn(root, ["update-ref", "-d", "refs/remotes/origin/develop"]);
  const check = checkIn(root, ["--mutate", "scripts/a.ts"], "0");
  assert.equal(check.status, 2);
  assert.match(check.stderr, /^git merge-base HEAD origin\/develop: /);
  assert.throws(() => check.argumentsOfStryker(), /ENOENT/);
});

for (const callerArguments of [[], ["--mutate", "scripts/a.ts:1-2"]]) {
  test(`without a merge base and with nothing to narrow, ${JSON.stringify(callerArguments)} reaches StrykerJS as given`, () => {
    const root = repositoryWithCommand(COMMAND);
    gitOfATestIn(root, ["update-ref", "-d", "refs/remotes/origin/develop"]);
    const check = checkIn(root, callerArguments, "0");
    assert.equal(check.status, 0, check.stderr);
    assert.deepEqual(check.argumentsOfStryker().slice(1, -2), callerArguments);
  });
}

test("--survivors gives StrykerJS the ranges of the survivors of the report, and names a file that is gone", () => {
  const root = repositoryWithCommand(COMMAND);
  reportOfSurvivorsIn(root, ["Survived", "Killed"], ["scripts/gone.ts"]);
  gitOfATestIn(root, ["add", "-A"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "the code of the report"]);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  const check = checkIn(root, ["--survivors"], "0");
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 3), [
    "run",
    "--mutate",
    "scripts/a.ts:1:13-1:19",
  ]);
  assert.match(check.stdout, /^gone since the report: scripts\/gone\.ts$/m);
});

test("--survivors gives a file that changed since the report the lines that the branch changed in it", () => {
  const root = repositoryWithCommand(COMMAND);
  reportOfSurvivorsIn(root, ["Survived"]);
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  const check = checkIn(root, ["--survivors"], "0");
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.argumentsOfStryker().slice(0, 3), [
    "run",
    "--mutate",
    "scripts/a.ts:1-1",
  ]);
});

test("--survivors with a report of killed mutants alone says so, ends with 0 and starts no StrykerJS", () => {
  const root = repositoryWithCommand(COMMAND);
  reportOfSurvivorsIn(root, ["Killed"]);
  const check = checkIn(root, ["--survivors"], "0");
  assert.equal(check.status, 0);
  assert.equal(
    check.stdout,
    "no mutant of the report survived, had no test or ran out of time\n",
  );
  assert.throws(() => check.argumentsOfStryker(), /ENOENT/);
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
    const check = checkIn(
      repositoryWithCommand(COMMAND),
      [...callerArguments],
      "0",
    );
    assert.equal(check.status, 2);
    assert.match(check.stderr, message);
    assert.throws(() => check.argumentsOfStryker(), /ENOENT/);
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
    const root = repositoryWithCommand(COMMAND);
    reportOfSurvivorsIn(root, [...statuses]);
    const check = checkIn(root, [], statusOfStryker);
    assert.equal(check.stdout.endsWith("pnpm run mutate --survivors\n"), named);
  });
}

test("a StrykerJS that code-checks does not hold ends the check with the status 2 and the reason", () => {
  const copy = copyOfCodeChecksWith({});
  const check = spawnSync(process.execPath, [mutateOf(copy)], {
    cwd: repositoryWithCommand(COMMAND),
    encoding: "utf8",
  });
  assert.equal(check.status, 2);
  assert.match(
    check.stderr,
    /^stryker: spawn \S+\/node_modules\/\.bin\/stryker ENOENT$/m,
  );
});
