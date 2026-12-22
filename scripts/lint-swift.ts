import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { refusedFormsOfSwift } from "code-checks/scripts/swift-text";
import { plain } from "code-checks/values/kind";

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
  if (statSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error("the folder of the sources was not found");
  }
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

const TOOLS = ["swiftc", "swift format"];

function refuseToStartWithout(tool: string) {
  const [program, ...first] = tool.split(" ");
  const version = spawnSync(program, [...first, "--version"]);
  if (version.status !== 0) {
    throw new Error(`${tool} was not found`);
  }
}

function statusOf(tool: string, words: string[], folder: string) {
  const [program, ...first] = tool.split(" ");
  return spawnSync(program, [...first, ...words], {
    cwd: folder,
    stdio: "inherit",
  }).status;
}

function faultsOfTheTextOf(files: string[], folder: string) {
  return files.flatMap((file) =>
    refusedFormsOfSwift(readFileSync(join(folder, file), "utf8"), file).map(
      ({ line, form }) => `${file}:${plain(line)}: ${form}` as const,
    ),
  );
}

function statusOfTheLintOf(folder: string) {
  const files = swiftFilesNotIgnoredIn(folder);
  if (files.length === 0) {
    throw new Error("the folder holds no Swift file");
  }
  TOOLS.forEach(refuseToStartWithout);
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
