import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  copyOfCodeChecksWith,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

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

test("the comment check and the lints of Scheme and Swift start in a copy of code-checks without installed packages", () => {
  const copy = copyOfCodeChecksWith({});
  rmSync(join(copy, "node_modules"), { recursive: true });
  const outside = mkdtempSync(join(tmpdir(), "code-checks-outside-"));
  const scripts = ["find-comments.ts", "lint-scheme.ts", "lint-swift.ts"];
  assert.deepEqual(
    scripts.map((script) => {
      const { stderr } = spawnSync(
        process.execPath,
        [join(copy, "scripts", script)],
        { cwd: outside, encoding: "utf8" },
      );
      return stderr.split("\n")[0];
    }),
    [
      "git ls-files failed",
      "the folder of the sources was not given",
      "the folder of the sources was not given",
    ],
  );
});
