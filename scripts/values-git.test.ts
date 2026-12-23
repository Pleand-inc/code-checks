import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { test } from "node:test";

import {
  gitOfATestIn,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";
import { branch, commit } from "code-checks/values/git";

const OF_40_DIGITS = "0123456789abcdef0123456789abcdef01234567";
const OF_64_DIGITS = `${OF_40_DIGITS}89abcdef0123456789abcdef` as const;

const namesThatGitTakes = [
  "develop",
  "feat/a-b",
  "origin/develop",
  "a.b",
  "a@b",
  "@",
  "a-",
  "a/-b",
  "a./b",
  "a.locked",
  "head",
  "HEAD/a",
  "가지",
];

const namesThatGitRefuses = [
  "",
  "HEAD",
  "-a",
  "/a",
  "a/",
  "a//b",
  ".a",
  "a/.b",
  "a.",
  "a..b",
  "a.lock",
  "a.lock/b",
  "a b",
  "a~1",
  "a^",
  "a:b",
  "a?",
  "a*",
  "a[b",
  "a\\b",
  "a@{1}",
  "develop\n",
  "a\tb",
  "a\u007F",
];

function printedByGitIn(root: string, words: string[]) {
  return spawnSync("git", words, {
    cwd: root,
    encoding: "utf8",
    env: variablesWithoutThoseOfACommandOfGit(),
  }).stdout;
}

function isTakenByGit(name: string) {
  const { status } = spawnSync("git", ["check-ref-format", "--branch", name], {
    cwd: tmpdir(),
    env: variablesWithoutThoseOfACommandOfGit(),
  });
  assert.notEqual(status, null);
  return status === 0;
}

test("a commit is made from 40 and from 64 hexadecimal digits in lower case", () => {
  assert.deepEqual(
    [OF_40_DIGITS, OF_64_DIGITS].map((text) => [commit.of(text), text.length]),
    [
      [OF_40_DIGITS, 40],
      [OF_64_DIGITS, 64],
    ],
  );
});

test("a commit throws for no text, HEAD, a short name, another count of digits, upper case, another letter and a newline", () => {
  for (const text of [
    "",
    "HEAD",
    OF_40_DIGITS.slice(0, 7),
    OF_40_DIGITS.slice(1),
    `${OF_40_DIGITS}0`,
    OF_64_DIGITS.slice(1),
    `${OF_64_DIGITS}0`,
    `${OF_40_DIGITS.slice(1)}g`,
    OF_40_DIGITS.toUpperCase(),
    `${OF_40_DIGITS}\n`,
  ])
    assert.throws(() => commit.of(text), new RangeError("not commit"));
});

test("a commit is made from what git prints for the commit and for the tree of a repository", () => {
  const root = repositoryOfGitWith({});
  gitOfATestIn(root, ["commit", "--quiet", "--allow-empty", "-m", "the base"]);
  const printed = ["HEAD", "HEAD^{tree}"].map((name) =>
    printedByGitIn(root, ["rev-parse", name]),
  );
  assert.deepEqual(
    printed.map((line) => `${commit.of(line.trim())}\n` as const),
    printed,
  );
});

test("a branch is made from each name that git takes", () => {
  assert.deepEqual(
    namesThatGitTakes.map((name) => branch.of(name)),
    namesThatGitTakes,
  );
});

test("a branch throws for each name that git refuses", () => {
  for (const name of namesThatGitRefuses)
    assert.throws(() => branch.of(name), new RangeError("not branch"));
});

test("git check-ref-format gives the answer of the kind for each name", () => {
  const names = [...namesThatGitTakes, ...namesThatGitRefuses];
  assert.deepEqual(
    names.filter((name) => isTakenByGit(name)),
    names.filter((name) => branch.is(name)),
  );
});

test("a branch throws for the text that git reads as the branch before", () => {
  assert.throws(() => branch.of("@{-1}"), new RangeError("not branch"));
});
