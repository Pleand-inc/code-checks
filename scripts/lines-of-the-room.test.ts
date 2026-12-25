import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";

import {
  folderOfATest,
  ledgerWith,
  numbersIn,
  programThatHoldsTheLockOf,
} from "code-checks/scripts/ledger-of-a-test";
import {
  ANSWERS_HERE,
  answersElsewhere,
  fileOfAPlacer,
  GIVEN,
  linesOf,
  OTHER,
  roomWithAPlacer,
  waitsAfterItWroteItsPid,
} from "code-checks/scripts/placer-of-a-test";
import {
  endEveryScriptThatRuns,
  environmentOf,
  ledgerHeldByARunningCommand,
  ledgerWithRoom,
  PRINTS_ITS_PID_AND_WAITS,
  PRINTS_ONE_LINE,
  runTheListing,
  runThrough,
  shell,
  startThrough,
  STATUS_WITHOUT_ROOM,
  until,
  untilItPrints,
  untilItWaits,
  untilItWaitsForTheLock,
} from "code-checks/scripts/room-script-of-a-test";
import { plain } from "code-checks/values/kind";
import { type Days, days } from "code-checks/values/places";
import * as z from "zod";

const script = join(import.meta.dirname, "when-the-machine-has-room.ts");

const MILLISECONDS_IN_A_DAY = 86_400_000;

const OF_A_SESSION = { CLAUDE_CODE_SESSION_ID: "s-1" };

const A_MINUTE_THAT_ENDS_SOON = { MACHINE_ROOM_WAIT_MINUTES: "0.01" };

const KEYS_OF_A_COMMAND_THAT_STARTED = [
  "version",
  "session",
  "asked",
  "started",
  "ended",
];

const KEYS_OF_A_COMMAND_THAT_DID_NOT_START = [
  "version",
  "session",
  "asked",
  "ended",
];

const timeInUtc = z.iso.datetime();

const lineOfAWait = z.object({
  version: z.literal(1),
  session: z.string(),
  asked: timeInUtc,
  started: timeInUtc.optional(),
  ended: timeInUtc,
});

afterEach(endEveryScriptThatRuns);

function dayBeforeToday(passed: Days) {
  return new Date(Date.now() - plain(passed) * MILLISECONDS_IN_A_DAY)
    .toISOString()
    .split("T")[0];
}

function linesIn(ledger: string) {
  return readdirSync(join(ledger, "ended"))
    .flatMap((name) =>
      readFileSync(join(ledger, "ended", name), "utf8").split("\n"),
    )
    .filter((line) => line !== "")
    .map((line) => {
      const written = z.looseObject({}).parse(JSON.parse(line));
      return { keys: Object.keys(written), ...lineOfAWait.parse(written) };
    });
}

function sessionsIn(ledger: string) {
  return linesIn(ledger).map(({ session }) => session);
}

function keysIn(ledger: string) {
  return linesIn(ledger).map(({ keys }) => keys);
}

function ledgerThatTakesNoLine() {
  const ledger = ledgerWithRoom();
  writeFileSync(join(ledger, "ended"), "a file");
  return ledger;
}

function fileOfTodayIn(ledger: string) {
  return join(ledger, "ended", `${dayBeforeToday(days.of(0))}.jsonl`);
}

test("a command of a session that waited and ran leaves one line with its session and the times at which it asked, started and ended, in that order, with the wait before the start", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = startThrough(["400", "--", ...shell("sleep 0.2; exit 3")], {
    env: environmentOf(ledger, OF_A_SESSION),
  });
  await untilItWaits(run);
  const waited = Date.now();
  rmSync(join(ledger, "1"));
  const status = await run.closed;
  const [line, ...others] = linesIn(ledger);
  assert.ok(line?.started !== undefined);
  assert.deepEqual(
    {
      status,
      others,
      keys: line.keys,
      session: line.session,
      askedBeforeTheWait: Date.parse(line.asked) < waited,
      startedAfterTheWait: Date.parse(line.started) >= waited,
      ranForItsTime:
        Date.parse(line.ended) - Date.parse(line.started) >= 200 &&
        Date.parse(line.ended) <= Date.now(),
    },
    {
      status: 3,
      others: [],
      keys: KEYS_OF_A_COMMAND_THAT_STARTED,
      session: "s-1",
      askedBeforeTheWait: true,
      startedAfterTheWait: true,
      ranForItsTime: true,
    },
  );
});

test("a command of a session that found no room in its minutes leaves one line without a time of start", () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = runThrough(
    ["400", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { ...OF_A_SESSION, ...A_MINUTE_THAT_ENDS_SOON }),
  );
  assert.deepEqual(
    { status: run.status, keys: keysIn(ledger), sessions: sessionsIn(ledger) },
    {
      status: STATUS_WITHOUT_ROOM,
      keys: [KEYS_OF_A_COMMAND_THAT_DID_NOT_START],
      sessions: ["s-1"],
    },
  );
});

test("a command of a session whose wait for room a signal ended leaves one line without a time of start", async () => {
  const ledger = ledgerHeldByARunningCommand();
  const run = startThrough(["400", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, OF_A_SESSION),
  });
  await untilItWaits(run);
  run.started.kill("SIGTERM");
  await run.closed;
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_DID_NOT_START]);
});

test("a command of a session that cannot be started leaves one line with the time of its start", () => {
  const ledger = ledgerWithRoom();
  runThrough(
    ["2", "--", "no-such-command-of-code-checks"],
    environmentOf(ledger, OF_A_SESSION),
  );
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_STARTED]);
});

test("a command of a session that SIGKILL ended leaves one line with the time of its start", async () => {
  const ledger = ledgerWithRoom();
  const run = startThrough(["2", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
    env: environmentOf(ledger, OF_A_SESSION),
  });
  await untilItPrints(run);
  process.kill(Number(run.printed.stdout), "SIGKILL");
  await run.closed;
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_STARTED]);
});

function linesOtherThanOfAWait(printed: string) {
  return printed
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("Waiting for room "));
}

test("commands of sessions that end at the same moment beside an old file leave a whole line each, end with their own status and print nothing of the old file", async () => {
  const ledger = ledgerWithRoom();
  mkdirSync(join(ledger, "ended"));
  writeFileSync(
    join(ledger, "ended", `${dayBeforeToday(days.of(32))}.jsonl`),
    "",
  );
  const sessions = Array.from({ length: 8 }, (_, at) => `s-${at}`);
  const runs = sessions.map((session) =>
    startThrough(["1", "--", ...shell("exit 3")], {
      env: environmentOf(ledger, { CLAUDE_CODE_SESSION_ID: session }),
    }),
  );
  const statuses = await Promise.all(runs.map((run) => run.closed));
  assert.deepEqual(
    {
      statuses,
      printed: runs.flatMap((run) => linesOtherThanOfAWait(run.printed.stderr)),
      files: readdirSync(join(ledger, "ended")).length,
      sessions: sessionsIn(ledger).toSorted(),
    },
    { statuses: sessions.map(() => 3), printed: [], files: 1, sessions },
  );
});

function millisecondsBetween(first: string, second = "") {
  return Date.parse(second) - Date.parse(first);
}

test("the line and the entry of a command that runs here after 2 seconds at the placer both give the time before the ask as the time at which it asked", () => {
  const { ledger, environment } = roomWithAPlacer(`sleep 2\n${ANSWERS_HERE}`);
  const run = runThrough(
    ["2", "--", ...shell('cat "$MACHINE_ROOM_LEDGER/1"')],
    { ...environment, ...OF_A_SESSION },
  );
  const entry = z
    .object({ asked: timeInUtc, started: timeInUtc })
    .parse(JSON.parse(run.stdout));
  const [line, ...others] = linesIn(ledger);
  assert.ok(line !== undefined);
  assert.deepEqual(
    {
      others,
      keys: line.keys,
      asked: line.asked,
      startedAfterThePlacer: [line, entry].map(
        ({ asked, started }) => millisecondsBetween(asked, started) >= 2000,
      ),
    },
    {
      others: [],
      keys: KEYS_OF_A_COMMAND_THAT_STARTED,
      asked: entry.asked,
      startedAfterThePlacer: [true, true],
    },
  );
});

test("a command of a session that was placed elsewhere leaves one line with the time before the ask, the start of the command of the answer and its end", () => {
  const { ledger, environment } = roomWithAPlacer(
    `sleep 2\n${answersElsewhere(shell("sleep 1; exit 3"))}`,
  );
  const run = runThrough(["2", "--", ...GIVEN], {
    ...environment,
    ...OF_A_SESSION,
  });
  const [line, ...others] = linesIn(ledger);
  assert.ok(line?.started !== undefined);
  assert.deepEqual(
    {
      status: run.status,
      others,
      keys: line.keys,
      session: line.session,
      startedAfterThePlacer:
        millisecondsBetween(line.asked, line.started) >= 2000,
      endedAfterTheCommand:
        millisecondsBetween(line.started, line.ended) >= 1000,
    },
    {
      status: 3,
      others: [],
      keys: KEYS_OF_A_COMMAND_THAT_STARTED,
      session: "s-1",
      startedAfterThePlacer: true,
      endedAfterTheCommand: true,
    },
  );
});

test("a command of the answer that cannot be started leaves one line of a script of a session with the time of its start", () => {
  const { ledger, environment } = roomWithAPlacer(
    answersElsewhere(["no-such-command-of-code-checks"]),
  );
  runThrough(["2", "--", ...GIVEN], { ...environment, ...OF_A_SESSION });
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_STARTED]);
});

test("a script of a session whose minutes passed at the placer leaves one line without a time of start", () => {
  const { ledger, environment } = roomWithAPlacer("exec sleep 60");
  runThrough(["2", "--", ...GIVEN], {
    ...environment,
    ...OF_A_SESSION,
    ...A_MINUTE_THAT_ENDS_SOON,
  });
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_DID_NOT_START]);
});

test("a script of a session that a signal ended at the placer leaves one line without a time of start", async () => {
  const pid = fileOfAPlacer();
  const { ledger, environment } = roomWithAPlacer(waitsAfterItWroteItsPid(pid));
  const run = startThrough(["2", "--", ...GIVEN], {
    env: { ...environment, ...OF_A_SESSION },
  });
  await until(() => linesOf(pid).length > 0);
  run.started.kill("SIGTERM");
  await run.closed;
  assert.deepEqual(keysIn(ledger), [KEYS_OF_A_COMMAND_THAT_DID_NOT_START]);
});

test("a script of a session that is refused for its count after the answer here leaves no line", () => {
  const { ledger, environment } = roomWithAPlacer(ANSWERS_HERE, { limit: 10 });
  const run = runThrough(["12", "--", ...GIVEN], {
    ...environment,
    ...OF_A_SESSION,
  });
  assert.deepEqual(
    { status: run.status, folder: existsSync(join(ledger, "ended")) },
    { status: 2, folder: false },
  );
});

test("a command without a session that is placed elsewhere leaves no line", () => {
  const { ledger, environment } = roomWithAPlacer(answersElsewhere(OTHER));
  const run = runThrough(["2", "--", ...GIVEN], environment);
  assert.deepEqual(
    { stdout: run.stdout, folder: existsSync(join(ledger, "ended")) },
    { stdout: "other\n", folder: false },
  );
});

for (const [what, more] of Object.entries({
  "without the variable of a session": { CLAUDE_CODE_SESSION_ID: undefined },
  "with an empty variable of a session": { CLAUDE_CODE_SESSION_ID: "" },
})) {
  test(`a command ${what} leaves no line`, () => {
    const ledger = ledgerWithRoom();
    const run = runThrough(
      ["2", "--", ...shell(PRINTS_ONE_LINE)],
      environmentOf(ledger, more),
    );
    assert.deepEqual(
      { status: run.status, folder: existsSync(join(ledger, "ended")) },
      { status: 0, folder: false },
    );
  });
}

test("a script inside a command of a session that holds room leaves no line beside the one of the outer script", () => {
  const ledger = ledgerWithRoom();
  runThrough(
    [
      "800",
      "--",
      process.execPath,
      script,
      "800",
      "--",
      ...shell(PRINTS_ONE_LINE),
    ],
    environmentOf(ledger, OF_A_SESSION),
  );
  assert.deepEqual(sessionsIn(ledger), ["s-1"]);
});

test("a script of a session that is refused for its count leaves no line", () => {
  const ledger = ledgerWith({ limit: 10 });
  const run = runThrough(
    ["12", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, OF_A_SESSION),
  );
  assert.deepEqual(
    { status: run.status, folder: existsSync(join(ledger, "ended")) },
    { status: 2, folder: false },
  );
});

test("a script of a session that a signal ends while it waits for the lock to make its entry leaves no line", async (context) => {
  const ledger = ledgerWithRoom();
  const other = await programThatHoldsTheLockOf(ledger);
  context.after(() => other.stdin.end());
  const run = startThrough(["2", "--", ...shell(PRINTS_ONE_LINE)], {
    env: environmentOf(ledger, OF_A_SESSION),
  });
  await untilItWaitsForTheLock(run);
  run.started.kill("SIGTERM");
  const status = await run.closed;
  assert.deepEqual(
    { status, folder: existsSync(join(ledger, "ended")) },
    { status: 1, folder: false },
  );
});

test("a script of a session that SIGKILL ended has no line, also after another script removed its entry", async () => {
  const ledger = ledgerWithRoom();
  const killed = startThrough(["2", "--", ...shell(PRINTS_ITS_PID_AND_WAITS)], {
    env: environmentOf(ledger, OF_A_SESSION),
  });
  await untilItPrints(killed);
  killed.started.kill("SIGKILL");
  await killed.status;
  process.kill(Number(killed.printed.stdout), "SIGKILL");
  runThrough(
    ["2", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { CLAUDE_CODE_SESSION_ID: "s-2" }),
  );
  assert.deepEqual(
    { sessions: sessionsIn(ledger), entries: numbersIn(ledger) },
    { sessions: ["s-2"], entries: [] },
  );
});

test("a line that cannot be added is told in one line that names its file on the error output, and the script ends with the status of the command and without an entry", () => {
  const ledger = ledgerThatTakesNoLine();
  const run = runThrough(
    ["2", "--", ...shell("exit 3")],
    environmentOf(ledger, OF_A_SESSION),
  );
  assert.deepEqual(
    {
      status: run.status,
      stdout: run.stdout,
      lines: run.stderr.split("\n").length - 1,
      namesTheFile: run.stderr.startsWith(`${fileOfTodayIn(ledger)}: `),
      entries: numbersIn(ledger),
    },
    { status: 3, stdout: "", lines: 1, namesTheFile: true, entries: [] },
  );
});

test("a line that cannot be added after a wait without room leaves the status 75 as it is, and no entry", () => {
  const ledger = ledgerHeldByARunningCommand();
  writeFileSync(join(ledger, "ended"), "a file");
  const run = runThrough(
    ["400", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { ...OF_A_SESSION, ...A_MINUTE_THAT_ENDS_SOON }),
  );
  assert.deepEqual(
    {
      status: run.status,
      linesThatNameTheFile: run.stderr
        .split("\n")
        .filter((line) => line.startsWith(`${fileOfTodayIn(ledger)}: `)).length,
      entries: numbersIn(ledger),
    },
    { status: STATUS_WITHOUT_ROOM, linesThatNameTheFile: 1, entries: [1] },
  );
});

test("while another program holds the lock of the ledger, the line of a command that ended is added and an old file is removed", async (context) => {
  const ledger = ledgerWithRoom();
  mkdirSync(join(ledger, "ended"));
  const old = join(ledger, "ended", `${dayBeforeToday(days.of(40))}.jsonl`);
  writeFileSync(old, "");
  const go = join(folderOfATest("go"), "go");
  const run = startThrough(
    [
      "2",
      "--",
      ...shell('echo ran; while [ ! -e "$1" ]; do sleep 0.05; done', go),
    ],
    { env: environmentOf(ledger, OF_A_SESSION) },
  );
  await untilItPrints(run);
  const other = await programThatHoldsTheLockOf(ledger);
  context.after(() => other.stdin.end());
  writeFileSync(go, "");
  await until(() => existsSync(fileOfTodayIn(ledger)) && !existsSync(old));
  const whileTheLockWasHeld = {
    sessions: sessionsIn(ledger),
    lockWasHeld: other.exitCode === null,
    entries: numbersIn(ledger),
  };
  other.stdin.end();
  await run.closed;
  assert.deepEqual(whileTheLockWasHeld, {
    sessions: ["s-1"],
    lockWasHeld: true,
    entries: [1],
  });
});

test("an old file that cannot be removed leaves the status of the command as it is, and nothing is printed of it", () => {
  const ledger = ledgerWithRoom();
  mkdirSync(join(ledger, "ended", `${dayBeforeToday(days.of(32))}.jsonl`), {
    recursive: true,
  });
  const run = runThrough(
    ["2", "--", ...shell("exit 3")],
    environmentOf(ledger, OF_A_SESSION),
  );
  assert.deepEqual(run, { status: 3, stdout: "", stderr: "" });
});

test("the lines of commands that ended take no room and are not in the listing", () => {
  const ledger = ledgerWithRoom();
  const environment = environmentOf(ledger, OF_A_SESSION);
  runThrough(["300", "--", ...shell(PRINTS_ONE_LINE)], environment);
  const listing = runTheListing(environment);
  const run = runThrough(
    ["900", "--", ...shell(PRINTS_ONE_LINE)],
    environmentOf(ledger, { ...OF_A_SESSION, ...A_MINUTE_THAT_ENDS_SOON }),
  );
  assert.deepEqual(
    {
      saysThatNothingRuns: listing.stdout.includes(
        "No command runs or waits.\n",
      ),
      namesTheFolder: listing.stdout.includes("ended"),
      status: run.status,
      lines: linesIn(ledger).length,
    },
    { saysThatNothingRuns: true, namesTheFolder: false, status: 0, lines: 2 },
  );
});
