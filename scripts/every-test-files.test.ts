import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import {
  isKeptWhereNoFileIs,
  keepIn,
  keptIn,
} from "code-checks/scripts/every-test-files";
import { folderOfATest } from "code-checks/scripts/ledger-of-a-test";
import * as z from "zod";

const form = z.object({ name: z.string() });

function linesOfErrorIn(context: TestContext) {
  const { mock } = context.mock.method(console, "error", () => undefined);
  return () => mock.calls.map(({ arguments: [line] }) => String(line));
}

test("a file that was kept is read back in the place of the one before, and leaves no other file", () => {
  const folder = folderOfATest("kept");
  const file = join(folder, "kept.json");
  keepIn(file, { name: "first" });
  keepIn(file, { name: "second" });
  assert.deepEqual(keptIn(file, form), { name: "second" });
  assert.deepEqual(readdirSync(folder), ["kept.json"]);
});

test("a file that is not there is nothing, and nothing is said of it", (context) => {
  const linesOfError = linesOfErrorIn(context);
  assert.equal(
    keptIn(join(folderOfATest("kept"), "kept.json"), form),
    undefined,
  );
  assert.deepEqual(linesOfError(), []);
});

test("a file that is no JSON and one that lacks a value are nothing, and each is said by its path", (context) => {
  const linesOfError = linesOfErrorIn(context);
  const file = join(folderOfATest("kept"), "kept.json");
  for (const text of ["{", "{}"]) {
    writeFileSync(file, text);
    assert.equal(keptIn(file, form), undefined);
  }
  assert.deepEqual(
    linesOfError().map((line) => line.startsWith(`${file} was not read: `)),
    [true, true],
  );
});

test("a file that is there is not replaced by one that is kept only where no file is, and no other file is left", () => {
  const folder = folderOfATest("kept");
  const file = join(folder, "kept.json");
  assert.equal(isKeptWhereNoFileIs(file, { name: "first" }), true);
  assert.equal(isKeptWhereNoFileIs(file, { name: "second" }), false);
  assert.deepEqual(keptIn(file, form), { name: "first" });
  assert.deepEqual(readdirSync(folder), ["kept.json"]);
});

test("a file that cannot be written throws, and is not told as one that is there", () => {
  const file = join(folderOfATest("kept"), "no-folder", "kept.json");
  assert.throws(() => isKeptWhereNoFileIs(file, {}), /ENOENT/);
});

test("a file that cannot be put in its place leaves no other file", () => {
  const folder = folderOfATest("kept");
  const file = join(folder, "kept.json");
  mkdirSync(join(file, "inside"), { recursive: true });
  assert.throws(() => {
    keepIn(file, {});
  });
  assert.deepEqual(readdirSync(folder), ["kept.json"]);
});
