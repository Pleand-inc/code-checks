import assert from "node:assert/strict";
import { join, relative } from "node:path";
import { test } from "node:test";

import { faultsOfParts } from "code-checks/parts/check";
import { listIn, ownersOf } from "code-checks/parts/read";
import { filesLeftOutOfTheCopiesIn } from "code-checks/scripts/copies-of-stryker";
import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
import { filesReachedBy } from "code-checks/scripts/tests-of-files";
import { testFilesOutOfPlaceIn } from "code-checks/scripts/tracked-files";

const codeChecks = join(import.meta.dirname, "..");

test("the list of the parts of code-checks has no fault", async () => {
  assert.deepEqual(await faultsOfParts(codeChecks), []);
});

test("the list of the parts of code-checks names this test file as an owner of no entry", async () => {
  const thisTest = relative(codeChecks, import.meta.filename);
  assert.deepEqual(
    (await listIn(codeChecks)).entries
      .filter(({ owns }) => owns.includes(thisTest))
      .map(({ path }) => path),
    [],
  );
});

test("in code-checks, the mutation check of scripts/mutation-plan.ts runs the tests that the list of code-checks names as its owners, which reach it through code-checks/scripts/mutation-plan", async () => {
  const owners =
    ownersOf("scripts/mutation-plan.ts", (await listIn(codeChecks)).entries) ??
    [];
  assert.deepEqual(
    owners.map((owner) => [
      owner,
      filesReachedBy(codeChecks, owner).has("scripts/mutation-plan.ts"),
    ]),
    [["scripts/mutation-plan.test.ts", true]],
  );
});

test("code-checks holds the module of the released tools, the script that runs one, the script that writes the entry of one, and a test file for each of the three", () => {
  const files = [
    "scripts/released-tool.test.ts",
    "scripts/released-tool.ts",
    "scripts/run-a-released-tool.test.ts",
    "scripts/run-a-released-tool.ts",
    "scripts/write-a-released-tool.test.ts",
    "scripts/write-a-released-tool.ts",
  ];
  assert.deepEqual(filesNotIgnoredIn(codeChecks, files), files);
});

test("the copies of StrykerJS of code-checks hold every file that git tracks and that is not a link", () => {
  assert.deepEqual(filesLeftOutOfTheCopiesIn(codeChecks), []);
});

test("every test file that git tracks in code-checks stands under lint/ or scripts/", () => {
  assert.deepEqual(testFilesOutOfPlaceIn(codeChecks), []);
});
