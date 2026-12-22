import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { commandOf } from "code-checks/scripts/mutate-arguments";
import { countOfProcessesFromOne } from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import * as z from "zod";

const LARGEST_COUNT = 10;

const THROUGH_THE_ROOM =
  /^node scripts\/when-the-machine-has-room\.ts ([1-9]\d*) -- (.+)$/;

const COUNT_OF_TEST_FILES = / --test-concurrency=(\d+) /;

function jsonOfCodeChecks(file: string) {
  return z
    .unknown()
    .parse(
      JSON.parse(readFileSync(join(import.meta.dirname, "..", file), "utf8")),
    );
}

const { scripts } = z
  .object({
    scripts: z.object({
      test: z.string(),
      mutate: z.string(),
      "mutate:models": z.string(),
    }),
  })
  .parse(jsonOfCodeChecks("package.json"));

const stryker = z
  .object({
    concurrency: countOfProcessesFromOne,
    commandRunner: z.object({ command: z.string() }),
  })
  .parse(jsonOfCodeChecks("stryker.config.json"));

function askedBy(command: string) {
  const [, count, started] = THROUGH_THE_ROOM.exec(command) ?? [];
  return { count: Number(count), started: started ?? "" };
}

function countOfTestFilesIn(command: string) {
  const [, count] = COUNT_OF_TEST_FILES.exec(command) ?? [];
  return Number(count);
}

test("the scripts test, mutate and mutate:models of code-checks begin with the script of the room and a count from 1 to 10", () => {
  const counts = [scripts.test, scripts.mutate, scripts["mutate:models"]].map(
    (command) => askedBy(command).count,
  );
  assert.ok(
    counts.every((count) => count >= 1 && count <= LARGEST_COUNT),
    `the counts were ${counts.join(", ")}`,
  );
});

test("the scripts test and mutate of code-checks start the script of the temporary folder after the script of the room, and mutate:models its own script", () => {
  assert.deepEqual(
    {
      test: askedBy(scripts.test).started.startsWith(
        "node scripts/in-a-temporary-folder.ts node --test ",
      ),
      mutate: askedBy(scripts.mutate).started,
      "mutate:models": askedBy(scripts["mutate:models"]).started,
    },
    {
      test: true,
      mutate: "node scripts/in-a-temporary-folder.ts node scripts/mutate.ts",
      "mutate:models": "node scripts/mutate-model.ts",
    },
  );
});

test("the count that the script test of code-checks asks for is the count of test files that it lets node run at once", () => {
  assert.equal(askedBy(scripts.test).count, countOfTestFilesIn(scripts.test));
});

test("the count that the script mutate of code-checks asks for is the concurrency of StrykerJS times the count of test files of its command", () => {
  assert.equal(
    askedBy(scripts.mutate).count,
    plain(stryker.concurrency) *
      countOfTestFilesIn(stryker.commandRunner.command),
  );
});

test("the command that the mutation check of code-checks builds for chosen test files keeps the count of test files of stryker.config.json", () => {
  const command = commandOf(stryker.commandRunner.command, [
    "lint/rules.test.ts",
  ]);
  assert.deepEqual(
    {
      count: countOfTestFilesIn(command),
      endsWithTheChosenFile: command.endsWith(' "lint/rules.test.ts"'),
      patterns: command.includes("*"),
    },
    {
      count: countOfTestFilesIn(stryker.commandRunner.command),
      endsWithTheChosenFile: true,
      patterns: false,
    },
  );
});
