import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { refusedFormsOfScheme } from "code-checks/scripts/scheme-text";
import { plain } from "code-checks/values/kind";

function folderOfTheSources() {
  const { sources } = parseArgs({
    options: { sources: { type: "string" } },
  }).values;
  if (sources === undefined) {
    throw new Error("the folder of the sources was not given");
  }
  if (statSync(sources, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error("the folder of the sources was not found");
  }
  return sources;
}

function schemeFilesNotIgnoredIn(folder: string) {
  const listing = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: folder, encoding: "utf8" },
  );
  if (listing.status !== 0) {
    throw new Error(`git ls-files failed\n${listing.stderr}`);
  }
  const files = listing.stdout
    .split("\0")
    .filter((file) => file.endsWith(".scm") && existsSync(join(folder, file)))
    .toSorted();
  if (files.length === 0) {
    throw new Error("the folder holds no Scheme file");
  }
  return files;
}

function faultsIn(folder: string) {
  return schemeFilesNotIgnoredIn(folder).flatMap((file) =>
    refusedFormsOfScheme(readFileSync(join(folder, file), "utf8")).map(
      ({ line, form }) => `${file}:${plain(line)}: ${form}` as const,
    ),
  );
}

try {
  const faults = faultsIn(folderOfTheSources());
  if (faults.length > 0) {
    console.log(faults.join("\n"));
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
