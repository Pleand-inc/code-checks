import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  globSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";

import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  branchOfGitWith,
  copyOfCodeChecksWith,
  emptyFilesWithTwoMillionBytesOfPaths,
  gitOfATestIn,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  worktreeOfGitWith,
} from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const codeChecks = join(import.meta.dirname, "..");

process.chdir(mkdtempSync(join(tmpdir(), "code-checks-process-")));

function outputOfGitIn(root: string, words: string[]) {
  return spawnSync("git", words, {
    cwd: root,
    encoding: "utf8",
    env: variablesWithoutThoseOfACommandOfGit(),
  }).stdout;
}

function startOfTheName(folder: string) {
  return basename(folder).replace(/[^-]+$/, "");
}

test("a repository of a test is a git repository whose top is its folder, named for a repository of code-checks, and holds the files it was given in their folders", () => {
  const root = repositoryOfGitWith({
    "scripts/deep/a.ts": "const a = 1;\n",
    "scripts/deep/b.ts": "const b = 2;\n",
  });
  assert.deepEqual(
    {
      top: realpathSync(
        outputOfGitIn(root, ["rev-parse", "--show-toplevel"]).trim(),
      ),
      name: startOfTheName(root),
      a: readFileSync(join(root, "scripts", "deep", "a.ts"), "utf8"),
      b: readFileSync(join(root, "scripts", "deep", "b.ts"), "utf8"),
    },
    {
      top: root,
      name: "code-checks-repository-",
      a: "const a = 1;\n",
      b: "const b = 2;\n",
    },
  );
});

test("a git command of a test runs in the repository it is given and not in the folder of the process, as code-checks, without the hooks and the signing that the repository sets", () => {
  const root = repositoryOfGitWith({
    "a.txt": "a\n",
    "hooks/pre-commit": "#!/bin/sh\nexit 1\n",
  });
  chmodSync(join(root, "hooks", "pre-commit"), 0o755);
  outputOfGitIn(root, ["config", "core.hooksPath", "hooks"]);
  outputOfGitIn(root, ["config", "commit.gpgsign", "true"]);
  outputOfGitIn(root, ["config", "gpg.program", "false"]);
  gitOfATestIn(root, ["add", "-A"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "a commit"]);
  assert.equal(
    outputOfGitIn(root, ["log", "-1", "--format=%an <%ae>: %s"]),
    "code-checks <code-checks@example.invalid>: a commit\n",
  );
});

test("a commit of a test starts no maintenance of git, which would go on in the repository after the commit ended", () => {
  const trace = join(
    mkdtempSync(join(tmpdir(), "code-checks-trace-")),
    "trace.txt",
  );
  withVariables({ GIT_TRACE: trace }, () =>
    branchOfGitWith({ "a.txt": "a\n" }),
  );
  const traced = readFileSync(trace, "utf8");
  assert.deepEqual(
    {
      commits: traced.includes(" commit -q "),
      maintains: traced.includes("maintenance run"),
    },
    { commits: true, maintains: false },
  );
});

function bytesOfTheFilesIn(root: string) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => join(parentPath, name))
    .toSorted()
    .map((file) => [file, readFileSync(file, "base64")]);
}

test("a branch, a worktree and an open merge of a test that are made while GIT_DIR and GIT_WORK_TREE name another repository leave each file of that one as it was, and hold their own files", () => {
  const other = branchOfGitWith({ "other.txt": "other\n" });
  const before = bytesOfTheFilesIn(other);
  const made = withVariables(
    { GIT_DIR: join(other, ".git"), GIT_WORK_TREE: other },
    () => {
      const branch = branchOfGitWith({ "a.txt": "a\n" });
      const worktree = worktreeOfGitWith({ "b.txt": "b\n" });
      leaveInAnOpenMerge(branch, "a.txt");
      return [branch, worktree].map((root) => gitOfATestIn(root, ["ls-files"]));
    },
  );
  assert.deepEqual(
    { other: bytesOfTheFilesIn(other), made },
    { other: before, made: ["a.txt\na.txt\na.txt\n", "b.txt\n"] },
  );
});

test("a git command of a test that fails throws with the message of git", () => {
  const root = repositoryOfGitWith({});
  assert.throws(() => gitOfATestIn(root, ["checkout", "-q", "no-branch"]), {
    message: /pathspec 'no-branch'/,
  });
});

test("a branch of a test is the branch work, whose one commit, the base, holds the files it was given, and origin/develop stands at that commit", () => {
  const root = branchOfGitWith({ "scripts/a.ts": "const a = 1;\n" });
  assert.deepEqual(
    {
      branch: outputOfGitIn(root, ["branch", "--show-current"]),
      commits: outputOfGitIn(root, ["log", "--format=%s"]),
      files: outputOfGitIn(root, ["ls-tree", "-r", "--name-only", "HEAD"]),
      develop: outputOfGitIn(root, ["rev-parse", "origin/develop"]),
    },
    {
      branch: "work\n",
      commits: "the base\n",
      files: "scripts/a.ts\n",
      develop: outputOfGitIn(root, ["rev-parse", "HEAD"]),
    },
  );
});

test("a git command of a test reads the input that it is given, and its output is given back", () => {
  const root = repositoryOfGitWith({});
  assert.equal(
    gitOfATestIn(root, ["hash-object", "--stdin"], "a\n"),
    "78981922613b2afb6025042ff6bd878ac1994e85\n",
  );
});

test("a worktree of a test is a linked worktree on the branch work, whose one commit holds the files it was given", () => {
  const worktree = worktreeOfGitWith({ "config/a.txt": "a\n" });
  assert.deepEqual(
    {
      linked:
        outputOfGitIn(worktree, ["rev-parse", "--git-dir"]) !==
        outputOfGitIn(worktree, ["rev-parse", "--git-common-dir"]),
      branch: outputOfGitIn(worktree, ["branch", "--show-current"]),
      commits: outputOfGitIn(worktree, ["log", "--format=%s"]),
      files: outputOfGitIn(worktree, ["ls-files"]),
      status: outputOfGitIn(worktree, ["status", "--short"]),
    },
    {
      linked: true,
      branch: "work\n",
      commits: "the base\n",
      files: "config/a.txt\n",
      status: "",
    },
  );
});

test("a file that is left in an open merge is unmerged and keeps its text, and git tracks the others", () => {
  const root = repositoryOfGitWith({ "a.txt": "a\n", "b.txt": "b\n" });
  leaveInAnOpenMerge(root, "a.txt");
  assert.deepEqual(
    {
      unmerged: outputOfGitIn(root, [
        "ls-files",
        "--unmerged",
        "--format=%(stage) %(path)",
      ]),
      tracked: outputOfGitIn(root, ["ls-files", "--deduplicate"]),
      text: readFileSync(join(root, "a.txt"), "utf8"),
    },
    {
      unmerged: "1 a.txt\n2 a.txt\n3 a.txt\n",
      tracked: "a.txt\nb.txt\n",
      text: "a\n",
    },
  );
});

test("the empty files with long paths are text files, and their paths take more than two million bytes", () => {
  const files = emptyFilesWithTwoMillionBytesOfPaths();
  const paths = Object.keys(files);
  assert.deepEqual(
    {
      long: Buffer.byteLength(paths.join("")) > 2_000_000,
      others: paths.filter((path) => !path.endsWith(".txt")),
      texts: new Set(Object.values(files)),
    },
    { long: true, others: [], texts: new Set([""]) },
  );
});

function filesIn(root: string, folder: string) {
  return globSync("**", { cwd: join(root, folder) }).toSorted();
}

function sameFileIn(copy: string, path: string) {
  return (
    realpathSync(join(copy, path)) === realpathSync(join(codeChecks, path))
  );
}

test("a copy of code-checks, named for a copy, holds the scripts/, the parts/, the values/ and the package.json of code-checks, links the packages that the scripts import, and holds each program given, which runs", () => {
  const copy = copyOfCodeChecksWith({
    "a-program": `#!${process.execPath}\nconsole.log("a-program ran");\n`,
  });
  const program = spawnSync(join(copy, "node_modules", ".bin", "a-program"), {
    encoding: "utf8",
  });
  assert.deepEqual(
    {
      name: startOfTheName(copy),
      scripts: filesIn(copy, "scripts"),
      parts: filesIn(copy, "parts"),
      values: filesIn(copy, "values"),
      manifest: readFileSync(join(copy, "package.json"), "utf8"),
      zod: sameFileIn(copy, "node_modules/zod"),
      program: program.stdout,
    },
    {
      name: "code-checks-copy-",
      scripts: filesIn(codeChecks, "scripts"),
      parts: filesIn(codeChecks, "parts"),
      values: filesIn(codeChecks, "values"),
      manifest: readFileSync(join(codeChecks, "package.json"), "utf8"),
      zod: true,
      program: "a-program ran\n",
    },
  );
});
