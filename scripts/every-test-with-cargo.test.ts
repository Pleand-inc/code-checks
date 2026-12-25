import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";

import {
  branchThatChanged,
  calledIn,
  commitEveryChangeIn,
  keepARunNowIn,
  writeAMarkIn,
} from "code-checks/scripts/every-test-of-a-test";
import { programNamed } from "code-checks/scripts/ledger-of-a-test";
import {
  copyOfCodeChecksWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const WORDS = ["--script", "test", "--texts", "**/*.md"];

function pathWithARunThatPrints(line: string) {
  const pnpm = programNamed("pnpm", `echo '${line}'`);
  return `${dirname(pnpm)}:${process.env.PATH}`;
}

function firstLineOf(root: string, state: string) {
  const { status, stdout } = calledIn(
    root,
    [...WORDS, state],
    pathWithARunThatPrints("the run"),
  );
  return [status, stdout.split("\n")[0]];
}

const NOT_DUE = [
  1,
  "Every test is not due. Run the tests of the files that the branch changed:",
];

const PUSHED_ON_THE_RUN = [
  0,
  "The branch is pushed on the run of the script test that ended with 0: the lines of the branch are the same since.",
];

const GOES_ON = [
  1,
  "A run of every test goes on in this worktree. Wait for its end, then call this command again.",
];

test("with the program that cargo builds, a finished branch that changed code runs once, is then pushed on that run, and runs again after a change", () => {
  const root = branchThatChanged({ "scripts/a.ts": "a\n" });
  assert.deepEqual(firstLineOf(root, "goes-on"), NOT_DUE);
  assert.deepEqual(firstLineOf(root, "finished"), [0, "the run"]);
  assert.deepEqual(firstLineOf(root, "finished"), PUSHED_ON_THE_RUN);
  writeFilesIn(root, { "scripts/a.ts": "after\n" });
  commitEveryChangeIn(root);
  assert.deepEqual(firstLineOf(root, "finished"), [0, "the run"]);
});

test("with the program that cargo builds, every test is not due for work that goes on and for texts alone, while a run stands and another goes on", () => {
  const ofCode = branchThatChanged({ "scripts/a.ts": "a\n" });
  const ofTexts = branchThatChanged({ "rules/a.md": "a\n" });
  for (const root of [ofCode, ofTexts]) {
    keepARunNowIn(root);
    writeAMarkIn(root, { command: process.pid, run: process.pid });
  }
  assert.deepEqual(firstLineOf(ofCode, "goes-on"), NOT_DUE);
  assert.deepEqual(firstLineOf(ofTexts, "finished"), NOT_DUE);
});

test("with the program that cargo builds, a run that goes on is waited for, unless the run before stands", () => {
  const root = branchThatChanged({ "scripts/a.ts": "a\n" });
  writeAMarkIn(root, { command: process.pid, run: process.pid });
  assert.deepEqual(firstLineOf(root, "finished"), GOES_ON);
  keepARunNowIn(root);
  assert.deepEqual(firstLineOf(root, "finished"), PUSHED_ON_THE_RUN);
});

function sourceThatAnswers(word: string) {
  return `fn main() {\n    println!("${word}");\n}\n`;
}

test("the command acts on the answer of the source as it is at the call, after a change of the source that cargo built", () => {
  const copy = copyOfCodeChecksWith({});
  writeFilesIn(copy, {
    "every-test/decides/Cargo.toml":
      '[workspace]\n\n[package]\nname = "decides"\nversion = "0.1.0"\nedition = "2024"\n',
    "every-test/decides/Cargo.lock":
      'version = 4\n\n[[package]]\nname = "decides"\nversion = "0.1.0"\n',
  });
  const root = branchThatChanged({ "scripts/a.ts": "a\n" });
  const said = ["rests", "waits"].map((word) => {
    writeFilesIn(copy, {
      "every-test/decides/src/main.rs": sourceThatAnswers(word),
    });
    return spawnSync(
      process.execPath,
      [join(copy, "scripts", "every-test.ts"), ...WORDS, "finished"],
      { cwd: root, encoding: "utf8" },
    ).stdout.split("\n")[0];
  });
  assert.deepEqual(said, [PUSHED_ON_THE_RUN[1], GOES_ON[1]]);
});
