import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";

import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const HUNK_OF_A_DIFF = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm;

const RANGE_OF_A_FILE = /:\d/;

export function gitIn(
  root: string,
  words: string[],
  encoding: BufferEncoding = "utf8",
) {
  const run = spawnSync("git", words, {
    cwd: root,
    encoding,
    env: variablesWithoutThoseOfACommandOfGit(),
    maxBuffer: Infinity,
  });
  if (run.status !== 0) {
    throw new Error(`git ${words.join(" ")}: ${run.stderr.trim()}`);
  }
  return run.stdout;
}

export function runsOfAddedLinesIn(diff: string) {
  return Array.from(
    diff.matchAll(HUNK_OF_A_DIFF),
    ([, first, count = "1"]) => ({
      first: Number(first),
      count: Number(count),
    }),
  )
    .filter(({ count }) => count > 0)
    .map(({ first, count }) => `${first}-${first + count - 1}` as const);
}

export function holdsARange(name: string) {
  return RANGE_OF_A_FILE.test(name);
}

function filesOfANameIn(root: string, name: string) {
  return name.includes("*") ? globSync(name, { cwd: root }).toSorted() : [name];
}

export function mergeBaseIn(root: string) {
  return gitIn(root, ["merge-base", "HEAD", "origin/develop"]).trim();
}

function mergeBaseWhenAskedIn(root: string) {
  let base: string | undefined;
  return () => (base ??= mergeBaseIn(root));
}

export function narrowedNamesIn(root: string, names: string[]) {
  const base = mergeBaseWhenAskedIn(root);
  return names.flatMap((name) => {
    if (holdsARange(name)) {
      return [name];
    }
    return filesOfANameIn(root, name).flatMap((file) => {
      const runs = runsOfAddedLinesIn(
        gitIn(root, ["diff", "--unified=0", base(), "--", file]),
      );
      return runs.length === 0
        ? [file]
        : runs.map((run) => `${file}:${run}` as const);
    });
  });
}
