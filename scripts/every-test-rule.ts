import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const codeChecks = join(import.meta.dirname, "..");

const PROGRAM_OF_THE_RULE = join(
  codeChecks,
  "every-test",
  "decides",
  "Cargo.toml",
);

const ANSWERS = ["changed-files", "rests", "waits", "starts"] as const;

export interface Facts {
  branch: { finished: boolean; changedCode: boolean };
  run: { endedWithZero: boolean; changedSince: boolean; goesOn: boolean };
}

export function answerTo(facts: Facts) {
  const asked = spawnSync(
    "cargo",
    [
      "run",
      "--release",
      "--quiet",
      "--locked",
      "--manifest-path",
      PROGRAM_OF_THE_RULE,
    ],
    {
      cwd: codeChecks,
      encoding: "utf8",
      env: variablesWithoutThoseOfACommandOfGit(),
      input: JSON.stringify(facts),
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  if (asked.status !== 0) {
    const end = asked.status ?? asked.signal ?? String(asked.error);
    throw new Error(`cargo run of ${PROGRAM_OF_THE_RULE} failed: ${end}`);
  }
  const said = asked.stdout.trim();
  const answer = ANSWERS.find((known) => known === said);
  if (answer === undefined) {
    throw new Error(
      `${PROGRAM_OF_THE_RULE} answered ${JSON.stringify(said)}, which is none of ${ANSWERS.join(", ")}`,
    );
  }
  return answer;
}

export type Answer = ReturnType<typeof answerTo>;
