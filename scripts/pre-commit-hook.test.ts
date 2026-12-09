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
const hooks = join(workspace, "hooks");

function git(folder: string, ...words: string[]) {
  return spawnSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.com", ...words],
    { cwd: folder, encoding: "utf8" },
  );
}

function countOfCommitsIn(folder: string) {
  return git(folder, "rev-list", "--count", "HEAD").stdout.trim();
}

mkdirSync(mainCheckout);
mkdirSync(hooks);
git(mainCheckout, "init", "--quiet");
git(mainCheckout, "commit", "--quiet", "--allow-empty", "--message", "start");
git(mainCheckout, "worktree", "add", "--quiet", "-b", "work", worktree);
writeFileSync(join(hooks, "pre-commit"), `#!/bin/sh\nsh -e "${hook}"\n`);
chmodSync(join(hooks, "pre-commit"), 0o755);
git(mainCheckout, "config", "core.hooksPath", hooks);

after(() => {
  rmSync(workspace, { recursive: true });
});

test("a commit in the main checkout is refused with a message that names the rule", () => {
  const commit = git(
    mainCheckout,
    "commit",
    "--allow-empty",
    "--message",
    "second",
  );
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
  const commit = git(
    worktree,
    "commit",
    "--allow-empty",
    "--message",
    "second",
  );
  assert.deepEqual(
    { status: commit.status, commits: countOfCommitsIn(worktree) },
    { status: 0, commits: "2" },
  );
});
