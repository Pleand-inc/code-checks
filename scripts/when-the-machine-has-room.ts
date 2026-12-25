import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

import type { Cores, EntryNumber } from "code-checks/scripts/kinds-of-numbers";
import { askIn, leaveIn, lookIn } from "code-checks/scripts/room-ledger";
import { addLineIn } from "code-checks/scripts/room-lines";
import { stopWaitingForTheLock } from "code-checks/scripts/room-lock";
import { endTheAskWith, placeOf } from "code-checks/scripts/room-placer";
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
import type {
  Settings,
  WordsOfACommand,
} from "code-checks/scripts/room-settings";
import {
  hasRoom,
  lineOfGivingUp,
  lineOfNoAnswer,
  lineOfWaiting,
  processesIn,
} from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";
import { plain } from "code-checks/values/kind";
import { processId } from "code-checks/values/processes";
import {
  millisecondsOfMinutes,
  millisecondsOfSeconds,
  type Seconds,
  seconds,
} from "code-checks/values/time";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const STATUS_WITHOUT_ROOM = 75;
const STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND = 1;

const MILLISECONDS_IN_A_SECOND = 1000;

const USAGE =
  "usage: node scripts/when-the-machine-has-room.ts <count of processes> -- <command> [words]";

const interruption = new AbortController();

let runningCommand: ReturnType<typeof spawn> | undefined;

for (const signal of SIGNALS_PASSED_ON) {
  process.on(signal, () => {
    if (runningCommand === undefined) {
      interruption.abort();
      stopWaitingForTheLock();
      endTheAskWith(signal);
    } else {
      runningCommand.kill(signal);
    }
  });
}

function askingIn(given: string[]) {
  const [count, separator, program, ...words] = given;
  const processes = countIn(count);
  if (processes === undefined || separator !== "--" || program === undefined) {
    throw new Error(USAGE);
  }
  return {
    processes,
    command: [program, ...words] satisfies WordsOfACommand,
  };
}

type Asking = ReturnType<typeof askingIn>;

async function statusOf(
  [program, ...words]: WordsOfACommand,
  environment: NodeJS.ProcessEnv,
) {
  try {
    runningCommand = spawn(program, words, {
      stdio: "inherit",
      env: environment,
    });
    await once(runningCommand, "exit");
    const status = runningCommand.exitCode;
    return typeof status === "number"
      ? status
      : STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND;
  } catch (error) {
    console.error(`${program}: ${String(error)}`);
    return STATUS_WITHOUT_A_STATUS_OF_THE_COMMAND;
  } finally {
    runningCommand = undefined;
  }
}

function statusOfTheGiven({ command, processes }: Asking) {
  return statusOf(command, {
    ...process.env,
    MACHINE_ROOM_HELD: String(plain(processes)),
  });
}

function pauseFor(length: Seconds) {
  return wait(plain(millisecondsOfSeconds(length)), undefined, {
    signal: interruption.signal,
  }).catch(() => undefined);
}

function machineOf(settings: Settings, busyCores: Cores) {
  return {
    limit: settings.limit,
    memoryFloor: settings.memoryFloor,
    busyCores,
    freeMemory: freeMemoryReadWith("sysctl"),
  } satisfies Machine;
}

function runThatBeginsWith(variables: ReturnType<typeof variablesOfTheRoom>) {
  const settings = settingsIn(variables.ledger);
  const limitOfTime = millisecondsOfMinutes(variables.minutesOfAWait);
  const begin = new Date();
  return {
    ...variables,
    settings,
    limitOfTime,
    asked: begin.toISOString(),
    end: begin.getTime() + plain(limitOfTime),
  };
}

type Run = ReturnType<typeof runThatBeginsWith>;

function addTheLineOf({ ledger, session, asked }: Run, started?: string) {
  if (session !== undefined) {
    addLineIn(ledger, {
      version: 1,
      session,
      asked,
      started,
      ended: new Date().toISOString(),
    });
  }
}

async function statusAfterTheWaitForRoom(asking: Asking, run: Run) {
  const { ledger, settings } = run;
  if (asking.processes > settings.limit) {
    throw new Error(
      `${processesIn(asking.processes)} asked for, over the limit of ${plain(settings.limit)} of this machine`,
    );
  }
  async function lastStandingOf(number: EntryNumber) {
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
      const left = run.end - Date.now();
      if (hasRoom(standing) || left <= 0) {
        return standing;
      }
      if (!saidThatItWaits) {
        console.error(lineOfWaiting(standing));
        saidThatItWaits = true;
      }
      await pauseFor(
        seconds.of(
          Math.min(
            plain(settings.secondsBetweenLooks),
            left / MILLISECONDS_IN_A_SECOND,
          ),
        ),
      );
    }
  }
  mkdirSync(ledger, { recursive: true });
  const number = await askIn(ledger, {
    version: 1,
    pid: processId.of(process.pid),
    processStarted: startOfThisProcess(),
    processes: asking.processes,
    folder: process.cwd(),
    command: asking.command,
    asked: run.asked,
  });
  let started: string | undefined;
  try {
    const standing = await lastStandingOf(number);
    interruption.signal.throwIfAborted();
    if (!hasRoom(standing)) {
      console.error(lineOfGivingUp(standing, run.minutesOfAWait));
      return STATUS_WITHOUT_ROOM;
    }
    started = new Date().toISOString();
    return await statusOfTheGiven(asking);
  } finally {
    addTheLineOf(run, started);
    await leaveIn(ledger, number).catch((error: unknown) => {
      if (!interruption.signal.aborted) {
        console.error(String(error));
      }
    });
  }
}

async function statusAfterAsking(
  placer: WordsOfACommand,
  asking: Asking,
  run: Run,
) {
  const { processes, command } = asking;
  const answer = await placeOf(
    placer,
    [String(plain(processes)), "--", ...command],
    run.limitOfTime,
  );
  if (answer.place === "not waited for") {
    addTheLineOf(run);
    interruption.signal.throwIfAborted();
    console.error(lineOfNoAnswer(processes, run.minutesOfAWait));
    return STATUS_WITHOUT_ROOM;
  }
  if (answer.place === "elsewhere") {
    const started = new Date().toISOString();
    const status = await statusOf(answer.command, process.env);
    addTheLineOf(run, started);
    return status;
  }
  if (answer.place === "not said") {
    console.error(`${placer[0]}: the placer was passed over, ${answer.why}`);
  }
  return statusAfterTheWaitForRoom(asking, run);
}

function statusOutsideACommandThatHolds(asking: Asking, run: Run) {
  const { placer } = run.settings;
  if (placer === undefined || run.placed !== undefined) {
    return statusAfterTheWaitForRoom(asking, run);
  }
  return statusAfterAsking(placer, asking, run);
}

function statusOfTheRun() {
  const asking = askingIn(process.argv.slice(2));
  const variables = variablesOfTheRoom(process.env);
  if (variables.held === undefined) {
    return statusOutsideACommandThatHolds(asking, runThatBeginsWith(variables));
  }
  if (asking.processes > variables.held) {
    throw new Error(
      `${processesIn(asking.processes)} asked for, inside a command that holds ${plain(variables.held)}`,
    );
  }
  return statusOfTheGiven(asking);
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
