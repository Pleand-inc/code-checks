import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import {
  gitIn,
  narrowedNamesIn,
} from "code-checks/scripts/lines-of-the-branch";
import {
  branchOfGitWith,
  gitOfATestIn,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";
import { plain } from "code-checks/values/kind";
import { type Line, line } from "code-checks/values/places";

const LINES = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);

function textWith(changes: Record<string, string>) {
  return `${LINES.map((text, index) => changes[index + 1] ?? text).join("\n")}\n`;
}

function textWithLinesAfter(last: Line, added: string[]) {
  const before = plain(last);
  return `${[...LINES.slice(0, before), ...added, ...LINES.slice(before)].join("\n")}\n`;
}

function commitIn(root: string, message: string) {
  gitOfATestIn(root, ["commit", "-q", "-a", "-m", message]);
}

test("a file named without a range gives one range for each run of lines that the branch changed or added", () => {
  const root = branchOfGitWith({ "scripts/a.ts": textWith({}) });
  writeFileSync(
    join(root, "scripts/a.ts"),
    textWithLinesAfter(line.of(9), ["new 1", "new 2", "new 3"])
      .replace("line 3\nline 4\n", "changed 3\nchanged 4\n")
      .replace("line 12\n", "changed 12\n"),
  );
  commitIn(root, "the change");
  assert.deepEqual(narrowedNamesIn(root, ["scripts/a.ts"]), [
    "scripts/a.ts:3-4",
    "scripts/a.ts:10-12",
    "scripts/a.ts:15-15",
  ]);
});

test("a run of ten lines or more over ten lines or more, and a changed line that holds the text of a hunk, give the true range", () => {
  const root = branchOfGitWith({ "scripts/a.ts": textWith({}) });
  const added = Array.from({ length: 12 }, (_, index) =>
    index === 5 ? "// @@ -1,2 +30,4 @@" : `new ${index}`,
  );
  writeFileSync(
    join(root, "scripts/a.ts"),
    `${[...added, ...LINES.slice(11)].join("\n")}\n`,
  );
  assert.deepEqual(narrowedNamesIn(root, ["scripts/a.ts"]), [
    "scripts/a.ts:1-12",
  ]);
});

test("the lines of the branch are those of its commits and of the folder since the merge base, and not those that origin/develop gained after it", () => {
  const root = branchOfGitWith({ "scripts/a.ts": textWith({}) });
  gitOfATestIn(root, ["checkout", "-q", "-b", "elsewhere"]);
  writeFileSync(join(root, "scripts/a.ts"), textWith({ 20: "theirs" }));
  commitIn(root, "a change of develop");
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  gitOfATestIn(root, ["checkout", "-q", "work"]);
  writeFileSync(join(root, "scripts/a.ts"), textWith({ 3: "committed" }));
  commitIn(root, "a change of the branch");
  writeFileSync(
    join(root, "scripts/a.ts"),
    textWith({ 3: "committed", 8: "not committed" }),
  );
  assert.deepEqual(narrowedNamesIn(root, ["scripts/a.ts"]), [
    "scripts/a.ts:3-3",
    "scripts/a.ts:8-8",
  ]);
});

test("a file named with a range, a file that the branch did not change or only took lines out of, and a file that git does not track are kept as named", () => {
  const root = branchOfGitWith({
    "scripts/a.ts": textWith({}),
    "scripts/b.ts": textWith({}),
    "scripts/c.ts": textWith({}),
    "scripts/e.ts": textWith({}),
  });
  gitOfATestIn(root, ["rm", "-q", "scripts/e.ts"]);
  writeFileSync(
    join(root, "scripts/c.ts"),
    `${LINES.filter((text) => text !== "line 5").join("\n")}\n`,
  );
  writeFileSync(join(root, "scripts/d.ts"), "new\n");
  assert.deepEqual(
    narrowedNamesIn(root, [
      "scripts/a.ts:5-9",
      "scripts/b.ts",
      "scripts/c.ts",
      "scripts/d.ts",
      "scripts/e.ts",
    ]),
    [
      "scripts/a.ts:5-9",
      "scripts/b.ts",
      "scripts/c.ts",
      "scripts/d.ts",
      "scripts/e.ts",
    ],
  );
});

test("a pattern is read as the files that it matches, each narrowed to the lines of the branch", () => {
  const root = branchOfGitWith({
    "scripts/a.ts": textWith({}),
    "scripts/ab.ts": textWith({}),
    "scripts/b.ts": textWith({}),
  });
  writeFileSync(join(root, "scripts/a.ts"), textWith({ 4: "changed" }));
  assert.deepEqual(narrowedNamesIn(root, ["scripts/a*.ts"]), [
    "scripts/a.ts:4-4",
    "scripts/ab.ts",
  ]);
});

test("a file to narrow without a merge base, in a checkout without origin/develop or with one of another history, ends with the message of git", () => {
  const withoutDevelop = repositoryOfGitWith({ "scripts/a.ts": "a\n" });
  gitOfATestIn(withoutDevelop, ["add", "-A"]);
  gitOfATestIn(withoutDevelop, ["commit", "-q", "-m", "the base"]);
  assert.throws(
    () => narrowedNamesIn(withoutDevelop, ["scripts/a.ts"]),
    /^Error: git merge-base HEAD origin\/develop: fatal: .*[^\n]$/,
  );
  const otherHistory = branchOfGitWith({ "scripts/a.ts": "a\n" });
  gitOfATestIn(otherHistory, ["checkout", "-q", "--orphan", "alone"]);
  gitOfATestIn(otherHistory, ["commit", "-q", "-m", "a history of its own"]);
  assert.throws(
    () => narrowedNamesIn(otherHistory, ["scripts/a.ts"]),
    /^Error: git merge-base HEAD origin\/develop: /,
  );
});

test("git is read in the folder that is given, whatever repository the variables of a hook name", () => {
  const root = branchOfGitWith({ "scripts/a.ts": "a\n" });
  const files = withVariables({ GIT_DIR: "/no/repository" }, () =>
    gitIn(root, ["ls-files"]),
  );
  assert.equal(files, "scripts/a.ts\n");
});

test("an output of git of more than a megabyte is read to its end", () => {
  const text = `${"a".repeat(2_000_000)}\n`;
  const root = branchOfGitWith({ "a.txt": text });
  assert.equal(gitIn(root, ["show", "HEAD:a.txt"]), text);
});

test("names with a range need no merge base", () => {
  const root = repositoryOfGitWith({ "scripts/a.ts": "a\n" });
  assert.deepEqual(narrowedNamesIn(root, ["scripts/a.ts:1-2"]), [
    "scripts/a.ts:1-2",
  ]);
});
