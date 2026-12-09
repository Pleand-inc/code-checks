import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  argumentsWithTheNames,
  commandOf,
  mutatedFilesOf,
  strykerConfiguration,
} from "code-checks/scripts/mutate-arguments";
import * as z from "zod";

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

test("the names take the place of the first option of the files, joined by commas, and every option of the files goes", () => {
  assert.deepEqual(
    argumentsWithTheNames(
      [
        "-m",
        "scripts/a.ts",
        "--concurrency",
        "2",
        "--mutate=scripts/b.ts",
        "--survivors",
        "--dryRunOnly",
      ],
      ["scripts/a.ts:1-1", "scripts/b.ts:2-3"],
    ),
    [
      "--mutate",
      "scripts/a.ts:1-1,scripts/b.ts:2-3",
      "--concurrency",
      "2",
      "--dryRunOnly",
    ],
  );
});

test("the arguments without an option of the files stay as they are", () => {
  assert.deepEqual(argumentsWithTheNames(["--concurrency", "2"], []), [
    "--concurrency",
    "2",
  ]);
});

test("the reporters of stryker.config.json of code-checks print the progress of a run, its table and its report", () => {
  const { reporters } = z
    .object({ reporters: z.array(z.string()) })
    .parse(
      JSON.parse(
        readFileSync(
          join(import.meta.dirname, "..", "stryker.config.json"),
          "utf8",
        ),
      ),
    );
  assert.deepEqual(reporters, ["progress-append-only", "clear-text", "json"]);
});
