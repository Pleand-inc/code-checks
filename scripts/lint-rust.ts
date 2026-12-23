import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { textsToPrintFrom } from "code-checks/scripts/clippy-messages";
import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
import {
  argumentsOfTheLevels,
  settingsOfItsOwnIn,
} from "code-checks/scripts/rust-settings";
import { refusedFormsOfRust } from "code-checks/scripts/rust-text";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";
import { plain } from "code-checks/values/kind";

const settings = join(import.meta.dirname, "..", "rust");

const FILE_THAT_MAY_HOLD_A_FAULT = /\.rs|\.toml|\.cargo\//;
const SETTINGS_FOLDER_OF_CARGO_ABOVE = "../.cargo/";
const EVERY_SETTINGS_FOLDER_OF_CARGO = ":(top,glob)**/.cargo/**";
const LINT_OF_AN_INDEX = "clippy::indexing_slicing";

const { values: options } = parseArgs({
  options: {
    "manifest-path": { type: "string" },
    "allow-index": { type: "boolean" },
  },
});

const variablesOfCargo = variablesWithoutThoseOfACommandOfGit();

function manifestOfTheWorkspace() {
  const named = options["manifest-path"];
  const located = spawnSync(
    "cargo",
    [
      "locate-project",
      "--workspace",
      "--message-format",
      "plain",
      ...(named === undefined ? [] : ["--manifest-path", named]),
    ],
    {
      encoding: "utf8",
      env: variablesOfCargo,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  if (located.error !== undefined) {
    throw new Error(`cargo was not found\n${located.error.message}`);
  }
  return located.status === 0 ? located.stdout.trim() : undefined;
}

function isRead(file: string) {
  return file.startsWith("../")
    ? file.includes(SETTINGS_FOLDER_OF_CARGO_ABOVE)
    : FILE_THAT_MAY_HOLD_A_FAULT.test(file);
}

function filesReadFor(folder: string) {
  return filesNotIgnoredIn(folder, [
    ".",
    EVERY_SETTINGS_FOLDER_OF_CARGO,
  ]).filter(isRead);
}

function faultsOf(file: string, text: string) {
  if (!file.endsWith(".rs")) {
    return settingsOfItsOwnIn(file, text);
  }
  return refusedFormsOfRust(text).map(
    ({ line, form }) => `${file}:${plain(line)}: ${form}` as const,
  );
}

function faultsOfTheTextFor(folder: string) {
  return filesReadFor(folder).flatMap((file) =>
    faultsOf(file, readFileSync(join(folder, file), "utf8")),
  );
}

function runOfClippyOn(manifest: string) {
  const { status, stdout } = spawnSync(
    "cargo",
    [
      "clippy",
      "--quiet",
      "--workspace",
      "--all-targets",
      "--message-format",
      "json",
      "--manifest-path",
      manifest,
      "--",
      ...argumentsOfTheLevels(
        readFileSync(join(settings, "lints.json"), "utf8"),
        options["allow-index"] === true ? LINT_OF_AN_INDEX : undefined,
      ),
    ],
    {
      encoding: "utf8",
      env: { ...variablesOfCargo, CLIPPY_CONF_DIR: settings },
      maxBuffer: Infinity,
      stdio: ["inherit", "pipe", "inherit"],
    },
  );
  return { status, messages: textsToPrintFrom(stdout) };
}

function statusOfTheLintOf(manifest: string) {
  const { status, messages } = runOfClippyOn(manifest);
  process.stderr.write(messages.join(""));
  const faults = faultsOfTheTextFor(dirname(manifest));
  if (faults.length > 0) {
    console.log(faults.join("\n"));
  }
  return status === 0 && messages.length === 0 && faults.length === 0 ? 0 : 1;
}

try {
  const manifest = manifestOfTheWorkspace();
  process.exitCode = manifest === undefined ? 1 : statusOfTheLintOf(manifest);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
