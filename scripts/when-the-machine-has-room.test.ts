import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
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
  folderOfATest,
  ledgerWith,
  numbersIn,
  programNamed,
  programOfTheLock,
  programThatHoldsTheLockOf,
  SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import { entriesOf, filesIn } from "code-checks/scripts/room-entries";
import {
  endEveryScriptThatRuns,
  environmentOf,
  holdWithARunningCommand,
  isRunning,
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
import { processId } from "code-checks/values/processes";

const script = join(import.meta.dirname, "when-the-machine-has-room.ts");

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const MILLISECONDS_OF_AN_END_AT_ONCE = 10_000;

afterEach(endEveryScriptThatRuns);

function fileThatACommandWrites() {
  return join(folderOfATest("written"), "file");
}

test("the command gets its words as they were given, without a shell", () => {
  const words = ["a b", "scripts/**/*.test.ts", "$HOME"];
  const run = runThrough(
    ["2", "--", ...shell('printf "%s\\n" "$@"', ...words)],
    environmentOf(ledgerWithRoom()),
  );
  assert.deepEqual(run.stdout.split("\n"), [...words, ""]);
});

test("the command runs in the folder of the script, with the environment of the caller", async () => {
  const folder = folderOfATest("folder");
  const run = startThrough(
    ["2", "--", ...shell('pwd -P; echo "$OF_THE_CALLER"')],
    {
      env: environmentOf(ledgerWithRoom(), { OF_THE_CALLER: "its value" }),
      cwd: folder,
    },
  );
  await run.closed;
  assert.deepEqual(run.printed.stdout.split("\n"), [
    realpathSync(folder),
    "its value",
    "",
  ]);
});

test("with room at the first look the run prints the line of the command and nothing else", () => {
  const run = runThrough(
    ["2", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledgerWithRoom()),
  );
  assert.deepEqual(run, { status: 0, stdout: "ran\n", stderr: "" });
});

const WORDS_THAT_ARE_REFUSED = {
  "no word": () => [],
  "a count alone": () => ["2"],
  "no command after the separator": () => ["2", "--"],
  "no separator": (file: string) => [
    "2",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
  "another word in the place of the separator": (file: string) => [
    "2",
    "-",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
  "the count 0": (file: string) => [
    "0",
    "--",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
  "the count 1.5": (file: string) => [
    "1.5",
    "--",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
  "the count many": (file: string) => [
    "many",
    "--",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
  "a count that is read as infinite": (file: string) => [
    "9".repeat(309),
    "--",
    ...shell(WRITES_THE_FILE_OF_ITS_WORD, file),
  ],
};

for (const [what, wordsWith] of Object.entries(WORDS_THAT_ARE_REFUSED)) {
  test(`with ${what} the script says how it is used, ends with 2, starts nothing and leaves no entry`, () => {
    const ledger = ledgerWithRoom();
    const file = fileThatACommandWrites();
    const run = runThrough(wordsWith(file), environmentOf(ledger));
    assert.deepEqual(
      {
        status: run.status,
        saysHow: run.stderr.startsWith(
          "usage: node scripts/when-the-machine-has-room.ts <count of processes> -- <command> [words]",
        ),
        written: existsSync(file),
        entries: numbersIn(ledger),
      },
      { status: 2, saysHow: true, written: false, entries: [] },
    );
  });
}

test("a count over the limit is refused at once with the count and the limit, and nothing is started and no entry is left", () => {
  const ledger = ledgerWith({ limit: 10 });
  const file = fileThatACommandWrites();
  const run = runThrough(
    ["12", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    environmentOf(ledger),
  );
  assert.deepEqual(
    {
      status: run.status,
      stderr: run.stderr,
      written: existsSync(file),
      entries: numbersIn(ledger),
    },
    {
      status: 2,
      stderr: "12 processes asked for, over the limit of 10 of this machine\n",
      written: false,
      entries: [],
    },
  );
});

test("a count that is the limit is not refused", () => {
  const ledger = ledgerWith({
    ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
    limit: 12,
  });
  writeFileOfALedger(
    ledger,
    entryNumber.of(1),
    entryOfThisProcessWith({ started: "2026-12-08T09:03:00Z" }),
  );
  const run = runThrough(
    ["12", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { MACHINE_ROOM_WAIT_MINUTES: "0.001" }),
  );
  assert.equal(run.status, STATUS_WITHOUT_ROOM);
});

for (const [said, minutes] of Object.entries({
  soon: "soon",
  0: "0",
  "that are read as infinite": "9".repeat(309),
})) {
  test(`the minutes ${said} are refused with the name of the variable, and nothing is started and no entry is left`, () => {
    const ledger = ledgerWithRoom();
    const file = fileThatACommandWrites();
    const run = runThrough(
      ["2", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
      environmentOf(ledger, { MACHINE_ROOM_WAIT_MINUTES: minutes }),
    );
    assert.deepEqual(
      {
        status: run.status,
        stderr: run.stderr,
        written: existsSync(file),
        entries: numbersIn(ledger),
      },
      {
        status: 2,
        stderr: "MACHINE_ROOM_WAIT_MINUTES is not a number over 0\n",
        written: false,
        entries: [],
      },
    );
  });
}

test("settings outside their form are refused with the file and the key, and nothing is started", () => {
  const ledger = ledgerWith({ limit: 0 });
  const file = fileThatACommandWrites();
  const run = runThrough(
    ["2", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    environmentOf(ledger),
  );
  assert.deepEqual(
    {
      status: run.status,
      names: run.stderr.startsWith(`${join(ledger, "settings.json")}: limit: `),
      written: existsSync(file),
      entries: numbersIn(ledger),
    },
    { status: 2, names: true, written: false, entries: [] },
  );
});

test("the script ends with the status of a command that fails, and leaves no entry", () => {
  const ledger = ledgerWithRoom();
  const run = runThrough(
    ["2", "--", ...shell("exit 3")],
    environmentOf(ledger),
  );
  assert.deepEqual(
    { status: run.status, entries: numbersIn(ledger) },
    { status: 3, entries: [] },
  );
});

test("an entry that cannot be removed after the command is named with its error, and the script still ends with the status of the command", () => {
  const ledger = ledgerWithRoom();
  try {
    const run = runThrough(
      ["2", "--", ...shell('chmod a-w "$1"', ledger)],
      environmentOf(ledger),
    );
    assert.deepEqual(
      { ...run, entries: numbersIn(ledger) },
      {
        status: 0,
        stdout: "",
        stderr: `Error: EACCES, Permission denied: '${join(ledger, "1")}'\n`,
        entries: [1],
      },
    );
  } finally {
    chmodSync(ledger, 0o755);
  }
});

test("a command that cannot be started is named, and the script ends with 1 and leaves no entry", () => {
  const ledger = ledgerWithRoom();
  const run = runThrough(
    ["2", "--", "no-such-command-of-code-checks"],
    environmentOf(ledger),
  );
  assert.deepEqual(
    {
      status: run.status,
      names:
        run.stderr.startsWith("no-such-command-of-code-checks: ") &&
        run.stderr.includes("ENOENT"),
      entries: numbersIn(ledger),
    },
    { status: 1, names: true, entries: [] },
  );
});

test("a name of a command that node refuses before it starts anything is named, and no entry is left", () => {
  const ledger = ledgerWithRoom();
  const run = runThrough(["2", "--", ""], environmentOf(ledger));
  assert.deepEqual(
    {
      status: run.status,
      names: run.stderr.startsWith(": ") && run.stderr.includes("empty"),
      entries: numbersIn(ledger),
    },
    { status: 1, names: true, entries: [] },
  );
});

test("when SIGKILL ends the command the script ends with 1 and leaves no entry", async () => {
  const ledger = ledgerWithRoom();
  const run = startThrough(["2", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
    env: environmentOf(ledger),
  });
  await untilItPrints(run);
  const entriesWhileItRan = numbersIn(ledger);
  process.kill(Number(run.printed.stdout), "SIGKILL");
  assert.deepEqual(
    {
      entriesWhileItRan,
      status: await run.closed,
      entries: numbersIn(ledger),
    },
    { entriesWhileItRan: [1], status: 1, entries: [] },
  );
});

test("a command that removes the ledger still gives its status to the script, which names the program of the lock", () => {
  const ledger = ledgerWithRoom();
  const run = runThrough(
    ["2", "--", ...shell('rm -rf "$MACHINE_ROOM_LEDGER"; exit 4')],
    environmentOf(ledger),
  );
  assert.deepEqual(
    {
      status: run.status,
      namesTheProgram: run.stderr.includes(`${programOfTheLock}: `),
    },
    { status: 4, namesTheProgram: true },
  );
});

for (const signal of SIGNALS_PASSED_ON) {
  test(`${signal} to the script ends its command, and the script ends with 1 and leaves no entry`, async () => {
    const ledger = ledgerWithRoom();
    const run = startThrough(["2", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
      env: environmentOf(ledger),
    });
    await untilItPrints(run);
    run.started.kill(signal);
    assert.deepEqual(
      {
        status: await run.closed,
        commandIsRunning: isRunning(processId.of(Number(run.printed.stdout))),
        entries: numbersIn(ledger),
      },
      { status: 1, commandIsRunning: false, entries: [] },
    );
  });

  test(`while a command that caught ${signal} runs on, the ledger holds the entry of the script with its count`, async () => {
    const ledger = ledgerWithRoom();
    const run = startThrough(
      [
        "600",
        "--",
        ...shell(
          `trap "echo caught" ${signal.slice(3)}; echo $$; while :; do sleep 0.1; done`,
        ),
      ],
      { env: environmentOf(ledger) },
    );
    await untilItPrints(run);
    run.started.kill(signal);
    await until(() => run.printed.stdout.includes("caught"));
    await wait(300);
    const whileTheCommandRunsOn = {
      status: run.started.exitCode,
      held: entriesOf(filesIn(ledger)).map(({ entry }) => entry.processes),
    };
    process.kill(Number.parseInt(run.printed.stdout, 10), "SIGKILL");
    await run.closed;
    assert.deepEqual(
      { whileTheCommandRunsOn, entriesAfterItEnded: numbersIn(ledger) },
      {
        whileTheCommandRunsOn: { status: null, held: [600] },
        entriesAfterItEnded: [],
      },
    );
  });

  test(`${signal} to a script that waits ends it with 1, without the command and without an entry, at once in a pause of a minute between two looks`, async () => {
    const ledger = holdWithARunningCommand(
      ledgerWith({
        ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
        secondsBetweenLooks: 60,
      }),
      countOfProcesses.of(800),
    );
    const file = fileThatACommandWrites();
    const run = startThrough(
      ["400", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
      { env: environmentOf(ledger) },
    );
    await untilItWaits(run);
    const entriesWhileItWaited = numbersIn(ledger);
    const signalled = Date.now();
    run.started.kill(signal);
    const status = await run.closed;
    assert.deepEqual(
      {
        entriesWhileItWaited,
        status,
        endedAtOnce: Date.now() - signalled < MILLISECONDS_OF_AN_END_AT_ONCE,
        written: existsSync(file),
        entries: numbersIn(ledger),
      },
      {
        entriesWhileItWaited: [1, 2],
        status: 1,
        endedAtOnce: true,
        written: false,
        entries: [1],
      },
    );
  });
}

test("a signal while the look that found room lets go of the lock ends the script with 1, without the command and without an entry", async () => {
  const ledger = ledgerWithRoom();
  const ends = join(folderOfATest("ends"), "ends");
  const programThatLingers = programNamed(
    programOfTheLock,
    `/usr/bin/${programOfTheLock} "$@"; echo >> "${ends}"; sleep 2`,
  );
  const file = fileThatACommandWrites();
  const run = startThrough(
    ["2", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    { env: environmentOf(ledger, { PATH: pathBefore(programThatLingers) }) },
  );
  await until(() => existsSync(ends) && readFileSync(ends, "utf8") === "\n\n");
  run.started.kill("SIGTERM");
  assert.deepEqual(
    {
      status: await run.closed,
      written: existsSync(file),
      entries: numbersIn(ledger),
    },
    { status: 1, written: false, entries: [] },
  );
});

test("a signal while the script waits for a lock that another program keeps, to give its room back after its command ended, ends it at once with the status of the command, and its entry stays", async () => {
  const ledger = ledgerWithRoom();
  const go = join(folderOfATest("go"), "go");
  const run = startThrough(
    [
      "2",
      "--",
      ...shell(
        'echo ran; while [ ! -e "$1" ]; do sleep 0.05; done; exit 3',
        go,
      ),
    ],
    { env: environmentOf(ledger) },
  );
  await untilItPrints(run);
  const other = await programThatHoldsTheLockOf(ledger);
  writeFileSync(go, "");
  await untilItWaitsForTheLock(run);
  run.started.kill("SIGTERM");
  const status = await Promise.race([
    run.closed,
    wait(MILLISECONDS_OF_AN_END_AT_ONCE).then(() => "still running"),
  ]);
  const lockWasStillHeld = other.exitCode === null;
  other.stdin.end();
  assert.deepEqual(
    {
      status,
      stderr: run.printed.stderr,
      entries: numbersIn(ledger),
      lockWasStillHeld,
    },
    { status: 3, stderr: "", entries: [1], lockWasStillHeld: true },
  );
});

test("a script inside a command that holds room starts its command at once, and the ledger holds one entry", () => {
  const ledger = ledgerWithRoom();
  const run = runThrough(
    [
      "800",
      "--",
      process.execPath,
      script,
      "800",
      "--",
      ...shell(PRINTS_THE_NUMBERS_OF_THE_LEDGER),
    ],
    environmentOf(ledger),
  );
  assert.deepEqual(run, { status: 0, stdout: "1\n", stderr: "" });
});

test("a command gets the count of its script as the count that is held", () => {
  const run = runThrough(
    ["7", "--", ...shell('echo "$MACHINE_ROOM_HELD"')],
    environmentOf(ledgerWithRoom()),
  );
  assert.equal(run.stdout, "7\n");
});

test("a command of a script inside a command gets the count of the inner script", () => {
  const run = runThrough(
    ["3", "--", ...shell('echo "$MACHINE_ROOM_HELD"')],
    environmentOf(ledgerWithRoom(), { MACHINE_ROOM_HELD: "8" }),
  );
  assert.equal(run.stdout, "3\n");
});

test("a count over the count that is held is refused with both counts, and nothing is started", () => {
  const file = fileThatACommandWrites();
  const run = runThrough(
    ["9", "--", ...shell(WRITES_THE_FILE_OF_ITS_WORD, file)],
    environmentOf(ledgerWithRoom(), { MACHINE_ROOM_HELD: "4" }),
  );
  assert.deepEqual(
    { status: run.status, stderr: run.stderr, written: existsSync(file) },
    {
      status: 2,
      stderr: "9 processes asked for, inside a command that holds 4\n",
      written: false,
    },
  );
});

test("a script inside a command that holds its count runs its command without a ledger: settings that are not of their form are not read, and no folder is made", () => {
  const unreadable = ledgerWith("not settings");
  const missing = join(folderOfATest("ledger"), "missing");
  const runs = [unreadable, missing].map((ledger) =>
    runThrough(
      ["4", "--", ...shell(PRINTS_ONE_LINE)],
      environmentOf(ledger, { MACHINE_ROOM_HELD: "4" }),
    ),
  );
  assert.deepEqual(
    { runs, folderWasMade: existsSync(missing) },
    {
      runs: [
        { status: 0, stdout: "ran\n", stderr: "" },
        { status: 0, stdout: "ran\n", stderr: "" },
      ],
      folderWasMade: false,
    },
  );
});

function runInsideACommandThatHolds(held: string) {
  const ledger = ledgerWithRoom();
  const run = runThrough(
    ["4", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { MACHINE_ROOM_HELD: held }),
  );
  return { run, entries: numbersIn(ledger) };
}

const REFUSAL_OF_A_HELD_COUNT = {
  run: {
    status: 2,
    stdout: "",
    stderr: "MACHINE_ROOM_HELD is not a whole number over 0\n",
  },
  entries: [],
};

test("a held count that is not a count is refused with the name of the variable", () => {
  assert.deepEqual(runInsideACommandThatHolds("all"), REFUSAL_OF_A_HELD_COUNT);
});

test("a held count that is read as infinite is refused with the name of the variable, and no entry is left", () => {
  assert.deepEqual(
    runInsideACommandThatHolds("9".repeat(309)),
    REFUSAL_OF_A_HELD_COUNT,
  );
});

test("with an empty value of the held count a command without room waits", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, { MACHINE_ROOM_HELD: "" }),
  });
  await untilItWaits(run);
  const stdoutWhileItWaits = run.printed.stdout;
  run.started.kill("SIGTERM");
  await run.closed;
  assert.equal(stdoutWhileItWaits, "");
});

async function entriesOfARunIn(ledger: string, environment: NodeJS.ProcessEnv) {
  const run = startThrough(["1", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
    env: environment,
  });
  await until(() => existsSync(ledger) && numbersIn(ledger).length > 0);
  const entries = entriesOf(filesIn(ledger)).map(({ entry }) => entry.pid);
  run.started.kill("SIGTERM");
  await run.closed;
  return { entries, ofTheScript: [run.started.pid] };
}

test("without its variable the ledger is made as .local/state/machine-room under a home folder that holds no .local, and holds the entry of the command", async () => {
  const home = folderOfATest("home");
  const { entries, ofTheScript } = await entriesOfARunIn(
    join(home, ".local", "state", "machine-room"),
    environmentOf("", { HOME: home }),
  );
  assert.deepEqual(entries, ofTheScript);
});

test("a ledger that the variable names and that does not exist is made, and holds the entry of the command", async () => {
  const ledger = join(folderOfATest("ledger"), "not", "there");
  const { entries, ofTheScript } = await entriesOfARunIn(
    ledger,
    environmentOf(ledger),
  );
  assert.deepEqual(entries, ofTheScript);
});

test("commands of two checkouts without the variable have their entries in the one folder of the user", async () => {
  const home = folderOfATest("home");
  const ledger = join(home, ".local", "state", "machine-room");
  const checkouts = [folderOfATest("checkout"), folderOfATest("checkout")];
  mkdirSync(ledger, { recursive: true });
  writeFileSync(
    join(ledger, "settings.json"),
    JSON.stringify(SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH),
  );
  const runs = checkouts.map((checkout) =>
    startThrough(["1", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
      env: environmentOf("", { HOME: home }),
      cwd: checkout,
    }),
  );
  await until(() => numbersIn(ledger).length === 2);
  const folders = entriesOf(filesIn(ledger)).map(({ entry }) => entry.folder);
  for (const run of runs) {
    run.started.kill("SIGTERM");
  }
  await Promise.all(runs.map((run) => run.closed));
  assert.deepEqual(
    folders.toSorted(),
    checkouts.map((checkout) => realpathSync(checkout)).toSorted(),
  );
});
