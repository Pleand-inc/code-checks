import {
  type CountOfProcesses,
  countOfProcesses,
} from "code-checks/scripts/kinds-of-numbers";
import type { NumberedEntry } from "code-checks/scripts/room-entries";
import type { Readings } from "code-checks/scripts/room-readings";
import type { Settings } from "code-checks/scripts/room-settings";
import { plain } from "code-checks/values/kind";
import type { Minutes } from "code-checks/values/time";

export interface Machine
  extends Pick<Settings, "limit" | "memoryFloor">, Readings {}

const HOUR_AND_MINUTE = { hour: "2-digit", minute: "2-digit" } as const;

export function timeOfDay(time: string) {
  return new Date(time).toLocaleTimeString("sv-SE", HOUR_AND_MINUTE);
}

export function processesIn(count: CountOfProcesses) {
  return plain(count) === 1
    ? "1 process"
    : (`${plain(count)} processes` as const);
}

function runningIn(entries: NumberedEntry[]) {
  return entries.flatMap(({ entry }) => {
    if (entry.started === undefined) {
      return [];
    }
    return [
      {
        processes: entry.processes,
        folder: entry.folder,
        since: entry.started,
      },
    ];
  });
}

function memoryUnderTheFloorOf(machine: Machine) {
  if (
    machine.freeMemory === undefined ||
    machine.freeMemory >= machine.memoryFloor
  ) {
    return undefined;
  }
  return machine.freeMemory;
}

export function standingOf(
  own: NumberedEntry,
  entries: NumberedEntry[],
  machine: Machine,
) {
  const { processes } = own.entry;
  const running = runningIn(entries);
  const asked = countOfProcesses.sum([
    processes,
    ...running.map((command) => command.processes),
  ]);
  return {
    processes,
    limit: machine.limit,
    running: asked > machine.limit ? running : [],
    ahead: entries.filter(
      ({ number, entry }) => entry.started === undefined && number < own.number,
    ),
    busyCores:
      plain(processes) + plain(machine.busyCores) > plain(machine.limit)
        ? machine.busyCores
        : undefined,
    freeMemory: memoryUnderTheFloorOf(machine),
    memoryFloor: machine.memoryFloor,
  };
}

export type Standing = ReturnType<typeof standingOf>;

export function hasRoom(standing: Standing) {
  return (
    standing.running.length === 0 &&
    standing.ahead.length === 0 &&
    standing.busyCores === undefined &&
    standing.freeMemory === undefined
  );
}

function busyCoresIn(standing: Standing) {
  if (standing.busyCores === undefined) {
    return [];
  }
  return [`${plain(standing.busyCores).toFixed(1)} cores busy`];
}

function freeMemoryIn(standing: Standing) {
  if (standing.freeMemory === undefined) {
    return [];
  }
  return [
    `${plain(standing.freeMemory)}% of the memory free, under the floor of ${plain(standing.memoryFloor)}%`,
  ];
}

function whatHolds(standing: Standing) {
  return [
    ...standing.running.map(
      (command) =>
        `${processesIn(command.processes)} running in ${command.folder} since ${timeOfDay(command.since)}` as const,
    ),
    ...standing.ahead.map(
      ({ entry }) =>
        `${processesIn(entry.processes)} waiting ahead in ${entry.folder}` as const,
    ),
    ...busyCoresIn(standing),
    ...freeMemoryIn(standing),
  ].join("; ");
}

export function lineOfWaiting(standing: Standing) {
  return `Waiting for room for ${processesIn(standing.processes)}, limit ${plain(standing.limit)}: ${whatHolds(standing)}.` as const;
}

function noRoomIn(wait: Minutes, processes: CountOfProcesses) {
  return `No room in ${plain(wait)} minutes for ${processesIn(processes)}` as const;
}

export function lineOfGivingUp(standing: Standing, wait: Minutes) {
  return `${noRoomIn(wait, standing.processes)}, limit ${plain(standing.limit)}: ${whatHolds(standing)}.` as const;
}

export function lineOfNoAnswer(processes: CountOfProcesses, wait: Minutes) {
  return `${noRoomIn(wait, processes)}: the placer had not answered.` as const;
}
