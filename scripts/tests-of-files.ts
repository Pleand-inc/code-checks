import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";

import * as z from "zod";

const TEST_FILES = ["lint/**/*.test.ts", "scripts/**/*.test.ts"];

const manifest = z.object({ name: z.string() });

function importOfAScriptIn(root: string) {
  const { name } = manifest.parse(
    JSON.parse(readFileSync(join(root, "package.json"), "utf8")),
  );
  return new RegExp(`["']${RegExp.escape(name)}/scripts/([\\w-]+)["']`, "g");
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

function filesNamedInSource(root: string, file: string, source: string) {
  const folder = join(root, dirname(file));
  return [
    ...[...source.matchAll(importOfAScriptIn(root))].flatMap(([, name]) =>
      fileOfTheRepository(root, join(root, "scripts", `${name}.ts`)),
    ),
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

export function filesReachedBy(root: string, testFile: string) {
  const reached = new Set<string>();
  const waiting = filesNamedIn(root, testFile);
  for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
    if (reached.has(file)) continue;
    reached.add(file);
    waiting.push(...filesNamedIn(root, file));
  }
  return reached;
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

export function testFilesOf(root: string, mutatedPatterns: string[]) {
  const testFiles = testFilesIn(root);
  const mutatedFiles = filesOfPatterns(root, mutatedPatterns).filter(
    (file) => !testFiles.includes(file),
  );
  const reachedByEach = testFiles.map((testFile) => ({
    testFile,
    reached: [...filesReachedBy(root, testFile)],
  }));
  const reachedBySomeTest = (file: string) =>
    reachedByEach.some(({ reached }) => reached.includes(file));
  if (mutatedFiles.length === 0 || !mutatedFiles.every(reachedBySomeTest))
    return testFiles;
  return reachedByEach
    .filter(
      ({ reached }) =>
        reached.some((file) => mutatedFiles.includes(file)) ||
        !reached.some((file) => file.endsWith(".ts")),
    )
    .map(({ testFile }) => testFile);
}
