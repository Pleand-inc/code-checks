import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { gitIn, mergeBaseIn } from "code-checks/scripts/lines-of-the-branch";

const BYTE_OF_A_BINARY_FILE = 0;

const EVERY_CHANGE_OF_A_FILE = ["--no-renames", "--ignore-submodules=none"];

const WHATEVER_THE_SETTINGS_OF_GIT_SAY = [
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--submodule=short",
];

const THE_CHANGED_LINES_ALONE = ["--unified=0", "--inter-hunk-context=0"];

function namesIn(listing: string) {
  return listing.split("\0").filter((name) => name !== "");
}

function filesThatGitDoesNotTrackIn(root: string) {
  return namesIn(
    gitIn(root, ["ls-files", "-z", "--others", "--exclude-standard"]),
  );
}

export function changedFilesIn(root: string) {
  const differing = gitIn(root, [
    "diff",
    "-z",
    "--name-only",
    ...EVERY_CHANGE_OF_A_FILE,
    mergeBaseIn(root),
  ]);
  return Array.from(
    new Set([...namesIn(differing), ...filesThatGitDoesNotTrackIn(root)]),
  ).toSorted();
}

function linesWithoutTheirPlaceIn(patch: string) {
  return patch.split("\n").filter((line, index, lines) => {
    if (line.startsWith("index ")) {
      return lines[index + 1]?.startsWith("Binary files ");
    }
    return line !== "" && !line.startsWith("@@ ");
  });
}

function addedLinesOf(content: Buffer) {
  if (content.includes(BYTE_OF_A_BINARY_FILE)) {
    return [createHash("sha256").update(content).digest("hex")];
  }
  return content
    .toString("latin1")
    .split("\n")
    .map((line) => `+${line}` as const);
}

function linesOfAFileThatGitDoesNotTrack(root: string, path: string) {
  const file = join(root, path);
  const named = `not tracked ${path}` as const;
  return lstatSync(file).isFile()
    ? [named, ...addedLinesOf(readFileSync(file))]
    : [named];
}

export function linesOfTheBranchIn(root: string) {
  const patch = gitIn(
    root,
    [
      "diff",
      "--full-index",
      ...EVERY_CHANGE_OF_A_FILE,
      ...WHATEVER_THE_SETTINGS_OF_GIT_SAY,
      ...THE_CHANGED_LINES_ALONE,
      mergeBaseIn(root),
    ],
    "latin1",
  );
  return [
    ...linesWithoutTheirPlaceIn(patch),
    ...filesThatGitDoesNotTrackIn(root).flatMap((path) =>
      linesOfAFileThatGitDoesNotTrack(root, path),
    ),
  ];
}

export function isEachChangeInACommitIn(root: string) {
  return (
    gitIn(root, [
      "status",
      "--porcelain",
      "--untracked-files=normal",
      "--ignore-submodules=none",
    ]) === ""
  );
}
