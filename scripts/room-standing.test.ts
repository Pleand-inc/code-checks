import assert from "node:assert/strict";
import { test } from "node:test";

import { entryOfThisProcessWith } from "code-checks/scripts/ledger-of-a-test";
import type { NumberedEntry } from "code-checks/scripts/room-entries";
import {
  hasRoom,
  lineOfGivingUp,
  lineOfWaiting,
  standingOf,
} from "code-checks/scripts/room-standing";
import type { Machine } from "code-checks/scripts/room-standing";

const MACHINE = {
  limit: 10,
  memoryFloor: 30,
  busyCores: 0,
  freeMemory: 64,
} satisfies Machine;

const AT_18_03 = new Date(2026, 11, 8, 18, 3, 40).toISOString();
const AT_09_07 = new Date(2026, 11, 8, 9, 7, 0).toISOString();

function running(number: number, processes: number) {
  return {
    number,
    entry: entryOfThisProcessWith({
      processes,
      folder: `/worktree/of/${number}`,
      started: AT_18_03,
    }),
  } satisfies NumberedEntry;
}

function waiting(number: number, processes: number) {
  return {
    number,
    entry: entryOfThisProcessWith({
      processes,
      folder: `/worktree/of/${number}`,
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

test("a count that fills the limit beside the running commands has room", () => {
  assert.equal(startsLast([running(1, 6), waiting(2, 4)], MACHINE), true);
});

test("a count that is one over the limit beside the running commands has no room", () => {
  assert.equal(startsLast([running(1, 6), waiting(2, 5)], MACHINE), false);
});

test("the counts of every running command are held", () => {
  assert.equal(
    startsLast([running(1, 3), running(2, 4), waiting(3, 4)], MACHINE),
    false,
  );
});

test("the running commands hold a command when they hold more than the cores show", () => {
  assert.equal(
    startsLast([running(1, 8), waiting(2, 4)], { ...MACHINE, busyCores: 3 }),
    false,
  );
});

test("the busy cores hold a command when they are busier than the ledger tells", () => {
  assert.equal(
    startsLast([waiting(1, 4)], { ...MACHINE, busyCores: 9 }),
    false,
  );
});

test("busy cores that fill the limit with the count leave room", () => {
  assert.equal(startsLast([waiting(1, 4)], { ...MACHINE, busyCores: 6 }), true);
});

test("a part of a busy core over the limit holds a command", () => {
  assert.equal(
    startsLast([waiting(1, 4)], { ...MACHINE, busyCores: 6.1 }),
    false,
  );
});

test("the held processes and the busy cores are not added", () => {
  assert.equal(
    startsLast([running(1, 4), waiting(2, 5)], { ...MACHINE, busyCores: 5 }),
    true,
  );
});

test("a command that waits behind takes no room and no place", () => {
  assert.equal(startsLast([waiting(3, 8), waiting(2, 8)], MACHINE), true);
});

test("free memory under the floor holds a command", () => {
  assert.equal(
    startsLast([waiting(1, 1)], { ...MACHINE, freeMemory: 29 }),
    false,
  );
});

test("free memory at the floor leaves room", () => {
  assert.equal(
    startsLast([waiting(1, 1)], { ...MACHINE, freeMemory: 30 }),
    true,
  );
});

test("free memory that cannot be read leaves room", () => {
  assert.equal(
    startsLast([waiting(1, 1)], { ...MACHINE, freeMemory: undefined }),
    true,
  );
});

test("a small command waits behind a larger one that asked before it, though it fits", () => {
  assert.equal(
    startsLast([running(1, 6), waiting(2, 8), waiting(3, 2)], MACHINE),
    false,
  );
});

test("of two commands that wait, the one with the lower number has room", () => {
  const entries = [running(3, 6), waiting(4, 4), waiting(5, 4)];
  assert.deepEqual(
    entries.slice(1).map((own) => hasRoom(standingOf(own, entries, MACHINE))),
    [true, false],
  );
});

test("a standing names the running commands when their counts hold the command, each with its count, its folder and its start", () => {
  assert.deepEqual(
    standingOfTheLast([running(1, 8), waiting(2, 4)], MACHINE).running,
    [{ processes: 8, folder: "/worktree/of/1", since: AT_18_03 }],
  );
});

test("a standing names no running command while their counts leave room, and no busy cores and no memory that leave room", () => {
  const entries = [running(1, 6), waiting(2, 8), waiting(3, 2)];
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
    lineOfWaiting(standingOfTheLast([running(1, 8), waiting(2, 4)], MACHINE)),
    "Waiting for room for 4 processes, limit 10: 8 processes running in /worktree/of/1 since 18:03.",
  );
});

test("the hour and the minute of a start before 10 have two digits each", () => {
  const before10 = {
    number: 1,
    entry: entryOfThisProcessWith({ processes: 8, started: AT_09_07 }),
  };
  assert.match(
    lineOfWaiting(standingOfTheLast([before10, waiting(2, 4)], MACHINE)),
    / since 09:07\.$/,
  );
});

test("the line names a command that waits ahead with its count and its folder", () => {
  assert.equal(
    lineOfWaiting(standingOfTheLast([waiting(1, 1), waiting(2, 1)], MACHINE)),
    "Waiting for room for 1 process, limit 10: 1 process waiting ahead in /worktree/of/1.",
  );
});

test("the line gives the busy cores when they hold the command, with one digit after the point", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast([waiting(1, 4)], { ...MACHINE, busyCores: 9.04 }),
    ),
    "Waiting for room for 4 processes, limit 10: 9.0 cores busy.",
  );
});

test("the line gives the free memory and the floor when the memory holds the command", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast([waiting(1, 4)], { ...MACHINE, freeMemory: 24 }),
    ),
    "Waiting for room for 4 processes, limit 10: 24% of the memory free, under the floor of 30%.",
  );
});

test("the line names everything that holds the command: the running, those ahead, the cores and the memory", () => {
  assert.equal(
    lineOfWaiting(
      standingOfTheLast(
        [running(1, 2), running(2, 6), waiting(3, 2), waiting(4, 4)],
        { ...MACHINE, busyCores: 7.25, freeMemory: 12 },
      ),
    ),
    "Waiting for room for 4 processes, limit 10: 2 processes running in /worktree/of/1 since 18:03; 6 processes running in /worktree/of/2 since 18:03; 2 processes waiting ahead in /worktree/of/3; 7.3 cores busy; 12% of the memory free, under the floor of 30%.",
  );
});

test("the line of giving up gives the minutes, and what holds the machine as the line of waiting does", () => {
  assert.equal(
    lineOfGivingUp(
      standingOfTheLast([running(1, 8), waiting(2, 4)], MACHINE),
      60,
    ),
    "No room in 60 minutes for 4 processes, limit 10: 8 processes running in /worktree/of/1 since 18:03.",
  );
});
