import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  statusAtTheEndOf,
  WAITS_AND_ENDS_BY_ITSELF,
  writtenBeforeTheEnd,
} from "code-checks/scripts/process-of-a-test";
import {
  copyOfCodeChecksWith,
  repositoryOfGitWith,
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
  return repositoryOfGitWith({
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
