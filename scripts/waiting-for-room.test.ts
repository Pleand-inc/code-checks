import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  existsSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import {
  countOfProcesses,
  entryNumber,
} from "code-checks/scripts/kinds-of-numbers";
import {
  entryOfThisProcessWith,
  entryWrittenIn,
  folderOfATest,
  ledgerWith,
  numbersIn,
  programNamed,
  programThatHoldsTheLockOf,
  SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import { entriesOf, filesIn } from "code-checks/scripts/room-entries";
import { underTheLockOf } from "code-checks/scripts/room-lock";
import {
  endEveryScriptThatRuns,
  environmentOf,
  holdWithARunningCommand,
  ledgerHeldByARunningCommand,
  ledgerWithRoom,
  pathBefore,
  PRINTS_THE_NUMBERS_OF_THE_LEDGER,
  STATUS_WITHOUT_ROOM,
  PRINTS_ITS_PID_AND_WAITS,
  PRINTS_ONE_LINE,
  runThrough,
  shell,
  startThrough,
  until,
  untilItPrints,
  untilItWaits,
  untilItWaitsForTheLock,
  WRITES_THE_FILE_OF_ITS_WORD,
} from "code-checks/scripts/room-script-of-a-test";
import type { StartedRun } from "code-checks/scripts/room-script-of-a-test";
import { type Seconds, seconds } from "code-checks/values/time";

const TIME_IN_ISO_8601 = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const HELD_BY_THE_RUNNING_COMMAND =
  "800 processes running in /folder/of/a/command since 18:03";

const A_MINUTE_THAT_ENDS_SOON = { MACHINE_ROOM_WAIT_MINUTES: "0.01" };

afterEach(endEveryScriptThatRuns);

function letGoOfTheRunningCommand(ledger: string) {
  rmSync(join(ledger, "1"));
}

function end(...runs: StartedRun[]) {
  for (const run of runs) {
    run.started.kill("SIGTERM");
  }
  return Promise.all(runs.map((run) => run.closed));
}

test("a command that waits for several looks says so in one line before it waits, and then prints its own line", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  });
  await untilItWaits(run);
  const beforeTheLooks = { ...run.printed };
  await wait(600);
  const afterTheLooks = { ...run.printed };
  letGoOfTheRunningCommand(ledger);
  const status = await run.closed;
  const line = `Waiting for room for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}.\n`;
  assert.deepEqual(
    { beforeTheLooks, afterTheLooks, status, atTheEnd: run.printed },
    {
      beforeTheLooks: { stdout: "", stderr: line },
      afterTheLooks: { stdout: "", stderr: line },
      status: 0,
      atTheEnd: { stdout: "ran\n", stderr: line },
    },
  );
});

test("a command that waited past the minutes of the variable ends with 75, says what holds the machine then, did not run and leaves no entry", () => {
  const ledger = ledgerHeldByARunningCommand();
  const file = join(folderOfATest("written"), "file");
  const run = runThrough(
    ["400", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    environmentOf(ledger, A_MINUTE_THAT_ENDS_SOON),
  );
  assert.deepEqual(
    {
      status: run.status,
      lines: run.stderr.split("\n"),
      written: existsSync(file),
      entries: numbersIn(ledger),
    },
    {
      status: STATUS_WITHOUT_ROOM,
      lines: [
        `Waiting for room for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}.`,
        `No room in 0.01 minutes for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}.`,
        "",
      ],
      written: false,
      entries: [1],
    },
  );
});

test("the line of giving up names the command that holds the machine when the minutes pass, and not the one that held it when the wait began", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const next = {
    processes: countOfProcesses.of(700),
    folder: "/folder/of/the/next",
  };
  const second = entryNumber.of(2);
  writeFileOfALedger(ledger, second, entryOfThisProcessWith(next));
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, { MACHINE_ROOM_WAIT_MINUTES: "0.05" }),
  });
  await untilItWaits(run);
  await underTheLockOf(ledger, () => {
    writeFileOfALedger(
      ledger,
      second,
      entryOfThisProcessWith({
        ...next,
        started: new Date(2026, 11, 8, 19, 4).toISOString(),
      }),
    );
    letGoOfTheRunningCommand(ledger);
  });
  assert.deepEqual(
    {
      status: await run.closed,
      stdout: run.printed.stdout,
      lines: run.printed.stderr.split("\n"),
    },
    {
      status: STATUS_WITHOUT_ROOM,
      stdout: "",
      lines: [
        `Waiting for room for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}; 700 processes waiting ahead in /folder/of/the/next.`,
        "No room in 0.05 minutes for 400 processes, limit 1000: 700 processes running in /folder/of/the/next since 19:04.",
        "",
      ],
    },
  );
});

test("a wait ends when its minutes have passed, not at the look after them, and the first measure lasts no more than a second", () => {
  const ledger = holdWithARunningCommand(
    ledgerWith({
      ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
      secondsBetweenLooks: 30,
    }),
    countOfProcesses.of(800),
  );
  const start = Date.now();
  const run = runThrough(
    ["400", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { MACHINE_ROOM_WAIT_MINUTES: "0.04" }),
  );
  assert.deepEqual(
    {
      status: run.status,
      withinTheSecondsOfTwoLooks: Date.now() - start < 15_000,
    },
    { status: STATUS_WITHOUT_ROOM, withinTheSecondsOfTwoLooks: true },
  );
});

async function millisecondsOfARunWith(secondsBetweenLooks: Seconds) {
  const ledger = ledgerWith({
    ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
    secondsBetweenLooks,
  });
  const start = Date.now();
  await startThrough(["2", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  }).closed;
  return Date.now() - start;
}

test("the first measure lasts the time between two looks when that is under a second", async () => {
  const [withShortLooks, withLooksOfASecond] = await Promise.all([
    millisecondsOfARunWith(seconds.of(0.05)),
    millisecondsOfARunWith(seconds.of(1)),
  ]);
  assert.ok(
    withLooksOfASecond - withShortLooks > 500,
    `${withShortLooks} ms with short looks, ${withLooksOfASecond} ms with looks of a second`,
  );
});

test("a command that waits looks again after the seconds of the settings", async () => {
  const log = join(folderOfATest("log"), "looks");
  const ledger = holdWithARunningCommand(
    ledgerWith({
      ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
      secondsBetweenLooks: 0.4,
    }),
    countOfProcesses.of(800),
  );
  const readsTheMemory = programNamed(
    "sysctl",
    `perl -MTime::HiRes=time -e 'printf "%.3f\\n", time' >> "${log}"; echo 64`,
  );
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, { PATH: pathBefore(readsTheMemory) }),
  });
  const looks = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map(Number);
  await until(() => existsSync(log) && looks().length >= 4);
  await end(run);
  const [first, second, third, fourth] = looks();
  assert.ok(first !== undefined && second !== undefined);
  assert.ok(third !== undefined && fourth !== undefined);
  const gaps = [second - first, third - second, fourth - third];
  assert.ok(
    gaps.every((gap) => gap >= 0.39 && gap < 3),
    `the gaps between the looks were ${gaps.join(", ")} seconds`,
  );
});

test("free memory under the floor holds a command, and its line gives the memory and the floor", () => {
  const ledger = ledgerWith({
    ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
    memoryFloor: 30,
  });
  const run = runThrough(
    ["2", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, {
      ...A_MINUTE_THAT_ENDS_SOON,
      PATH: pathBefore(programNamed("sysctl", "echo 24")),
    }),
  );
  assert.deepEqual(
    { status: run.status, firstLine: run.stderr.split("\n")[0] },
    {
      status: STATUS_WITHOUT_ROOM,
      firstLine:
        "Waiting for room for 2 processes, limit 1000: 24% of the memory free, under the floor of 30%.",
    },
  );
});

for (const [what, program] of Object.entries({
  "free memory at the floor": "echo 30",
  "free memory that cannot be read": "exit 1",
})) {
  test(`with ${what} a command starts`, () => {
    const ledger = ledgerWith({
      ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
      memoryFloor: 30,
    });
    const run = runThrough(
      ["2", "--", ...shell(PRINTS_ONE_LINE)],
      environmentOf(ledger, {
        PATH: pathBefore(programNamed("sysctl", program)),
      }),
    );
    assert.deepEqual(run, { status: 0, stdout: "ran\n", stderr: "" });
  });
}

test("busy cores hold a command when the ledger holds nothing, and its line gives their count", async () => {
  const ledger = ledgerWith({
    ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
    limit: 1,
  });
  const keepsACoreBusy = spawn("/bin/sh", ["-c", "while :; do :; done"], {
    stdio: "ignore",
  });
  const run = startThrough(["1", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, A_MINUTE_THAT_ENDS_SOON),
  });
  const status = await run.closed;
  keepsACoreBusy.kill("SIGKILL");
  assert.deepEqual(
    {
      status,
      stdout: run.printed.stdout,
      firstLine:
        /^Waiting for room for 1 process, limit 1: \d+\.\d cores busy\.\n/.test(
          run.printed.stderr,
        ),
    },
    { status: STATUS_WITHOUT_ROOM, stdout: "", firstLine: true },
  );
});

test("of two commands that are started at the same moment and fit one at a time, the second starts after the first ended", async () => {
  const ledger = ledgerWithRoom();
  const log = join(folderOfATest("log"), "runs");
  const runs = [1, 2].map(() =>
    startThrough(
      [
        "600",
        "--",
        ...shell('echo start >> "$1"; sleep 0.4; echo end >> "$1"', log),
      ],
      { env: environmentOf(ledger) },
    ),
  );
  const statuses = await Promise.all(runs.map((run) => run.closed));
  assert.deepEqual(
    { statuses, log: readFileSync(log, "utf8"), entries: numbersIn(ledger) },
    { statuses: [0, 0], log: "start\nend\nstart\nend\n", entries: [] },
  );
});

test("20 scripts that are started at the same moment get 20 numbers, and every entry is whole at every reading without the lock", async () => {
  const ledger = ledgerWithRoom();
  const runs = Array.from({ length: 20 }, () =>
    startThrough(["1", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
      env: environmentOf(ledger),
    }),
  );
  const filesThatWereNotWhole = new Array<string>();
  await until(() => {
    const files = filesIn(ledger);
    filesThatWereNotWhole.push(
      ...files
        .filter((file) => file.entry === undefined)
        .map((file) => file.file),
    );
    return (
      entriesOf(files).filter(({ entry }) => entry.started !== undefined)
        .length === 20
    );
  });
  const entries = entriesOf(filesIn(ledger));
  await end(...runs);
  assert.deepEqual(
    {
      numbers: entries.map((entry) => entry.number),
      scripts: new Set(entries.map(({ entry }) => entry.pid)).size,
      filesThatWereNotWhole,
    },
    {
      numbers: Array.from({ length: 20 }, (_, index) => index + 1),
      scripts: 20,
      filesThatWereNotWhole: [],
    },
  );
});

test("the room of a script that is ended with SIGKILL while its command runs goes to the command that waits, and its entry is removed", async () => {
  const ledger = ledgerWithRoom();
  const ended = startThrough(
    ["600", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)],
    {
      env: environmentOf(ledger),
    },
  );
  await untilItPrints(ended);
  const waiting = startThrough(
    ["600", "--", ...shell(PRINTS_THE_NUMBERS_OF_THE_LEDGER)],
    { env: environmentOf(ledger) },
  );
  await untilItWaits(waiting);
  const entriesWhileItWaited = numbersIn(ledger);
  ended.started.kill("SIGKILL");
  const status = await waiting.closed;
  process.kill(Number(ended.printed.stdout), "SIGKILL");
  assert.deepEqual(
    { entriesWhileItWaited, status, entriesWhileItRan: waiting.printed.stdout },
    { entriesWhileItWaited: [1, 2], status: 0, entriesWhileItRan: "2\n" },
  );
});

test("the place of a script that is ended with SIGKILL while it waits goes to the command behind it, whose line named it", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const folder = realpathSync(folderOfATest("checkout"));
  const ahead = startThrough(["900", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
    cwd: folder,
  });
  await untilItWaits(ahead);
  const behind = startThrough(["100", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  });
  await untilItWaits(behind);
  ahead.started.kill("SIGKILL");
  const status = await behind.closed;
  assert.deepEqual(
    { status, printed: behind.printed, entries: numbersIn(ledger) },
    {
      status: 0,
      printed: {
        stdout: "ran\n",
        stderr: `Waiting for room for 100 processes, limit 1000: 900 processes waiting ahead in ${folder}.\n`,
      },
      entries: [1],
    },
  );
});

test("a small command that fits does not start while a larger one that asked before it waits, and starts after it", async () => {
  const ledger = holdWithARunningCommand(
    ledgerWithRoom(),
    countOfProcesses.of(600),
  );
  const large = startThrough(
    ["800", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)],
    {
      env: environmentOf(ledger),
    },
  );
  await untilItWaits(large);
  const small = startThrough(
    ["200", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)],
    {
      env: environmentOf(ledger),
    },
  );
  await untilItWaits(small);
  await wait(300);
  const startedWhileTheLargeOneWaited = small.printed.stdout;
  letGoOfTheRunningCommand(ledger);
  await untilItPrints(small);
  const starts = entriesOf(filesIn(ledger)).map(({ entry }) => entry.started);
  await end(large, small);
  const [ofTheLarge, ofTheSmall] = starts;
  assert.ok(ofTheLarge !== undefined && ofTheSmall !== undefined);
  assert.deepEqual(
    {
      startedWhileTheLargeOneWaited,
      theLargeOneStartedFirst: ofTheLarge <= ofTheSmall,
    },
    { startedWhileTheLargeOneWaited: "", theLargeOneStartedFirst: true },
  );
});

test("while another program holds the lock the script makes no entry and starts nothing, and it does both once the lock is free", async () => {
  const ledger = ledgerWithRoom();
  const file = join(folderOfATest("written"), "file");
  const other = await programThatHoldsTheLockOf(ledger);
  const run = startThrough(
    ["2", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    { env: environmentOf(ledger) },
  );
  await untilItWaitsForTheLock(run);
  const whileTheLockWasHeld = {
    entries: numbersIn(ledger),
    written: existsSync(file),
    status: run.started.exitCode,
  };
  other.stdin.end();
  assert.deepEqual(
    {
      whileTheLockWasHeld,
      status: await run.closed,
      written: existsSync(file),
    },
    {
      whileTheLockWasHeld: { entries: [], written: false, status: null },
      status: 0,
      written: true,
    },
  );
});

test("a signal to a script that waits for a lock that another program keeps ends it with 1 at once, and it made no entry", async () => {
  const ledger = ledgerWithRoom();
  const other = await programThatHoldsTheLockOf(ledger);
  const run = startThrough(["2", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  });
  await untilItWaitsForTheLock(run);
  run.started.kill("SIGTERM");
  const status = await run.closed;
  const lockWasStillHeld = other.exitCode === null;
  other.stdin.end();
  assert.deepEqual(
    {
      status,
      printed: run.printed,
      entries: numbersIn(ledger),
      lockWasStillHeld,
    },
    {
      status: 1,
      printed: { stdout: "", stderr: "" },
      entries: [],
      lockWasStillHeld: true,
    },
  );
});

test("a signal to a script that waits behind and then for a lock that another program keeps ends it with 1 at once, says no more than its line of waiting, and leaves its entry", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  });
  await untilItWaits(run);
  const other = await programThatHoldsTheLockOf(ledger);
  await untilItWaitsForTheLock(run);
  run.started.kill("SIGTERM");
  const status = await run.closed;
  const lockWasStillHeld = other.exitCode === null;
  other.stdin.end();
  assert.deepEqual(
    {
      status,
      stdout: run.printed.stdout,
      linesOnTheStandardError: run.printed.stderr.split("\n").length,
      entries: numbersIn(ledger),
      lockWasStillHeld,
    },
    {
      status: 1,
      stdout: "",
      linesOnTheStandardError: 2,
      entries: [1, 2],
      lockWasStillHeld: true,
    },
  );
});

test("while one script runs its command and another waits, a third program takes the lock at once", async () => {
  const ledger = ledgerWithRoom();
  const running = startThrough(
    ["600", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)],
    { env: environmentOf(ledger) },
  );
  await untilItPrints(running);
  const waiting = startThrough(["600", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger),
  });
  await untilItWaits(waiting);
  const start = Date.now();
  const entries = await underTheLockOf(ledger, () => numbersIn(ledger));
  const milliseconds = Date.now() - start;
  await end(running, waiting);
  assert.deepEqual(
    { entries, atOnce: milliseconds < 2000 },
    { entries: [1, 2], atOnce: true },
  );
});

test("the entry of a command holds every key but the time of start while it waits, and that time as well while it runs", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const folder = realpathSync(folderOfATest("checkout"));
  const words = shell(PRINTS_ITS_PID_AND_WAITS);
  const run = startThrough(["400", "--", ...words], {
    env: environmentOf(ledger),
    cwd: folder,
  });
  const entry = () => entryWrittenIn(ledger, entryNumber.of(2));
  await untilItWaits(run);
  const { asked, processStarted, ...whileItWaits } = entry();
  letGoOfTheRunningCommand(ledger);
  await untilItPrints(run);
  const { started, ...whileItRuns } = entry();
  await end(run);
  const whatStays = {
    version: 1,
    pid: run.started.pid,
    processes: 400,
    folder,
    command: words,
  };
  assert.deepEqual(
    {
      whileItWaits,
      whileItRuns,
      asked: TIME_IN_ISO_8601.test(String(asked)),
      started: TIME_IN_ISO_8601.test(String(started)),
      processStarted: /^\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}$/.test(
        String(processStarted),
      ),
    },
    {
      whileItWaits: whatStays,
      whileItRuns: { ...whatStays, asked, processStarted },
      asked: true,
      started: true,
      processStarted: true,
    },
  );
});

test("an entry that the script did not write, of a process that runs, holds a command as an entry of the script does", () => {
  const ledger = ledgerWithRoom();
  writeFileSync(
    join(ledger, "5"),
    JSON.stringify({
      ...entryOfThisProcessWith({ processes: countOfProcesses.of(800) }),
      started: "2026-12-08T18:03:00+09:00",
      writtenBy: "a program of another repository",
    }),
  );
  const run = runThrough(
    ["400", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, A_MINUTE_THAT_ENDS_SOON),
  );
  assert.deepEqual(
    { status: run.status, stdout: run.stdout, entries: numbersIn(ledger) },
    { status: STATUS_WITHOUT_ROOM, stdout: "", entries: [5] },
  );
});
