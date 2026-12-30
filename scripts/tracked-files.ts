import { spawnSync } from "node:child_process";

import {
  isATestFile,
  isATestFileInItsPlace,
} from "code-checks/scripts/tests-of-files";

const MODE_OF_A_LINK = "120000";

export function trackedFilesIn(root: string) {
  const words = ["ls-files", "-z", "--format=%(objectmode) %(path)"];
  const listing = spawnSync("git", words, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: Infinity,
  });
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

export function testFilesOutOfPlaceIn(root: string) {
  return trackedFilesIn(root)
    .map(({ path }) => path)
    .filter((path) => isATestFile(path) && !isATestFileInItsPlace(path))
    .toSorted();
}
