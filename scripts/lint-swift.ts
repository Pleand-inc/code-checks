import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { refusedFormsOfSwift } from "code-checks/scripts/swift-text";

const settings = join(import.meta.dirname, "..", "swift", "swift-format.json");

const FLAGS_OF_THE_COMPILER = [
  "-typecheck",
  "-swift-version",
  "6",
  "-warnings-as-errors",
  "-strict-memory-safety",
];

const { values: options } = parseArgs({
  options: { sources: { type: "string" }, target: { type: "string" } },
});

function swiftFilesNotIgnoredIn(folder: string) {
  const listing = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: folder, encoding: "utf8" },
  );
  if (listing.status !== 0) {
    throw new Error(`git ls-files failed\n${listing.stderr}`);
  }
  return listing.stdout
    .split("\0")
    .filter((file) => file.endsWith(".swift") && existsSync(join(folder, file)))
    .toSorted();
}

function statusOf(name: string, words: string[], folder: string) {
  const [program, ...first] = name.split(" ");
  const run = spawnSync(program, [...first, ...words], {
    cwd: folder,
    stdio: "inherit",
  });
  if (run.error !== undefined) {
    throw new Error(`${name} was not found\n${run.error.message}`);
  }
  return run.status;
}

function faultsOfTheTextOf(files: string[], folder: string) {
  return files.flatMap((file) =>
    refusedFormsOfSwift(readFileSync(join(folder, file), "utf8"), file).map(
      ({ line, form }) => `${file}:${line}: ${form}`,
    ),
  );
}

function statusOfTheLintOf(folder: string) {
  const files = swiftFilesNotIgnoredIn(folder);
  if (files.length === 0) {
    throw new Error("the folder holds no Swift file");
  }
  const target =
    options.target === undefined ? [] : ["-target", options.target];
  const statuses = [
    statusOf("swiftc", [...FLAGS_OF_THE_COMPILER, ...target, ...files], folder),
    statusOf(
      "swift format",
      ["lint", "--strict", "--configuration", settings, ...files],
      folder,
    ),
  ];
  const faults = faultsOfTheTextOf(files, folder);
  if (faults.length > 0) {
    console.log(faults.join("\n"));
  }
  return statuses.every((status) => status === 0) && faults.length === 0
    ? 0
    : 1;
}

try {
  if (options.sources === undefined) {
    throw new Error("the folder of the sources was not given");
  }
  process.exitCode = statusOfTheLintOf(options.sources);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
