import { spawnSync } from "node:child_process";

import { faultsOfTheCommit } from "code-checks/scripts/commit-of-principles";
import { SKILL_THAT_CHANGES_A_SENTENCE } from "code-checks/scripts/document-of-principles";

const PRINCIPLES = "docs/principles.md";
const RECORD = "docs/decisions.md";
const BASE = "origin/develop";

function git(...words: string[]) {
  return spawnSync("git", words, { encoding: "utf8" });
}

function holds(object: string) {
  return git("cat-file", "-e", object).status === 0;
}

function parentsOfThisCommit() {
  return holds("MERGE_HEAD") ? ["HEAD", "MERGE_HEAD"] : ["HEAD"];
}

function startOfTheBranch() {
  const start = git("merge-base", BASE, ...parentsOfThisCommit()).stdout.trim();
  return start === "" ? BASE : start;
}

function statesOf(file: string, start: string) {
  return {
    staged: git("show", `:${file}`).stdout,
    atTheStart: git("show", `${start}:${file}`).stdout,
  };
}

function faultsOfThisCommit() {
  if (!holds(`${BASE}:${PRINCIPLES}`)) {
    return [];
  }
  const start = startOfTheBranch();
  return faultsOfTheCommit(
    git("symbolic-ref", "--quiet", "--short", "HEAD").stdout.trim(),
    statesOf(PRINCIPLES, start),
    statesOf(RECORD, start),
  );
}

const faults = faultsOfThisCommit();
if (faults.length > 0) {
  console.error(
    [
      ...faults,
      `The start of a branch is the commit where it left ${BASE}.`,
      `A sentence of ${PRINCIPLES} changes as ${SKILL_THAT_CHANGES_A_SENTENCE} of Home says.`,
    ].join("\n"),
  );
  process.exitCode = 1;
}
