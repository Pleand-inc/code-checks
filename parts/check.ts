import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { entryForm, kindForm } from "code-checks/parts/forms";
import type { Entry, Kind } from "code-checks/parts/forms";
import { kinds as kindsOfCodeChecks } from "code-checks/parts/kinds";
import {
  ENTRIES_FILE,
  entryOf,
  entryRowsIn,
  kindOf,
  KINDS_FILE,
  principlesIn,
} from "code-checks/parts/read";
import {
  type CountOfPaths,
  countOfPaths,
} from "code-checks/scripts/kinds-of-numbers";
import { mergeBaseIn } from "code-checks/scripts/lines-of-the-branch";
import {
  filesReachedBy,
  filesStartedBy,
  isATestFileInItsPlace,
  testFilesIn,
} from "code-checks/scripts/tests-of-files";
import { plain } from "code-checks/values/kind";
import { type Place, place } from "code-checks/values/places";
import * as z from "zod";

const CODE_FILE = /^(?:scripts|lint|hooks|parts)\/.+\.ts$/;
const FILE_OF_THE_LIST = /^parts\/entries\//;
const IMPORT_OF_THE_LIST = /["'][^"'\s]+\/parts\/(?:entries\/[^"']*|kinds)["']/;
const START_BY_NODE = /(?<=\bnode\s+"?)[^\s"]+\.ts/g;
const PATH_OF_A_SUBMODULE = /^\s*path\s*=\s*(.*\S)/gm;
const ROOT_OF_A_COMMAND = /(?:\$CLAUDE_PROJECT_DIR|\$\{CLAUDE_PLUGIN_ROOT\})\//;

const packageForm = z.object({
  scripts: z.record(z.string(), z.string()).default({}),
});
const commandForm = z.object({ command: z.string() });
const settingsForm = z.object({
  hooks: z
    .record(
      z.string(),
      z.array(
        z.object({
          hooks: z.array(z.unknown()),
        }),
      ),
    )
    .default({}),
});

function rowsOfForm<Row>(rows: unknown[], form: z.ZodType<Row>) {
  return rows.flatMap((row) => {
    const parsed = form.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

function faultsOfForm(
  rows: unknown[],
  form: z.ZodType,
  labelOf: (row: unknown, where: Place) => string,
) {
  return rows.flatMap((row, index) => {
    const parsed = form.safeParse(row);
    if (parsed.success) {
      return [];
    }
    return parsed.error.issues.map((issue) =>
      [labelOf(row, place.of(index)), ...issue.path, issue.message].join(": "),
    );
  });
}

function labelOfAnEntry(row: unknown, where: Place) {
  const named = z.object({ path: z.string().min(1) }).safeParse(row);
  return named.success
    ? named.data.path
    : (`entry ${plain(where) + 1}` as const);
}

function labelOfAKind(row: unknown, where: Place) {
  const named = z.object({ number: z.string().min(1) }).safeParse(row);
  return `kind ${named.success ? named.data.number : plain(where) + 1}` as const;
}

function countOf<Value>(values: Value[], value: Value) {
  return values.filter((other) => other === value).length;
}

function faultsOfFaces(rows: unknown[]) {
  return faultsOfForm(rows, entryForm, labelOfAnEntry).map(
    (fault) => `${ENTRIES_FILE}: ${fault}` as const,
  );
}

function isAFileIn(root: string, path: string) {
  const file = join(root, path);
  return existsSync(file) && statSync(file).isFile();
}

function faultOfAFile(root: string, path: string) {
  if (!existsSync(join(root, path))) {
    return [`${ENTRIES_FILE}: ${path}: no such file`];
  }
  if (!isAFileIn(root, path)) {
    return [`${ENTRIES_FILE}: ${path}: not a file`];
  }
  return [];
}

function faultsOfFiles(root: string, entries: Entry[]) {
  const paths = entries.map(({ path }) => path);
  return [
    ...paths.flatMap((path) => faultOfAFile(root, path)),
    ...[...new Set(paths)]
      .filter((path) => countOf(paths, path) > 1)
      .map(
        (path) =>
          `${ENTRIES_FILE}: ${path}: ${countOf(paths, path)} entries name this path` as const,
      ),
  ];
}

interface RunInOrder {
  where: Place;
  path: string;
  length: CountOfPaths;
}

function longestRunsInOrderFrom(paths: string[]) {
  return paths
    .reduceRight((below, path, index) => {
      const lengths = below
        .filter((run) => path <= run.path)
        .map(({ length }) => plain(length));
      below.push({
        where: place.of(index),
        path,
        length: countOfPaths.of(1 + Math.max(0, ...lengths)),
      });
      return below;
    }, new Array<RunInOrder>())
    .toReversed();
}

function placesThatStay(paths: string[]) {
  const runs = longestRunsInOrderFrom(paths);
  const longest = Math.max(...runs.map(({ length }) => plain(length)));
  return runs
    .reduce((staying, run) => {
      if (plain(run.length) === longest - staying.length) {
        staying.push(run);
      }
      return staying;
    }, new Array<RunInOrder>())
    .map(({ where }) => where);
}

function placeOf(path: string, paths: string[]) {
  const smaller = paths.filter((other) => other < path).toSorted();
  if (smaller.length === 0) {
    const greater = paths.filter((other) => other > path).toSorted();
    return `it goes first, before ${greater[0]}` as const;
  }
  return `it goes right after ${smaller.at(-1)}` as const;
}

function faultsOfTheOrder(entries: Entry[]) {
  const paths = entries.map(({ path }) => path);
  const staying = new Set(placesThatStay(paths));
  return paths
    .filter((_, index) => !staying.has(place.of(index)))
    .toSorted()
    .map(
      (path) =>
        `${ENTRIES_FILE}: ${path}: out of the order of the paths; ${placeOf(path, paths)}` as const,
    );
}

function faultsOfKinds(rows: unknown[], entries: Entry[]) {
  const kinds = rowsOfForm(rows, kindForm);
  const numbers = kinds.map(({ number }) => number);
  return [
    ...faultsOfForm(rows, kindForm, labelOfAKind).map(
      (fault) => `${KINDS_FILE}: ${fault}` as const,
    ),
    ...[...new Set(numbers)]
      .filter((number) => countOf(numbers, number) > 1)
      .map(
        (number) =>
          `${KINDS_FILE}: ${number}: ${countOf(numbers, number)} kinds have this number` as const,
      ),
    ...entries.flatMap(({ path, stays }) =>
      stays
        .filter(({ kind }) => kindOf(kind, kinds) === undefined)
        .map(
          ({ kind }) =>
            `${ENTRIES_FILE}: ${path}: stays: ${kind} is not a kind of ${KINDS_FILE}` as const,
        ),
    ),
  ];
}

function submodulesIn(root: string) {
  const file = join(root, ".gitmodules");
  if (!existsSync(file)) {
    return [];
  }
  return Array.from(
    readFileSync(file).toString().matchAll(PATH_OF_A_SUBMODULE),
    ([, path]) => path,
  );
}

function faultsOfImports(root: string) {
  return globSync("**/*.ts", {
    cwd: root,
    exclude: ["node_modules", ".stryker-tmp", "parts", ...submodulesIn(root)],
  })
    .toSorted()
    .filter((file) =>
      IMPORT_OF_THE_LIST.test(readFileSync(join(root, file)).toString()),
    )
    .map(
      (file) =>
        `${file}: imports a file of parts/ by its path; read the list through code-checks/parts/read` as const,
    );
}

function gitIn(root: string, words: string[]) {
  return spawnSync("git", words, { cwd: root, encoding: "utf8" });
}

export function changedCodeFilesIn(root: string) {
  const base = mergeBaseIn(root);
  const changed = [
    ...gitIn(root, [
      "diff",
      "--name-only",
      "--no-renames",
      "--diff-filter=d",
      "--relative",
      base,
    ]).stdout.split("\n"),
    ...gitIn(root, ["ls-files", "--others", "--exclude-standard"]).stdout.split(
      "\n",
    ),
  ];
  return [...new Set(changed)]
    .filter(
      (file) =>
        CODE_FILE.test(file) &&
        !FILE_OF_THE_LIST.test(file) &&
        !isATestFileInItsPlace(file),
    )
    .toSorted();
}

function faultsOfChangedFiles(root: string, entries: Entry[]) {
  try {
    return changedCodeFilesIn(root)
      .filter((file) => entryOf(file, entries) === undefined)
      .map(
        (file) =>
          `${file}: the branch changed it, and no entry names it` as const,
      );
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

function faultOfAnOwner(root: string, path: string, owner: string) {
  if (!isATestFileInItsPlace(owner)) {
    return [`owner ${owner} is not a test file under lint/ or scripts/`];
  }
  if (!isAFileIn(root, owner)) {
    return [`owner ${owner} does not exist`];
  }
  if (!filesReachedBy(root, owner).has(path)) {
    return [`owner ${owner} does not reach it`];
  }
  return [];
}

function faultsOfOwners(root: string, entries: Entry[]) {
  return entries.flatMap(({ path, owns }) =>
    owns
      .flatMap((owner) => faultOfAnOwner(root, path, owner))
      .map((fault) => `${ENTRIES_FILE}: ${path}: ${fault}` as const),
  );
}

function jsonIn<Read>(root: string, file: string, form: z.ZodType<Read>) {
  const path = join(root, file);
  return form.parse(
    existsSync(path) ? JSON.parse(readFileSync(path).toString()) : {},
  );
}

function commandsOfTheSettings(root: string) {
  return [
    ...Object.values(jsonIn(root, "package.json", packageForm).scripts),
    ...[".claude/settings.json", "hooks/hooks.json"].flatMap((file) =>
      Object.values(jsonIn(root, file, settingsForm).hooks).flatMap((groups) =>
        groups.flatMap(({ hooks }) =>
          rowsOfForm(hooks, commandForm).map(({ command }) => command),
        ),
      ),
    ),
  ];
}

function filesStartedByTheSettings(root: string) {
  return commandsOfTheSettings(root).flatMap((command) =>
    Array.from(command.matchAll(START_BY_NODE), ([path]) =>
      path.replace(ROOT_OF_A_COMMAND, ""),
    ),
  );
}

function programsIn(root: string) {
  return new Set([
    ...testFilesIn(root).flatMap((testFile) => [
      ...filesStartedBy(root, testFile),
    ]),
    ...filesStartedByTheSettings(root),
  ]);
}

function faultsOfLayers(root: string, entries: Entry[]) {
  const programs = programsIn(root);
  return entries.flatMap(({ path, layer }) => {
    if (programs.has(path) && layer !== "E") {
      return [
        `${ENTRIES_FILE}: ${path}: layer ${layer}, and its file is of the layer E: a test or a setting starts it by its path`,
      ];
    }
    if (!programs.has(path) && layer === "E") {
      return [
        `${ENTRIES_FILE}: ${path}: layer E, and no test or setting starts its file by its path`,
      ];
    }
    return [];
  });
}

function startsIt(root: string, owner: string, path: string) {
  return isAFileIn(root, owner) && filesStartedBy(root, owner).has(path);
}

function faultsOfStarts(root: string, entries: Entry[]) {
  return entries
    .filter(({ layer }) => layer === "E")
    .filter(
      ({ path, owns }) => !owns.some((owner) => startsIt(root, owner, path)),
    )
    .map(
      ({ path }) =>
        `${ENTRIES_FILE}: ${path}: a program entry, and no owner starts it by its path` as const,
    );
}

function faultsOfStays(root: string, entries: Entry[]) {
  return entries.flatMap(({ path, stays }) => {
    const text = readFileSync(join(root, path), "utf8");
    return stays.flatMap(({ code }) => {
      const places = text.split(code).length - 1;
      if (places === 1) {
        return [];
      }
      const where =
        places === 0
          ? "the file does not hold it"
          : (`the file holds it at ${places} places` as const);
      return [
        `${ENTRIES_FILE}: ${path}: stays at ${JSON.stringify(code)}: ${where}`,
      ];
    });
  });
}

function faultsOfPrinciples(root: string, entries: Entry[], kinds: Kind[]) {
  const numbers = new Set(principlesIn(root));
  const faultsOf = (label: string, from: string[]) =>
    from
      .filter((number) => !numbers.has(number))
      .map(
        (number) =>
          `${label}: ${number} is not a principle of docs/principles.md` as const,
      );
  return [
    ...entries.flatMap(({ path, from }) =>
      faultsOf(`${ENTRIES_FILE}: ${path}`, from),
    ),
    ...kinds.flatMap(({ number, from }) =>
      faultsOf(`${KINDS_FILE}: kind ${number}`, from),
    ),
  ];
}

export async function faultsOfParts(
  root: string,
  kindRows: unknown[] = kindsOfCodeChecks,
) {
  const entryRows = await entryRowsIn(root);
  const entries = rowsOfForm(entryRows, entryForm);
  const kinds = rowsOfForm(kindRows, kindForm);
  return [
    ...faultsOfFaces(entryRows),
    ...faultsOfFiles(root, entries),
    ...faultsOfTheOrder(entries),
    ...faultsOfKinds(kindRows, entries),
    ...faultsOfImports(root),
    ...faultsOfChangedFiles(root, entries),
    ...faultsOfOwners(root, entries),
    ...faultsOfLayers(root, entries),
    ...faultsOfStarts(root, entries),
    ...faultsOfStays(
      root,
      entries.filter(({ path }) => isAFileIn(root, path)),
    ),
    ...faultsOfPrinciples(root, entries, kinds),
  ];
}
