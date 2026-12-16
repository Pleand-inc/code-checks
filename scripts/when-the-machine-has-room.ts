import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

import { askIn, leaveIn, lookIn } from "code-checks/scripts/room-ledger";
import { addLineIn } from "code-checks/scripts/room-lines";
import { stopWaitingForTheLock } from "code-checks/scripts/room-lock";
import { startOfThisProcess } from "code-checks/scripts/room-processes";
import {
  busyCoresBetween,
  freeMemoryReadWith,
  secondsOfAFirstMeasure,
  timesOfTheCores,
} from "code-checks/scripts/room-readings";
import {
  countIn,
  settingsIn,
  STATUS_OF_A_REFUSAL,
  variablesOfTheRoom,
} from "code-checks/scripts/room-settings";
import type { Settings } from "code-checks/scripts/room-settings";
import {
  hasRoom,
  lineOfGivingUp,
  lineOfWaiting,
  processesIn,
} from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const STATUS_WITHOUT_ROOM = 75;
const STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND = 1;

const MILLISECONDS_IN_A_SECOND = 1000;
const MILLISECONDS_IN_A_MINUTE = 60_000;

const USAGE =
  "usage: node scripts/when-the-machine-has-room.ts <count of processes> -- <command> [words]";

const interruption = new AbortController();

let runningCommand: ReturnType<typeof spawn> | undefined;

for (const signal of SIGNALS_PASSED_ON) {
  process.on(signal, () => {
    if (runningCommand === undefined) {
      interruption.abort();
      stopWaitingForTheLock();
    } else {
      runningCommand.kill(signal);
    }
  });
}

function askingIn(given: string[]) {
  const [count, separator, command, ...words] = given;
  const processes = countIn(count);
  if (processes === undefined || separator !== "--" || command === undefined) {
    throw new Error(USAGE);
  }
  return { processes, command, words };
}

type Asking = ReturnType<typeof askingIn>;

async function statusOf(asking: Asking) {
  try {
    runningCommand = spawn(asking.command, asking.words, {
      stdio: "inherit",
      env: { ...process.env, MACHINE_ROOM_HELD: String(asking.processes) },
    });
    await once(runningCommand, "exit");
    const status = runningCommand.exitCode;
    return typeof status === "number"
      ? status
      : STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND;
  } catch (error) {
    console.error(`${asking.command}: ${String(error)}`);
    return STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND;
  } finally {
    runningCommand = undefined;
  }
}

function pauseFor(seconds: number) {
  return wait(seconds * MILLISECONDS_IN_A_SECOND, undefined, {
    signal: interruption.signal,
  }).catch(() => undefined);
}

function machineOf(settings: Settings, busyCores: number) {
  return {
    limit: settings.limit,
    memoryFloor: settings.memoryFloor,
    busyCores,
    freeMemory: freeMemoryReadWith("sysctl"),
  } satisfies Machine;
}

async function statusAfterTheWaitFor(
  asking: Asking,
  { ledger, session, minutesOfAWait }: ReturnType<typeof variablesOfTheRoom>,
) {
  const settings = settingsIn(ledger);
  if (asking.processes > settings.limit) {
    throw new Error(
      `${processesIn(asking.processes)} asked for, over the limit of ${settings.limit} of this machine`,
    );
  }
  const end = Date.now() + minutesOfAWait * MILLISECONDS_IN_A_MINUTE;
  async function lastStandingOf(number: number) {
    let earlier = timesOfTheCores();
    let saidThatItWaits = false;
    await pauseFor(secondsOfAFirstMeasure(settings.secondsBetweenLooks));
    for (;;) {
      interruption.signal.throwIfAborted();
      const later = timesOfTheCores();
      const standing = await lookIn(
        ledger,
        number,
        machineOf(settings, busyCoresBetween(earlier, later)),
      );
      earlier = later;
      if (hasRoom(standing) || Date.now() >= end) {
        return standing;
      }
      if (!saidThatItWaits) {
        console.error(lineOfWaiting(standing));
        saidThatItWaits = true;
      }
      await pauseFor(
        Math.min(
          settings.secondsBetweenLooks,
          (end - Date.now()) / MILLISECONDS_IN_A_SECOND,
        ),
      );
    }
  }
  mkdirSync(ledger, { recursive: true });
  const asked = new Date().toISOString();
  const number = await askIn(ledger, {
    version: 1,
    pid: process.pid,
    processStarted: startOfThisProcess(),
    processes: asking.processes,
    folder: process.cwd(),
    command: [asking.command, ...asking.words],
    asked,
  });
  let started: string | undefined;
  try {
    const standing = await lastStandingOf(number);
    interruption.signal.throwIfAborted();
    if (!hasRoom(standing)) {
      console.error(lineOfGivingUp(standing, minutesOfAWait));
      return STATUS_WITHOUT_ROOM;
    }
    started = new Date().toISOString();
    return await statusOf(asking);
  } finally {
    if (session !== undefined) {
      addLineIn(ledger, {
        version: 1,
        session,
        asked,
        started,
        ended: new Date().toISOString(),
      });
    }
    await leaveIn(ledger, number).catch((error: unknown) => {
      if (!interruption.signal.aborted) {
        console.error(String(error));
      }
    });
  }
}

function statusOfTheRun() {
  const asking = askingIn(process.argv.slice(2));
  const variables = variablesOfTheRoom(process.env);
  if (variables.held === undefined) {
    return statusAfterTheWaitFor(asking, variables);
  }
  if (asking.processes > variables.held) {
    throw new Error(
      `${processesIn(asking.processes)} asked for, inside a command that holds ${variables.held}`,
    );
  }
  return statusOf(asking);
}

try {
  process.exitCode = await statusOfTheRun();
} catch (error) {
  if (interruption.signal.aborted) {
    process.exitCode = STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND;
  } else {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = STATUS_OF_A_REFUSAL;
  }
}
