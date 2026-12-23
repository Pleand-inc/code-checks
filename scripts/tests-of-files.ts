import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";

import { trackedFilesIn } from "code-checks/scripts/tracked-files";
import * as z from "zod";

const FOLDERS_OF_THE_TESTS = ["lint", "scripts"];

const ENDING_OF_A_TEST = ".test.ts";

const TEST_FILES = FOLDERS_OF_THE_TESTS.map((folder) =>
  join(folder, "**", `*${ENDING_OF_A_TEST}`),
);

const manifest = z.object({ name: z.string() });

function importOfAScriptIn(root: string) {
  const { name } = manifest.parse(
    JSON.parse(readFileSync(join(root, "package.json"), "utf8")),
  );
  return new RegExp(
    `["']${RegExp.escape(name)}/(scripts|parts|values)/([\\w/-]+)["']`,
    "g",
  );
}

const startByAnAddress =
  /new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*,?\s*\)/g;

const startByAJoinedPath =
  /join\(\s*import\.meta\.dirname((?:\s*,\s*["'][^"']+["'])+)\s*,?\s*\)/g;

const partOfAJoinedPath = /["']([^"']+)["']/g;

const pathOfAScriptInAFile = /["'](\.{1,2}\/[^"']+\.ts)["']/g;

function fileOfTheRepository(root: string, path: string) {
  const file = relative(root, path);
  if (file.startsWith("..") || !existsSync(path) || !statSync(path).isFile())
    return [];
  return [file];
}

function filesImportedIn(root: string, source: string) {
  return [...source.matchAll(importOfAScriptIn(root))].flatMap(
    ([, folder, name]) =>
      fileOfTheRepository(root, join(root, folder ?? "", `${name}.ts`)),
  );
}

function filesStartedIn(root: string, file: string, source: string) {
  const folder = join(root, dirname(file));
  return [
    ...[...source.matchAll(startByAnAddress)].flatMap(([, address]) =>
      fileOfTheRepository(root, join(folder, address ?? "")),
    ),
    ...[...source.matchAll(startByAJoinedPath)].flatMap(([, parts]) =>
      fileOfTheRepository(
        root,
        join(
          folder,
          ...[...(parts ?? "").matchAll(partOfAJoinedPath)].map(
            ([, part]) => part ?? "",
          ),
        ),
      ),
    ),
  ];
}

function filesNamedInSource(root: string, file: string, source: string) {
  return [
    ...filesImportedIn(root, source),
    ...filesStartedIn(root, file, source),
  ];
}

function filesNamedInAnotherFile(root: string, file: string, text: string) {
  const folder = join(root, dirname(file));
  return [...text.matchAll(pathOfAScriptInAFile)].flatMap(([, path]) =>
    fileOfTheRepository(root, join(folder, path ?? "")),
  );
}

function filesNamedIn(root: string, file: string) {
  const text = readFileSync(join(root, file), "utf8");
  if (file.endsWith(".ts")) return filesNamedInSource(root, file, text);
  return filesNamedInAnotherFile(root, file, text);
}

function filesWalkedFrom(first: string[], next: (file: string) => string[]) {
  const walked = new Set(first);
  for (const file of walked) {
    for (const found of next(file)) {
      walked.add(found);
    }
  }
  return walked;
}

export function filesReachedBy(root: string, testFile: string) {
  return filesWalkedFrom(filesNamedIn(root, testFile), (file) =>
    filesNamedIn(root, file),
  );
}

export function filesStartedBy(root: string, testFile: string) {
  const sourceOf = (file: string) => readFileSync(join(root, file), "utf8");
  const importing = filesWalkedFrom([testFile], (file) =>
    filesImportedIn(root, sourceOf(file)),
  );
  return new Set(
    [...importing].flatMap((file) =>
      filesStartedIn(root, file, sourceOf(file)),
    ),
  );
}

export function isATestFile(path: string) {
  return path.endsWith(ENDING_OF_A_TEST);
}

export function isATestFileInItsPlace(path: string) {
  return (
    isATestFile(path) &&
    FOLDERS_OF_THE_TESTS.some((folder) => path.startsWith(`${folder}/`))
  );
}

export function testFilesOutOfPlaceIn(root: string) {
  return trackedFilesIn(root)
    .map(({ path }) => path)
    .filter((path) => isATestFile(path) && !isATestFileInItsPlace(path))
    .toSorted();
}

export function testFilesIn(root: string) {
  return globSync(TEST_FILES, { cwd: root }).toSorted();
}

export function filesOfPatterns(root: string, patterns: string[]) {
  return globSync(
    patterns.map((pattern) => normalize(pattern)),
    { cwd: root },
  ).toSorted();
}
