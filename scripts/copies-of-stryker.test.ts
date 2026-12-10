import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  filesLeftOutOfTheCopies,
  filesLeftOutOfTheCopiesIn,
  patternThatLeavesOut,
} from "code-checks/scripts/copies-of-stryker";
import {
  gitOfATestIn,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";

function trackedIn(root: string) {
  gitOfATestIn(root, ["add", "--all"]);
  return root;
}

test("a pattern of ignorePatterns that leaves out a tracked file that is not a link is named with the file", () => {
  const root = trackedIn(
    repositoryOfGitWith({
      "stryker.config.json": JSON.stringify({ ignorePatterns: ["experience"] }),
      "experience/index.md": "index\n",
    }),
  );
  assert.deepEqual(filesLeftOutOfTheCopiesIn(root), [
    "experience/index.md: left out of the copies of StrykerJS by experience",
  ]);
});

test("patterns that leave out links alone report nothing", () => {
  const root = repositoryOfGitWith({
    "stryker.config.json": JSON.stringify({
      ignorePatterns: [".claude/*", "!.claude/settings.json"],
    }),
    ".claude/settings.json": "{}\n",
    "agents/one.md": "one\n",
  });
  symlinkSync("../agents", join(root, ".claude", "agents"));
  trackedIn(root);
  assert.deepEqual(filesLeftOutOfTheCopiesIn(root), []);
});

test("a configuration without ignorePatterns leaves out no file", () => {
  const root = trackedIn(
    repositoryOfGitWith({
      "stryker.config.json": "{}\n",
      "experience/index.md": "index\n",
    }),
  );
  assert.deepEqual(filesLeftOutOfTheCopiesIn(root), []);
});

test("a link that a pattern leaves out is not named, and a file beside it is", () => {
  assert.deepEqual(
    filesLeftOutOfTheCopies(
      ["a"],
      [
        { path: "a/link", link: true },
        { path: "a/file", link: false },
      ],
    ),
    ["a/file: left out of the copies of StrykerJS by a"],
  );
});

for (const [what, patterns, path, expected] of [
  ["a name at any depth", ["experience"], "x/experience/y.md", "experience"],
  ["a name of a file", ["*.md"], "s/r.md", "*.md"],
  ["a name whatever its case", ["Experience"], "experience/y", "Experience"],
  ["a path from the root", ["a/b"], "a/b/c", "a/b"],
  ["a path from the root and not below it", ["a/b"], "z/a/b/c", undefined],
  ["a path that begins with a slash", ["/reports"], "reports/x", "/reports"],
  ["a slash and a deeper folder", ["/reports"], "q/reports/x", undefined],
  ["a star for one whole name", ["a/*/c"], "a/b/c", "a/*/c"],
  [
    "a star that does not stand for an empty name",
    [".claude/*"],
    ".claude",
    undefined,
  ],
  [
    "a star for one whole name and not the folder above it",
    [".claude/*", "!settings.json"],
    ".claude/settings.json",
    undefined,
  ],
  ["a star within a name", ["a/b*"], "a/b", "a/b*"],
  ["a star that matches a name with a dot", ["*"], ".x", "*"],
  ["a question mark for one character", ["?.ts"], "x.ts", "?.ts"],
  ["a question mark and two characters", ["?.ts"], "xy.ts", undefined],
  ["two stars at the end", ["a/**"], "a/b/c", "a/**"],
  ["two stars at the end beside a negation", ["a/**", "!a/b"], "a/c", "a/**"],
  ["two stars before a name", ["**/b"], "b", "**/b"],
  ["two stars between names", ["a/**/z"], "a/x/y/z", "a/**/z"],
  ["a folder with a slash at its end", ["a/"], "a/b", "a/"],
  [
    "a folder from the root with a slash at its end",
    ["/reports/"],
    "reports/x",
    "/reports/",
  ],
  [
    "a folder with a slash and a file of its name",
    ["build/"],
    "build",
    undefined,
  ],
  ["the first of two patterns", ["*.md", "README.md"], "README.md", "*.md"],
  ["a dot that is not any character", ["a.b"], "axb", undefined],
  ["a negation of a later file", ["a", "!a/b"], "a/b", undefined],
  [
    "a negation below a folder that a star leaves out",
    ["a/*", "!a/b/c"],
    "a/b/c",
    undefined,
  ],
  [
    "a negation that keeps another file left out",
    ["a/*", "!a/b/c"],
    "a/x",
    "a/*",
  ],
  [
    "a negation below a folder from the root",
    ["/a/b", "!/a/b/c"],
    "a/b/c",
    undefined,
  ],
  ["a negation with two stars", ["**/c", "!**/c/d"], "x/c/d", undefined],
  [
    "a negation that goes another way below a folder",
    ["a/b", "!a/c/d"],
    "a/b/x",
    "a/b",
  ],
  [
    "a negation with two stars after the name that differs",
    ["a/z", "!a/b/**"],
    "a/z/f",
    "a/z",
  ],
  [
    "a negation with two stars before the folder",
    ["x/y", "!**/d"],
    "x/y/f",
    undefined,
  ],
  [
    "a negation from the root that goes another way",
    ["/a/b", "!/a/x/c"],
    "a/b/f",
    "/a/b",
  ],
  ["a negation shorter than the folder", ["b", "!a"], "a/b/c", "b"],
  ["a negation before the pattern", ["!a/b", "a"], "a/b", "a"],
  [
    "a negation that matches nothing below a folder left out",
    ["a", "!b/c"],
    "a/c",
    "a",
  ],
] as const) {
  test(`a pattern read as StrykerJS reads it: ${what}`, () => {
    assert.equal(patternThatLeavesOut([...patterns], path), expected);
  });
}
