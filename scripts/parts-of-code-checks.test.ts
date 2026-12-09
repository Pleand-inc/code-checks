import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { faultsOfParts } from "code-checks/parts/check";
import { filesLeftOutOfTheCopiesIn } from "code-checks/scripts/copies-of-stryker";
import { testFilesOutOfPlaceIn } from "code-checks/scripts/tracked-files";

const codeChecks = join(import.meta.dirname, "..");

test("the list of the parts of code-checks has no fault", async () => {
  assert.deepEqual(await faultsOfParts(codeChecks), []);
});

test("the copies of StrykerJS of code-checks hold every file that git tracks and that is not a link", () => {
  assert.deepEqual(filesLeftOutOfTheCopiesIn(codeChecks), []);
});

test("every test file that git tracks in code-checks stands under lint/ or scripts/", () => {
  assert.deepEqual(testFilesOutOfPlaceIn(codeChecks), []);
});
