import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough, type Readable } from "node:stream";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import {
  filesThatStandInsAreWrittenIn,
  linesWithAWaitOfItsOwn,
  nextLineOf,
  statusAtTheEndOf,
  WAITS_AND_ENDS_BY_ITSELF,
  waitsOfTheirOwnIn,
  writtenBeforeTheEnd,
} from "code-checks/scripts/process-of-a-test";
import { writeFilesIn } from "code-checks/scripts/repository-of-a-test";
import { plain } from "code-checks/values/kind";
import { type Milliseconds, milliseconds } from "code-checks/values/time";

const AT_ONCE = milliseconds.of(100);
const ONE_SECOND = milliseconds.of(1000);
const LONGEST_WAIT = milliseconds.of(10_000);

const workspace = mkdtempSync(join(tmpdir(), "code-checks-process-of-a-test-"));

const startedPrograms = new Set<ReturnType<typeof spawn>>();

after(() => {
  for (const started of startedPrograms) {
    started.kill("SIGKILL");
  }
  rmSync(workspace, { recursive: true });
});

function startNode(code: string) {
  const started = spawn(process.execPath, ["-e", code], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  startedPrograms.add(started);
  return started;
}

function endOf(started: ReturnType<typeof spawn>) {
  return new Promise((resolve) => {
    started.on("close", resolve);
  });
}

async function settledWithin<Value>(
  length: Milliseconds,
  promise: Promise<Value>,
) {
  const stopTheTimer = new AbortController();
  try {
    return await Promise.race([
      promise,
      wait(plain(length), undefined, { signal: stopTheTimer.signal }).then(
        () => {
          throw new Error(`it did not settle within ${plain(length)} ms`);
        },
      ),
    ]);
  } finally {
    stopTheTimer.abort();
  }
}

function fileOfTheWorkspace(name: string) {
  return join(mkdtempSync(join(workspace, "run-")), name);
}

test("the next line of a process that prints a line and waits is that line, while the process runs", async () => {
  const started = startNode(
    `console.log("ready"); ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const line = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  assert.deepEqual(
    { line, running: started.exitCode === null },
    { line: "ready", running: true },
  );
});

test("a line that the running process printed between two waits is the next line of the second wait", async () => {
  const printed = fileOfTheWorkspace("printed");
  const started = startNode(
    `console.log("first"); setTimeout(() => { console.log("second"); require("node:fs").writeFileSync(${JSON.stringify(printed)}, ""); }, 100); ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const first = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  await settledWithin(LONGEST_WAIT, writtenBeforeTheEnd(started, printed));
  const second = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  assert.deepEqual(
    { first, second, running: started.exitCode === null },
    { first: "first", second: "second", running: true },
  );
});

test("a line that came before the process ended is the next line of a wait that begins after the end", async () => {
  const started = startNode(
    'console.log("first"); setTimeout(() => console.log("second"), 100);',
  );
  const first = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  await endOf(started);
  const second = await settledWithin(AT_ONCE, nextLineOf(started.stdout));
  assert.deepEqual({ first, second }, { first: "first", second: "second" });
});

test("two lines that a process writes at once are given one to each wait", async () => {
  const started = startNode(
    `process.stdout.write("first\\nsecond\\n"); ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const first = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  const second = await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  assert.deepEqual({ first, second }, { first: "first", second: "second" });
});

test("two waits that begin before either gave give the first line and the second", async () => {
  const started = startNode(
    `console.log("first"); setTimeout(() => console.log("second"), 100); ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const lines = await settledWithin(
    LONGEST_WAIT,
    Promise.all([nextLineOf(started.stdout), nextLineOf(started.stdout)]),
  );
  assert.deepEqual(lines, ["first", "second"]);
});

test("the wait for the next line of a process that ends without printing fails when it ends, and says the output ended", async () => {
  const started = startNode("");
  await assert.rejects(
    settledWithin(LONGEST_WAIT, nextLineOf(started.stdout)),
    /the output ended/,
  );
});

test("a wait for the next line that begins after the output was read to its end fails at once", async () => {
  const started = startNode("");
  await assert.rejects(
    settledWithin(LONGEST_WAIT, nextLineOf(started.stdout)),
    /the output ended/,
  );
  await assert.rejects(
    settledWithin(AT_ONCE, nextLineOf(started.stdout)),
    /the output ended/,
  );
});

test("a wait for the next line of an output destroyed without an end, during the wait or before it began, fails at once", async () => {
  const destroyedDuring = new PassThrough();
  const during = nextLineOf(destroyedDuring);
  destroyedDuring.destroy();
  const destroyedBefore = new PassThrough();
  destroyedBefore.destroy();
  await assert.rejects(settledWithin(AT_ONCE, during), /the output ended/);
  await assert.rejects(
    settledWithin(AT_ONCE, nextLineOf(destroyedBefore)),
    /the output ended/,
  );
});

test("a wait that gave a line raises nothing when the output ends after it", async () => {
  const started = startNode('console.log("ready");');
  assert.equal(
    await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout)),
    "ready",
  );
  await endOf(started);
  await wait(plain(AT_ONCE));
});

function listenersOf(stream: Readable) {
  return {
    data: stream.listenerCount("data"),
    end: stream.listenerCount("end"),
    close: stream.listenerCount("close"),
  };
}

test("the waits for the next line leave no listener of their own on the output once it ended", async () => {
  const started = startNode('console.log("ready");');
  const before = listenersOf(started.stdout);
  await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
  await assert.rejects(
    settledWithin(LONGEST_WAIT, nextLineOf(started.stdout)),
    /the output ended/,
  );
  assert.deepEqual(listenersOf(started.stdout), before);
});

test("the wait for the end of a process that exits during the wait gives its status", async () => {
  const started = startNode("setTimeout(() => process.exit(3), 200);");
  assert.equal(await settledWithin(LONGEST_WAIT, statusAtTheEndOf(started)), 3);
});

test("the wait for the end of a process that had exited, with 0 or with 3, gives its status at once", async () => {
  const exitedWith0 = startNode("process.exit(0);");
  const exitedWith3 = startNode("process.exit(3);");
  await Promise.all([endOf(exitedWith0), endOf(exitedWith3)]);
  assert.deepEqual(
    [
      await settledWithin(AT_ONCE, statusAtTheEndOf(exitedWith0)),
      await settledWithin(AT_ONCE, statusAtTheEndOf(exitedWith3)),
    ],
    [0, 3],
  );
});

test("the wait for the end of a process that a signal ended, before or during the wait, gives no status", async () => {
  const endedDuring = startNode(WAITS_AND_ENDS_BY_ITSELF);
  const during = statusAtTheEndOf(endedDuring);
  endedDuring.kill("SIGTERM");
  const endedBefore = startNode(WAITS_AND_ENDS_BY_ITSELF);
  endedBefore.kill("SIGTERM");
  await endOf(endedBefore);
  assert.deepEqual(
    {
      during: await settledWithin(LONGEST_WAIT, during),
      before: await settledWithin(AT_ONCE, statusAtTheEndOf(endedBefore)),
    },
    { during: null, before: null },
  );
});

function startedWithoutACommand() {
  const started = spawn("no-such-command-of-code-checks", [], {
    stdio: "ignore",
  });
  startedPrograms.add(started);
  return started;
}

const FAILURE_OF_A_MISSING_COMMAND = { code: "ENOENT", message: /ENOENT/ };

test("the wait for the end of a process whose command does not exist fails with an error that gives ENOENT, from the start or after the failure came", async () => {
  const waitedFromTheStart = startedWithoutACommand();
  const fromTheStart = statusAtTheEndOf(waitedFromTheStart);
  const waitedAfterTheFailure = startedWithoutACommand();
  await new Promise((resolve) => {
    waitedAfterTheFailure.on("error", resolve);
  });
  await assert.rejects(
    settledWithin(LONGEST_WAIT, fromTheStart),
    FAILURE_OF_A_MISSING_COMMAND,
  );
  await assert.rejects(
    settledWithin(AT_ONCE, statusAtTheEndOf(waitedAfterTheFailure)),
    FAILURE_OF_A_MISSING_COMMAND,
  );
});

test("the wait for a file that a process writes and then waits tells it was written within one second of the writing, while the process runs", async () => {
  const file = fileOfTheWorkspace("written");
  const started = startNode(
    `setTimeout(() => require("node:fs").writeFileSync(${JSON.stringify(file)}, ""), 200); ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const written = await settledWithin(
    LONGEST_WAIT,
    writtenBeforeTheEnd(started, file),
  );
  const toldAfterTheWriting = Date.now() - statSync(file).mtimeMs;
  assert.deepEqual(
    {
      written,
      toldWithinASecond: toldAfterTheWriting < plain(ONE_SECOND),
      running: started.exitCode === null,
    },
    { written: true, toldWithinASecond: true, running: true },
  );
});

test("the wait for a file that a process writes just before it ends tells it was written", async () => {
  const file = fileOfTheWorkspace("written");
  const started = startNode(
    `require("node:fs").writeFileSync(${JSON.stringify(file)}, "");`,
  );
  assert.equal(
    await settledWithin(LONGEST_WAIT, writtenBeforeTheEnd(started, file)),
    true,
  );
});

test("the wait for a file that a process ends without writing tells it was not written, when the process ends", async () => {
  const started = startNode("setTimeout(() => process.exit(0), 200);");
  const written = await settledWithin(
    LONGEST_WAIT,
    writtenBeforeTheEnd(started, fileOfTheWorkspace("never")),
  );
  assert.deepEqual(
    { written, ended: started.exitCode },
    { written: false, ended: 0 },
  );
});

test("the wait for a file of a process that had ended without it tells at once it was not written", async () => {
  const started = startNode("");
  await endOf(started);
  assert.equal(
    await settledWithin(
      AT_ONCE,
      writtenBeforeTheEnd(started, fileOfTheWorkspace("never")),
    ),
    false,
  );
});

const RESOURCES_OF_A_WAIT = ["Timeout", "FSEventWrap", "StatWatcher"];

function resourcesOfThisProcess() {
  return process
    .getActiveResourcesInfo()
    .filter((resource) => RESOURCES_OF_A_WAIT.includes(resource))
    .toSorted();
}

function listenersOfEachEvent(emitter: NodeJS.EventEmitter) {
  return emitter
    .eventNames()
    .map((name) => `${String(name)}:${emitter.listenerCount(name)}`);
}

function aWaitOfThisProcessAndOf(started: ReturnType<typeof startNode>) {
  return {
    resources: resourcesOfThisProcess(),
    listenersOfThisProcess: listenersOfEachEvent(process),
    listenersOfTheProcess: listenersOfEachEvent(started),
    listenersOfItsOutput: listenersOfEachEvent(started.stdout),
  };
}

const ANSWERS_OF_A_WAIT_FOR_A_FILE = [
  {
    told: "written",
    codeOf: (file: string) =>
      `require("node:fs").writeFileSync(${JSON.stringify(file)}, ""); ${WAITS_AND_ENDS_BY_ITSELF}`,
  },
  {
    told: "not written",
    codeOf: () => "setTimeout(() => process.exit(0), 300);",
  },
];

for (const { told, codeOf } of ANSWERS_OF_A_WAIT_FOR_A_FILE) {
  test(`the wait for a file that told it was ${told} leaves no timer, no watcher and no listener of its own, in the test process or on the started process`, async () => {
    const file = fileOfTheWorkspace("waited-for");
    const started = startNode(codeOf(file));
    const before = aWaitOfThisProcessAndOf(started);
    await settledWithin(LONGEST_WAIT, writtenBeforeTheEnd(started, file));
    assert.deepEqual(aWaitOfThisProcessAndOf(started), before);
  });
}

test("a stand-in that runs the code text and gets nothing ends with 0 after five seconds and before fifteen", async () => {
  const begun = Date.now();
  const started = startNode(WAITS_AND_ENDS_BY_ITSELF);
  const status = await settledWithin(
    milliseconds.of(15_000),
    statusAtTheEndOf(started),
  );
  assert.deepEqual(
    { status, afterFiveSeconds: Date.now() - begun >= 5000 },
    { status: 0, afterFiveSeconds: true },
  );
});

for (const signal of ["SIGINT", "SIGHUP", "SIGTERM"] as const) {
  test(`a stand-in that runs the code text and gets ${signal} after its first line ends by the signal within a second`, async () => {
    const started = startNode(
      `${WAITS_AND_ENDS_BY_ITSELF} console.log("ready");`,
    );
    await settledWithin(LONGEST_WAIT, nextLineOf(started.stdout));
    started.kill(signal);
    await settledWithin(ONE_SECOND, statusAtTheEndOf(started));
    assert.equal(started.signalCode, signal);
  });
}

const codeChecks = join(import.meta.dirname, "..");

const A_FILE_OF_EACH_KIND = [
  "lint/rules.test.ts",
  "scripts/mutate.test.ts",
  "scripts/process-of-a-test.ts",
];

test("no test file of code-checks and no helper of a test waits with setInterval or with an empty setTimeout of a number", () => {
  const files = filesThatStandInsAreWrittenIn(codeChecks);
  assert.deepEqual(
    {
      waitsOfTheirOwn: waitsOfTheirOwnIn(codeChecks),
      unread: A_FILE_OF_EACH_KIND.filter((file) => !files.includes(file)),
    },
    { waitsOfTheirOwn: [], unread: [] },
  );
});

const INTERVAL = "setInterval";
const TIMEOUT = "setTimeout";

test("the waits of their own of a repository name the path and the line of each such call in its test files and its helpers of tests, and of no other file", () => {
  const repository = mkdtempSync(join(workspace, "repository-"));
  writeFilesIn(repository, {
    "scripts/a.test.ts": `const first = 1;\n${INTERVAL}(() => {}, 1000);\n`,
    "scripts/nested/b.test.ts": `${TIMEOUT}(() => {}, 60000);\n`,
    "lint/c.test.ts": `${TIMEOUT}(() => null, 1000);\n`,
    "scripts/d-of-a-test.ts": `${INTERVAL}(() => {}, 1000);\n`,
    "scripts/e.ts": `${INTERVAL}(() => {}, 1000);\n`,
    "hooks/f.test.ts": `${INTERVAL}(() => {}, 1000);\n`,
  });
  assert.deepEqual(waitsOfTheirOwnIn(repository), [
    "lint/c.test.ts:1",
    "scripts/a.test.ts:2",
    "scripts/d-of-a-test.ts:1",
    "scripts/nested/b.test.ts:1",
  ]);
});

test("the reading names the line where each setInterval and each empty setTimeout of a number begins, and no setTimeout of a name or of a function that does something", () => {
  const text = [
    `${INTERVAL}(() => {}, 1000);`,
    `${TIMEOUT}(() => {}, 60000);`,
    `${TIMEOUT}(()=>{ },60000);`,
    `${TIMEOUT}(() => undefined, 1000);`,
    `${TIMEOUT}(() => null, 1000);`,
    `${TIMEOUT}(function () {}, 60_000);`,
    `${TIMEOUT}(() => {},`,
    "  60000);",
    `${INTERVAL} (() => {}, 1000);`,
    `${TIMEOUT} ( ( ) => { } , 1000);`,
    `${TIMEOUT}(function() {}, 1000);`,
    `${TIMEOUT}(function ( ) { }, 1000);`,
    `${TIMEOUT}(function (){}, 1000);`,
    `${TIMEOUT}(() => {}, waitingTime);`,
    `${TIMEOUT}(resolve, 20);`,
    `${TIMEOUT}(() => process.exit(0), 20);`,
  ].join("\n");
  assert.deepEqual(
    linesWithAWaitOfItsOwn(text),
    [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13],
  );
});
