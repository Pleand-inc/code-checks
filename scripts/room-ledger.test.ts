import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  entryOfThisProcessWith,
  entryWrittenIn,
  folderOfATest,
  numbersIn,
  pidOfAProcessThatEnded,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import { entriesOf, filesIn } from "code-checks/scripts/room-entries";
import {
  askIn,
  filesOfTheLiving,
  leaveIn,
  lookIn,
} from "code-checks/scripts/room-ledger";
import { hasRoom } from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";

const MACHINE = {
  limit: 10,
  memoryFloor: 0,
  busyCores: 0,
  freeMemory: undefined,
} satisfies Machine;

const TIME_IN_ISO_8601 = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const ASKING = entryOfThisProcessWith({ processes: 4 });

const RUNNING_WITH_8 = entryOfThisProcessWith({
  processes: 8,
  started: "2026-12-08T09:03:00.000Z",
});

const OF_A_PROCESS_THAT_ENDED = {
  ...RUNNING_WITH_8,
  pid: pidOfAProcessThatEnded(),
};

const OF_A_NUMBER_IN_USE_AGAIN = {
  ...RUNNING_WITH_8,
  processStarted: "Mon Dec  7 09:00:00 2026",
};

test("the first entry of a ledger is 1, written whole without a time of start", async () => {
  const ledger = folderOfATest("ledger");
  const number = await askIn(ledger, ASKING);
  assert.deepEqual(
    { number, written: entryWrittenIn(ledger, 1) },
    { number: 1, written: ASKING },
  );
});

test("an entry beside the entries 3 and 5 is 6", async () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 3, RUNNING_WITH_8);
  writeFileOfALedger(ledger, 5, ASKING);
  assert.equal(await askIn(ledger, ASKING), 6);
});

test("the entry of a process that is gone is removed before the new entry gets its number", async () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 3, ASKING);
  writeFileOfALedger(ledger, 9, OF_A_PROCESS_THAT_ENDED);
  assert.deepEqual(
    { number: await askIn(ledger, ASKING), numbers: numbersIn(ledger) },
    { number: 4, numbers: [3, 4] },
  );
});

test("a file that is not an entry keeps its number and stays", async () => {
  const ledger = folderOfATest("ledger");
  writeFileSync(join(ledger, "7"), "{");
  assert.deepEqual(
    { number: await askIn(ledger, ASKING), numbers: numbersIn(ledger) },
    { number: 8, numbers: [7, 8] },
  );
});

test("a look that finds room writes the time of start into the entry and changes nothing else of it", async () => {
  const ledger = folderOfATest("ledger");
  const number = await askIn(ledger, ASKING);
  const standing = await lookIn(ledger, number, MACHINE);
  const { started, ...rest } = entryWrittenIn(ledger, number);
  assert.deepEqual(
    {
      room: hasRoom(standing),
      started: TIME_IN_ISO_8601.test(String(started)),
      rest,
    },
    { room: true, started: true, rest: ASKING },
  );
});

test("a look that finds an entry of a process that runs with 8 gives no room to 4 under the limit 10, and both entries stay as they were", async () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 1, RUNNING_WITH_8);
  const number = await askIn(ledger, ASKING);
  const standing = await lookIn(ledger, number, MACHINE);
  assert.deepEqual(
    {
      room: hasRoom(standing),
      held: standing.running.map((command) => command.processes),
      entries: entriesOf(filesIn(ledger)),
    },
    {
      room: false,
      held: [8],
      entries: [
        { number: 1, entry: RUNNING_WITH_8 },
        { number: 2, entry: ASKING },
      ],
    },
  );
});

test("a look reads the machine that it is given", async () => {
  const ledger = folderOfATest("ledger");
  const number = await askIn(ledger, ASKING);
  const standing = await lookIn(ledger, number, { ...MACHINE, busyCores: 9 });
  assert.deepEqual(
    { room: hasRoom(standing), busyCores: standing.busyCores },
    { room: false, busyCores: 9 },
  );
});

for (const [what, gone] of Object.entries({
  "a process that ended": OF_A_PROCESS_THAT_ENDED,
  "a number of a process that is in use again": OF_A_NUMBER_IN_USE_AGAIN,
})) {
  test(`an entry of ${what} takes no room, and the look removes it`, async () => {
    const ledger = folderOfATest("ledger");
    const number = await askIn(ledger, ASKING);
    writeFileOfALedger(ledger, number + 1, gone);
    const standing = await lookIn(ledger, number, MACHINE);
    assert.deepEqual(
      { room: hasRoom(standing), numbers: numbersIn(ledger) },
      { room: true, numbers: [number] },
    );
  });
}

test("an entry of a process that is gone and waited ahead holds no place", async () => {
  const ledger = folderOfATest("ledger");
  const number = await askIn(ledger, ASKING);
  writeFileOfALedger(ledger, number + 1, ASKING);
  writeFileOfALedger(ledger, number, {
    ...ASKING,
    pid: OF_A_PROCESS_THAT_ENDED.pid,
  });
  const standing = await lookIn(ledger, number + 1, MACHINE);
  assert.deepEqual(
    { room: hasRoom(standing), numbers: numbersIn(ledger) },
    { room: true, numbers: [number + 1] },
  );
});

test("files that are not of the form of an entry take no room and no place, and stay", async () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 1, { ...RUNNING_WITH_8, version: 2 });
  writeFileOfALedger(ledger, 2, { ...ASKING, command: "a-command" });
  writeFileSync(join(ledger, "3"), "{");
  const number = await askIn(ledger, ASKING);
  const standing = await lookIn(ledger, number, MACHINE);
  assert.deepEqual(
    { room: hasRoom(standing), numbers: numbersIn(ledger) },
    { room: true, numbers: [1, 2, 3, 4] },
  );
});

test("a look for an entry that is no longer in the ledger is an error that names the ledger and the number", async () => {
  const ledger = folderOfATest("ledger");
  await leaveIn(ledger, await askIn(ledger, ASKING));
  await assert.rejects(lookIn(ledger, 1, MACHINE), {
    message: `${ledger}: the entry 1 of this command is no longer there`,
  });
});

test("a command that leaves removes its entry and no other", async () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 1, RUNNING_WITH_8);
  const number = await askIn(ledger, ASKING);
  await leaveIn(ledger, number);
  assert.deepEqual(numbersIn(ledger), [1]);
});

test("the files of the living are the entries whose process runs and the files that are not entries", () => {
  const ledger = folderOfATest("ledger");
  writeFileOfALedger(ledger, 1, OF_A_PROCESS_THAT_ENDED);
  writeFileOfALedger(ledger, 2, RUNNING_WITH_8);
  writeFileSync(join(ledger, "3"), "{");
  writeFileOfALedger(ledger, 4, OF_A_NUMBER_IN_USE_AGAIN);
  assert.deepEqual(
    {
      living: filesOfTheLiving(filesIn(ledger)).map((file) => file.number),
      inTheLedger: numbersIn(ledger),
    },
    { living: [2, 3], inTheLedger: [1, 2, 3, 4] },
  );
});
