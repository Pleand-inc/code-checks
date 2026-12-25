import assert from "node:assert/strict";
import { existsSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import { countOfProcesses } from "code-checks/scripts/kinds-of-numbers";
import {
  folderOfATest,
  ledgerWith,
  numbersIn,
} from "code-checks/scripts/ledger-of-a-test";
import {
  ANSWERS_HERE,
  answersElsewhere,
  fileOfAPlacer,
  GIVEN,
  linesOf,
  OTHER,
  PLACER,
  prints,
  roomWithAPlacer,
} from "code-checks/scripts/placer-of-a-test";
import {
  endEveryScriptThatRuns,
  environmentOf,
  holdWithARunningCommand,
  isRunning,
  ledgerWithRoom,
  PRINTS_ITS_PID_AND_WAITS,
  PRINTS_THE_NUMBERS_OF_THE_LEDGER,
  runThrough,
  shell,
  startThrough,
  until,
  untilItPrints,
  untilItWaits,
} from "code-checks/scripts/room-script-of-a-test";
import { processId } from "code-checks/values/processes";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const THE_GIVEN_RAN = { status: 0, stdout: "given\n", stderr: "" };

const THE_OTHER_RAN = { status: 0, stdout: "other\n", stderr: "" };

const HELD_BY_THE_RUNNING_COMMAND =
  "800 processes running in /folder/of/a/command since 18:03";

afterEach(endEveryScriptThatRuns);

function writesThatItWasStarted(file: string) {
  return `echo started >> "${file}"` as const;
}

function heldRoomWithAPlacer(program: string) {
  const room = roomWithAPlacer(program);
  holdWithARunningCommand(room.ledger, countOfProcesses.of(800));
  return room;
}

function letGoOfTheRunningCommand(ledger: string) {
  rmSync(join(ledger, "1"));
}

test("on a machine with room, the command of the answer elsewhere runs in the place of the given one, and the run prints nothing else", () => {
  const { environment } = roomWithAPlacer(answersElsewhere(OTHER), {
    limit: 10,
  });
  assert.deepEqual(
    runThrough(["4", "--", ...GIVEN], environment),
    THE_OTHER_RAN,
  );
});

test("a count over the limit is not refused when its command is placed elsewhere", () => {
  const { environment } = roomWithAPlacer(answersElsewhere(OTHER), {
    limit: 10,
  });
  assert.deepEqual(
    runThrough(["12", "--", ...GIVEN], environment),
    THE_OTHER_RAN,
  );
});

test("a count over the limit is refused after the answer here with the count and the limit, and nothing is started and no entry is left", () => {
  const { ledger, environment } = roomWithAPlacer(ANSWERS_HERE, { limit: 10 });
  assert.deepEqual(
    {
      run: runThrough(["12", "--", ...GIVEN], environment),
      entries: numbersIn(ledger),
    },
    {
      run: {
        status: 2,
        stdout: "",
        stderr:
          "12 processes asked for, over the limit of 10 of this machine\n",
      },
      entries: [],
    },
  );
});

test("after the answer here and with room at the first look the run prints the line of the command and nothing else", () => {
  const { environment } = roomWithAPlacer(ANSWERS_HERE);
  assert.deepEqual(
    runThrough(["2", "--", ...GIVEN], environment),
    THE_GIVEN_RAN,
  );
});

test("a placer that reads its input takes nothing of the input of the script, which the command reads after the answer here", () => {
  const { environment } = roomWithAPlacer(`cat > /dev/null\n${ANSWERS_HERE}`);
  assert.deepEqual(
    runThrough(["2", "--", ...shell("cat")], environment, "a line\n"),
    { status: 0, stdout: "a line\n", stderr: "" },
  );
});

test("a placer that reads its input to the end answers while the input of the script stays open and gives nothing", async () => {
  const { environment } = roomWithAPlacer(`cat > /dev/null\n${ANSWERS_HERE}`);
  const run = startThrough(["2", "--", ...GIVEN], {
    env: environment,
    inputStaysOpen: true,
  });
  assert.deepEqual({ status: await run.closed, ...run.printed }, THE_GIVEN_RAN);
});

test("until the placer answers, the ledger holds no entry of the script and the command has not started, and it starts after the answer here", async () => {
  const asked = fileOfAPlacer();
  const go = fileOfAPlacer();
  const { ledger, environment } = roomWithAPlacer(
    [
      writesThatItWasStarted(asked),
      `while [ ! -e "${go}" ]; do sleep 0.05; done`,
      ANSWERS_HERE,
    ].join("\n"),
  );
  const run = startThrough(["2", "--", ...GIVEN], { env: environment });
  await until(() => existsSync(asked));
  await wait(300);
  const whileItWasAsked = { ...run.printed, entries: numbersIn(ledger) };
  writeFileSync(go, "");
  assert.deepEqual(
    { whileItWasAsked, status: await run.closed, ...run.printed },
    {
      whileItWasAsked: { stdout: "", stderr: "", entries: [] },
      ...THE_GIVEN_RAN,
    },
  );
});

for (const [what, { count, minutes, settings }] of Object.entries({
  "the count 0": { count: "0", minutes: "", settings: {} },
  "the minutes soon": { count: "2", minutes: "soon", settings: {} },
  "the limit 0": { count: "2", minutes: "", settings: { limit: 0 } },
})) {
  test(`a script that refuses ${what} does not start the placer`, () => {
    const asked = fileOfAPlacer();
    const { environment } = roomWithAPlacer(
      writesThatItWasStarted(asked),
      settings,
    );
    const run = runThrough([count, "--", ...GIVEN], {
      ...environment,
      MACHINE_ROOM_WAIT_MINUTES: minutes,
    });
    assert.deepEqual(
      { status: run.status, stdout: run.stdout, asked: linesOf(asked) },
      { status: 2, stdout: "", asked: [] },
    );
  });
}

test("a command without room waits after the answer here with its entry and its line, starts after the running one ended, and asked the placer once", async () => {
  const asked = fileOfAPlacer();
  const { ledger, environment } = heldRoomWithAPlacer(
    `${writesThatItWasStarted(asked)}\n${ANSWERS_HERE}`,
  );
  const run = startThrough(["400", "--", ...GIVEN], { env: environment });
  await untilItWaits(run);
  await wait(600);
  const afterTheLooks = { ...run.printed, entries: numbersIn(ledger) };
  letGoOfTheRunningCommand(ledger);
  const status = await run.closed;
  const line = `Waiting for room for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}.\n`;
  assert.deepEqual(
    { afterTheLooks, status, ...run.printed, asked: linesOf(asked) },
    {
      afterTheLooks: { stdout: "", stderr: line, entries: [1, 2] },
      status: 0,
      stdout: "given\n",
      stderr: line,
      asked: ["started"],
    },
  );
});

test("the placer gets the words of the setting, the count, the separator, the command and its words, each as it was given", () => {
  const written = fileOfAPlacer();
  const { environment } = roomWithAPlacer(
    `printf '%s\\n' "$@" > "${written}"\n${answersElsewhere(OTHER)}`,
    { placer: [PLACER, "one word"] },
  );
  runThrough(["2", "--", "run", "a b", "$HOME", ""], environment);
  assert.deepEqual(linesOf(written), [
    "one word",
    "2",
    "--",
    "run",
    "a b",
    "$HOME",
    "",
  ]);
});

const PRINTS_ITS_FOLDER_AND_A_VARIABLE = 'pwd -P; echo "$OF_THE_CALLER"';

test("the placer runs in the folder of the script, with the environment of the caller", async () => {
  const written = fileOfAPlacer();
  const folder = folderOfATest("folder");
  const { environment } = roomWithAPlacer(
    `{ ${PRINTS_ITS_FOLDER_AND_A_VARIABLE}; } > "${written}"\n${ANSWERS_HERE}`,
  );
  await startThrough(["2", "--", ...GIVEN], {
    env: { ...environment, OF_THE_CALLER: "its value" },
    cwd: folder,
  }).closed;
  assert.deepEqual(linesOf(written), [realpathSync(folder), "its value"]);
});

test("what the placer writes to its error output is on that of the run, and its answer is on neither output", () => {
  const { environment } = roomWithAPlacer(
    `echo "from the placer" >&2\n${ANSWERS_HERE}`,
  );
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    ...THE_GIVEN_RAN,
    stderr: "from the placer\n",
  });
});

test("on a machine without room the command of the answer elsewhere runs at once, and the ledger holds no entry of the script while it runs", () => {
  const { ledger, environment } = heldRoomWithAPlacer(
    answersElsewhere(shell(PRINTS_THE_NUMBERS_OF_THE_LEDGER)),
  );
  assert.deepEqual(
    {
      run: runThrough(["400", "--", ...GIVEN], environment),
      entries: numbersIn(ledger),
    },
    { run: { status: 0, stdout: "1\n", stderr: "" }, entries: [1] },
  );
});

test("the command of the answer gets its words as the answer gives them, without a shell", () => {
  const words = ["a b", "scripts/**/*.test.ts", "$HOME"];
  const { environment } = roomWithAPlacer(
    answersElsewhere(shell('printf "%s\\n" "$@"', ...words)),
  );
  assert.equal(
    runThrough(["2", "--", ...GIVEN], environment).stdout,
    `${words.join("\n")}\n`,
  );
});

test("the command of the answer runs in the folder of the script, with the environment of the caller", async () => {
  const folder = folderOfATest("folder");
  const { environment } = roomWithAPlacer(
    answersElsewhere(shell(PRINTS_ITS_FOLDER_AND_A_VARIABLE)),
  );
  const run = startThrough(["2", "--", ...GIVEN], {
    env: { ...environment, OF_THE_CALLER: "its value" },
    cwd: folder,
  });
  await run.closed;
  assert.equal(run.printed.stdout, `${realpathSync(folder)}\nits value\n`);
});

test("the command of the answer has the input, the output and the error output of the script", () => {
  const { environment } = roomWithAPlacer(
    answersElsewhere(shell("cat; echo said >&2")),
  );
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment, "a line\n"), {
    status: 0,
    stdout: "a line\n",
    stderr: "said\n",
  });
});

test("the script ends with the status of a command of the answer that fails, and the given one does not run", () => {
  const { environment } = roomWithAPlacer(answersElsewhere(shell("exit 3")));
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    status: 3,
    stdout: "",
    stderr: "",
  });
});

test("a command of the answer that cannot be started is named, the script ends with 1, and the given one does not run", () => {
  const { environment } = roomWithAPlacer(
    answersElsewhere(["no-such-command-of-code-checks"]),
  );
  const run = runThrough(["2", "--", ...GIVEN], environment);
  assert.deepEqual(
    {
      status: run.status,
      stdout: run.stdout,
      names: run.stderr.startsWith("no-such-command-of-code-checks: "),
    },
    { status: 1, stdout: "", names: true },
  );
});

test("when SIGKILL ends the command of the answer the script ends with 1, and the given one does not run", () => {
  const { environment } = roomWithAPlacer(
    answersElsewhere(shell("kill -KILL $$")),
  );
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    status: 1,
    stdout: "",
    stderr: "",
  });
});

for (const signal of SIGNALS_PASSED_ON) {
  test(`${signal} to the script ends the command of the answer, and the script ends with 1`, async () => {
    const { environment } = roomWithAPlacer(
      answersElsewhere(shell(PRINTS_ITS_PID_AND_WAITS)),
    );
    const run = startThrough(["2", "--", ...GIVEN], { env: environment });
    await untilItPrints(run);
    run.started.kill(signal);
    assert.deepEqual(
      {
        status: await run.status,
        commandIsRunning: isRunning(processId.of(Number(run.printed.stdout))),
      },
      { status: 1, commandIsRunning: false },
    );
  });

  test(`the script runs until a command of the answer that caught ${signal} ended, and ends with its status`, async () => {
    const { environment } = roomWithAPlacer(
      answersElsewhere(
        shell(
          `trap "sleep 1; exit 4" ${signal.slice(3)}; echo ready; while :; do sleep 0.1; done`,
        ),
      ),
    );
    const run = startThrough(["2", "--", ...GIVEN], { env: environment });
    await untilItPrints(run);
    run.started.kill(signal);
    assert.equal(await run.status, 4);
  });
}

test("keys that the answer here has no use for change nothing", () => {
  const { environment } = roomWithAPlacer(
    prints(JSON.stringify({ place: "here", command: OTHER, note: "n" })),
  );
  assert.deepEqual(
    runThrough(["2", "--", ...GIVEN], environment),
    THE_GIVEN_RAN,
  );
});

test("a key that the answer elsewhere has no use for changes nothing", () => {
  const { environment } = roomWithAPlacer(
    prints(JSON.stringify({ place: "elsewhere", command: OTHER, note: "n" })),
  );
  assert.deepEqual(
    runThrough(["2", "--", ...GIVEN], environment),
    THE_OTHER_RAN,
  );
});

test("a placer that cannot be started is passed over with one line that begins with its first word and gives the error, and the given command runs", () => {
  const ledger = ledgerWith({
    limit: 1000,
    memoryFloor: 0,
    secondsBetweenLooks: 0.05,
    placer: [PLACER, "now"],
  });
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environmentOf(ledger)), {
    ...THE_GIVEN_RAN,
    stderr:
      "place-it: the placer was passed over, it could not be started: Error: spawn place-it ENOENT\n",
  });
});

test("a placer that ends with 3 is passed over with one line that gives the status, whatever it answered, and the given command runs", () => {
  const { environment } = roomWithAPlacer(`${answersElsewhere(OTHER)}\nexit 3`);
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    ...THE_GIVEN_RAN,
    stderr:
      "place-it: the placer was passed over, it ended with the status 3\n",
  });
});

test("a placer that SIGKILL ends is passed over with one line that names the signal, and the given command runs", () => {
  const { environment } = roomWithAPlacer("kill -KILL $$");
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    ...THE_GIVEN_RAN,
    stderr: "place-it: the placer was passed over, SIGKILL ended it\n",
  });
});

const ELSEWHERE_WITH_THE_OTHER = JSON.stringify({
  place: "elsewhere",
  command: OTHER,
});

for (const [what, program] of Object.entries({
  "that is empty": "exit 0",
  "that is the word here": prints("here"),
  "with a place that is neither here nor elsewhere":
    prints('{"place":"there"}'),
  "elsewhere without a command": prints('{"place":"elsewhere"}'),
  "elsewhere with a command of no word": answersElsewhere([]),
  "elsewhere with an empty word": answersElsewhere([...OTHER, ""]),
  "of two answers": prints(
    `${ELSEWHERE_WITH_THE_OTHER}\n${ELSEWHERE_WITH_THE_OTHER}`,
  ),
})) {
  test(`a placer with an output ${what} is passed over with one line, and the given command runs`, () => {
    const { environment } = roomWithAPlacer(program);
    assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
      ...THE_GIVEN_RAN,
      stderr:
        "place-it: the placer was passed over, its output is not an answer\n",
    });
  });
}

test("the line of a placer that was passed over stands before the one line of waiting", async () => {
  const { ledger, environment } = heldRoomWithAPlacer("exit 3");
  const run = startThrough(["400", "--", ...GIVEN], { env: environment });
  await untilItWaits(run);
  await wait(300);
  letGoOfTheRunningCommand(ledger);
  await run.closed;
  assert.deepEqual(run.printed, {
    stdout: "given\n",
    stderr: [
      "place-it: the placer was passed over, it ended with the status 3\n",
      `Waiting for room for 400 processes, limit 1000: ${HELD_BY_THE_RUNNING_COMMAND}.\n`,
    ].join(""),
  });
});

test("a script inside a command that holds its count asks no placer", () => {
  const { environment } = roomWithAPlacer(answersElsewhere(OTHER));
  assert.deepEqual(
    runThrough(["4", "--", ...GIVEN], {
      ...environment,
      MACHINE_ROOM_HELD: "4",
    }),
    THE_GIVEN_RAN,
  );
});

test("the script sets no held count for the command of the answer", () => {
  const { environment } = roomWithAPlacer(
    answersElsewhere(shell('echo "${MACHINE_ROOM_HELD-not set}"')),
  );
  assert.equal(
    runThrough(["4", "--", ...GIVEN], {
      ...environment,
      MACHINE_ROOM_HELD: undefined,
    }).stdout,
    "not set\n",
  );
});

test("a script whose command was already placed asks no placer, and its command waits for room with an entry", async () => {
  const { ledger, environment } = heldRoomWithAPlacer(answersElsewhere(OTHER));
  const run = startThrough(["400", "--", ...GIVEN], {
    env: { ...environment, MACHINE_ROOM_PLACED: "1" },
  });
  await untilItWaits(run);
  const whileItWaited = {
    stdout: run.printed.stdout,
    entries: numbersIn(ledger),
  };
  run.started.kill("SIGTERM");
  await run.closed;
  assert.deepEqual(whileItWaited, { stdout: "", entries: [1, 2] });
});

test("the variable of a command that was already placed is passed on to the command", () => {
  const run = runThrough(
    ["2", "--", ...shell('echo "$MACHINE_ROOM_PLACED"')],
    environmentOf(ledgerWithRoom(), { MACHINE_ROOM_PLACED: "1" }),
  );
  assert.equal(run.stdout, "1\n");
});

test("with an empty value of the variable of a placed command the placer is asked", () => {
  const { environment } = roomWithAPlacer(answersElsewhere(OTHER));
  assert.deepEqual(
    runThrough(["2", "--", ...GIVEN], {
      ...environment,
      MACHINE_ROOM_PLACED: "",
    }),
    THE_OTHER_RAN,
  );
});
