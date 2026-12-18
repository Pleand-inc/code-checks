import type { NumberedEntry } from "code-checks/scripts/room-entries";
import type { Readings } from "code-checks/scripts/room-readings";
import type { Settings } from "code-checks/scripts/room-settings";

export interface Machine
  extends Pick<Settings, "limit" | "memoryFloor">, Readings {}

const HOUR_AND_MINUTE = { hour: "2-digit", minute: "2-digit" } as const;

export function timeOfDay(time: string) {
  return new Date(time).toLocaleTimeString("sv-SE", HOUR_AND_MINUTE);
}

export function processesIn(count: number) {
  return count === 1 ? "1 process" : (`${count} processes` as const);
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
  const held = running.reduce((sum, command) => sum + command.processes, 0);
  return {
    processes,
    limit: machine.limit,
    running: processes + held > machine.limit ? running : [],
    ahead: entries.filter(
      ({ number, entry }) => entry.started === undefined && number < own.number,
    ),
    busyCores:
      processes + machine.busyCores > machine.limit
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
  return [`${standing.busyCores.toFixed(1)} cores busy`];
}

function freeMemoryIn(standing: Standing) {
  if (standing.freeMemory === undefined) {
    return [];
  }
  return [
    `${standing.freeMemory}% of the memory free, under the floor of ${standing.memoryFloor}%`,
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
  return `Waiting for room for ${processesIn(standing.processes)}, limit ${standing.limit}: ${whatHolds(standing)}.` as const;
}

export function lineOfGivingUp(standing: Standing, minutes: number) {
  return `No room in ${minutes} minutes for ${processesIn(standing.processes)}, limit ${standing.limit}: ${whatHolds(standing)}.` as const;
}
