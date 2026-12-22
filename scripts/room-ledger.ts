import type { EntryNumber } from "code-checks/scripts/kinds-of-numbers";
import {
  entriesOf,
  filesIn,
  numberOver,
  removeEntryIn,
  writeEntryIn,
} from "code-checks/scripts/room-entries";
import type { Entry, FileOfALedger } from "code-checks/scripts/room-entries";
import { underTheLockOf } from "code-checks/scripts/room-lock";
import { runs, startsOf } from "code-checks/scripts/room-processes";
import { hasRoom, standingOf } from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";
import { plain } from "code-checks/values/kind";

export function filesOfTheLiving(files: FileOfALedger[]) {
  const starts = startsOf(entriesOf(files).map(({ entry }) => entry.pid));
  return files.filter(
    ({ entry }) => entry === undefined || runs(entry, starts),
  );
}

function filesAfterTheGoneLeft(ledger: string) {
  const files = filesIn(ledger);
  const living = filesOfTheLiving(files);
  for (const file of files) {
    if (!living.includes(file)) {
      removeEntryIn(ledger, file.number);
    }
  }
  return living;
}

export function askIn(ledger: string, entry: Entry) {
  return underTheLockOf(ledger, () => {
    const number = numberOver(filesAfterTheGoneLeft(ledger));
    writeEntryIn(ledger, { number, entry });
    return number;
  });
}

function startedAt(entry: Entry, time: string) {
  return {
    version: entry.version,
    pid: entry.pid,
    processStarted: entry.processStarted,
    processes: entry.processes,
    folder: entry.folder,
    command: entry.command,
    asked: entry.asked,
    started: time,
  } satisfies Entry;
}

export function lookIn(ledger: string, number: EntryNumber, machine: Machine) {
  return underTheLockOf(ledger, () => {
    const entries = entriesOf(filesAfterTheGoneLeft(ledger));
    const own = entries.find((numbered) => numbered.number === number);
    if (own === undefined) {
      throw new Error(
        `${ledger}: the entry ${plain(number)} of this command is no longer there`,
      );
    }
    const standing = standingOf(own, entries, machine);
    if (hasRoom(standing)) {
      writeEntryIn(ledger, {
        number,
        entry: startedAt(own.entry, new Date().toISOString()),
      });
    }
    return standing;
  });
}

export function leaveIn(ledger: string, number: EntryNumber) {
  return underTheLockOf(ledger, () => {
    removeEntryIn(ledger, number);
  });
}
