import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { narrowedNamesIn } from "code-checks/scripts/lines-of-the-branch";
import {
  argumentsWithTheNames,
  commandOf,
  givenNamesOf,
  mutatedFilesOf,
  strykerConfiguration,
  survivorsAskedIn,
} from "code-checks/scripts/mutate-arguments";
import {
  holdsASurvivor,
  reportIn,
  survivorsIn,
} from "code-checks/scripts/mutation-survivors";
import { testFilesOf } from "code-checks/scripts/tests-of-files";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const USAGE =
  "usage: pnpm run mutate [--mutate <files> | --survivors] [options of StrykerJS]";

const RUN_OF_THE_SURVIVORS = "pnpm run mutate --survivors";

const root = process.cwd();

function commandOfTheCheck(argumentsOfStryker: string[]) {
  const { command } = strykerConfiguration.parse(
    JSON.parse(readFileSync(join(root, "stryker.config.json"), "utf8")),
  ).commandRunner;
  const testFiles = testFilesOf(root, mutatedFilesOf(argumentsOfStryker) ?? []);
  console.log(
    `The tests of this check, ${testFiles.length}:\n${testFiles.join("\n")}`,
  );
  return commandOf(command, testFiles);
}

function survivorsRemain() {
  try {
    return holdsASurvivor(reportIn(root));
  } catch {
    return false;
  }
}

function startStrykerWith(argumentsOfStryker: string[]) {
  const stryker = spawn(
    join(import.meta.dirname, "..", "node_modules", ".bin", "stryker"),
    [
      "run",
      ...argumentsOfStryker,
      "--commandRunner.command",
      commandOfTheCheck(argumentsOfStryker),
    ],
    { stdio: "inherit" },
  );
  for (const signal of SIGNALS_PASSED_ON) {
    process.on(signal, () => {
      stryker.kill(signal);
    });
  }
  stryker.on("error", (error) => {
    console.error(`stryker: ${error.message}`);
    process.exitCode = 2;
  });
  stryker.on("exit", (status) => {
    process.exitCode = status ?? 1;
    if (status === 0 && survivorsRemain()) {
      console.log(RUN_OF_THE_SURVIVORS);
    }
  });
}

function startOnTheSurvivors(callerArguments: string[]) {
  if (givenNamesOf(callerArguments) !== undefined) {
    throw new Error(`--survivors takes the place of --mutate\n${USAGE}`);
  }
  const { names, gone } = survivorsIn(root, reportIn(root));
  for (const path of gone) {
    console.log(`gone since the report: ${path}`);
  }
  if (names.length === 0) {
    console.log(
      "no mutant of the report survived, had no test or ran out of time",
    );
    return;
  }
  startStrykerWith(
    argumentsWithTheNames(callerArguments, narrowedNamesIn(root, names)),
  );
}

function startTheCheck(callerArguments: string[]) {
  if (survivorsAskedIn(callerArguments)) {
    startOnTheSurvivors(callerArguments);
    return;
  }
  startStrykerWith(
    argumentsWithTheNames(
      callerArguments,
      narrowedNamesIn(root, givenNamesOf(callerArguments) ?? []),
    ),
  );
}

try {
  startTheCheck(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
