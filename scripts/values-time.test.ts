import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { WAITS_AND_ENDS_BY_ITSELF } from "code-checks/scripts/process-of-a-test";
import { plain } from "code-checks/values/kind";
import {
  milliseconds,
  millisecondsOfMinutes,
  millisecondsOfSeconds,
  minutes,
  seconds,
} from "code-checks/values/time";

test("a length in milliseconds is made from 0 and 1500, and one in seconds and in minutes from 0 and a fraction", () => {
  assert.deepEqual(
    [
      [0, 1500].map((value) => milliseconds.of(value)),
      [0, 0.5].map((value) => seconds.of(value)),
      [0, 1.5].map((value) => minutes.of(value)),
    ],
    [
      [0, 1500],
      [0, 0.5],
      [0, 1.5],
    ],
  );
});

test("a length under 0 throws in each unit, and a fraction of a millisecond throws with the name of the unit and the number", () => {
  for (const value of [-1, 1.5])
    assert.throws(
      () => milliseconds.of(value),
      new RangeError(`milliseconds: ${value}`),
    );
  for (const value of [-1, Number.NaN])
    assert.throws(() => seconds.of(value), new RangeError(`seconds: ${value}`));
  for (const value of [-0.5, Number.POSITIVE_INFINITY])
    assert.throws(() => minutes.of(value), new RangeError(`minutes: ${value}`));
});

test("5 seconds are 5000 milliseconds, and 0.05 minutes are 3000", () => {
  assert.deepEqual(
    [
      millisecondsOfSeconds(seconds.of(5)),
      millisecondsOfMinutes(minutes.of(0.05)),
    ],
    [5000, 3000],
  );
});

test("a length between two milliseconds is given as the nearest whole one", () => {
  assert.deepEqual(
    [
      millisecondsOfSeconds(seconds.of(1.0004)),
      millisecondsOfSeconds(seconds.of(1.0006)),
      millisecondsOfMinutes(minutes.of(0.00001)),
    ],
    [1000, 1001, 1],
  );
});

test("a program that waits for longer than a length in milliseconds given to spawnSync is ended by a signal", () => {
  const { signal, status } = spawnSync(
    process.execPath,
    ["-e", WAITS_AND_ENDS_BY_ITSELF],
    {
      timeout: plain(millisecondsOfSeconds(seconds.of(0.2))),
    },
  );
  assert.deepEqual({ signal, status }, { signal: "SIGTERM", status: null });
});
