import { readFileSync } from "node:fs";
import { afterEach, beforeEach } from "node:test";

const TODO = /todo/i;

let aTestFailed = false;

function theFileMayHoldATodoTest() {
  return TODO.test(readFileSync(process.argv[1], "utf8"));
}

beforeEach(() => {
  if (aTestFailed) {
    throw new Error("an earlier test of this file failed");
  }
});

afterEach((context) => {
  if (!context.passed && !theFileMayHoldATodoTest()) {
    aTestFailed = true;
  }
});
