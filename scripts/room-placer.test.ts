import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import { programNamed } from "code-checks/scripts/ledger-of-a-test";
import {
  catches,
  endTheProgramOf,
  fileOfAPlacer,
  leavesAProgramThatKeepsItsOutputOpen,
  linesOf,
  PLACER,
  waitsAfterItWroteItsPid,
} from "code-checks/scripts/placer-of-a-test";
import { endTheAskWith, placeOf } from "code-checks/scripts/room-placer";
import { until } from "code-checks/scripts/room-script-of-a-test";
import { milliseconds } from "code-checks/values/time";

const LONGEST_TIME_OF_A_TIMER = 2_147_483_647;

const LONGER_THAN_SOON = milliseconds.of(15_000);

const NOT_WAITED_FOR = { place: "not waited for" };

function soon<Answer>(answer: Promise<Answer>) {
  return Promise.race([answer, wait(10_000, "none", { ref: false })]);
}

test("without an ask a signal changes nothing", () => {
  assert.doesNotThrow(() => {
    endTheAskWith("SIGTERM");
  });
});

test("a name of a placer that node refuses before it starts anything gives no answer, with the error", async () => {
  const answer = await placeOf(["place\0it"], [], LONGER_THAN_SOON);
  assert.ok(answer.place === "not said");
  assert.match(answer.why, /^it could not be started: TypeError.*null bytes/);
});

test("a time that one timer cannot hold ends the ask when it has passed, and not when the first timer did", async (context) => {
  const pid = fileOfAPlacer();
  context.after(() => {
    endTheProgramOf(pid);
  });
  context.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let answered = false;
  const answer = placeOf(
    [programNamed(PLACER, waitsAfterItWroteItsPid(pid))],
    [],
    milliseconds.of(LONGEST_TIME_OF_A_TIMER + 1000),
  ).finally(() => {
    answered = true;
  });
  context.mock.timers.tick(LONGEST_TIME_OF_A_TIMER);
  await wait(500);
  const answeredAfterTheFirstTimer = answered;
  context.mock.timers.tick(1000);
  assert.deepEqual(
    { answeredAfterTheFirstTimer, answer: await soon(answer) },
    { answeredAfterTheFirstTimer: false, answer: NOT_WAITED_FOR },
  );
});

test("after a signal the end of the placer is waited for and not that of its output, also when it ends with 0", async (context) => {
  const ready = fileOfAPlacer();
  const left = fileOfAPlacer();
  context.after(() => {
    endTheProgramOf(ready);
    endTheProgramOf(left);
  });
  const answer = placeOf(
    [
      programNamed(
        PLACER,
        catches(
          "SIGTERM",
          `${leavesAProgramThatKeepsItsOutputOpen(left)}\nexit 0`,
          ready,
        ),
      ),
    ],
    [],
    LONGER_THAN_SOON,
  );
  await until(() => linesOf(ready).length > 0);
  endTheAskWith("SIGTERM");
  assert.deepEqual(await soon(answer), NOT_WAITED_FOR);
});
