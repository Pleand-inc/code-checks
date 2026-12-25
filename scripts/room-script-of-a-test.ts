import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import {
  type CountOfProcesses,
  countOfProcesses,
  entryNumber,
} from "code-checks/scripts/kinds-of-numbers";
import {
  entryOfThisProcessWith,
  ledgerWith,
  programOfTheLock,
  SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import { plain } from "code-checks/values/kind";
import type { ProcessId } from "code-checks/values/processes";

const script = join(import.meta.dirname, "when-the-machine-has-room.ts");
const listing = join(import.meta.dirname, "list-the-room.ts");

const MILLISECONDS_BETWEEN_TWO_TRIES = 20;
const MILLISECONDS_OF_EVERY_TRY = 20_000;
const MILLISECONDS_OF_A_RUN = 15_000;

const startedScripts = new Set<ReturnType<typeof spawn>>();

export const STATUS_WITHOUT_ROOM = 75;

const AT_18_03 = new Date(2026, 11, 8, 18, 3).toISOString();

export const PRINTS_ONE_LINE = "echo ran";

export const PRINTS_THE_NUMBERS_OF_THE_LEDGER =
  "ls \"$MACHINE_ROOM_LEDGER\" | grep -E '^[0-9]+$'";

export const WRITES_THE_FILE_OF_ITS_WORD = 'echo > "$1"';

export const PRINTS_ITS_PID_AND_WAITS = "echo $$; exec sleep 60";

export function ledgerWithRoom() {
  return ledgerWith(SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH);
}

export function holdWithARunningCommand(
  ledger: string,
  processes: CountOfProcesses,
) {
  writeFileOfALedger(
    ledger,
    entryNumber.of(1),
    entryOfThisProcessWith({ processes, started: AT_18_03 }),
  );
  return ledger;
}

export function ledgerHeldByARunningCommand() {
  return holdWithARunningCommand(ledgerWithRoom(), countOfProcesses.of(800));
}

export function environmentOf(ledger: string, more: NodeJS.ProcessEnv = {}) {
  return {
    ...process.env,
    MACHINE_ROOM_LEDGER: ledger,
    MACHINE_ROOM_HELD: "",
    MACHINE_ROOM_PLACED: "",
    MACHINE_ROOM_WAIT_MINUTES: "",
    CLAUDE_CODE_SESSION_ID: "",
    ...more,
  };
}

export function pathBefore(program: string) {
  return `${dirname(program)}:${process.env.PATH}` as const;
}

export function shell(commands: string, ...words: string[]) {
  return ["/bin/sh", "-c", commands, "sh", ...words];
}

export function runThrough(
  words: string[],
  environment: NodeJS.ProcessEnv,
  input = "",
) {
  const run = spawnSync(process.execPath, [script, ...words], {
    encoding: "utf8",
    env: environment,
    input,
    timeout: MILLISECONDS_OF_A_RUN,
    killSignal: "SIGKILL",
  });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

export function runTheListing(environment: NodeJS.ProcessEnv) {
  const run = spawnSync(process.execPath, [listing], {
    encoding: "utf8",
    env: environment,
  });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

export function startThrough(
  words: string[],
  options: { env: NodeJS.ProcessEnv; cwd?: string; inputStaysOpen?: boolean },
) {
  const started = spawn(process.execPath, [script, ...words], {
    stdio: ["pipe", "pipe", "pipe"],
    env: options.env,
    cwd: options.cwd,
  });
  startedScripts.add(started);
  if (options.inputStaysOpen !== true) {
    started.stdin.end();
  }
  const endOfTheRun = setTimeout(() => {
    started.kill("SIGKILL");
    started.stdout.destroy();
    started.stderr.destroy();
  }, MILLISECONDS_OF_A_RUN);
  started.once("close", () => {
    clearTimeout(endOfTheRun);
  });
  const printed = { stdout: "", stderr: "" };
  started.stdout.on("data", (part) => {
    printed.stdout += String(part);
  });
  started.stderr.on("data", (part) => {
    printed.stderr += String(part);
  });
  return {
    started,
    printed,
    status: once(started, "exit").then(([status]) => Number(status ?? -1)),
    closed: once(started, "close").then(([status]) => Number(status ?? -1)),
  };
}

export type StartedRun = ReturnType<typeof startThrough>;

export function endEveryScriptThatRuns() {
  for (const started of startedScripts) {
    if (started.exitCode === null && started.signalCode === null) {
      started.kill("SIGKILL");
    }
  }
  startedScripts.clear();
}

export async function until(holds: () => boolean) {
  const end = Date.now() + MILLISECONDS_OF_EVERY_TRY;
  while (!holds()) {
    if (Date.now() > end) {
      throw new Error(`it did not come to hold: ${String(holds)}`);
    }
    await wait(MILLISECONDS_BETWEEN_TWO_TRIES);
  }
}

export function untilItWaits(run: StartedRun) {
  return until(() => run.printed.stderr.includes("Waiting for room"));
}

function waitsForTheLock(run: StartedRun) {
  const holders = spawnSync(
    "pgrep",
    ["-P", String(run.started.pid), programOfTheLock],
    {
      encoding: "utf8",
    },
  ).stdout.trim();
  if (holders === "") {
    return false;
  }
  const states = spawnSync(
    "ps",
    ["-o", "stat=", "-p", holders.replaceAll("\n", ",")],
    {
      encoding: "utf8",
    },
  ).stdout.split("\n");
  return states.some((state) => /^\s*[^\sZ]/.test(state));
}

export function untilItWaitsForTheLock(run: StartedRun) {
  return until(() => waitsForTheLock(run));
}

export function untilItPrints(run: StartedRun) {
  return until(() => run.printed.stdout.includes("\n"));
}

export function isRunning(pid: ProcessId) {
  try {
    process.kill(plain(pid), 0);
    return true;
  } catch {
    return false;
  }
}
