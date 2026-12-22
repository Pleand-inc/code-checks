import { setTimeout as wait } from "node:timers/promises";

import { entriesOf, filesIn } from "code-checks/scripts/room-entries";
import type { FileOfALedger } from "code-checks/scripts/room-entries";
import { filesOfTheLiving } from "code-checks/scripts/room-ledger";
import {
  busyCoresBetween,
  freeMemoryReadWith,
  secondsOfAFirstMeasure,
  timesOfTheCores,
} from "code-checks/scripts/room-readings";
import {
  settingsIn,
  STATUS_OF_A_REFUSAL,
  variablesOfTheRoom,
} from "code-checks/scripts/room-settings";
import { processesIn, timeOfDay } from "code-checks/scripts/room-standing";
import { plain } from "code-checks/values/kind";
import { millisecondsOfSeconds } from "code-checks/values/time";

function lineOf({ file, entry }: FileOfALedger) {
  if (entry === undefined) {
    return `Not an entry: ${file}` as const;
  }
  const what =
    `${processesIn(entry.processes)}, in ${entry.folder}: ${entry.command.join(" ")}` as const;
  if (entry.started === undefined) {
    return `waits since ${timeOfDay(entry.asked)}, ${what}` as const;
  }
  return `runs since ${timeOfDay(entry.started)}, ${what}` as const;
}

function freeMemoryIn(level: ReturnType<typeof freeMemoryReadWith>) {
  return level === undefined ? "not read" : (`${plain(level)}%` as const);
}

async function listTheRoom() {
  const { ledger } = variablesOfTheRoom(process.env);
  const settings = settingsIn(ledger);
  const earlier = timesOfTheCores();
  const measure = secondsOfAFirstMeasure(settings.secondsBetweenLooks);
  await wait(plain(millisecondsOfSeconds(measure)));
  const busyCores = busyCoresBetween(earlier, timesOfTheCores());
  const files = filesOfTheLiving(filesIn(ledger));
  console.log(`Limit: ${processesIn(settings.limit)}`);
  console.log(`Busy cores: ${plain(busyCores).toFixed(1)}`);
  console.log(
    `Free memory: ${freeMemoryIn(freeMemoryReadWith("sysctl"))}, floor ${plain(settings.memoryFloor)}%`,
  );
  for (const file of files) {
    console.log(lineOf(file));
  }
  if (entriesOf(files).length === 0) {
    console.log("No command runs or waits.");
  }
}

try {
  await listTheRoom();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = STATUS_OF_A_REFUSAL;
}
