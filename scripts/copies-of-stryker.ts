import { readFileSync } from "node:fs";
import { join } from "node:path";

import { trackedFilesIn } from "code-checks/scripts/tracked-files";
import * as z from "zod";

const NEGATION = "!";

const strykerConfiguration = z.object({
  ignorePatterns: z.array(z.string()).default([]),
});

type TrackedFile = ReturnType<typeof trackedFilesIn>[number];

const CHARACTERS_TO_READ = /[*?.+^${}()|[\]\\]/g;

function sourceOfASegment(segment: string) {
  if (segment === "*") {
    return "[^/]+";
  }
  return segment.replace(CHARACTERS_TO_READ, (character) => {
    if (character === "*") {
      return "[^/]*";
    }
    return character === "?" ? "[^/]" : (`\\${character}` as const);
  });
}

function sourceOfAGlob(glob: string) {
  const segments = glob.split("/");
  return segments
    .map((segment, index) => {
      const last = index === segments.length - 1;
      if (segment === "**") {
        return last ? ".*" : "(?:[^/]+/)*";
      }
      return `${sourceOfASegment(segment)}${last ? "" : "/"}` as const;
    })
    .join("");
}

function matches(glob: string, path: string) {
  return new RegExp(`^${sourceOfAGlob(glob)}$`, "i").test(path);
}

function matchesAPathBelow(glob: string, folder: string) {
  const segments = glob.split("/");
  return folder.split("/").every((name, index) => {
    const segment = segments[index];
    return (
      segments.slice(0, index + 1).includes("**") ||
      (segment !== undefined && matches(segment, name))
    );
  });
}

function matchesAFile(glob: string, path: string) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return (
    matches(glob, name) || matches(glob, path) || matches(glob, `/${path}`)
  );
}

function matchesAFolder(glob: string, path: string, negated: boolean) {
  return (
    matchesAFile(glob, path) ||
    matches(glob, `/${path}/`) ||
    matches(glob, `${path}/`) ||
    (negated &&
      (matchesAPathBelow(glob, path) || matchesAPathBelow(glob, `/${path}`)))
  );
}

function patternThatLeavesOutAnEntry(
  patterns: string[],
  path: string,
  folder: boolean,
) {
  return patterns.reduce<string | undefined>((leftOutBy, pattern) => {
    const negated = pattern.startsWith(NEGATION);
    if (negated !== (leftOutBy !== undefined)) {
      return leftOutBy;
    }
    const glob = negated ? pattern.slice(NEGATION.length) : pattern;
    const matched = folder
      ? matchesAFolder(glob, path, negated)
      : matchesAFile(glob, path);
    if (!matched) {
      return leftOutBy;
    }
    return negated ? undefined : pattern;
  }, undefined);
}

export function patternThatLeavesOut(patterns: string[], path: string) {
  const names = path.split("/");
  return names
    .map((_, index) =>
      patternThatLeavesOutAnEntry(
        patterns,
        names.slice(0, index + 1).join("/"),
        index < names.length - 1,
      ),
    )
    .find((pattern) => pattern !== undefined);
}

export function filesLeftOutOfTheCopies(
  patterns: string[],
  files: TrackedFile[],
) {
  return files
    .filter(({ link }) => !link)
    .flatMap(({ path }) => {
      const pattern = patternThatLeavesOut(patterns, path);
      return pattern === undefined
        ? []
        : [`${path}: left out of the copies of StrykerJS by ${pattern}`];
    });
}

export function filesLeftOutOfTheCopiesIn(root: string) {
  const { ignorePatterns } = strykerConfiguration.parse(
    JSON.parse(readFileSync(join(root, "stryker.config.json"), "utf8")),
  );
  return filesLeftOutOfTheCopies(ignorePatterns, trackedFilesIn(root));
}
