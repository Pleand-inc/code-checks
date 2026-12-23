import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  gitOfATestIn,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const codeChecks = join(import.meta.dirname, "..");
const check = join(import.meta.dirname, "check-the-commit-of-principles.ts");

const PRINCIPLES = "docs/principles.md";
const RECORD = "docs/decisions.md";

function principlesWith(sentenceOfM2: string) {
  return `# Principles\n\n## Words\n\n- Part: a code file.\n\n## M. Mutation checks\n\n- M-1 A part is judged by its owners.\n- M-2 ${sentenceOfM2}\n`;
}

function recordWith(reasonOfM2: string) {
  return `# Decisions\n\n## docs/principles.md\n\n### M-2 Only a decided outcome is counted\n\n- Reason: ${reasonOfM2}\n`;
}

const COMMITTED = principlesWith("Only a decided outcome is counted.");
const REWORDED = principlesWith("Only an outcome of a test is counted.");

function git(root: string, ...words: string[]) {
  return spawnSync(
    "git",
    [
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...words,
    ],
    {
      cwd: root,
      encoding: "utf8",
      env: variablesWithoutThoseOfACommandOfGit(),
    },
  );
}

function repositoryWithTheCheck(files: Record<string, string>) {
  const root = repositoryOfGitWith({ "README.md": "text\n", ...files });
  gitOfATestIn(root, ["checkout", "--quiet", "-b", "develop"]);
  gitOfATestIn(root, ["add", "--all"]);
  gitOfATestIn(root, ["commit", "--quiet", "--message", "the base"]);
  const hooks = join(root, ".git", "hooks-of-the-test");
  mkdirSync(hooks);
  writeFileSync(join(hooks, "pre-commit"), `#!/bin/sh\nnode "${check}"\n`);
  chmodSync(join(hooks, "pre-commit"), 0o755);
  gitOfATestIn(root, ["config", "core.hooksPath", hooks]);
  return root;
}

function repositoryWhoseBaseHoldsThePrinciples() {
  const root = repositoryWithTheCheck({
    [PRINCIPLES]: COMMITTED,
    [RECORD]: recordWith("first."),
  });
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  return root;
}

function commitOn(root: string, files: Record<string, string>) {
  writeFilesIn(root, files);
  gitOfATestIn(root, ["add", "--all"]);
  const commit = git(root, "commit", "--message", "second");
  return {
    made: commit.status === 0,
    output: commit.stderr,
    commits: git(root, "rev-list", "--count", "HEAD").stdout.trim(),
  };
}

function onTheBranch(root: string, branch: string) {
  gitOfATestIn(root, ["checkout", "--quiet", "-b", branch]);
  return root;
}

function onABranchFromDevelop(root: string, branch: string) {
  gitOfATestIn(root, ["checkout", "--quiet", "-b", branch, "develop"]);
  return root;
}

function commitWithoutTheCheck(root: string, files: Record<string, string>) {
  writeFilesIn(root, files);
  gitOfATestIn(root, ["add", "--all"]);
  gitOfATestIn(root, ["commit", "--quiet", "--message", "without the check"]);
}

function developTakes(root: string, files: Record<string, string>) {
  gitOfATestIn(root, ["checkout", "--quiet", "develop"]);
  commitWithoutTheCheck(root, files);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
}

const REWORDED_WITH_ITS_ENTRY = {
  [PRINCIPLES]: REWORDED,
  [RECORD]: recordWith("second."),
};

test("a commit that rewords a sentence on a work branch is not made, and the output names the sentence, the start and the skill", () => {
  const commit = commitOn(
    onTheBranch(repositoryWhoseBaseHoldsThePrinciples(), "feat/add-example"),
    { [PRINCIPLES]: REWORDED },
  );
  assert.deepEqual([commit.made, commit.commits], [false, "1"]);
  assert.equal(
    commit.output,
    [
      "M-2: it differs from the start of the branch, and the branch is feat/add-example: a sentence changes on the branch principle/<its number>",
      "The start of a branch is the commit where it left origin/develop.",
      "A sentence of docs/principles.md changes as skills/changing-a-principle of Home says.",
      "",
    ].join("\n"),
  );
});

test("a commit that rewords a sentence with a changed entry on the branch of its number is made", () => {
  const commit = commitOn(
    onTheBranch(repositoryWhoseBaseHoldsThePrinciples(), "principle/M-2"),
    REWORDED_WITH_ITS_ENTRY,
  );
  assert.deepEqual(
    [commit.made, commit.commits, commit.output],
    [true, "2", ""],
  );
});

test("a commit on the branch of a principle whose record is not staged is not made, and the output names the record", () => {
  const commit = commitOn(
    onTheBranch(repositoryWhoseBaseHoldsThePrinciples(), "principle/M-2"),
    { [PRINCIPLES]: REWORDED },
  );
  assert.equal(commit.made, false);
  assert.match(commit.output, /^docs\/decisions\.md: .* entry of M-2$/m);
});

test("a second commit that rewords the sentence again is made on the branch of its number, by the entry that the first one changed", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "principle/M-2",
  );
  commitWithoutTheCheck(root, REWORDED_WITH_ITS_ENTRY);
  const commit = commitOn(root, {
    [PRINCIPLES]: principlesWith("Only what a third hand wrote is counted."),
  });
  assert.deepEqual([commit.made, commit.commits], [true, "3"]);
});

test("a later commit that takes the change of the entry back is not made, and the output names the record", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "principle/M-2",
  );
  commitWithoutTheCheck(root, REWORDED_WITH_ITS_ENTRY);
  const commit = commitOn(root, { [RECORD]: recordWith("first.") });
  assert.equal(commit.made, false);
  assert.match(commit.output, /^docs\/decisions\.md: .* entry of M-2$/m);
});

test("a commit that stages other files and not the principles is made", () => {
  const commit = commitOn(
    onTheBranch(repositoryWhoseBaseHoldsThePrinciples(), "feat/add-example"),
    { "notes.md": "text\n" },
  );
  assert.deepEqual([commit.made, commit.commits], [true, "2"]);
});

test("a commit on a work branch that left origin/develop before it took a reworded sentence is made", () => {
  const root = repositoryWhoseBaseHoldsThePrinciples();
  developTakes(root, REWORDED_WITH_ITS_ENTRY);
  gitOfATestIn(root, [
    "checkout",
    "--quiet",
    "-b",
    "feat/add-example",
    "HEAD~1",
  ]);
  assert.equal(commitOn(root, { "notes.md": "text\n" }).made, true);
});

test("a commit of another file is not made on a work branch that holds a branch of a principle which origin/develop does not hold", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "principle/M-2",
  );
  commitWithoutTheCheck(root, REWORDED_WITH_ITS_ENTRY);
  onABranchFromDevelop(root, "feat/add-example");
  commitWithoutTheCheck(root, { "README.md": "of this branch\n" });
  gitOfATestIn(root, ["merge", "--quiet", "--no-edit", "principle/M-2"]);
  const commit = commitOn(root, { "notes.md": "text\n" });
  assert.equal(commit.made, false);
  assert.match(commit.output, /^M-2: .*the branch is feat\/add-example/m);
});

test("a branch that shares no commit with origin/develop is compared with origin/develop", () => {
  const root = repositoryWhoseBaseHoldsThePrinciples();
  gitOfATestIn(root, ["checkout", "--quiet", "--orphan", "feat/add-example"]);
  assert.equal(commitOn(root, { "notes.md": "text\n" }).made, true);
  const commit = commitOn(root, { [PRINCIPLES]: REWORDED });
  assert.equal(commit.made, false);
  assert.match(commit.output, /^M-2: /m);
});

test("a commit that rewords a sentence without a branch is not made", () => {
  const root = repositoryWhoseBaseHoldsThePrinciples();
  gitOfATestIn(root, ["checkout", "--quiet", "--detach"]);
  const commit = commitOn(root, { [PRINCIPLES]: REWORDED });
  assert.equal(commit.made, false);
  assert.match(commit.output, /^M-2: .*HEAD names no branch/m);
});

test("while origin/develop holds no principles, a commit that adds the document and a later one that rewords a sentence are made", () => {
  const root = onTheBranch(
    repositoryWithTheCheck({ "notes.md": "text\n" }),
    "feat/add-example",
  );
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "develop"]);
  assert.equal(commitOn(root, { [PRINCIPLES]: COMMITTED }).made, true);
  assert.equal(commitOn(root, { [PRINCIPLES]: REWORDED }).made, true);
});

test("in a repository without origin/develop a commit that rewords a sentence is made", () => {
  const root = onTheBranch(
    repositoryWithTheCheck({ [PRINCIPLES]: COMMITTED }),
    "feat/add-example",
  );
  assert.equal(commitOn(root, { [PRINCIPLES]: REWORDED }).made, true);
});

function mergeOfDevelopThatStopsOnAConflict() {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "feat/add-example",
  );
  commitWithoutTheCheck(root, { "README.md": "of this branch\n" });
  developTakes(root, {
    ...REWORDED_WITH_ITS_ENTRY,
    "README.md": "of develop\n",
  });
  gitOfATestIn(root, ["checkout", "--quiet", "feat/add-example"]);
  assert.equal(git(root, "merge", "develop").status, 1);
  return root;
}

test("the end of a merge of origin/develop, which took a reworded sentence, is made on a work branch", () => {
  const root = mergeOfDevelopThatStopsOnAConflict();
  const commit = commitOn(root, { "README.md": "of both\n" });
  assert.deepEqual([commit.made, commit.commits], [true, "4"]);
});

test("the end of a merge of another work branch is made on a work branch, though origin/develop took a reworded sentence after both left it", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "feat/add-example",
  );
  commitWithoutTheCheck(root, { "README.md": "of this branch\n" });
  onABranchFromDevelop(root, "feat/add-another");
  commitWithoutTheCheck(root, { "README.md": "of the other branch\n" });
  developTakes(root, REWORDED_WITH_ITS_ENTRY);
  gitOfATestIn(root, ["checkout", "--quiet", "feat/add-example"]);
  assert.equal(git(root, "merge", "feat/add-another").status, 1);
  const commit = commitOn(root, { "README.md": "of both\n" });
  assert.deepEqual([commit.made, commit.commits], [true, "4"]);
});

test("the end of a merge of origin/develop that gives the sentence other words than both parents is not made on a work branch", () => {
  const root = mergeOfDevelopThatStopsOnAConflict();
  const commit = commitOn(root, {
    "README.md": "of both\n",
    [PRINCIPLES]: principlesWith("Only what a third hand wrote is counted."),
  });
  assert.equal(commit.made, false);
  assert.match(commit.output, /^M-2: /m);
});

test("a commit of another file is made while the file of the principles holds a reworded sentence that is not staged", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "feat/add-example",
  );
  writeFilesIn(root, { [PRINCIPLES]: REWORDED, "notes.md": "text\n" });
  gitOfATestIn(root, ["add", "notes.md"]);
  assert.equal(git(root, "commit", "--message", "second").status, 0);
  assert.equal(git(root, "status", "--short").stdout, ` M ${PRINCIPLES}\n`);
});

const FILES_OF_THE_CHECK = [
  "package.json",
  "scripts/check-the-commit-of-principles.ts",
  "scripts/commit-of-principles.ts",
  "scripts/document-of-principles.ts",
];

test("the check that a repository holds in a folder code-checks, which is a repository of its own without principles, reads the repository it is started in", () => {
  const root = onTheBranch(
    repositoryWhoseBaseHoldsThePrinciples(),
    "feat/add-example",
  );
  const inner = join(root, "code-checks");
  for (const file of FILES_OF_THE_CHECK) {
    cpSync(join(codeChecks, file), join(inner, file), { recursive: true });
  }
  gitOfATestIn(inner, ["init", "--quiet"]);
  writeFilesIn(root, { [PRINCIPLES]: REWORDED });
  gitOfATestIn(root, ["add", PRINCIPLES]);
  const run = spawnSync(
    "node",
    [join("code-checks", "scripts", "check-the-commit-of-principles.ts")],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^M-2: .*the branch is feat\/add-example/m);
});
