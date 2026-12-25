import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  goesOnIn,
  isTheMarkMadeIn,
  markTheRunIn,
  removeTheMarkIn,
} from "code-checks/scripts/every-test-mark";
import {
  folderOfATest,
  pidOfAProcessThatEnded,
} from "code-checks/scripts/ledger-of-a-test";
import { processId } from "code-checks/values/processes";
import * as z from "zod";

const living = processId.of(process.pid);

const FIRST_PROCESS_OF_THE_MACHINE = processId.of(1);

function markIn(folder: string) {
  return z
    .unknown()
    .parse(JSON.parse(readFileSync(join(folder, "mark.json"), "utf8")));
}

test("a run goes on while the process of the command or that of the run lives, and not when neither does", () => {
  const folder = folderOfATest("mark");
  const gone = pidOfAProcessThatEnded();
  assert.equal(goesOnIn(folder), false);
  const goesOn = [
    { command: living, run: living },
    { command: living, run: gone },
    { command: gone, run: living },
    { command: gone, run: gone },
  ].map((mark) => {
    markTheRunIn(folder, mark);
    return goesOnIn(folder);
  });
  assert.deepEqual(goesOn, [true, true, true, false]);
});

test("a process that belongs to another person of the machine lives", () => {
  const folder = folderOfATest("mark");
  markTheRunIn(folder, {
    command: FIRST_PROCESS_OF_THE_MACHINE,
    run: FIRST_PROCESS_OF_THE_MACHINE,
  });
  assert.equal(goesOnIn(folder), true);
});

test("a mark is made where none is, and a run goes on by the command alone", async () => {
  const folder = folderOfATest("mark");
  assert.equal(await isTheMarkMadeIn(folder, living), true);
  assert.deepEqual(markIn(folder), { command: living });
  assert.equal(goesOnIn(folder), true);
});

test("a mark of a process that lives is not replaced, and one of which neither process lives is", async () => {
  const folder = folderOfATest("mark");
  const gone = pidOfAProcessThatEnded();
  const ofALivingRun = { command: gone, run: living };
  markTheRunIn(folder, ofALivingRun);
  assert.equal(await isTheMarkMadeIn(folder, living), false);
  assert.deepEqual(markIn(folder), ofALivingRun);
  markTheRunIn(folder, { command: gone, run: gone });
  assert.equal(await isTheMarkMadeIn(folder, living), true);
  assert.deepEqual(markIn(folder), { command: living });
});

test("of many calls that replace one mark of which neither process lives, one makes its mark", async () => {
  const folder = folderOfATest("mark");
  const gone = pidOfAProcessThatEnded();
  markTheRunIn(folder, { command: gone, run: gone });
  const made = await Promise.all(
    Array.from({ length: 8 }, () => isTheMarkMadeIn(folder, living)),
  );
  assert.equal(made.filter(Boolean).length, 1);
});

test("a mark that is no JSON is said and is no run, and a mark is made in its place", async (context) => {
  const { mock } = context.mock.method(console, "error", () => undefined);
  const folder = folderOfATest("mark");
  writeFileSync(join(folder, "mark.json"), "{");
  assert.equal(goesOnIn(folder), false);
  assert.equal(mock.callCount(), 1);
  assert.equal(await isTheMarkMadeIn(folder, living), true);
});

test("a mark that was removed is no run, and removing none does nothing", () => {
  const folder = folderOfATest("mark");
  markTheRunIn(folder, { command: living, run: living });
  removeTheMarkIn(folder);
  removeTheMarkIn(folder);
  assert.equal(goesOnIn(folder), false);
});
