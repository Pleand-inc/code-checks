import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import { gitOfATestIn } from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const SETTINGS_OF_A_COMMIT = {
  "user.name": "code-checks",
  "user.email": "code-checks@example.invalid",
  "commit.gpgsign": "false",
};

export function startedByTheHookOf(
  worktree: string,
  words: string[],
  more: { folder?: string; optionsOfGit?: string[] } = {},
) {
  const record = folderOfATest("hook");
  const command = words.map((word) => `'${word}'` as const).join(" ");
  const hook = programNamed(
    "pre-commit",
    [
      `cd '${more.folder ?? "."}'`,
      `${command} > '${record}/stdout' 2> '${record}/stderr'`,
      "status=$?",
      `echo "$status" > '${record}/status'`,
      'exit "$status"',
    ].join("\n"),
  );
  for (const [name, value] of Object.entries({
    ...SETTINGS_OF_A_COMMIT,
    "core.hooksPath": dirname(hook),
  })) {
    gitOfATestIn(worktree, ["config", name, value]);
  }
  spawnSync(
    "git",
    [
      ...(more.optionsOfGit ?? []),
      "commit",
      "--quiet",
      "--allow-empty",
      "-m",
      "a commit",
    ],
    { cwd: worktree, env: variablesWithoutThoseOfACommandOfGit() },
  );
  return {
    status: Number(readFileSync(join(record, "status"), "utf8")),
    stdout: readFileSync(join(record, "stdout"), "utf8"),
    stderr: readFileSync(join(record, "stderr"), "utf8"),
  };
}
