import assert from "node:assert/strict";
import { test } from "node:test";

import { holdsCode, isAText } from "code-checks/scripts/every-test-texts";

test("files that each match one of two patterns hold no code", () => {
  assert.equal(
    holdsCode(
      ["rules/a.md", "skills/b/SKILL.md", "specs/a/ties.json"],
      ["**/*.md", "specs/**"],
    ),
    false,
  );
});

test("files of which one matches no pattern hold code", () => {
  assert.equal(holdsCode(["rules/a.md", "scripts/a.ts"], ["**/*.md"]), true);
});

test("a pattern is matched from the root of the checkout", () => {
  assert.equal(isAText("scripts/specs/a.ts", ["specs/**"]), false);
});

test("a pattern of one name does not match a file of a folder", () => {
  assert.deepEqual(
    [isAText("a.md", ["*.md"]), isAText("docs/a.md", ["*.md"])],
    [true, false],
  );
});

test("a pattern matches a path whose folder or whose name starts with a dot as any other", () => {
  assert.deepEqual(
    [
      [".github/pull_request_template.md", "**/*.md"],
      ["docs/.notes.md", "**/*.md"],
      ["specs/.a/ties.json", "specs/**"],
      [".github/a.yml", ".github/**"],
      [".github/a.yml", "github/**"],
    ].map(([path = "", pattern = ""]) => isAText(path, [pattern])),
    [true, true, true, true, false],
  );
});

test("a file without a pattern is code", () => {
  assert.equal(holdsCode(["rules/a.md"], []), true);
});

test("no file is no code", () => {
  assert.equal(holdsCode([], []), false);
});
