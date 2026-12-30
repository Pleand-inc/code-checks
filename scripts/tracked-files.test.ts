import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  emptyFilesWithTwoMillionBytesOfPaths,
  gitOfATestIn,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";
import {
  testFilesOutOfPlaceIn,
  trackedFilesIn,
} from "code-checks/scripts/tracked-files";

test("a tracked test file under hooks/ is named, and the test files under lint/ and scripts/ are not", () => {
  const root = repositoryOfGitWith({
    "hooks/reply-in-korean.test.ts": "",
    "lint/a.test.ts": "",
    "scripts/b.test.ts": "",
    "scripts/c.ts": "",
  });
  gitOfATestIn(root, ["add", "--all"]);
  assert.deepEqual(testFilesOutOfPlaceIn(root), [
    "hooks/reply-in-korean.test.ts",
  ]);
});

test("a test file that git does not track is not named", () => {
  const root = repositoryOfGitWith({ "hooks/a.test.ts": "" });
  assert.deepEqual(testFilesOutOfPlaceIn(root), []);
});

test("a tracked file is given with its path, whatever spaces it holds, and whether it is a link", () => {
  const root = repositoryOfGitWith({ "a file.md": "" });
  symlinkSync("a file.md", join(root, "a link"));
  gitOfATestIn(root, ["add", "--all"]);
  assert.deepEqual(trackedFilesIn(root), [
    { path: "a file.md", link: false },
    { path: "a link", link: true },
  ]);
});

test("every tracked file is given when git lists 2 MB of paths", () => {
  const files = emptyFilesWithTwoMillionBytesOfPaths();
  const root = repositoryOfGitWith(files);
  gitOfATestIn(root, ["add", "--all"]);
  assert.deepEqual(
    trackedFilesIn(root)
      .map(({ path }) => path)
      .toSorted(),
    Object.keys(files).toSorted(),
  );
});

test("the files of a folder outside a checkout of git are not read, and the message of git is given without the line break that ends it", () => {
  const outside = mkdtempSync(join(tmpdir(), "code-checks-outside-"));
  withVariables({ LC_ALL: "C" }, () => {
    assert.throws(() => trackedFilesIn(outside), {
      message: /^git ls-files .*not a git repository.*[^\n]$/s,
    });
  });
});
