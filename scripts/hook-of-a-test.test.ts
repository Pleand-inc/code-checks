import assert from "node:assert/strict";
import { test } from "node:test";

import { startedByTheHookOf } from "code-checks/scripts/hook-of-a-test";
import { worktreeOfGitWith } from "code-checks/scripts/repository-of-a-test";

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
