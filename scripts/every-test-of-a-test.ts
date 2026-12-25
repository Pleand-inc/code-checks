import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";

import {
  isEachChangeInACommitIn,
  linesOfTheBranchIn,
} from "code-checks/scripts/every-test-changes";
import {
  keepRecordIn,
  type RecordOfARun,
} from "code-checks/scripts/every-test-record";
import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  branchOfGitWith,
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { exitStatus } from "code-checks/values/processes";
import * as z from "zod";

const script = join(import.meta.dirname, "every-test.ts");

const LOOKS_OF_A_STAND_IN = 400;

const json = z.unknown();

export function shellThatWaitsUntil(condition: string) {
  return `looks=0; until ${condition} || [ "$looks" -ge ${LOOKS_OF_A_STAND_IN} ]; do sleep 0.05; looks=$((looks + 1)); done` as const;
}

export const ANSWERS_BY_WHETHER_A_RUN_GOES_ON = `case "$facts" in *'"goesOn":true'*) echo waits ;; *) echo starts ;; esac`;

export function standInsWith(programs: { cargo: string; pnpm?: string }) {
  const written = folderOfATest("written");
  const at = (name: string) => join(written, name);
  const cargo = programNamed(
    "cargo",
    [
      "facts=$(cat)",
      `printf '%s' "$facts" > '${at("facts")}'`,
      `printf '%s\\n' "$@" > '${at("words-of-cargo")}'`,
      programs.cargo,
    ].join("\n"),
  );
  const pnpm = programNamed(
    "pnpm",
    [
      `{ pwd -P; printf '%s\\n' "$@"; } > '${at("run")}'`,
      programs.pnpm ?? "exit 0",
    ].join("\n"),
  );
  const linesAt = (name: string) =>
    existsSync(at(name))
      ? readFileSync(at(name), "utf8").trimEnd().split("\n")
      : undefined;
  return {
    path: [dirname(cargo), dirname(pnpm), process.env.PATH].join(delimiter),
    facts: () => json.parse(JSON.parse(readFileSync(at("facts"), "utf8"))),
    wordsOfCargo: () => linesAt("words-of-cargo"),
    folderAndWordsOfTheRun: () => linesAt("run"),
  };
}

export function calledIn(folder: string, words: string[], path: string) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script, ...words],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, PATH: path },
    },
  );
  return { status, stdout, stderr };
}

export function startedIn(folder: string, words: string[], path: string) {
  return spawn(process.execPath, [script, ...words], {
    cwd: folder,
    env: { ...process.env, PATH: path },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function commitEveryChangeIn(root: string) {
  gitOfATestIn(root, ["add", "--all"]);
  gitOfATestIn(root, ["commit", "--quiet", "--message", "a change"]);
}

export function branchThatChanged(files: Record<string, string>) {
  const root = branchOfGitWith({ "README.md": "text\n" });
  writeFilesIn(root, files);
  commitEveryChangeIn(root);
  return root;
}

export function folderOfTheRunsIn(root: string) {
  const folder = join(
    gitOfATestIn(root, ["rev-parse", "--absolute-git-dir"]).trim(),
    "every-test",
  );
  mkdirSync(folder, { recursive: true });
  return folder;
}

export function recordOfARunNowIn(root: string) {
  return {
    script: "test",
    status: exitStatus.of(0),
    isEachChangeInACommit: isEachChangeInACommitIn(root),
    lines: linesOfTheBranchIn(root),
  } satisfies RecordOfARun;
}

export function keepARunNowIn(root: string) {
  keepRecordIn(folderOfTheRunsIn(root), recordOfARunNowIn(root));
}

function fileOfTheMarkIn(root: string) {
  return join(folderOfTheRunsIn(root), "mark.json");
}

export function writeAMarkIn(root: string, mark: unknown) {
  writeFileSync(fileOfTheMarkIn(root), JSON.stringify(mark));
}

export function markWrittenIn(root: string) {
  const file = fileOfTheMarkIn(root);
  return existsSync(file)
    ? json.parse(JSON.parse(readFileSync(file, "utf8")))
    : undefined;
}
