import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, test } from "node:test";

import { countOfProcesses } from "code-checks/scripts/kinds-of-numbers";
import { numbersIn } from "code-checks/scripts/ledger-of-a-test";
import {
  ANSWERS_HERE,
  answersElsewhere,
  catches,
  endTheProgramOf,
  fileOfAPlacer,
  GIVEN,
  leavesAProgramThatKeepsItsOutputOpen,
  linesOf,
  OTHER,
  programOfTheFileRuns,
  roomWithAPlacer,
  waitsAfterItWroteItsPid,
} from "code-checks/scripts/placer-of-a-test";
import {
  endEveryScriptThatRuns,
  holdWithARunningCommand,
  runThrough,
  startThrough,
  STATUS_WITHOUT_ROOM,
  until,
} from "code-checks/scripts/room-script-of-a-test";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const MILLISECONDS_OF_A_FEW_SECONDS = 10_000;

const A_MINUTE_THAT_ENDS_SOON = { MACHINE_ROOM_WAIT_MINUTES: "0.01" };

const A_MINUTE_THAT_ENDS_AFTER_THE_START_OF_THE_PLACER = {
  MACHINE_ROOM_WAIT_MINUTES: "0.03",
};

afterEach(endEveryScriptThatRuns);

function untilItIsWritten(file: string) {
  return until(() => linesOf(file).length > 0);
}

test("a placer that has not answered when the minutes have passed is ended, and the script ends with 75 and one line, starts nothing and leaves no entry", () => {
  const pid = fileOfAPlacer();
  const { ledger, environment } = roomWithAPlacer(waitsAfterItWroteItsPid(pid));
  const start = Date.now();
  const run = runThrough(["4", "--", ...GIVEN], {
    ...environment,
    ...A_MINUTE_THAT_ENDS_SOON,
  });
  assert.deepEqual(
    {
      run,
      withinAFewSeconds: Date.now() - start < MILLISECONDS_OF_A_FEW_SECONDS,
      placerRuns: programOfTheFileRuns(pid),
      entries: numbersIn(ledger),
    },
    {
      run: {
        status: STATUS_WITHOUT_ROOM,
        stdout: "",
        stderr:
          "No room in 0.01 minutes for 4 processes: the placer had not answered.\n",
      },
      withinAFewSeconds: true,
      placerRuns: false,
      entries: [],
    },
  );
});

test("the script waits for a placer that works on after the minutes have passed, prints its line after that of the placer, and starts nothing after its answer here", async () => {
  const written = fileOfAPlacer();
  const { environment } = roomWithAPlacer(
    catches(
      "SIGTERM",
      `sleep 2; echo > "${written}"; echo "from the placer" >&2\n${ANSWERS_HERE}\nexit 0`,
      fileOfAPlacer(),
    ),
  );
  const run = startThrough(["2", "--", ...GIVEN], {
    env: {
      ...environment,
      ...A_MINUTE_THAT_ENDS_AFTER_THE_START_OF_THE_PLACER,
    },
  });
  const status = await run.status;
  const writtenAtTheEnd = existsSync(written);
  await run.closed;
  assert.deepEqual(
    { status, writtenAtTheEnd, ...run.printed },
    {
      status: STATUS_WITHOUT_ROOM,
      writtenAtTheEnd: true,
      stdout: "",
      stderr:
        "from the placer\nNo room in 0.03 minutes for 2 processes: the placer had not answered.\n",
    },
  );
});

test("an answer elsewhere after the minutes have passed starts neither command, and the script ends with 75", () => {
  const { environment } = roomWithAPlacer(
    catches("SIGTERM", `${answersElsewhere(OTHER)}\nexit 0`, fileOfAPlacer()),
  );
  const run = runThrough(["2", "--", ...GIVEN], {
    ...environment,
    ...A_MINUTE_THAT_ENDS_AFTER_THE_START_OF_THE_PLACER,
  });
  assert.deepEqual(
    { status: run.status, stdout: run.stdout },
    { status: STATUS_WITHOUT_ROOM, stdout: "" },
  );
});

test("with 40000 minutes, more than one timer holds, a placer that answers here after a second is waited for", () => {
  const { environment } = roomWithAPlacer(`sleep 1\n${ANSWERS_HERE}`);
  assert.deepEqual(
    runThrough(["2", "--", ...GIVEN], {
      ...environment,
      MACHINE_ROOM_WAIT_MINUTES: "40000",
    }),
    { status: 0, stdout: "given\n", stderr: "" },
  );
});

test("the wait for room after the answer here has what the ask left of the minutes", async () => {
  const { ledger, environment } = roomWithAPlacer(`sleep 4\n${ANSWERS_HERE}`);
  holdWithARunningCommand(ledger, countOfProcesses.of(800));
  const start = Date.now();
  const run = startThrough(["400", "--", ...GIVEN], {
    env: { ...environment, MACHINE_ROOM_WAIT_MINUTES: "0.1" },
  });
  const status = await run.closed;
  const milliseconds = Date.now() - start;
  assert.deepEqual(
    {
      status,
      afterTheMinutes: milliseconds >= 6000,
      beforeAWaitOfItsOwn: milliseconds < 9000,
      stdout: run.printed.stdout,
      lastLine: run.printed.stderr.split("\n").at(-2),
    },
    {
      status: STATUS_WITHOUT_ROOM,
      afterTheMinutes: true,
      beforeAWaitOfItsOwn: true,
      stdout: "",
      lastLine:
        "No room in 0.1 minutes for 400 processes, limit 1000: 800 processes running in /folder/of/a/command since 18:03.",
    },
  );
});

for (const signal of SIGNALS_PASSED_ON) {
  test(`${signal} to a script that asks the placer reaches the placer and ends it, and the script ends with 1, prints nothing, starts nothing and leaves no entry`, async () => {
    const pid = fileOfAPlacer();
    const caught = fileOfAPlacer();
    const name = signal.slice("SIG".length);
    const { ledger, environment } = roomWithAPlacer(
      catches(
        signal,
        `echo ${name} > "${caught}"\ntrap - ${name}\nkill -${name} $$`,
        pid,
      ),
    );
    const run = startThrough(["2", "--", ...GIVEN], { env: environment });
    await untilItIsWritten(pid);
    run.started.kill(signal);
    assert.deepEqual(
      {
        status: await run.closed,
        ...run.printed,
        caught: linesOf(caught),
        placerRuns: programOfTheFileRuns(pid),
        entries: numbersIn(ledger),
      },
      {
        status: 1,
        stdout: "",
        stderr: "",
        caught: [name],
        placerRuns: false,
        entries: [],
      },
    );
  });
}

test("the script waits for a placer that works on after a signal, and starts neither command after its answer elsewhere", async () => {
  const ready = fileOfAPlacer();
  const written = fileOfAPlacer();
  const { environment } = roomWithAPlacer(
    catches(
      "SIGTERM",
      `sleep 2; echo > "${written}"\n${answersElsewhere(OTHER)}\nexit 0`,
      ready,
    ),
  );
  const run = startThrough(["2", "--", ...GIVEN], { env: environment });
  await untilItIsWritten(ready);
  run.started.kill("SIGTERM");
  const status = await run.status;
  const writtenAtTheEnd = existsSync(written);
  await run.closed;
  assert.deepEqual(
    { status, writtenAtTheEnd, ...run.printed },
    { status: 1, writtenAtTheEnd: true, stdout: "", stderr: "" },
  );
});

test("an answer here after a signal starts nothing on a machine with room", async () => {
  const ready = fileOfAPlacer();
  const { environment } = roomWithAPlacer(
    catches("SIGTERM", `${ANSWERS_HERE}\nexit 0`, ready),
  );
  const run = startThrough(["2", "--", ...GIVEN], { env: environment });
  await untilItIsWritten(ready);
  run.started.kill("SIGTERM");
  assert.deepEqual(
    { status: await run.closed, ...run.printed },
    { status: 1, stdout: "", stderr: "" },
  );
});

test("a signal after the minutes have passed reaches a placer that works on, and the script then ends with 1 and prints nothing", async () => {
  const ended = fileOfAPlacer();
  const interrupted = fileOfAPlacer();
  const { environment } = roomWithAPlacer(
    [
      `trap 'echo caught > "${interrupted}"; exit 0' INT`,
      catches("SIGTERM", `echo caught > "${ended}"`, fileOfAPlacer()),
    ].join("\n"),
  );
  const run = startThrough(["2", "--", ...GIVEN], {
    env: {
      ...environment,
      ...A_MINUTE_THAT_ENDS_AFTER_THE_START_OF_THE_PLACER,
    },
  });
  await untilItIsWritten(ended);
  run.started.kill("SIGINT");
  assert.deepEqual(
    {
      status: await run.closed,
      ...run.printed,
      interrupted: linesOf(interrupted),
    },
    { status: 1, stdout: "", stderr: "", interrupted: ["caught"] },
  );
});

test("a placer that closed its output after an answer elsewhere is waited for, and passed over when it ends with 3", () => {
  const { environment } = roomWithAPlacer(
    `${answersElsewhere(OTHER)}\nexec >&-\nsleep 1\nexit 3`,
  );
  assert.deepEqual(runThrough(["2", "--", ...GIVEN], environment), {
    status: 0,
    stdout: "given\n",
    stderr:
      "place-it: the placer was passed over, it ended with the status 3\n",
  });
});

test("a placer that ended with 3 is passed over at once while a program that it left keeps its output open", async (context) => {
  const left = fileOfAPlacer();
  context.after(() => {
    endTheProgramOf(left);
  });
  const { environment } = roomWithAPlacer(
    `${leavesAProgramThatKeepsItsOutputOpen(left)}\nexit 3`,
  );
  const start = Date.now();
  const run = startThrough(["2", "--", ...GIVEN], { env: environment });
  const status = await run.closed;
  assert.deepEqual(
    {
      status,
      ...run.printed,
      withinAFewSeconds: Date.now() - start < MILLISECONDS_OF_A_FEW_SECONDS,
      theProgramRuns: programOfTheFileRuns(left),
    },
    {
      status: 0,
      stdout: "given\n",
      stderr:
        "place-it: the placer was passed over, it ended with the status 3\n",
      withinAFewSeconds: true,
      theProgramRuns: true,
    },
  );
});

test("the minutes end the ask of one process while a program that the placer left keeps its output open", async (context) => {
  const left = fileOfAPlacer();
  context.after(() => {
    endTheProgramOf(left);
  });
  const { environment } = roomWithAPlacer(
    `${leavesAProgramThatKeepsItsOutputOpen(left)}\n${ANSWERS_HERE}`,
  );
  const start = Date.now();
  const run = startThrough(["1", "--", ...GIVEN], {
    env: { ...environment, ...A_MINUTE_THAT_ENDS_SOON },
  });
  const status = await run.closed;
  assert.deepEqual(
    {
      status,
      ...run.printed,
      withinAFewSeconds: Date.now() - start < MILLISECONDS_OF_A_FEW_SECONDS,
    },
    {
      status: STATUS_WITHOUT_ROOM,
      stdout: "",
      stderr:
        "No room in 0.01 minutes for 1 process: the placer had not answered.\n",
      withinAFewSeconds: true,
    },
  );
});

test("a signal ends the script while a program that the placer left keeps its output open, and nothing is started", async (context) => {
  const pid = fileOfAPlacer();
  const left = fileOfAPlacer();
  context.after(() => {
    endTheProgramOf(left);
  });
  const { environment } = roomWithAPlacer(
    [
      leavesAProgramThatKeepsItsOutputOpen(left),
      `echo $$ > "${pid}"`,
      ANSWERS_HERE,
    ].join("\n"),
  );
  const run = startThrough(["2", "--", ...GIVEN], { env: environment });
  await untilItIsWritten(pid);
  await until(() => !programOfTheFileRuns(pid));
  const start = Date.now();
  run.started.kill("SIGTERM");
  assert.deepEqual(
    {
      status: await run.closed,
      ...run.printed,
      withinAFewSeconds: Date.now() - start < MILLISECONDS_OF_A_FEW_SECONDS,
    },
    { status: 1, stdout: "", stderr: "", withinAFewSeconds: true },
  );
});
