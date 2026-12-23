import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { startedByTheHookOf } from "code-checks/scripts/hook-of-a-test";
import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  branchOfGitWith,
  gitOfATestIn,
  worktreeOfGitWith,
} from "code-checks/scripts/repository-of-a-test";

test("a command that a hook of a test starts runs in the folder that is named, with the variables that git gives a hook of a linked worktree and those of the options of that commit, and its status and its two outputs are given", () => {
  const started = startedByTheHookOf(
    worktreeOfGitWith({ "config/a.txt": "" }),
    [
      "/bin/sh",
      "-c",
      [
        "ls",
        "echo ${GIT_DIR:+named}",
        "echo ${GIT_INDEX_FILE:+named}",
        "echo $GIT_LITERAL_PATHSPECS",
        "echo a fault >&2",
        "exit 3",
      ].join("; "),
    ],
    { folder: "config", optionsOfGit: ["--literal-pathspecs"] },
  );
  assert.deepEqual(started, {
    status: 3,
    stdout: "a.txt\nnamed\nnamed\n1\n",
    stderr: "a fault\n",
  });
});

function commitsAndSettingsOf(root: string) {
  return {
    commits: gitOfATestIn(root, ["log", "--all", "--format=%H"]),
    settings: gitOfATestIn(root, ["config", "--local", "--list"]),
  };
}

test("a hook of a test that is started while GIT_DIR and GIT_WORK_TREE name another repository runs for the worktree that is given, and the other one keeps its commits and its settings", () => {
  const other = branchOfGitWith({ "other.txt": "" });
  const worktree = worktreeOfGitWith({ "a.txt": "" });
  const before = commitsAndSettingsOf(other);
  const { stdout } = withVariables(
    { GIT_DIR: join(other, ".git"), GIT_WORK_TREE: other },
    () => startedByTheHookOf(worktree, ["git", "ls-files"]),
  );
  assert.deepEqual(
    { stdout, other: commitsAndSettingsOf(other) },
    { stdout: "a.txt\n", other: before },
  );
});
