import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cores,
  countOfProcesses,
  type CountOfProcesses,
  entryNumber,
  type EntryNumber,
  percent,
} from "code-checks/scripts/kinds-of-numbers";
import {
  entryOfThisProcessWith,
  folderOfATest,
} from "code-checks/scripts/ledger-of-a-test";
import type { NumberedEntry } from "code-checks/scripts/room-entries";
import { settingsIn } from "code-checks/scripts/room-settings";
import {
  hasRoom,
  lineOfGivingUp,
  lineOfNoAnswer,
  lineOfWaiting,
  standingOf,
} from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";
import { plain } from "code-checks/values/kind";
import { minutes } from "code-checks/values/time";

const MACHINE = {
  limit: countOfProcesses.of(10),
  memoryFloor: percent.of(30),
  busyCores: cores.of(0),
  freeMemory: percent.of(64),
} satisfies Machine;

const AT_18_03 = new Date(2026, 11, 8, 18, 3, 40).toISOString();
const AT_09_07 = new Date(2026, 11, 8, 9, 7, 0).toISOString();

const numbered = entryNumber.of;
const asking = countOfProcesses.of;

function running(number: EntryNumber, processes: CountOfProcesses) {
  return {
    number,
    entry: entryOfThisProcessWith({
      processes,
      folder: `/worktree/of/${plain(number)}`,
      started: AT_18_03,
    }),
  } satisfies NumberedEntry;
}

function waiting(number: EntryNumber, processes: CountOfProcesses) {
  return {
    number,
    entry: entryOfThisProcessWith({
      processes,
      folder: `/worktree/of/${plain(number)}`,
    }),
  } satisfies NumberedEntry;
}

function standingOfTheLast(entries: NumberedEntry[], machine: Machine) {
  const own = entries.at(-1);
  assert.ok(own !== undefined);
  return standingOf(own, entries, machine);
}

function startsLast(entries: NumberedEntry[], machine: Machine) {
  return hasRoom(standingOfTheLast(entries, machine));
}

const EIGHT_RUNNING_BEFORE_FOUR = [
  running(numbered(1), asking(8)),
  waiting(numbered(2), asking(4)),
];

const FOUR_ALONE = [waiting(numbered(1), asking(4))];

const ONE_ALONE = [waiting(numbered(1), asking(1))];

test("a count that fills the limit beside the running commands has room", () => {
  assert.equal(
    startsLast(
      [running(numbered(1), asking(6)), waiting(numbered(2), asking(4))],
      MACHINE,
    ),
    true,
  );
});

test("a count that is one over the limit beside the running commands has no room", () => {
  assert.equal(
    startsLast(
      [running(numbered(1), asking(6)), waiting(numbered(2), asking(5))],
      MACHINE,
    ),
    false,
  );
});

test("the counts of every running command are held", () => {
  assert.equal(
    startsLast(
      [
        running(numbered(1), asking(3)),
        running(numbered(2), asking(4)),
        waiting(numbered(3), asking(4)),
      ],
      MACHINE,
    ),
    false,
  );
});

test("the running commands hold a command when they hold more than the cores show", () => {
  assert.equal(
    startsLast(EIGHT_RUNNING_BEFORE_FOUR, {
      ...MACHINE,
      busyCores: cores.of(3),
    }),
    false,
  );
});

test("the busy cores hold a command when they are busier than the ledger tells", () => {
  assert.equal(
    startsLast(FOUR_ALONE, { ...MACHINE, busyCores: cores.of(9) }),
    false,
  );
});

test("busy cores that fill the limit with the count leave room", () => {
  assert.equal(
    startsLast(FOUR_ALONE, { ...MACHINE, busyCores: cores.of(6) }),
    true,
  );
});

test("a part of a busy core over the limit holds a command", () => {
  assert.equal(
    startsLast(FOUR_ALONE, { ...MACHINE, busyCores: cores.of(6.1) }),
    false,
  );
});

test("the held processes and the busy cores are not added", () => {
  assert.equal(
    startsLast(
      [running(numbered(1), asking(4)), waiting(numbered(2), asking(5))],
      { ...MACHINE, busyCores: cores.of(5) },
    ),
    true,
  );
});

test("a command that waits behind takes no room and no place", () => {
  assert.equal(
    startsLast(
      [waiting(numbered(3), asking(8)), waiting(numbered(2), asking(8))],
      MACHINE,
    ),
    true,
  );
});

test("free memory under the floor holds a command", () => {
  assert.equal(
    startsLast(ONE_ALONE, { ...MACHINE, freeMemory: percent.of(29) }),
    false,
  );
});

test("free memory at the floor leaves room", () => {
  assert.equal(
    startsLast(ONE_ALONE, { ...MACHINE, freeMemory: percent.of(30) }),
    true,
  );
});

test("without a file of settings, free memory of 30 leaves room and free memory of 29 does not", () => {
  const withoutAFile = {
    ...MACHINE,
    memoryFloor: settingsIn(folderOfATest("ledger")).memoryFloor,
  } satisfies Machine;
  assert.deepEqual(
    [percent.of(30), percent.of(29)].map((freeMemory) =>
      startsLast(ONE_ALONE, { ...withoutAFile, freeMemory }),
    ),
    [true, false],
  );
});

test("free memory that cannot be read leaves room", () => {
  assert.equal(
    startsLast(ONE_ALONE, { ...MACHINE, freeMemory: undefined }),
    true,
  );
});

test("a small command waits behind a larger one that asked before it, though it fits", () => {
  assert.equal(
    startsLast(
      [
        running(numbered(1), asking(6)),
        waiting(numbered(2), asking(8)),
        waiting(numbered(3), asking(2)),
      ],
      MACHINE,
    ),
    false,
  );
});

test("of two commands that wait, the one with the lower number has room", () => {
  const entries = [
    running(numbered(3), asking(6)),
    waiting(numbered(4), asking(4)),
    waiting(numbered(5), asking(4)),
  ];
  assert.deepEqual(
    entries.slice(1).map((own) => hasRoom(standingOf(own, entries, MACHINE))),
    [true, false],
  );
});

test("a standing names the running commands when their counts hold the command, each with its count, its folder and its start", () => {
  assert.deepEqual(
    standingOfTheLast(EIGHT_RUNNING_BEFORE_FOUR, MACHINE).running,
    [{ processes: 8, folder: "/worktree/of/1", since: AT_18_03 }],
  );
});

test("a standing names no running command while their counts leave room, and no busy cores and no memory that leave room", () => {
  const entries = [
    running(numbered(1), asking(6)),
    waiting(numbered(2), asking(8)),
    waiting(numbered(3), asking(2)),
  ];
  assert.deepEqual(standingOfTheLast(entries, MACHINE), {
    processes: 2,
    limit: 10,
    running: [],
    ahead: [entries[1]],
    busyCores: undefined,
    freeMemory: undefined,
    memoryFloor: 30,
  });
});

test("the line of waiting gives the count and the limit, and a running command with its count, its folder and the hour and minute of its start", () => {
  assert.equal(
    lineOfWaiting(standingOfTheLast(EIGHT_RUNNING_BEFORE_FOUR, MACHINE)),
    "Waiting for room for 4 processes, limit 10: 8 processes running in /worktree/of/1 since 18:03.",
  );
});

test("the hour and the minute of a start before 10 have two digits each", () => {
  const before10 = {
    number: numbered(1),
    entry: entryOfThisProcessWith({ processes: asking(8), started: AT_09_07 }),
  };
  assert.match(
    lineOfWaiting(
      standingOfTheLast([before10, waiting(numbered(2), asking(4))], MACHINE),
    ),
    / since 09:07\.$/,
  );
});

test("the line names a command that waits ahead with its count and its folder", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast(
        [waiting(numbered(1), asking(1)), waiting(numbered(2), asking(1))],
        MACHINE,
      ),
    ),
    "Waiting for room for 1 process, limit 10: 1 process waiting ahead in /worktree/of/1.",
  );
});

test("the line gives the busy cores when they hold the command, with one digit after the point", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast(FOUR_ALONE, { ...MACHINE, busyCores: cores.of(9.04) }),
    ),
    "Waiting for room for 4 processes, limit 10: 9.0 cores busy.",
  );
});

test("the line gives the free memory and the floor when the memory holds the command", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast(FOUR_ALONE, { ...MACHINE, freeMemory: percent.of(24) }),
    ),
    "Waiting for room for 4 processes, limit 10: 24% of the memory free, under the floor of 30%.",
  );
});

test("the line names everything that holds the command: the running, those ahead, the cores and the memory", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast(
        [
          running(numbered(1), asking(2)),
          running(numbered(2), asking(6)),
          waiting(numbered(3), asking(2)),
          waiting(numbered(4), asking(4)),
        ],
        {
          ...MACHINE,
          busyCores: cores.of(7.25),
          freeMemory: percent.of(12),
        },
      ),
    ),
    "Waiting for room for 4 processes, limit 10: 2 processes running in /worktree/of/1 since 18:03; 6 processes running in /worktree/of/2 since 18:03; 2 processes waiting ahead in /worktree/of/3; 7.3 cores busy; 12% of the memory free, under the floor of 30%.",
  );
});

test("the line of giving up gives the minutes, and what holds the machine as the line of waiting does", () => {
  assert.equal(
    lineOfGivingUp(
      standingOfTheLast(EIGHT_RUNNING_BEFORE_FOUR, MACHINE),
      minutes.of(60),
    ),
    "No room in 60 minutes for 4 processes, limit 10: 8 processes running in /worktree/of/1 since 18:03.",
  );
});

test("the line of a placer without an answer gives the minutes and the count, and names the placer", () => {
  assert.equal(
    lineOfNoAnswer(asking(4), minutes.of(0.5)),
    "No room in 0.5 minutes for 4 processes: the placer had not answered.",
  );
});
