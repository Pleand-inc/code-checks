import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import {
  folderOfATest,
  programThatHoldsTheLockOf,
  withVariables,
} from "code-checks/scripts/ledger-of-a-test";
import { underTheLockOf } from "code-checks/scripts/room-lock";

const root = join(import.meta.dirname, "..");

const STATUS_OF_LOCKF_WITHOUT_THE_LOCK = 75;

const HOLDS_THE_LOCK_UNTIL_IT_IS_ENDED = `
  import("code-checks/scripts/room-lock").then(({ underTheLockOf }) =>
    underTheLockOf(process.argv[1], () => {
      console.log("held");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
    }),
  );
`;

const HOLDS_THE_LOCK_FOR_A_WHILE_AND_CATCHES_SIGINT = `
  process.on("SIGINT", () => {});
  import("code-checks/scripts/room-lock").then(({ underTheLockOf }) =>
    underTheLockOf(process.argv[1], () => {
      console.log("held");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
    }),
  );
`;

const STOPS_ITS_WAIT_AND_WAITS_AGAIN = `
  import("code-checks/scripts/room-lock").then(async ({ underTheLockOf, stopWaitingForTheLock }) => {
    const ledger = process.argv[1];
    const first = underTheLockOf(ledger, () => "held").catch((error) => error.message);
    await new Promise((resolve) => setTimeout(resolve, 300));
    stopWaitingForTheLock();
    console.log(await first);
    console.log(await underTheLockOf(ledger, () => "held").catch((error) => error.message));
  });
`;

const STOPS_WHILE_NO_WAIT_GOES_ON_AND_WAITS_AGAIN = `
  import("code-checks/scripts/room-lock").then(async ({ underTheLockOf, stopWaitingForTheLock }) => {
    const ledger = process.argv[1];
    await underTheLockOf(ledger, () => "held");
    stopWaitingForTheLock();
    console.log(await underTheLockOf(ledger, () => "held").catch((error) => error.message));
  });
`;

const STOPS_ITS_WAIT_BEFORE_IT_READ_THAT_LOCKF_HOLDS_THE_LOCK = `
  import("code-checks/scripts/room-lock").then(async ({ underTheLockOf, stopWaitingForTheLock }) => {
    const { spawnSync } = await import("node:child_process");
    const { join } = await import("node:path");
    const ledger = process.argv[1];
    const waited = underTheLockOf(ledger, () => "worked").catch((error) => error.message);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    stopWaitingForTheLock();
    console.log(await waited);
    console.log(spawnSync("lockf", ["-t", "0", "-k", join(ledger, "lock"), "true"]).status);
  });
`;

const WAITS_FOR_THE_LOCK_OF_A_MISSING_LEDGER = `
  import("code-checks/scripts/room-lock").then(({ underTheLockOf }) =>
    underTheLockOf(process.argv[1], () => "held").catch(() => undefined),
  );
`;

function runOfAScriptOn(ledger: string, code: string) {
  const run = spawnSync(process.execPath, ["-e", code, ledger], {
    cwd: root,
    encoding: "utf8",
  });
  return { stdout: run.stdout, stderr: run.stderr };
}

function statusOfAProgramThatDoesNotWaitForTheLockOf(ledger: string) {
  return spawnSync("lockf", ["-t", "0", "-k", join(ledger, "lock"), "true"])
    .status;
}

async function scriptThatHoldsTheLockOf(
  ledger: string,
  code: string,
  options: { detached: boolean },
) {
  const script = spawn(process.execPath, ["-e", code, ledger], {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
    detached: options.detached,
  });
  await once(script.stdout, "data");
  return script;
}

test("the work is done once, and what it gives is given back", async () => {
  const ledger = folderOfATest("ledger");
  const done = new Array<string>();
  const given = await underTheLockOf(ledger, () => {
    done.push("work");
    return 7;
  });
  assert.deepEqual({ given, done }, { given: 7, done: ["work"] });
});

test("another program does not get the lock while the work goes on, and gets it after", async () => {
  const ledger = folderOfATest("ledger");
  const duringTheWork = await underTheLockOf(ledger, () =>
    statusOfAProgramThatDoesNotWaitForTheLockOf(ledger),
  );
  assert.deepEqual(
    {
      duringTheWork,
      afterTheWork: statusOfAProgramThatDoesNotWaitForTheLockOf(ledger),
    },
    { duringTheWork: STATUS_OF_LOCKF_WITHOUT_THE_LOCK, afterTheWork: 0 },
  );
});

test("the work waits while another program holds the lock, and is done once that program let go", async () => {
  const ledger = folderOfATest("ledger");
  const other = await programThatHoldsTheLockOf(ledger);
  const done = new Array<string>();
  const work = underTheLockOf(ledger, () => {
    done.push("work");
  });
  await wait(300);
  const doneWhileTheOtherHeldIt = [...done];
  other.stdin.end();
  await work;
  assert.deepEqual(
    { doneWhileTheOtherHeldIt, done },
    { doneWhileTheOtherHeldIt: [], done: ["work"] },
  );
});

test("work that throws gives its error, and the lock is free after it", async () => {
  const ledger = folderOfATest("ledger");
  await assert.rejects(
    underTheLockOf(ledger, () => {
      throw new Error("the work failed");
    }),
    { message: "the work failed" },
  );
  assert.equal(statusOfAProgramThatDoesNotWaitForTheLockOf(ledger), 0);
});

test("the lock of a script that is ended with SIGKILL while it holds it is taken by another", async () => {
  const ledger = folderOfATest("ledger");
  const script = await scriptThatHoldsTheLockOf(
    ledger,
    HOLDS_THE_LOCK_UNTIL_IT_IS_ENDED,
    { detached: false },
  );
  const whileTheScriptHeldIt =
    statusOfAProgramThatDoesNotWaitForTheLockOf(ledger);
  script.kill("SIGKILL");
  assert.deepEqual(
    {
      whileTheScriptHeldIt,
      afterItWasEnded: await underTheLockOf(ledger, () => "taken"),
    },
    {
      whileTheScriptHeldIt: STATUS_OF_LOCKF_WITHOUT_THE_LOCK,
      afterItWasEnded: "taken",
    },
  );
});

test("a signal to the group of a script that works under the lock does not free the lock", async () => {
  const ledger = folderOfATest("ledger");
  const script = await scriptThatHoldsTheLockOf(
    ledger,
    HOLDS_THE_LOCK_FOR_A_WHILE_AND_CATCHES_SIGINT,
    { detached: true },
  );
  assert.ok(script.pid !== undefined);
  process.kill(-script.pid, "SIGINT");
  await wait(300);
  const afterTheSignal = statusOfAProgramThatDoesNotWaitForTheLockOf(ledger);
  await once(script, "exit");
  assert.deepEqual(
    {
      afterTheSignal,
      afterTheWork: statusOfAProgramThatDoesNotWaitForTheLockOf(ledger),
    },
    { afterTheSignal: STATUS_OF_LOCKF_WITHOUT_THE_LOCK, afterTheWork: 0 },
  );
});

test("without lockf the work is not done, and the error names lockf", async () => {
  const ledger = folderOfATest("ledger");
  const done = new Array<string>();
  const waited = withVariables({ PATH: folderOfATest("path") }, () =>
    underTheLockOf(ledger, () => {
      done.push("work");
    }),
  );
  await assert.rejects(waited, { message: /lockf ENOENT/ });
  assert.deepEqual(done, []);
});

test("in a ledger that does not exist the work is not done, and the error names lockf", async () => {
  const done = new Array<string>();
  await assert.rejects(
    underTheLockOf(join(folderOfATest("ledger"), "missing"), () => {
      done.push("work");
    }),
    { message: "lockf: it ended without the lock of the ledger" },
  );
  assert.deepEqual(done, []);
});

test("what lockf says when it cannot take the lock reaches the standard error of the caller", () => {
  const ledger = join(folderOfATest("ledger"), "missing");
  assert.deepEqual(
    runOfAScriptOn(ledger, WAITS_FOR_THE_LOCK_OF_A_MISSING_LEDGER),
    {
      stdout: "",
      stderr: `lockf: cannot open ${join(ledger, "lock")}: No such file or directory\n`,
    },
  );
});

test("a stop of the waits ends a wait for the lock that another program keeps, and refuses each wait after it", async () => {
  const ledger = folderOfATest("ledger");
  const other = await programThatHoldsTheLockOf(ledger);
  const run = runOfAScriptOn(ledger, STOPS_ITS_WAIT_AND_WAITS_AGAIN);
  other.stdin.end();
  assert.deepEqual(run, {
    stdout:
      "lockf: it ended without the lock of the ledger\nlockf: the wait for the lock of the ledger was stopped\n",
    stderr: "",
  });
});

test("a stop that comes after lockf took the lock and before the caller read it refuses the work, which would run without the lock", () => {
  assert.deepEqual(
    runOfAScriptOn(
      folderOfATest("ledger"),
      STOPS_ITS_WAIT_BEFORE_IT_READ_THAT_LOCKF_HOLDS_THE_LOCK,
    ),
    {
      stdout: "lockf: the wait for the lock of the ledger was stopped\n0\n",
      stderr: "",
    },
  );
});

test("a stop while no wait goes on leaves the waits after it as they are", () => {
  assert.deepEqual(
    runOfAScriptOn(
      folderOfATest("ledger"),
      STOPS_WHILE_NO_WAIT_GOES_ON_AND_WAITS_AGAIN,
    ),
    { stdout: "held\n", stderr: "" },
  );
});
