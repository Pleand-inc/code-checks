import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

test("a repository of a test is a git repository whose top is its folder, and holds the files it was given", () => {
  const root = repositoryOfGitWith({ "scripts/a.ts": "const a = 1;\n" });
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.deepEqual(
    {
      top: realpathSync(top.stdout.trim()),
      file: readFileSync(join(root, "scripts", "a.ts"), "utf8"),
    },
    { top: root, file: "const a = 1;\n" },
  );
});
