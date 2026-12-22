import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  gitOfATestIn,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const script = join(import.meta.dirname, "find-changed-values.ts");

const KINDS = {
  "values/kind.ts": "first\nsecond\nthird\n",
  "values/day.ts": "day\n",
  "values/sets.ts": "sets\n",
};

function commitIn(folder: string) {
  gitOfATestIn(folder, ["add", "--all"]);
  gitOfATestIn(folder, ["commit", "--quiet", "--message", "a state"]);
  return spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: folder,
    encoding: "utf8",
  }).stdout.trim();
}

function commitOfCodeChecksWith(root: string, files: Record<string, string>) {
  const checkout = join(root, "code-checks");
  for (const folder of ["values", "scripts", "lint"]) {
    rmSync(join(checkout, folder), { recursive: true, force: true });
  }
  writeFilesIn(checkout, files);
  return commitIn(checkout);
}

function recordAsDevelop(root: string) {
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
}

function startCodeChecksIn(root: string) {
  const checkout = join(root, "code-checks");
  mkdirSync(checkout);
  gitOfATestIn(checkout, ["init", "--quiet"]);
}

function branchWithCodeChecks(files: Record<string, string>) {
  const root = repositoryOfGitWith({ "README.md": "text\n" });
  startCodeChecksIn(root);
  const start = commitOfCodeChecksWith(root, files);
  commitIn(root);
  recordAsDevelop(root);
  return { root, start };
}

function moveOnTheBranch(root: string, files: Record<string, string>) {
  const moved = commitOfCodeChecksWith(root, files);
  commitIn(root);
  return moved;
}

function toldIn(root: string) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
  });
  return { status, stdout, stderr };
}

function toldOfAMove(from: string, to: string, files: string[]) {
  return {
    status: 1,
    stdout: [
      `the move of code-checks from ${from} to ${to} changes:`,
      ...files,
      "A kind can now refuse a value that it took: a person makes this move, and its pull request names the product under Blast radius.",
      "",
    ].join("\n"),
    stderr: "",
  };
}

function toldOfAMoveWithoutAChange(from: string, to: string) {
  return {
    status: 0,
    stdout: `the move of code-checks from ${from} to ${to} changes no file of values/ that stood before\n`,
    stderr: "",
  };
}

function refusedWith(reason: string) {
  return { status: 2, stdout: "", stderr: `${reason}\n` };
}

const TOLD_WITHOUT_A_MOVE = {
  status: 0,
  stdout: "the branch does not move code-checks\n",
  stderr: "",
};

test("a move that changes a file of values/ and removes another names both with their counts of lines, not the file that is the same, and ends with 1", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  const moved = moveOnTheBranch(root, {
    "values/kind.ts": "first\nnew 1\nnew 2\nthird\n",
    "values/sets.ts": KINDS["values/sets.ts"],
  });
  assert.deepEqual(
    toldIn(root),
    toldOfAMove(start, moved, ["values/day.ts +0 -1", "values/kind.ts +2 -1"]),
  );
});

test("a file of values/ that the move gives another name is named by the path that is gone", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  const { "values/day.ts": day, ...others } = KINDS;
  const moved = moveOnTheBranch(root, { ...others, "values/days.ts": day });
  assert.deepEqual(
    toldIn(root),
    toldOfAMove(start, moved, ["values/day.ts +0 -1"]),
  );
});

test("a move that adds a file to values/ and changes no other is told as one that changes nothing that stood before", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  const moved = moveOnTheBranch(root, { ...KINDS, "values/time.ts": "time\n" });
  assert.deepEqual(toldIn(root), toldOfAMoveWithoutAChange(start, moved));
});

test("a move that changes a file of values/ and adds another names the changed one alone", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  const moved = moveOnTheBranch(root, {
    ...KINDS,
    "values/kind.ts": "first\nsecond\n",
    "values/time.ts": "time\n",
  });
  assert.deepEqual(
    toldIn(root),
    toldOfAMove(start, moved, ["values/kind.ts +0 -1"]),
  );
});

test("a move that changes a test of the kinds and a rule of the lint alone is told as one that changes nothing of values/", () => {
  const outside = {
    "scripts/values-kind.test.ts": "test\n",
    "lint/rules.ts": "rule\n",
  };
  const { root, start } = branchWithCodeChecks({ ...KINDS, ...outside });
  const moved = moveOnTheBranch(root, {
    ...KINDS,
    "scripts/values-kind.test.ts": "another test\n",
    "lint/rules.ts": "another rule\n",
  });
  assert.deepEqual(toldIn(root), toldOfAMoveWithoutAChange(start, moved));
});

test("a move that origin/develop took after the branch left it is not told as one of the branch", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  gitOfATestIn(root, ["branch", "work"]);
  moveOnTheBranch(root, { ...KINDS, "values/kind.ts": "first\n" });
  recordAsDevelop(root);
  gitOfATestIn(root, ["checkout", "--quiet", "work"]);
  gitOfATestIn(join(root, "code-checks"), ["checkout", "--quiet", start]);
  assert.deepEqual(toldIn(root), TOLD_WITHOUT_A_MOVE);
});

test("a branch that moves the submodule twice is told from the commit that it started from to the one that HEAD records", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  moveOnTheBranch(root, { ...KINDS, "values/day.ts": "another day\n" });
  const last = moveOnTheBranch(root, { ...KINDS, "values/sets.ts": "" });
  assert.deepEqual(
    toldIn(root),
    toldOfAMove(start, last, ["values/sets.ts +0 -1"]),
  );
});

test("a repository whose commits hold no submodule at code-checks ends the script with 2", () => {
  const root = repositoryOfGitWith({ "code-checks/values/kind.ts": "first\n" });
  const start = commitIn(root);
  recordAsDevelop(root);
  assert.deepEqual(
    toldIn(root),
    refusedWith(`${start} records no submodule code-checks`),
  );
});

test("a branch that takes code-checks as a submodule for the first time ends the script with 2", () => {
  const root = repositoryOfGitWith({ "README.md": "text\n" });
  const start = commitIn(root);
  recordAsDevelop(root);
  startCodeChecksIn(root);
  moveOnTheBranch(root, KINDS);
  assert.deepEqual(
    toldIn(root),
    refusedWith(`${start} records no submodule code-checks`),
  );
});

test("a branch that takes the submodule out ends the script with 2", () => {
  const { root } = branchWithCodeChecks(KINDS);
  gitOfATestIn(root, ["rm", "--quiet", "--cached", "code-checks"]);
  gitOfATestIn(root, ["commit", "--quiet", "--message", "without it"]);
  assert.deepEqual(
    toldIn(root),
    refusedWith("HEAD records no submodule code-checks"),
  );
});

test("a move that is staged and not committed ends the script with 2 and names both commits", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  const moved = commitOfCodeChecksWith(root, { "values/kind.ts": "first\n" });
  gitOfATestIn(root, ["add", "code-checks"]);
  assert.deepEqual(
    toldIn(root),
    refusedWith(
      `the checkout of code-checks stands at ${moved}, and HEAD records ${start}: commit the move, or run git submodule update --init code-checks`,
    ),
  );
});

test("a commit that the checkout of code-checks does not hold ends the script with 2 and is named", () => {
  const { root, start } = branchWithCodeChecks(KINDS);
  rmSync(join(root, "code-checks"), { recursive: true });
  startCodeChecksIn(root);
  moveOnTheBranch(root, { "values/kind.ts": "first\n" });
  const { status, stdout, stderr } = toldIn(root);
  assert.deepEqual([status, stdout], [2, ""]);
  assert.match(stderr, new RegExp(`fatal: .*${start}`));
});

test("a repository without origin/develop ends the script with 2 and the words of git", () => {
  const { root } = branchWithCodeChecks(KINDS);
  gitOfATestIn(root, ["update-ref", "-d", "refs/remotes/origin/develop"]);
  const { status, stdout, stderr } = toldIn(root);
  assert.deepEqual([status, stdout], [2, ""]);
  assert.match(
    stderr,
    /^the commit that the branch started from was not found\ngit merge-base HEAD origin\/develop: fatal: .*origin\/develop/,
  );
});

test("a branch that shares no commit with origin/develop ends the script with 2 and says that its start was not found", () => {
  const { root } = branchWithCodeChecks(KINDS);
  gitOfATestIn(root, ["checkout", "--quiet", "--orphan", "alone"]);
  writeFilesIn(root, { "README.md": "a history of its own\n" });
  commitIn(root);
  const { status, stdout, stderr } = toldIn(root);
  assert.deepEqual([status, stdout], [2, ""]);
  assert.match(
    stderr,
    /^the commit that the branch started from was not found\n/,
  );
});
