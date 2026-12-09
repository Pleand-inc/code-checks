import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  commandOf,
  mutatedFilesOf,
  strykerConfiguration,
} from "code-checks/scripts/mutate-arguments";

const COMMAND_WITH_AN_OPTION =
  'node --test --test-skip-pattern="a test left out" "lint/**/*.test.ts" "scripts/**/*.test.ts"';

for (const words of [
  ["--mutate", "scripts/a.ts,scripts/b.ts"],
  ["--mutate=scripts/a.ts,scripts/b.ts"],
  ["-m", "scripts/a.ts", "--mutate", "scripts/b.ts:3-9"],
]) {
  test(`the mutated files are read from ${words.join(" ")}, without their ranges`, () => {
    assert.deepEqual(mutatedFilesOf(["--concurrency", "2", ...words]), [
      "scripts/a.ts",
      "scripts/b.ts",
    ]);
  });
}

test("without --mutate no file is read, and an empty name and --mutate without a value are left out", () => {
  assert.equal(mutatedFilesOf(["--concurrency", "2"]), undefined);
  assert.deepEqual(mutatedFilesOf(["--mutate"]), []);
  assert.deepEqual(mutatedFilesOf(["--mutate", "scripts/a.ts,"]), [
    "scripts/a.ts",
  ]);
});

test("the command runs the chosen test files in place of the patterns, and keeps the option before them", () => {
  assert.equal(
    commandOf(COMMAND_WITH_AN_OPTION, [
      "lint/rules.test.ts",
      "scripts/a.test.ts",
    ]),
    'node --test --test-skip-pattern="a test left out" "lint/rules.test.ts" "scripts/a.test.ts"',
  );
});

test("a command that does not end with the patterns of the test files is refused with the command", () => {
  assert.throws(
    () => commandOf('node --test "scripts/**/*.test.ts" --test-only', []),
    /does not end with the patterns of the test files$/,
  );
  assert.throws(
    () => commandOf('node --test "scripts/a.test.ts"', []),
    /^Error: node --test "scripts\/a\.test\.ts": the command of stryker\.config\.json does not end with the patterns of the test files$/,
  );
});

test("the command of stryker.config.json of code-checks runs two test files at a time, with the patterns of the test files", () => {
  const { command } = strykerConfiguration.parse(
    JSON.parse(
      readFileSync(
        join(import.meta.dirname, "..", "stryker.config.json"),
        "utf8",
      ),
    ),
  ).commandRunner;
  assert.equal(
    command,
    'node --test --test-concurrency=2 "lint/**/*.test.ts" "scripts/**/*.test.ts"',
  );
});
