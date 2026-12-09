import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

const codeChecks = join(import.meta.dirname, "..");
const commitlint = join(codeChecks, "node_modules", ".bin", "commitlint");
const configuration = join(codeChecks, "commitlint.config.ts");

function statusOfCommitlintOn(message: string) {
  return spawnSync(commitlint, ["--config", configuration], {
    input: message,
    encoding: "utf8",
  }).status;
}

test("commitlint with the configuration of code-checks refuses a header of 73 characters", () => {
  const header = `feat: ${"a".repeat(67)}`;
  assert.deepEqual(
    { length: header.length, status: statusOfCommitlintOn(header) },
    { length: 73, status: 1 },
  );
});

test("commitlint with the configuration of code-checks accepts feat: add a thing", () => {
  assert.equal(statusOfCommitlintOn("feat: add a thing"), 0);
});
