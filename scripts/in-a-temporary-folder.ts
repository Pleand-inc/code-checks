import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const [givenCommand, ...givenWords] = process.argv.slice(2);

function runInAFolder(command: string, words: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "code-checks-folder-of-a-run-"));
  function removeTheFolder() {
    rmSync(folder, { recursive: true, force: true });
  }
  function endWithoutTheCommand(error: unknown) {
    removeTheFolder();
    console.error(`${command}: ${String(error)}`);
    process.exitCode = 1;
  }
  function startTheCommand() {
    for (const signal of SIGNALS_PASSED_ON) {
      process.on(signal, () => {
        started.kill(signal);
      });
    }
    const started = spawn(command, words, {
      stdio: "inherit",
      env: { ...process.env, TMPDIR: folder },
    });
    started.on("error", endWithoutTheCommand);
    started.on("exit", (status) => {
      removeTheFolder();
      process.exitCode = status ?? 1;
    });
  }
  try {
    startTheCommand();
  } catch (error) {
    endWithoutTheCommand(error);
  }
}

if (givenCommand === undefined) {
  console.error(
    "usage: node scripts/in-a-temporary-folder.ts <command> [words]",
  );
  process.exitCode = 1;
} else {
  runInAFolder(givenCommand, givenWords);
}
