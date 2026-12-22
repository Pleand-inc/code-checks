import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { test } from "node:test";

import { WAITS_AND_ENDS_BY_ITSELF } from "code-checks/scripts/process-of-a-test";
import { plain } from "code-checks/values/kind";
import { exitStatus, processId } from "code-checks/values/processes";

function statusOfNodeThatRuns(code: string) {
  return spawnSync(process.execPath, ["-e", code]).status;
}

test("the number of a process is made from 1 and from the number of the process of the test", () => {
  assert.deepEqual(
    [processId.of(1), processId.of(process.pid)],
    [1, process.pid],
  );
});

test("the number of a process throws for 0, a number under 0, a fraction and NaN, with its name and the number", () => {
  for (const value of [0, -1, 1.5, Number.NaN])
    assert.throws(
      () => processId.of(value),
      new RangeError(`processId: ${value}`),
    );
});

test("the number of a process that a test started is taken by process.kill", () => {
  const started = spawn(process.execPath, ["-e", WAITS_AND_ENDS_BY_ITSELF], {
    stdio: "ignore",
  });
  try {
    const id = processId.of(started.pid ?? 0);
    assert.equal(process.kill(plain(id), 0), true);
  } finally {
    started.kill("SIGKILL");
  }
});

test("an exit status is made from 0, from 1 and from 255", () => {
  assert.deepEqual(
    [0, 1, 255].map((value) => exitStatus.of(value)),
    [0, 1, 255],
  );
});

test("an exit status throws for a number under 0, 256, a fraction and NaN, with its name and the number", () => {
  for (const value of [-1, 256, 1.5, Number.NaN])
    assert.throws(
      () => exitStatus.of(value),
      new RangeError(`exitStatus: ${value}`),
    );
});

test("an exit status is made from the status of a program that ended with 3", () => {
  const status = statusOfNodeThatRuns("process.exit(3)");
  assert.equal(exitStatus.of(status ?? 1), 3);
});

test("the status of a program that a signal ended is no exit status", () => {
  const status = statusOfNodeThatRuns('process.kill(process.pid, "SIGKILL")');
  assert.deepEqual([status, exitStatus.is(status)], [null, false]);
});
