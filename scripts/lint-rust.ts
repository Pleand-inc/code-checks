import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import {
  argumentsOfTheLevels,
  settingsOfItsOwnIn,
} from "code-checks/scripts/rust-settings";
import { refusedFormsOfRust } from "code-checks/scripts/rust-text";

const settings = join(import.meta.dirname, "..", "rust");

const FILE_THAT_IS_READ = /\.(?:rs|toml)$|(?:^|\/)\.cargo\//;

const { values: options } = parseArgs({
  options: { "manifest-path": { type: "string" } },
});

function folderOfTheManifest() {
  const manifest = options["manifest-path"];
  return manifest === undefined ? process.cwd() : dirname(resolve(manifest));
}

function filesNotIgnoredIn(folder: string) {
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
    .filter((file) => FILE_THAT_IS_READ.test(file))
    .filter((file) => existsSync(join(folder, file)))
    .toSorted();
}

function faultsOf(file: string, text: string) {
  if (!file.endsWith(".rs")) {
    return settingsOfItsOwnIn(file, text);
  }
  return refusedFormsOfRust(text).map(
    ({ line, form }) => `${file}:${line}: ${form}`,
  );
}

function faultsOfTheTextIn(folder: string) {
  return filesNotIgnoredIn(folder).flatMap((file) =>
    faultsOf(file, readFileSync(join(folder, file), "utf8")),
  );
}

function statusOfClippy() {
  const manifest = options["manifest-path"];
  const clippy = spawnSync(
    "cargo",
    [
      "clippy",
      "--quiet",
      "--workspace",
      "--all-targets",
      ...(manifest === undefined ? [] : ["--manifest-path", manifest]),
      "--",
      ...argumentsOfTheLevels(
        readFileSync(join(settings, "lints.json"), "utf8"),
      ),
    ],
    { stdio: "inherit", env: { ...process.env, CLIPPY_CONF_DIR: settings } },
  );
  if (clippy.error !== undefined) {
    throw new Error(`cargo was not found\n${clippy.error.message}`);
  }
  return clippy.status;
}

function run() {
  const status = statusOfClippy();
  const faults = faultsOfTheTextIn(folderOfTheManifest());
  if (faults.length > 0) {
    console.log(faults.join("\n"));
  }
  if (status !== 0 || faults.length > 0) {
    process.exitCode = 1;
  }
}

try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
