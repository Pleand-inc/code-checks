import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const SUBMODULES_WITHIN_A_CHECKOUT = [
  "submodule",
  join("submodule", "submodule"),
  join("submodule", "submodule", "submodule"),
];

const hook = join(
  import.meta.dirname,
  "..",
  "hooks",
  "no-commit-in-the-main-checkout.sh",
);

const workspace = realpathSync(
  mkdtempSync(join(tmpdir(), "code-checks-pre-commit-hook-")),
);
const mainCheckout = join(workspace, "main-checkout");
const worktree = join(workspace, "worktrees", "main-checkout", "work");
const worktreeOfASubmodule = join(workspace, "worktrees", "submodule", "work");
const hooks = join(workspace, "hooks");

function runOfGit(
  folder: string,
  words: string[],
  variables: Record<string, string>,
) {
  return spawnSync(
    "env",
    [
      ...Object.entries(variables).map(
        ([name, value]) => `${name}=${value}` as const,
      ),
      "git",
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "protocol.file.allow=always",
      "-c",
      `core.hooksPath=${hooks}`,
      ...words,
    ],
    {
      cwd: folder,
      encoding: "utf8",
      env: variablesWithoutThoseOfACommandOfGit(),
    },
  );
}

function git(folder: string, ...words: string[]) {
  return runOfGit(folder, words, {});
}

const WORDS_OF_A_COMMIT = ["commit", "--allow-empty", "--message", "second"];

function commitIn(folder: string) {
  return git(folder, ...WORDS_OF_A_COMMIT);
}

function commitWithItsCommonFolderNamedIn(folder: string) {
  return runOfGit(folder, WORDS_OF_A_COMMIT, {
    GIT_COMMON_DIR: git(
      folder,
      "rev-parse",
      "--path-format=absolute",
      "--git-common-dir",
    ).stdout.trim(),
  });
}

function countOfCommitsIn(folder: string) {
  return git(folder, "rev-list", "--count", "HEAD").stdout.trim();
}

function buildWithGit(folder: string, ...words: string[]) {
  const run = git(folder, ...words);
  assert.equal(run.status, 0, run.stderr);
}

function updateTheSubmodulesOf(checkout: string) {
  buildWithGit(
    checkout,
    "submodule",
    "--quiet",
    "update",
    "--init",
    "--recursive",
  );
}

function repositoryWithSubmodulesBelow(folder: string, below: string[]) {
  mkdirSync(folder, { recursive: true });
  buildWithGit(folder, "init", "--quiet");
  if (below.length > 0) {
    const source = join(workspace, "sources", `with-${below.length - 1}-below`);
    repositoryWithSubmodulesBelow(source, below.slice(1));
    buildWithGit(folder, "submodule", "--quiet", "add", source, "submodule");
  }
  buildWithGit(
    folder,
    "commit",
    "--quiet",
    "--allow-empty",
    "--message",
    "start",
  );
}

function bySubmodule<Result>(resultIn: (submodule: string) => Result) {
  return Object.fromEntries(
    SUBMODULES_WITHIN_A_CHECKOUT.map((submodule) => [
      submodule,
      resultIn(submodule),
    ]),
  );
}

mkdirSync(hooks);
repositoryWithSubmodulesBelow(mainCheckout, SUBMODULES_WITHIN_A_CHECKOUT);
updateTheSubmodulesOf(mainCheckout);
buildWithGit(
  mainCheckout,
  "worktree",
  "add",
  "--quiet",
  "-b",
  "work",
  worktree,
);
updateTheSubmodulesOf(worktree);
buildWithGit(
  join(mainCheckout, "submodule"),
  "worktree",
  "add",
  "--quiet",
  "-b",
  "work",
  worktreeOfASubmodule,
);
writeFileSync(join(hooks, "pre-commit"), `#!/bin/sh\nsh -e "${hook}"\n`);
chmodSync(join(hooks, "pre-commit"), 0o755);

after(() => {
  rmSync(workspace, { recursive: true });
});

test("a commit in the main checkout is refused with a message that names the rule", () => {
  const commit = commitIn(mainCheckout);
  assert.deepEqual(
    {
      status: commit.status,
      namesTheRule: commit.stderr.includes("rules/git.md"),
      commits: countOfCommitsIn(mainCheckout),
    },
    { status: 1, namesTheRule: true, commits: "1" },
  );
});

test("a commit in a worktree is made", () => {
  const commit = commitIn(worktree);
  assert.deepEqual(
    { status: commit.status, commits: countOfCommitsIn(worktree) },
    { status: 0, commits: "2" },
  );
});

test("a commit in a submodule of the main checkout, at each of three levels, is refused with the message of the main checkout", () => {
  const refusal = commitIn(mainCheckout);
  assert.deepEqual(
    bySubmodule((submodule) => {
      const commit = commitIn(join(mainCheckout, submodule));
      return {
        status: commit.status,
        stdout: commit.stdout,
        stderr: commit.stderr,
        commits: countOfCommitsIn(join(mainCheckout, submodule)),
      };
    }),
    bySubmodule(() => ({
      status: 1,
      stdout: refusal.stdout,
      stderr: refusal.stderr,
      commits: "1",
    })),
  );
});

test("a commit in a submodule of the main checkout is refused when GIT_COMMON_DIR names the git folder of the submodule", () => {
  const submodule = join(mainCheckout, "submodule");
  const commit = commitWithItsCommonFolderNamedIn(submodule);
  assert.deepEqual(
    {
      status: commit.status,
      namesTheRule: commit.stderr.includes("rules/git.md"),
      commits: countOfCommitsIn(submodule),
    },
    { status: 1, namesTheRule: true, commits: "1" },
  );
});

test("a commit in a submodule of a worktree, at each of three levels, is made", () => {
  assert.deepEqual(
    bySubmodule((submodule) => ({
      status: commitIn(join(worktree, submodule)).status,
      commits: countOfCommitsIn(join(worktree, submodule)),
    })),
    bySubmodule(() => ({ status: 0, commits: "2" })),
  );
});

test("a commit in a linked worktree of the repository of a submodule is made", () => {
  const commit = commitIn(worktreeOfASubmodule);
  assert.deepEqual(
    { status: commit.status, commits: countOfCommitsIn(worktreeOfASubmodule) },
    { status: 0, commits: "2" },
  );
});
