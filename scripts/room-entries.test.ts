import assert from "node:assert/strict";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  countOfProcesses,
  entryNumber,
} from "code-checks/scripts/kinds-of-numbers";
import {
  entryOfThisProcessWith,
  entryWrittenIn,
  folderOfATest,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import {
  entriesOf,
  filesIn,
  numberOver,
  removeEntryIn,
  writeEntryIn,
} from "code-checks/scripts/room-entries";

const WAITING = entryOfThisProcessWith({ processes: countOfProcesses.of(4) });
const RUNNING = entryOfThisProcessWith({
  processes: countOfProcesses.of(8),
  started: "2026-12-08T18:03:00+09:00",
});

const numbered = entryNumber.of;

test("the files whose names are numbers are read in the order of their numbers, each with its entry", () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, numbered(10), WAITING);
  writeFileOfALedger(ledger, numbered(9), RUNNING);
  assert.deepEqual(filesIn(ledger), [
    { number: 9, file: join(ledger, "9"), entry: RUNNING },
    { number: 10, file: join(ledger, "10"), entry: WAITING },
  ]);
});

test("a file whose name is not a whole number over 0 without a leading zero is not a file of an entry", () => {
  const ledger = folderOfATest("ledger");
  for (const name of [
    "lock",
    "settings.json",
    "entry-of-4.tmp",
    "0",
    "07",
    "7.5",
    "7.json",
    "x7",
  ]) {
    writeFileSync(join(ledger, name), JSON.stringify(WAITING));
  }
  assert.deepEqual(filesIn(ledger), []);
});

test("a folder and a file that cannot be read, whose names are numbers, are files that are not entries, and a new entry is numbered over them", () => {
  const ledger = folderOfATest("ledger");
  mkdirSync(join(ledger, "3"));
  writeFileSync(join(ledger, "5"), JSON.stringify(WAITING), { mode: 0o000 });
  const files = filesIn(ledger);
  assert.deepEqual(
    { files, number: numberOver(files) },
    {
      files: [
        { number: 3, file: join(ledger, "3"), entry: undefined },
        { number: 5, file: join(ledger, "5"), entry: undefined },
      ],
      number: 6,
    },
  );
});

test("a name of a number whose file is gone by the time it is read is left out", () => {
  const ledger = folderOfATest("ledger");
  symlinkSync(join(ledger, "removed"), join(ledger, "4"));
  assert.deepEqual(filesIn(ledger), []);
});

test("an entry that cannot take its number leaves no file of its own beside it", () => {
  const ledger = folderOfATest("ledger");
  mkdirSync(join(ledger, "2", "inside"), { recursive: true });
  assert.throws(() => {
    writeEntryIn(ledger, { number: numbered(2), entry: WAITING });
  });
  assert.deepEqual(readdirSync(ledger), ["2"]);
});

test("a ledger that does not exist holds no file", () => {
  assert.deepEqual(filesIn(join(folderOfATest("ledger"), "missing")), []);
});

const NOT_OF_THE_FORM = {
  "another version": { ...WAITING, version: 2 },
  "a command that is one text": { ...WAITING, command: "a-command its word" },
  "a number of a process that is not whole": { ...WAITING, pid: 4.5 },
  "a number of a process of 0": { ...WAITING, pid: 0 },
  "a count of 0": { ...WAITING, processes: 0 },
  "a count that is not whole": { ...WAITING, processes: 1.5 },
  "a start of the process that is not a text": {
    ...WAITING,
    processStarted: 1765184591,
  },
  "a folder that is not a text": { ...WAITING, folder: 4 },
  "a time of asking that is not in ISO 8601": {
    ...WAITING,
    asked: "Tue Dec  8 18:03:11 2026",
  },
  "a time of start that is not in ISO 8601": { ...WAITING, started: "18:03" },
  "no time of asking": { ...WAITING, asked: undefined },
  "a list": [WAITING],
};

for (const [what, content] of Object.entries(NOT_OF_THE_FORM)) {
  test(`a file with ${what} is not of the form of an entry`, () => {
    const ledger = folderOfATest("ledger");
    writeFileOfALedger(ledger, numbered(3), content);
    assert.deepEqual(filesIn(ledger), [
      { number: 3, file: join(ledger, "3"), entry: undefined },
    ]);
  });
}

test("a file that is not JSON is not of the form of an entry", () => {
  const ledger = folderOfATest("ledger");
  writeFileSync(join(ledger, "3"), "{");
  assert.deepEqual(filesIn(ledger), [
    { number: 3, file: join(ledger, "3"), entry: undefined },
  ]);
});

test("the entries of files leave out the files that are not of the form", () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, numbered(2), RUNNING);
  writeFileSync(join(ledger, "3"), "{");
  writeFileOfALedger(ledger, numbered(4), WAITING);
  assert.deepEqual(entriesOf(filesIn(ledger)), [
    { number: 2, entry: RUNNING },
    { number: 4, entry: WAITING },
  ]);
});

test("the number of a new entry is 1 in a ledger without files", () => {
  assert.equal(numberOver([]), 1);
});

test("the number of a new entry is one over the highest, also when a lower number is free and the highest file is not an entry", () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, numbered(3), WAITING);
  writeFileSync(join(ledger, "5"), "{");
  assert.equal(numberOver(filesIn(ledger)), 6);
});

test("an entry is written whole under its number, with its keys and nothing left beside it", () => {
  const ledger = folderOfATest("ledger");
  writeEntryIn(ledger, { number: numbered(7), entry: RUNNING });
  assert.deepEqual(
    {
      names: readdirSync(ledger),
      written: entryWrittenIn(ledger, numbered(7)),
      read: filesIn(ledger),
    },
    {
      names: ["7"],
      written: RUNNING,
      read: [{ number: 7, file: join(ledger, "7"), entry: RUNNING }],
    },
  );
});

test("an entry that is written again takes the place of the first", () => {
  const ledger = folderOfATest("ledger");
  writeEntryIn(ledger, { number: numbered(7), entry: WAITING });
  writeEntryIn(ledger, { number: numbered(7), entry: RUNNING });
  assert.deepEqual(entriesOf(filesIn(ledger)), [{ number: 7, entry: RUNNING }]);
});

test("a property that the form does not name is not written", () => {
  const ledger = folderOfATest("ledger");
  const withMore = { ...WAITING, note: "kept by its writer" };
  writeEntryIn(ledger, { number: numbered(7), entry: withMore });
  assert.deepEqual(
    JSON.parse(readFileSync(join(ledger, "7"), "utf8")),
    WAITING,
  );
});

test("an entry is removed by its number, and a number without a file is passed over", () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, numbered(2), RUNNING);
  writeFileOfALedger(ledger, numbered(4), WAITING);
  removeEntryIn(ledger, numbered(2));
  removeEntryIn(ledger, numbered(9));
  assert.deepEqual(readdirSync(ledger), ["4"]);
});
