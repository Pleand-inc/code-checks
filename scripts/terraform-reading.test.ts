import assert from "node:assert/strict";
import { test } from "node:test";

import {
  bodyOfTerraform,
  commentLinesOfTerraform,
  entriesOfAnObject,
  isTheWord,
  literalOf,
} from "code-checks/scripts/terraform-reading";
import type { Body, Token } from "code-checks/scripts/terraform-reading";
import { plain } from "code-checks/values/kind";

function text(...lines: string[]) {
  return lines.join("\n");
}

function textsOf(value: Token[]) {
  return value.map((token) => token.text);
}

function writeTheShapeOf(body: Body, indent: string, lines: string[]) {
  for (const { name, line, value } of body.arguments) {
    lines.push(`${indent}${plain(line)} ${name} = ${textsOf(value).join(" ")}`);
  }
  for (const block of body.blocks) {
    lines.push(
      `${indent}${plain(block.line)} ${[block.type, ...block.labels].join(" ")}`,
    );
    writeTheShapeOf(block, `${indent}  `, lines);
  }
}

function shapeOf(body: Body) {
  const lines = new Array<string>();
  writeTheShapeOf(body, "", lines);
  return lines;
}

function valueOf(source: string) {
  const [argument] = bodyOfTerraform(source).arguments;
  return argument.value;
}

test("a comment: the line where a comment that starts with #, with // or with /* starts, on its own line or after a value, once a line", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        "# one",
        "// two",
        "a = 1 # three",
        "b = 2 // four",
        "/* five",
        "   still five */ c = 3 /* and again */",
        "d = 4",
        "e = 5 /* eight */ # and again",
      ),
    ),
    [1, 2, 3, 4, 5, 6, 8],
  );
});

test("a comment: a block comment ends at its first end, and a block comment that is not closed runs to the end of the text", () => {
  assert.deepEqual(
    [
      commentLinesOfTerraform(text("a = 1 /* one /* */ b = 2", "# two")),
      commentLinesOfTerraform(text("a = 1 /* one", "b = 2", "# inside")),
      commentLinesOfTerraform(text("/*/", "# inside", "*/", "b = 2")),
      commentLinesOfTerraform(text("/* one", "*//two")),
    ],
    [[1, 2], [1], [1], [1]],
  );
});

test("a comment: the characters of a comment inside a quoted string, an escaped quote and the escapes of a template are no comment", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        'a = "x # not a comment // nor this /* nor this"',
        String.raw`b = "a \" # still inside"`,
        'c = "$${literal} # %%{literal} // inside"',
        'd = "${"#"}"',
        'e = "%{ if true }# inside %{ endif }"',
      ),
    ),
    [],
  );
});

test("a comment: a comment inside the interpolation or the directive of a string is a comment, and the string goes on after it", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        'a = "${local.a /* inside */}"',
        'b = "%{ if true /* inside */ }x%{ endif } # not a comment"',
        "c = 3",
        'd = "${local.d # inside',
        '}"',
      ),
    ),
    [1, 2, 4],
  );
});

test("a comment: a line of a heredoc in either form that starts with # or // is no comment, and the text after the heredoc is read", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        "a = <<EOT",
        "# not a comment",
        "// nor this",
        "EOT",
        "b = <<-EOT",
        "  # not a comment",
        "  EOT",
        "# after",
      ),
    ),
    [8],
  );
});

test("a comment: a heredoc ends at a line of its marker alone, not at a line that only holds the marker among other words", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text("a = <<EOT", "EOT and more", "# inside", "  EOT  ", "# after"),
    ),
    [5],
  );
});

test("a comment: a heredoc ends at its marker with a form feed after it, and not at its marker after a line separator, which ends no line of Terraform", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        "a = <<EOT",
        "EOT\f",
        "# after",
        "b = <<EOT",
        "x\u2028EOT",
        "# inside",
        "EOT",
      ),
    ),
    [3],
  );
});

test("a comment: a comment inside the interpolation of a heredoc is a comment, and an escaped interpolation is not read as code", () => {
  assert.deepEqual(
    commentLinesOfTerraform(
      text(
        "a = <<EOT",
        "${local.a # inside",
        "}",
        "$${literal # not a comment",
        "EOT",
      ),
    ),
    [2],
  );
});

test("a comment: << that opens no heredoc, a string that the end of its line ends and a heredoc without its end leave the comments after them", () => {
  assert.deepEqual(
    [
      commentLinesOfTerraform(text("a = b << c # one")),
      commentLinesOfTerraform(text('a = "open', "# two")),
      commentLinesOfTerraform(text("a = <<EOT", "# inside")),
    ],
    [[1], [2], []],
  );
});

test("the body: the arguments and the blocks of a file, each with its line, its type and its labels, a block inside a block and a block on one line", () => {
  assert.deepEqual(
    shapeOf(
      bodyOfTerraform(
        text(
          'resource "terraform_data" main {',
          "  input = 1",
          "",
          "  lifecycle { prevent_destroy = true }",
          '  provisioner "local-exec" {',
          '    command = "echo"',
          "  }",
          "}",
          "top = 2 # two",
          "empty {}",
        ),
      ),
    ),
    [
      "9 top = 2",
      "1 resource terraform_data main",
      "  2 input = 1",
      "  4 lifecycle",
      "    4 prevent_destroy = true",
      "  5 provisioner local-exec",
      '    6 command = "echo"',
      "10 empty",
    ],
  );
});

test("the body: a value runs over its lines while a bracket is open, and ends at the end of its line or at the brace that closes its block", () => {
  assert.deepEqual(
    shapeOf(
      bodyOfTerraform(
        text(
          "a = {",
          "  b = [1, (2)]",
          "}",
          "c = d",
          "e { f = g }",
          "h = i )",
          "j = k",
        ),
      ),
    ),
    [
      "1 a = { \n b = [ 1 , ( 2 ) ] \n }",
      "4 c = d",
      "6 h = i )",
      "7 j = k",
      "5 e",
      "  5 f = g",
    ],
  );
});

test("the body: a brace inside a string or inside a string of an interpolation neither opens nor closes a block, and a comment or a heredoc is no item", () => {
  assert.deepEqual(
    shapeOf(
      bodyOfTerraform(
        text(
          'resource "terraform_data" "main" {',
          '  input = "${"}"} and {"',
          "  # count = 1",
          "  other = <<EOT",
          "}",
          "EOT",
          "  count = 2",
          "  more = <<EOT",
          "${local.a}",
          "EOT",
          "  last = 3",
          "}",
        ),
      ),
    ),
    [
      "1 resource terraform_data main",
      '  2 input = "${"}"} and {"',
      "  4 other = <<EOT\n}\nEOT",
      "  7 count = 2",
      "  8 more = <<EOT\n${local.a}\nEOT",
      "  11 last = 3",
    ],
  );
});

function namesAfterAHeredocEndedBy(line: string) {
  return bodyOfTerraform(text("a = <<EOT", "x", line, "b = 2")).arguments.map(
    ({ name }) => name,
  );
}

test("the body: a heredoc ends at a line of its marker that any white space of Unicode surrounds, and a carriage return before the end of its line", () => {
  assert.deepEqual(
    [
      "EOT\f",
      "\vEOT",
      "EOT\u00a0",
      "\u0085EOT",
      "\u3000EOT\u2029",
      " \t EOT \t ",
      "EOT\r",
    ].map(namesAfterAHeredocEndedBy),
    Array.from({ length: 7 }, () => ["a", "b"]),
  );
});

test("the body: a heredoc does not end at its marker after a line separator, a paragraph separator or a carriage return, which end no line of Terraform, nor at one beside a character that is no white space of Unicode", () => {
  assert.deepEqual(
    [
      "x\u2028EOT",
      "x\u2029EOT",
      "x\rEOT",
      "EOT\ufeff",
      "\u200bEOT",
      "${b}EOT",
    ].map(namesAfterAHeredocEndedBy),
    Array.from({ length: 6 }, () => ["a"]),
  );
});

test("the body: a line that is neither an argument nor a block is passed over, and a brace that closes no block does not end the reading", () => {
  assert.deepEqual(
    shapeOf(bodyOfTerraform(text("a b", "}", "= 1", "c = 2", "d e f"))),
    ["4 c = 2"],
  );
});

test("the entries of an object: each key with = or : and its value up to a comma, the end of a line or the closing brace", () => {
  assert.deepEqual(
    entriesOfAnObject(
      valueOf(
        text(
          'a = { source = "x", version = "~> 1.0"',
          '  "b": [1, 2]',
          "  = 3",
          "  c = d }",
        ),
      ),
    ).map(
      ({ name, line, value }) =>
        `${plain(line)} ${name} ${textsOf(value).join(" ")}`,
    ),
    ['1 source "x"', '1 version "~> 1.0"', "2 b [ 1 , 2 ]", "4 c d"],
  );
});

test("the entries of an object: a value that is not an object, an empty value and a key without its sign at the end of an object have none", () => {
  assert.deepEqual(
    ['a = "x"', "a = b ? c : d", "a =", "a = { b"].map((source) =>
      entriesOfAnObject(valueOf(source)),
    ),
    [[], [], [], []],
  );
});

test("a literal: the text inside the quotes of a string without an interpolation, and nothing for a string with one, a word or two tokens", () => {
  assert.deepEqual(
    ['a = "~> 1.0"', 'a = "${b}"', "a = b", 'a = "x" "y"'].map((source) =>
      literalOf(valueOf(source)),
    ),
    ["~> 1.0", undefined, undefined, undefined],
  );
});

test("a word: a value that is that word alone, and not a string of it or a value of two tokens", () => {
  assert.deepEqual(
    ["a = true", 'a = "true"', "a = true || false", "a = false"].map((source) =>
      isTheWord(valueOf(source), "true"),
    ),
    [true, false, false, false],
  );
});
