import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const MODE_OF_A_LINK = "120000";

export function trackedFilesIn(root: string) {
  const words = ["ls-files", "-z", "--format=%(objectmode) %(path)"];
  const listing = spawnSync("git", words, { cwd: root, encoding: "utf8" });
  if (listing.status !== 0) {
    throw new Error(`git ${words.join(" ")}: ${listing.stderr.trim()}`);
  }
  return listing.stdout
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      const space = line.indexOf(" ");
      return {
        path: line.slice(space + 1),
        link: line.slice(0, space) === MODE_OF_A_LINK,
      };
    });
}

const WORDS_THAT_LIST_WHAT_IS_NOT_IGNORED = [
  "ls-files",
  "-z",
  "--cached",
  "--others",
  "--exclude-standard",
  "--deduplicate",
  "--",
];

function inTheOrderOfTheirBytes(first: string, second: string) {
  return Buffer.compare(Buffer.from(first), Buffer.from(second));
}

export function filesNotIgnoredIn(folder: string, patterns: string[] = []) {
  const listing = spawnSync(
    "git",
    [...WORDS_THAT_LIST_WHAT_IS_NOT_IGNORED, ...patterns],
    {
      cwd: folder,
      encoding: "utf8",
      env: variablesWithoutThoseOfACommandOfGit(),
      maxBuffer: Infinity,
    },
  );
  if (listing.status !== 0) {
    throw new Error(`git ls-files failed\n${listing.stderr}`);
  }
  return listing.stdout
    .split("\0")
    .filter((file) => file !== "" && existsSync(join(folder, file)))
    .toSorted(inTheOrderOfTheirBytes);
}
