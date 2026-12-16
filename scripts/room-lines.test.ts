import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { folderOfATest } from "code-checks/scripts/ledger-of-a-test";
import { addLineIn, removeWhenItCanBe } from "code-checks/scripts/room-lines";
import type { LineOfAWait } from "code-checks/scripts/room-lines";

function lineThatEndedAt(ended: string) {
  return {
    version: 1,
    session: "s-1",
    asked: "2026-12-15T23:50:00.000Z",
    ended,
  } satisfies LineOfAWait;
}

function ledgerWithTheFiles(...names: string[]) {
  const ledger = folderOfATest("ledger");
  mkdirSync(join(ledger, "ended"));
  for (const name of names) {
    writeFileSync(join(ledger, "ended", name), "");
  }
  return ledger;
}

function namesAfterALineOf(day: string, ...names: string[]) {
  const ledger = ledgerWithTheFiles(...names);
  addLineIn(ledger, lineThatEndedAt(`${day}T12:00:00.000Z`));
  return readdirSync(join(ledger, "ended")).toSorted();
}

test("a line is in the file of the day in UTC on which the command ended, also when it was asked on the day before", () => {
  const ledger = folderOfATest("ledger");
  addLineIn(ledger, lineThatEndedAt("2026-12-16T00:10:00.000Z"));
  assert.deepEqual(readdirSync(join(ledger, "ended")), ["2026-12-16.jsonl"]);
});

test("each line is one JSON object on a line of its own, after the lines that were there", () => {
  const ledger = folderOfATest("ledger");
  const first = lineThatEndedAt("2026-12-16T00:10:00.000Z");
  const second = {
    version: 1,
    session: "s-2",
    asked: "2026-12-16T00:01:00.000Z",
    started: "2026-12-16T00:02:00.000Z",
    ended: "2026-12-16T00:20:00.000Z",
  } satisfies LineOfAWait;
  addLineIn(ledger, first);
  addLineIn(ledger, second);
  assert.equal(
    readFileSync(join(ledger, "ended", "2026-12-16.jsonl"), "utf8"),
    `${JSON.stringify(first)}\n${JSON.stringify(second)}\n`,
  );
});

test("a line removes the files of 32 and of 90 days before its day, and leaves the one of 31 days before", () => {
  assert.deepEqual(
    namesAfterALineOf(
      "2026-12-16",
      "2026-11-15.jsonl",
      "2026-11-14.jsonl",
      "2026-09-17.jsonl",
    ),
    ["2026-11-15.jsonl", "2026-12-16.jsonl"],
  );
});

for (const name of [
  "notes.txt",
  "2026-09-17.txt",
  "2026-09-17",
  "2026-09-31.jsonl",
  "0-of-2026-09-17.jsonl",
]) {
  test(`a line leaves the file ${name}, whose name is not the one of a day`, () => {
    assert.deepEqual(
      namesAfterALineOf("2026-12-16", name),
      [name, "2026-12-16.jsonl"].toSorted(),
    );
  });
}

test("an old file that another script removed first is no fault", () => {
  const file = join(folderOfATest("ledger"), "2026-10-01.jsonl");
  assert.doesNotThrow(() => {
    removeWhenItCanBe(file);
  });
});

test("an old file that cannot be removed keeps no other old file from being removed", () => {
  const ledger = ledgerWithTheFiles("2026-10-02.jsonl");
  mkdirSync(join(ledger, "ended", "2026-10-01.jsonl"));
  addLineIn(ledger, lineThatEndedAt("2026-12-16T12:00:00.000Z"));
  assert.deepEqual(readdirSync(join(ledger, "ended")).toSorted(), [
    "2026-10-01.jsonl",
    "2026-12-16.jsonl",
  ]);
});
