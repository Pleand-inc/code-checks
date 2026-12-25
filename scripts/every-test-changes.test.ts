import assert from "node:assert/strict";
import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  changedFilesIn,
  isEachChangeInACommitIn,
  linesOfTheBranchIn,
} from "code-checks/scripts/every-test-changes";
import { commitEveryChangeIn } from "code-checks/scripts/every-test-of-a-test";
import {
  branchOfGitWith,
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const FILES = {
  "scripts/a.ts": "a\n",
  "scripts/c.ts": "c\n",
  "scripts/d.ts": "d\n",
};

function branchWithASubmodule() {
  const root = branchOfGitWith({ "README.md": "text\n" });
  const submodule = join(root, "code-checks");
  mkdirSync(submodule);
  gitOfATestIn(submodule, ["init", "--quiet"]);
  writeFilesIn(submodule, { "a.ts": "a\n" });
  commitEveryChangeIn(submodule);
  commitEveryChangeIn(root);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  return { root, submodule };
}

test("a file that a commit of the branch changed, added or removed, and both paths of a file that it moved, are changed files", () => {
  const root = branchOfGitWith(FILES);
  writeFilesIn(root, { "scripts/a.ts": "changed\n", "scripts/b.ts": "b\n" });
  mkdirSync(join(root, "notes"));
  gitOfATestIn(root, ["rm", "--quiet", "scripts/c.ts"]);
  gitOfATestIn(root, ["mv", "scripts/d.ts", "notes/d.md"]);
  commitEveryChangeIn(root);
  assert.deepEqual(changedFilesIn(root), [
    "notes/d.md",
    "scripts/a.ts",
    "scripts/b.ts",
    "scripts/c.ts",
    "scripts/d.ts",
  ]);
});

test("a tracked file with a change in no commit and a file that git neither tracks nor ignores are changed files, each by its name as it is", () => {
  const root = branchOfGitWith(FILES);
  writeFilesIn(root, { "scripts/a.ts": "changed\n", "scripts/새 b.ts": "b\n" });
  assert.deepEqual(changedFilesIn(root), ["scripts/a.ts", "scripts/새 b.ts"]);
});

test("a submodule at another commit is a changed file, whatever the settings of git ignore of it", () => {
  const { root, submodule } = branchWithASubmodule();
  assert.deepEqual(changedFilesIn(root), []);
  gitOfATestIn(root, ["config", "diff.ignoreSubmodules", "all"]);
  writeFilesIn(submodule, { "a.ts": "changed\n" });
  commitEveryChangeIn(submodule);
  assert.deepEqual(changedFilesIn(root), ["code-checks"]);
});

test("a submodule with a change in no commit is a changed file, and that change is in no commit of the branch", () => {
  const { root, submodule } = branchWithASubmodule();
  gitOfATestIn(root, ["config", "diff.ignoreSubmodules", "all"]);
  assert.equal(isEachChangeInACommitIn(root), true);
  writeFilesIn(submodule, { "a.ts": "changed\n" });
  assert.deepEqual(changedFilesIn(root), ["code-checks"]);
  assert.equal(isEachChangeInACommitIn(root), false);
});

test("a file that git ignores is no changed file and no change that is in no commit", () => {
  const root = branchOfGitWith({ ".gitignore": "node_modules/\n" });
  writeFilesIn(root, { "node_modules/a.js": "a\n" });
  assert.deepEqual(changedFilesIn(root), []);
  assert.equal(isEachChangeInACommitIn(root), true);
});

test("a file that a later commit of the branch set back is no changed file", () => {
  const root = branchOfGitWith(FILES);
  for (const text of ["changed\n", FILES["scripts/a.ts"]]) {
    writeFilesIn(root, { "scripts/a.ts": text });
    commitEveryChangeIn(root);
  }
  assert.deepEqual(changedFilesIn(root), []);
});

test("a file that only a merge of origin/develop brought is no changed file", () => {
  const root = branchOfGitWith(FILES);
  gitOfATestIn(root, ["checkout", "--quiet", "-b", "elsewhere"]);
  writeFilesIn(root, { "scripts/c.ts": "of develop\n" });
  commitEveryChangeIn(root);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  gitOfATestIn(root, ["checkout", "--quiet", "work"]);
  writeFilesIn(root, { "scripts/a.ts": "of the branch\n" });
  commitEveryChangeIn(root);
  gitOfATestIn(root, ["merge", "--quiet", "--no-edit", "origin/develop"]);
  assert.deepEqual(changedFilesIn(root), ["scripts/a.ts"]);
});

test("a tracked file with a change in no commit, and a file that git does not track, are each a change that is in no commit", () => {
  for (const file of ["scripts/a.ts", "scripts/b.ts"]) {
    const root = branchOfGitWith(FILES);
    gitOfATestIn(root, ["config", "status.showUntrackedFiles", "no"]);
    assert.equal(isEachChangeInACommitIn(root), true);
    writeFilesIn(root, { [file]: "changed\n" });
    assert.equal(isEachChangeInACommitIn(root), false, file);
  }
});

test("the lines of the branch are the added and removed lines of each file with its path, without their place and the hashes of git", () => {
  const root = branchOfGitWith({
    "scripts/a.ts": "one\ntwo\nthree\nfour\n",
    "scripts/c.ts": "c\n",
  });
  writeFilesIn(root, { "scripts/a.ts": "one\n@@ 2\nthree\nindex 4" });
  gitOfATestIn(root, ["rm", "--quiet", "scripts/c.ts"]);
  commitEveryChangeIn(root);
  assert.deepEqual(linesOfTheBranchIn(root), [
    "diff --git a/scripts/a.ts b/scripts/a.ts",
    "--- a/scripts/a.ts",
    "+++ b/scripts/a.ts",
    "-two",
    "+@@ 2",
    "-four",
    "+index 4",
    String.raw`\ No newline at end of file`,
    "diff --git a/scripts/c.ts b/scripts/c.ts",
    "deleted file mode 100644",
    "--- a/scripts/c.ts",
    "+++ /dev/null",
    "-c",
  ]);
});

test("the lines of the branch hold those of a tracked file with a change in no commit, and those of a file that git does not track", () => {
  const root = branchOfGitWith(FILES);
  writeFilesIn(root, { "scripts/a.ts": "changed\n", "scripts/b.ts": "one\n" });
  assert.deepEqual(linesOfTheBranchIn(root), [
    "diff --git a/scripts/a.ts b/scripts/a.ts",
    "--- a/scripts/a.ts",
    "+++ b/scripts/a.ts",
    "-a",
    "+changed",
    "not tracked scripts/b.ts",
    "+one",
    "+",
  ]);
});

test("the lines of the branch hold a repository that git does not track by its path, and a binary file that git does not track by its path and a hash", () => {
  const root = branchOfGitWith(FILES);
  const other = join(root, "other");
  mkdirSync(other);
  gitOfATestIn(other, ["init", "--quiet"]);
  writeFilesIn(root, { "z.bin": "\0" });
  assert.deepEqual(linesOfTheBranchIn(root), [
    "not tracked other/",
    "not tracked z.bin",
    "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
  ]);
});

const CHANGES_WITHOUT_A_LINE = {
  "the contents of a binary file": (root: string) => {
    writeFilesIn(root, { "a.bin": "\0after" });
  },
  "the mode of a file": (root: string) => {
    chmodSync(join(root, "a.sh"), 0o755);
  },
  "the path of a file that is moved without a change": (root: string) => {
    gitOfATestIn(root, ["mv", "a.sh", "b.sh"]);
  },
  "the path of an empty file that is moved": (root: string) => {
    gitOfATestIn(root, ["mv", "empty", "empty-too"]);
  },
  "an empty file that is added": (root: string) => {
    writeFilesIn(root, { "new-and-empty": "" });
  },
  "the last end of a line of a file": (root: string) => {
    writeFilesIn(root, { "a.sh": "a" });
  },
};

for (const [what, change] of Object.entries(CHANGES_WITHOUT_A_LINE)) {
  test(`${what}, which git shows without a line of its own, changes the lines of the branch`, () => {
    const root = branchOfGitWith({
      "a.bin": "\0before",
      "a.sh": "a\n",
      empty: "",
    });
    const before = linesOfTheBranchIn(root);
    change(root);
    commitEveryChangeIn(root);
    assert.notDeepEqual(linesOfTheBranchIn(root), before);
  });
}

test("a second change of a binary file, and a second move of a submodule, change the lines of the branch again", () => {
  const { root, submodule } = branchWithASubmodule();
  const seen = ["one", "two"].map((text) => {
    writeFilesIn(root, { "a.bin": `\0${text}` });
    commitEveryChangeIn(root);
    const withTheBinaryFile = linesOfTheBranchIn(root).join("\n");
    writeFilesIn(submodule, { "a.ts": text });
    commitEveryChangeIn(submodule);
    commitEveryChangeIn(root);
    return [withTheBinaryFile, linesOfTheBranchIn(root).join("\n")];
  });
  assert.equal(new Set(seen.flat()).size, 4);
});

test("a binary file is told by the full hashes of git, which stay the same while a repository grows", () => {
  const root = branchOfGitWith({ "a.bin": "\0before" });
  writeFilesIn(root, { "a.bin": "\0after" });
  const before = gitOfATestIn(root, ["rev-parse", "HEAD:a.bin"]).trim();
  const after = gitOfATestIn(root, ["hash-object", "a.bin"]).trim();
  assert.deepEqual(linesOfTheBranchIn(root), [
    "diff --git a/a.bin b/a.bin",
    `index ${before}..${after} 100644`,
    "Binary files a/a.bin and b/a.bin differ",
  ]);
});

test("two bytes that are no text of UTF-8 give two different lines", () => {
  const root = branchOfGitWith({ "a.txt": "a\n" });
  const [first, second] = [0xe8, 0xe9].map((byte) => {
    writeFileSync(join(root, "a.txt"), Buffer.from([byte, 0x0a]));
    return linesOfTheBranchIn(root);
  });
  assert.notDeepEqual(first, second);
});

test("the lines of the branch are the same whatever a person set for the diffs of git", () => {
  const root = branchOfGitWith({
    ".gitattributes": "*.ts diff=other\n",
    "scripts/a.ts": "one\ntwo\nthree\n",
  });
  writeFilesIn(root, { "scripts/a.ts": "ONE\ntwo\nTHREE\n" });
  const before = linesOfTheBranchIn(root);
  for (const [name, value] of Object.entries({
    "color.ui": "always",
    "diff.external": "true",
    "diff.other.textconv": "true",
    "diff.interHunkContext": "5",
    "diff.renames": "copies",
  })) {
    gitOfATestIn(root, ["config", name, value]);
    assert.deepEqual(linesOfTheBranchIn(root), before, name);
  }
});

test("a submodule is told by its commit where a person set its diff to a log", () => {
  const { root, submodule } = branchWithASubmodule();
  gitOfATestIn(root, ["config", "diff.submodule", "log"]);
  rmSync(join(submodule, "a.ts"));
  writeFilesIn(submodule, { "b.ts": "b\n" });
  commitEveryChangeIn(submodule);
  const commit = gitOfATestIn(submodule, ["rev-parse", "HEAD"]).trim();
  assert.ok(
    linesOfTheBranchIn(root).includes(`+Subproject commit ${commit}`),
    linesOfTheBranchIn(root).join("\n"),
  );
});
