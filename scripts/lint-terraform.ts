import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { resourcesIn } from "code-checks/scripts/terraform-resources";
import { refusedFormsOfTerraform } from "code-checks/scripts/terraform-text";
import { filesNotIgnoredIn } from "code-checks/scripts/tracked-files";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const settings = join(import.meta.dirname, "..", "terraform", "resources.json");

const FILES_OF_THE_FORM = [".tf", ".tfvars", ".tftest.hcl"];
const FILES_OF_THE_TEXT = [".tf", ".tftest.hcl"];
const FILES_IN_JSON = [".tf.json", ".tftest.json"];

function folderOfTheSources() {
  try {
    return parseArgs({ options: { sources: { type: "string" } } }).values
      .sources;
  } catch {
    return undefined;
  }
}

function filesOfTheSourcesIn(folder: string) {
  if (statSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error("the folder of the sources was not found");
  }
  return filesNotIgnoredIn(folder);
}

function endingIn(files: string[], endings: string[]) {
  return files.filter((file) =>
    endings.some((ending) => file.endsWith(ending)),
  );
}

const variablesOfTerraform = variablesWithoutThoseOfACommandOfGit();

function refuseToStartWithoutTerraform() {
  if (
    spawnSync("terraform", ["version"], { env: variablesOfTerraform })
      .status !== 0
  ) {
    throw new Error("terraform was not found");
  }
}

function statusOfTerraform(words: string[], folder: string, data: string) {
  return spawnSync("terraform", words, {
    cwd: folder,
    stdio: "inherit",
    env: { ...variablesOfTerraform, TF_DATA_DIR: data },
  }).status;
}

function statusOfTheInitAndTheValidation(folder: string) {
  const data = mkdtempSync(join(tmpdir(), "lint-terraform-"));
  try {
    const init = statusOfTerraform(
      ["init", "-backend=false", "-input=false", "-lockfile=readonly"],
      folder,
      data,
    );
    return init === 0 ? statusOfTerraform(["validate"], folder, data) : init;
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

function faultsOfTheTextOf(files: string[], folder: string) {
  return [
    ...endingIn(files, FILES_IN_JSON).map(
      (file) => `${file}: a Terraform file in JSON` as const,
    ),
    ...refusedFormsOfTerraform(
      endingIn(files, FILES_OF_THE_TEXT).map((path) => ({
        path,
        text: readFileSync(join(folder, path), "utf8"),
      })),
      resourcesIn(readFileSync(settings, "utf8")),
    ),
  ];
}

function statusOfTheLintOf(folder: string) {
  refuseToStartWithoutTerraform();
  const files = filesOfTheSourcesIn(folder);
  if (endingIn(files, [".tf"]).length === 0) {
    throw new Error("the folder holds no .tf file");
  }
  const statuses = [
    spawnSync(
      "terraform",
      ["fmt", "-check", ...endingIn(files, FILES_OF_THE_FORM)],
      { cwd: folder, env: variablesOfTerraform, stdio: "inherit" },
    ).status,
    statusOfTheInitAndTheValidation(folder),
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
  const folder = folderOfTheSources();
  if (folder === undefined) {
    throw new Error("the folder of the sources was not given");
  }
  process.exitCode = statusOfTheLintOf(folder);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
