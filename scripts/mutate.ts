import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  commandOf,
  mutatedFilesOf,
  strykerConfiguration,
} from "code-checks/scripts/mutate-arguments";
import { testFilesOf } from "code-checks/scripts/tests-of-files";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const root = process.cwd();

function commandOfTheCheck(callerArguments: string[]) {
  const { command } = strykerConfiguration.parse(
    JSON.parse(readFileSync(join(root, "stryker.config.json"), "utf8")),
  ).commandRunner;
  const testFiles = testFilesOf(root, mutatedFilesOf(callerArguments) ?? []);
  console.log(
    `The tests of this check, ${testFiles.length}:\n${testFiles.join("\n")}`,
  );
  return commandOf(command, testFiles);
}

function startStrykerWith(callerArguments: string[], command: string) {
  const stryker = spawn(
    join(import.meta.dirname, "..", "node_modules", ".bin", "stryker"),
    ["run", ...callerArguments, "--commandRunner.command", command],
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
  });
}

const callerArguments = process.argv.slice(2);
try {
  startStrykerWith(callerArguments, commandOfTheCheck(callerArguments));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
