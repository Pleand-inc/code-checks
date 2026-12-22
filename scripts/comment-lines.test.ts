import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLineNumbers,
  linesOutsideFences,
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
    "src/main.rs",
    "tool/main.swift",
    "config/init.scm",
    "infra/main.tf",
    "infra/prod.tfvars",
    "infra/tests/main.tftest.hcl",
    "infra/backend.hcl",
    "infra/main.tf.json",
    "infra/tests/main.tftest.json",
    "scripts/a.ts",
    "LICENSE",
    ".husky/_/husky.sh.bak",
    "data.json.bak",
    "docs/.gitignore.orig",
    "tools/.husky/pre-commit",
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
      ["src/main.rs", "rust"],
      ["tool/main.swift", "swift"],
      ["config/init.scm", "scheme"],
      ["infra/main.tf", "terraform"],
      ["infra/prod.tfvars", "terraform"],
      ["infra/tests/main.tftest.hcl", "terraform"],
      ["infra/backend.hcl", "terraform"],
      ["infra/main.tf.json", undefined],
      ["infra/tests/main.tftest.json", undefined],
      ["scripts/a.ts", undefined],
      ["LICENSE", undefined],
      [".husky/_/husky.sh.bak", undefined],
      ["data.json.bak", undefined],
      ["docs/.gitignore.orig", undefined],
      ["tools/.husky/pre-commit", undefined],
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

test("slash syntax: a string between two slashes keeps them apart", () => {
  assert.deepEqual(commentLineNumbers("slash", 'val half = 1/"a"/2'), []);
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

test("hash syntax: a fence of a document hides nothing", () => {
  assert.deepEqual(
    commentLineNumbers("hash", text("```", "# after a fence", "```")),
    [2],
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
        "<!-- after the tilde fence -->",
      ),
    ),
    [10, 14],
  );
});

test("lines outside fences: a fence opens and closes only at the start of its line, with three marks or more, and it and the lines inside it become empty", () => {
  assert.deepEqual(
    linesOutsideFences([
      "Say ``` here",
      "~ about",
      "```html",
      "text ```",
      "```",
      "after",
    ]),
    ["Say ``` here", "~ about", "", "", "", "after"],
  );
});

test("markdown syntax: inline code of one backtick or more hides its text", () => {
  assert.deepEqual(
    commentLineNumbers(
      "markdown",
      text(
        "The check looks for `<!--` and ``<!--`` here.",
        "It hides `<!--` alone too.",
      ),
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

test("a line a tool reads: an editor mode line between two marks, first or right after the interpreter line, not further down, and no other line after the interpreter line", () => {
  assert.deepEqual(
    [
      commentLineNumbers("hash", text("# -*- mode: sh; -*-", "# -*- one -*-")),
      commentLineNumbers("hash", text("#!/bin/sh", "# -*- mode: sh; -*-")),
      commentLineNumbers("hash", text("echo done", "# -*- mode: sh; -*-")),
      commentLineNumbers(
        "hash",
        text("#!/bin/sh", "echo done", "# -*- mode: sh; -*-"),
      ),
      commentLineNumbers("hash", text("#!/bin/sh", "# note")),
      commentLineNumbers("hash", "# -*- one mark"),
    ],
    [[2], [], [2], [3], [2], [1]],
  );
});

test("a line a tool reads: in a Markdown file a mark of one word on the first line, with spaces around the word or without, and a comment after it is reported", () => {
  assert.deepEqual(
    ["<!-- vault-recovery-folder -->", "<!--mark-2-->", "<!-- Mark -->"].map(
      (mark) => commentLineNumbers("markdown", text(mark, "<!-- note -->")),
    ),
    [[2], [2], [2]],
  );
});

test("a line a tool reads: a mark of a Markdown file further down is a comment, also after empty lines", () => {
  assert.deepEqual(
    [
      commentLineNumbers("markdown", text("# Title", "<!-- mark -->")),
      commentLineNumbers("markdown", text("", "", "<!-- mark -->")),
    ],
    [[2], [3]],
  );
});

const FIRST_LINES_THAT_ARE_NO_MARK = [
  "<!-- two words -->",
  "<!-- mark --> text",
  "text <!-- mark -->",
  "<!-- mark --><!-- mark -->",
  "<!-- a_mark -->",
  "<!-- 표식 -->",
  "<!---->",
  "<!-- mark",
];

for (const firstLine of FIRST_LINES_THAT_ARE_NO_MARK) {
  test(`a line a tool reads: the first line ${firstLine} of a Markdown file is no mark`, () => {
    assert.deepEqual(
      commentLineNumbers("markdown", text(firstLine, "-->")),
      [1],
    );
  });
}

test("a line a tool reads: a mark of a Markdown file on the first line of a file of another syntax is a comment", () => {
  assert.deepEqual(commentLineNumbers("hash", "# <!-- mark -->"), [1]);
});

test("a line a tool reads: a directive of another tool further down is reported", () => {
  assert.deepEqual(
    commentLineNumbers(
      "hash",
      text("key: 1", "other: 2", "# yamllint disable-line rule:line-length"),
    ),
    [3],
  );
});

test("rust syntax: the lines that the reading of Rust text gives, a documentation comment among them and no slashes of a string", () => {
  assert.deepEqual(
    commentLineNumbers(
      "rust",
      text("fn main() {} // one", "/// two", 'const SLASHES: &str = "//";'),
    ),
    [1, 2],
  );
});

test("swift syntax: the lines that the reading of Swift text gives, a documentation comment among them and no slashes of a string", () => {
  assert.deepEqual(
    commentLineNumbers(
      "swift",
      text("print(1) // one", "/// two", 'let slashes = "//"'),
    ),
    [1, 2],
  );
});

test("scheme syntax: the lines that the reading of Scheme text gives, a form that is left out among them and no semicolon of a string", () => {
  assert.deepEqual(
    commentLineNumbers(
      "scheme",
      text("(define one 1) ; one", "(list 1 #;(two) 2)", '(define mark ";")'),
    ),
    [1, 2],
  );
});

test("terraform syntax: the lines that the reading of Terraform text gives, a comment after a value among them and no comment characters of a string", () => {
  assert.deepEqual(
    commentLineNumbers(
      "terraform",
      text('a = "#"', "b = 1 # two", "// three", 'c = "${d /* four */}"'),
    ),
    [2, 3, 4],
  );
});

test("a line a tool reads: in a Terraform file the editor mode line at its start, and not a second comment", () => {
  assert.deepEqual(
    commentLineNumbers(
      "terraform",
      text("# -*- mode: hcl -*-", "# -*- mode: hcl -*-"),
    ),
    [2],
  );
});

test("a line a tool reads: in a Swift file the interpreter line and the editor mode line after it, and not a second comment", () => {
  assert.deepEqual(
    commentLineNumbers(
      "swift",
      text("#!/usr/bin/env swift", "// -*- mode: swift -*-", "// three"),
    ),
    [3],
  );
});

test("a line a tool reads: in a Scheme file the interpreter line and the editor mode line after it, and not a third comment", () => {
  assert.deepEqual(
    commentLineNumbers(
      "scheme",
      text("#!/usr/bin/env scheme", ";; -*- mode: scheme -*-", "; three"),
    ),
    [3],
  );
});

test("a line a tool reads: in a Rust file the editor mode line at its start, and neither an attribute of a crate nor a line that only holds the mark of an interpreter is an interpreter line", () => {
  assert.deepEqual(
    [
      commentLineNumbers(
        "rust",
        text("// -*- mode: rust -*-", "// -*- one -*-"),
      ),
      commentLineNumbers(
        "rust",
        text('#![doc = "The crate."]', "// -*- mode: rust -*-"),
      ),
      commentLineNumbers("hash", text("# runs under #!/bin/sh")),
    ],
    [[2], [1, 2], [1]],
  );
});
