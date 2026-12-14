import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { type Entry, entryForm } from "code-checks/parts/forms";
import type { Part } from "code-checks/scripts/mutation-facts";
import { filesReachedBy } from "code-checks/scripts/tests-of-files";
import * as z from "zod";

export const FOLDER_OF_THE_RECORDS = "reports/mutation/runs";

const FILES_THAT_EVERY_PART_WATCHES = ["stryker.config.json", "package.json"];

const PACKAGE_OF_STRYKER = "node_modules/@stryker-mutator/core/package.json";

export const recordOfARun = z.object({
  path: z.string(),
  commit: z.string(),
  node: z.string(),
  stryker: z.string(),
  hashes: z.record(z.string(), z.string()),
  stays: entryForm.shape.stays,
});

export type RecordOfARun = z.infer<typeof recordOfARun>;

type Versions = Pick<RecordOfARun, "node" | "stryker">;

const packageWithAVersion = z.object({ version: z.string() });

function parsedIn<Read>(file: string, form: z.ZodType<Read>) {
  try {
    return form.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return undefined;
  }
}

function fileOfTheRecord(root: string, path: string) {
  return join(root, FOLDER_OF_THE_RECORDS, `${path}.json`);
}

function recordOf(root: string, { path, stays }: Entry) {
  const kept = parsedIn(fileOfTheRecord(root, path), recordOfARun);
  return kept !== undefined && isDeepStrictEqual(kept.stays, stays)
    ? kept
    : undefined;
}

export function keepRecordIn(root: string, record: RecordOfARun) {
  const file = fileOfTheRecord(root, record.path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(record, undefined, 2)}\n`);
}

export function versionsIn(root: string) {
  const stryker = parsedIn(join(root, PACKAGE_OF_STRYKER), packageWithAVersion);
  if (stryker === undefined) {
    throw new Error(`no version of StrykerJS in ${PACKAGE_OF_STRYKER}`);
  }
  return {
    node: process.version,
    stryker: stryker.version,
  } satisfies Versions;
}

export function commitIn(root: string) {
  const run = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  });
  if (run.status !== 0) {
    throw new Error(`git rev-parse HEAD: ${run.stderr.trim()}`);
  }
  return run.stdout.trim();
}

export function watchedFilesOf(root: string, entry: Entry) {
  return [
    ...new Set([
      entry.path,
      ...entry.owns,
      ...filesReachedBy(root, entry.path),
      ...FILES_THAT_EVERY_PART_WATCHES,
    ]),
  ]
    .filter((file) => existsSync(join(root, file)))
    .toSorted();
}

function hashesOf(root: string, files: string[]) {
  return Object.fromEntries(
    files.map((file) => [
      file,
      createHash("sha256")
        .update(readFileSync(join(root, file)))
        .digest("hex"),
    ]),
  );
}

function watchedOf(
  record: RecordOfARun | undefined,
  hashes: RecordOfARun["hashes"],
) {
  return record !== undefined && isDeepStrictEqual(record.hashes, hashes)
    ? "unchanged"
    : "changed";
}

function versionsOf(record: RecordOfARun | undefined, now: Versions) {
  return record?.node === now.node && record.stryker === now.stryker
    ? "same"
    : "different";
}

export function standingOf(root: string, entry: Entry, now: Versions) {
  const record = recordOf(root, entry);
  const hashes = hashesOf(root, watchedFilesOf(root, entry));
  return {
    record,
    hashes,
    part: {
      path: entry.path,
      owns: entry.owns,
      record: record === undefined ? "none" : "one",
      watched: watchedOf(record, hashes),
      versions: versionsOf(record, now),
    } satisfies Part,
  };
}
