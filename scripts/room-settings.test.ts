import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  folderOfATest,
  ledgerWith,
} from "code-checks/scripts/ledger-of-a-test";
import {
  countIn,
  settingsIn,
  variablesOfTheRoom,
} from "code-checks/scripts/room-settings";

test("a count is a whole number over 0, written in digits alone", () => {
  assert.deepEqual(
    ["4", "10", "0", "1.5", "many", "04", "-3", "4 ", "", undefined].map(
      countIn,
    ),
    [
      4,
      10,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ],
  );
});

test("without its variables the ledger is under the home folder, nothing is held, and a wait lasts 60 minutes", () => {
  assert.deepEqual(variablesOfTheRoom({}), {
    ledger: join(homedir(), ".local", "state", "machine-room"),
    held: undefined,
    placed: undefined,
    session: undefined,
    minutesOfAWait: 60,
  });
});

test("the variables give the ledger, the count that is held, the mark of a placed command, the session and the minutes of a wait", () => {
  assert.deepEqual(
    variablesOfTheRoom({
      MACHINE_ROOM_LEDGER: "/a/ledger",
      MACHINE_ROOM_HELD: "8",
      MACHINE_ROOM_PLACED: "1",
      CLAUDE_CODE_SESSION_ID: "s-1",
      MACHINE_ROOM_WAIT_MINUTES: "0.25",
    }),
    {
      ledger: "/a/ledger",
      held: 8,
      placed: "1",
      session: "s-1",
      minutesOfAWait: 0.25,
    },
  );
});

test("minutes without a fraction are taken", () => {
  assert.equal(
    variablesOfTheRoom({ MACHINE_ROOM_WAIT_MINUTES: "90" }).minutesOfAWait,
    90,
  );
});

test("an empty value of a variable counts as no value", () => {
  assert.deepEqual(
    variablesOfTheRoom({
      MACHINE_ROOM_LEDGER: "",
      MACHINE_ROOM_HELD: "",
      MACHINE_ROOM_PLACED: "",
      CLAUDE_CODE_SESSION_ID: "",
      MACHINE_ROOM_WAIT_MINUTES: "",
    }),
    variablesOfTheRoom({}),
  );
});

test("minutes, a held count and a count that are read as infinite are refused, the first two with the name of the variable", () => {
  const digits = "9".repeat(309);
  assert.throws(
    () => variablesOfTheRoom({ MACHINE_ROOM_WAIT_MINUTES: digits }),
    { message: "MACHINE_ROOM_WAIT_MINUTES is not a number over 0" },
  );
  assert.throws(() => variablesOfTheRoom({ MACHINE_ROOM_HELD: digits }), {
    message: "MACHINE_ROOM_HELD is not a whole number over 0",
  });
  assert.equal(countIn(digits), undefined);
});

for (const minutes of ["soon", "0", "0.0", "-1", "1e3", "5 minutes", ".5"]) {
  test(`the minutes ${minutes} are refused with the name of the variable`, () => {
    assert.throws(
      () => variablesOfTheRoom({ MACHINE_ROOM_WAIT_MINUTES: minutes }),
      { message: "MACHINE_ROOM_WAIT_MINUTES is not a number over 0" },
    );
  });
}

for (const held of ["0", "2.5", "many", "x4", "4x"]) {
  test(`the held count ${held} is refused with the name of the variable`, () => {
    assert.throws(() => variablesOfTheRoom({ MACHINE_ROOM_HELD: held }), {
      message: "MACHINE_ROOM_HELD is not a whole number over 0",
    });
  });
}

test("a ledger without settings has the cores of the machine as its limit, the floor 30 and 5 seconds between looks", () => {
  assert.deepEqual(settingsIn(folderOfATest("ledger")), {
    limit: availableParallelism(),
    memoryFloor: 30,
    secondsBetweenLooks: 5,
  });
});

test("the settings give the limit, the floor and the seconds between looks", () => {
  const settings = { limit: 4, memoryFloor: 0, secondsBetweenLooks: 1 };
  assert.deepEqual(settingsIn(ledgerWith(settings)), settings);
});

test("the floor may be 100 and the seconds a fraction", () => {
  const settings = { limit: 1, memoryFloor: 100, secondsBetweenLooks: 0.05 };
  assert.deepEqual(settingsIn(ledgerWith(settings)), settings);
});

const DEFAULTS = settingsIn(folderOfATest("ledger"));

for (const [key, value] of Object.entries({
  limit: 4,
  memoryFloor: 55,
  secondsBetweenLooks: 2,
})) {
  test(`settings with ${key} alone keep the other two as they are without the file`, () => {
    assert.deepEqual(settingsIn(ledgerWith({ [key]: value })), {
      ...DEFAULTS,
      [key]: value,
    });
  });
}

test("settings with a placer alone give its words and keep the limit, the floor and the seconds as they are without the file", () => {
  const placer = ["place-it", "one word"];
  assert.deepEqual(settingsIn(ledgerWith({ placer })), { ...DEFAULTS, placer });
});

test("a key that the settings do not name is passed over", () => {
  assert.deepEqual(settingsIn(ledgerWith({ limit: 4, later: ["a", "b"] })), {
    ...DEFAULTS,
    limit: 4,
  });
});

for (const { placer, key } of [
  { placer: "place-it", key: "placer" },
  { placer: [], key: "placer.0" },
  { placer: ["place-it", ""], key: "placer.1" },
  { placer: ["place-it", 4], key: "placer.1" },
  { placer: [""], key: "placer.0" },
]) {
  test(`settings with the placer ${JSON.stringify(placer)} are refused with the file and the key`, () => {
    const ledger = ledgerWith({ placer });
    assert.throws(
      () => settingsIn(ledger),
      (error) =>
        error instanceof Error &&
        error.message.startsWith(`${join(ledger, "settings.json")}: ${key}: `),
    );
  });
}

for (const [key, value] of [
  ["limit", "many"],
  ["limit", 0],
  ["limit", 2.5],
  ["limit", -1],
  ["memoryFloor", 101],
  ["memoryFloor", -1],
  ["memoryFloor", "low"],
  ["secondsBetweenLooks", 0],
  ["secondsBetweenLooks", -5],
  ["secondsBetweenLooks", "5"],
] as const) {
  test(`settings with ${key} ${JSON.stringify(value)} are refused with the file and the key`, () => {
    const ledger = ledgerWith({ [key]: value });
    assert.throws(
      () => settingsIn(ledger),
      (error) =>
        error instanceof Error &&
        error.message.startsWith(`${join(ledger, "settings.json")}: ${key}: `),
    );
  });
}

test("settings with two values outside their form name both keys", () => {
  const ledger = ledgerWith({ limit: 0, memoryFloor: 101 });
  const file = join(ledger, "settings.json");
  assert.throws(
    () => settingsIn(ledger),
    (error) =>
      error instanceof Error &&
      error.message.split("\n").length === 2 &&
      error.message.includes(`${file}: limit: `) &&
      error.message.includes(`${file}: memoryFloor: `),
  );
});

test("settings that are not JSON are refused with the file", () => {
  const ledger = folderOfATest("ledger");
  const file = join(ledger, "settings.json");
  writeFileSync(file, "limit: 4");
  assert.throws(() => settingsIn(ledger), {
    message: `${file}: it is not JSON`,
  });
});
