import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
import { filesOfEachCommand } from "code-checks/scripts/files-of-each-command";
import {
  refusedFormsOfAnApp,
  refusedFormsOfSwift,
} from "code-checks/scripts/swift-text";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";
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
  options: {
    app: { type: "boolean", default: false },
    sources: { type: "string" },
    target: { type: "string" },
  },
});

function swiftFilesNotIgnoredIn(folder: string) {
  if (statSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error("the folder of the sources was not found");
  }
  return filesNotIgnoredIn(folder).filter((file) => file.endsWith(".swift"));
}

const TOOLS = options.app ? ["swift format"] : ["swiftc", "swift format"];

const refusedForms = options.app ? refusedFormsOfAnApp : refusedFormsOfSwift;

const variablesOfTheTools = variablesWithoutThoseOfACommandOfGit();

function refuseToStartWithout(tool: string) {
  const [program, ...first] = tool.split(" ");
  const version = spawnSync(program, [...first, "--version"], {
    env: variablesOfTheTools,
  });
  if (version.status !== 0) {
    throw new Error(`${tool} was not found`);
  }
}

function statusOf(tool: string, words: string[], folder: string) {
  const [program, ...first] = tool.split(" ");
  const run = spawnSync(program, [...first, ...words], {
    cwd: folder,
    env: variablesOfTheTools,
    stdio: "inherit",
  });
  if (run.error !== undefined) {
    throw new Error(`${tool} could not be started\n${run.error.message}`);
  }
  if (run.signal !== null) {
    throw new Error(`${tool} was ended by the signal ${run.signal}`);
  }
  return run.status;
}

function asAWordOfAFileOfArguments(file: string) {
  return `"${file.replaceAll(/["'\\]/g, String.raw`\$&`)}"` as const;
}

function statusOfTheCompilerWithAFileOfArguments(
  words: string[],
  files: string[],
  folder: string,
) {
  const temporary = mkdtempSync(join(tmpdir(), "lint-swift-"));
  try {
    const list = join(temporary, "files");
    writeFileSync(list, files.map(asAWordOfAFileOfArguments).join("\n"));
    return statusOf("swiftc", [...words, `@${list}`], folder);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

function statusOfTheCompilerOn(files: string[], folder: string) {
  const target =
    options.target === undefined ? [] : ["-target", options.target];
  const words = [...FLAGS_OF_THE_COMPILER, ...target];
  return filesOfEachCommand(files).length > 1
    ? statusOfTheCompilerWithAFileOfArguments(words, files, folder)
    : statusOf("swiftc", [...words, ...files], folder);
}

function statusesOfTheFormatterOn(files: string[], folder: string) {
  return filesOfEachCommand(files).map((some) =>
    statusOf(
      "swift format",
      ["lint", "--strict", "--configuration", settings, ...some],
      folder,
    ),
  );
}

function faultsOfTheTextOf(files: string[], folder: string) {
  return files.flatMap((file) =>
    refusedForms(readFileSync(join(folder, file), "utf8"), file).map(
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
  const statuses = [
    ...(options.app ? [] : [statusOfTheCompilerOn(files, folder)]),
    ...statusesOfTheFormatterOn(files, folder),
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
  if (options.app && options.target !== undefined) {
    throw new Error("--target is for the compiler, which --app does not start");
  }
  if (options.sources === undefined) {
    throw new Error("the folder of the sources was not given");
  }
  process.exitCode = statusOfTheLintOf(options.sources);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
