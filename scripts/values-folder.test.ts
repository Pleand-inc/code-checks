import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { testFilesIn } from "code-checks/scripts/tests-of-files";
import { trackedFilesIn } from "code-checks/scripts/tracked-files";

interface FileOfTheKinds {
  name: string;
  text: string;
}

const codeChecks = join(import.meta.dirname, "..");
const folder = "values/";
const sources = [
  "kind",
  "sets",
  "places",
  "hours",
  "text",
  "time",
  "processes",
  "git",
  "day",
  "http",
  "sizes",
  "zones",
];
const namedModule =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

function staysInTheFolder(module: string) {
  return module.startsWith(`code-checks/${folder}`);
}

function faultsOfImports(files: FileOfTheKinds[]) {
  return files.flatMap(({ name, text }) =>
    Array.from(text.matchAll(namedModule), ([, module]) => module ?? "")
      .filter((module) => !staysInTheFolder(module))
      .map((module) => `${name}: ${module}` as const),
  );
}

const tracked = trackedFilesIn(codeChecks)
  .map(({ path }) => path)
  .filter((path) => path.startsWith(folder))
  .toSorted();

const files = tracked.map((path) => ({
  name: path,
  text: readFileSync(join(codeChecks, path), "utf8"),
}));

test("the folder values/ of code-checks holds the twelve files of the kinds and no other file", () => {
  assert.deepEqual(
    tracked,
    sources.map((source) => `${folder}${source}.ts` as const).toSorted(),
  );
});

test("each of the twelve files of values/ has a test file under scripts/ that is named after it", () => {
  const tests = testFilesIn(codeChecks);
  assert.deepEqual(
    sources.filter(
      (source) => !tests.includes(`scripts/values-${source}.test.ts`),
    ),
    [],
  );
});

test("no file of values/ as committed names a module outside the folder", () => {
  assert.deepEqual([files.length >= 12, faultsOfImports(files)], [true, []]);
});

test("a file that imports zod, one that exports a name from zod, one that calls import of zod, one that imports a module of Node.js and one that imports by a relative path are each named with the module", () => {
  assert.deepEqual(
    faultsOfImports([
      { name: "values/kind.ts", text: 'import * as z from "zod";' },
      { name: "values/sets.ts", text: 'export { z } from "zod";' },
      { name: "values/places.ts", text: 'const z = await import("zod");' },
      { name: "values/hours.ts", text: 'import { join } from "node:path";' },
      { name: "values/kind.ts", text: 'import type { SetOf } from "./sets";' },
      { name: "values/sets.ts", text: 'import "code-checks/scripts/a";' },
    ]),
    [
      "values/kind.ts: zod",
      "values/sets.ts: zod",
      "values/places.ts: zod",
      "values/hours.ts: node:path",
      "values/kind.ts: ./sets",
      "values/sets.ts: code-checks/scripts/a",
    ],
  );
});

test("a file that imports a file of values/ by the name of the package, a type among them, is not named", () => {
  assert.deepEqual(
    faultsOfImports([
      {
        name: "values/kind.ts",
        text: 'import type { SetOf } from "code-checks/values/sets";',
      },
      {
        name: "values/places.ts",
        text: 'import { kindOf } from "code-checks/values/kind";',
      },
    ]),
    [],
  );
});
