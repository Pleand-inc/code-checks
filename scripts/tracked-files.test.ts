import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  gitOfATestIn,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { testFilesOutOfPlaceIn } from "code-checks/scripts/tests-of-files";
import {
  filesNotIgnoredIn,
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

const FULLWIDTH_TILDE = "\u{FF5E}";
const FACE = "\u{1F600}";

test("the files that git does not ignore are given with the paths from the folder, in the order of the bytes of the paths: tracked or not, an unmerged one once, and not one that is gone", () => {
  const root = repositoryOfGitWith({
    ".gitignore": "ignored.md\n",
    "docs/B.md": "",
    "docs/a.md": "",
    "docs/gone.md": "",
    "docs/ignored.md": "",
    [`docs/${FACE}.md`]: "",
    [`docs/${FULLWIDTH_TILDE}.md`]: "",
    "outside.md": "",
  });
  leaveInAnOpenMerge(root, "docs/a.md");
  rmSync(join(root, "docs", "gone.md"));
  writeFilesIn(root, { "docs/C/new.md": "" });
  assert.deepEqual(filesNotIgnoredIn(join(root, "docs")), [
    "B.md",
    "C/new.md",
    "a.md",
    `${FULLWIDTH_TILDE}.md`,
    `${FACE}.md`,
  ]);
});

test("the files that patterns name are given, those of a folder above with the path that leads there", () => {
  const root = repositoryOfGitWith({
    ".cargo/config.toml": "",
    "beside/a.md": "",
    "docs/a.md": "",
    "docs/b.md": "",
  });
  assert.deepEqual(
    filesNotIgnoredIn(join(root, "docs"), ["a.md", ":(top,glob)**/.cargo/**"]),
    ["../.cargo/config.toml", "a.md"],
  );
});

test("the files that git does not ignore are not given for a folder outside a checkout of git, and the message holds the words of git", () => {
  const outside = mkdtempSync(join(tmpdir(), "code-checks-outside-"));
  withVariables({ LC_ALL: "C" }, () => {
    assert.throws(() => filesNotIgnoredIn(outside), {
      message: /^git ls-files failed\n.*not a git repository/s,
    });
  });
});

test("the files of a folder outside a checkout of git are not read, and the message of git is given without the line break that ends it", () => {
  const outside = mkdtempSync(join(tmpdir(), "code-checks-outside-"));
  withVariables({ LC_ALL: "C" }, () => {
    assert.throws(() => trackedFilesIn(outside), {
      message: /^git ls-files .*not a git repository.*[^\n]$/s,
    });
  });
});
