import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLineNumbers,
  syntaxOf,
} from "code-checks/scripts/comment-lines";

function text(...lines: string[]) {
  return lines.join("\n");
}

test("gives each file kind its comment syntax, and none to a kind it does not read", () => {
  const files = [
    "models/order.qnt",
    "tsconfig.json",
    "config.yaml",
    "ci.yml",
    "agent.toml",
    "run.sh",
    ".husky/commit-msg",
    ".gitignore",
    "docs/.prettierignore",
    "notes.md",
    ".husky/README.md",
    "scripts/a.ts",
    "LICENSE",
    ".husky/_/husky.sh.bak",
  ];

  assert.deepEqual(
    files.map((file) => [file, syntaxOf(file)]),
    [
      ["models/order.qnt", "slash"],
      ["tsconfig.json", "slash"],
      ["config.yaml", "hash"],
      ["ci.yml", "hash"],
      ["agent.toml", "hash"],
      ["run.sh", "hash"],
      [".husky/commit-msg", "hash"],
      [".gitignore", "hash"],
      ["docs/.prettierignore", "hash"],
      ["notes.md", "markdown"],
      [".husky/README.md", "markdown"],
      ["scripts/a.ts", undefined],
      ["LICENSE", undefined],
      [".husky/_/husky.sh.bak", undefined],
    ],
  );
});

test("slash syntax: a line comment and the start of a block comment", () => {
  assert.deepEqual(
    commentLineNumbers(
      "slash",
      text("val one = 1 // one", "val two = 2", "/* three", "   more */"),
    ),
    [1, 3],
  );
});

test("slash syntax: slashes inside a string are not a comment, and an escaped quote does not end the string", () => {
  assert.deepEqual(
    commentLineNumbers(
      "slash",
      text(
        'val address = "https://example.com/*"',
        String.raw`val words = "quote \" // inside"`,
      ),
    ),
    [],
  );
});

test("hash syntax: a line that starts with #, indented or not, and no # after a value", () => {
  assert.deepEqual(
    commentLineNumbers(
      "hash",
      text("# top", "key: 1", "  # indented", 'title: "issue #12"'),
    ),
    [1, 3],
  );
});

test("markdown syntax: an HTML comment", () => {
  assert.deepEqual(
    commentLineNumbers("markdown", text("# Notes", "<!-- later -->")),
    [2],
  );
});

test("markdown syntax: a fenced block hides its lines until a bare fence of its kind and length closes it", () => {
  assert.deepEqual(
    commentLineNumbers(
      "markdown",
      text(
        "````",
        "<!-- inside -->",
        "```",
        "<!-- a shorter fence closes nothing -->",
        "~~~~",
        "<!-- another kind closes nothing -->",
        "````html",
        "<!-- a fence with a word after it closes nothing -->",
        "````",
        "<!-- outside -->",
        "~~~",
        "<!-- inside a tilde fence -->",
        "~~~",
      ),
    ),
    [10],
  );
});

test("markdown syntax: inline code of one backtick or more hides its text", () => {
  assert.deepEqual(
    commentLineNumbers(
      "markdown",
      "The check looks for `<!--` and ``<!--`` here.",
    ),
    [],
  );
});

test("a line a tool reads: the interpreter line, only as the first line", () => {
  assert.deepEqual(
    commentLineNumbers("hash", text("#!/bin/sh", "echo done", "#!/bin/sh")),
    [3],
  );
});

test("a line a tool reads: an editor mode line, first or after the interpreter line, not further down, and no other line after the interpreter line", () => {
  assert.deepEqual(
    [
      commentLineNumbers("hash", text("# -*- mode: sh; -*-", "# -*- one -*-")),
      commentLineNumbers("hash", text("#!/bin/sh", "# -*- mode: sh; -*-")),
      commentLineNumbers("hash", text("echo done", "# -*- mode: sh; -*-")),
      commentLineNumbers("hash", text("#!/bin/sh", "# note")),
    ],
    [[2], [], [2], [2]],
  );
});
