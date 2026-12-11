import assert from "node:assert/strict";
import { test } from "node:test";

import { principlesOf } from "code-checks/scripts/document-of-principles";

const OPENING =
  "A sentence changes as [the skill](../skills/changing-a-principle/SKILL.md) says. A sentence with the mark `(proposed)` holds as the others do.";

const SENTENCES = `## Words

- Part: a code file.

## M. Mutation checks

- M-1 (proposed) A part is judged by its owners.
- M-2 Only a decided outcome is counted.
`;

function tableOf(rows: string[], lineAfter: string) {
  return [
    "## Checks that keep the principles",
    "",
    "On 2026-12-10 each check exists.",
    "",
    "| Principle | Layer | What fails when it breaks |",
    "| --- | --- | --- |",
    ...rows,
    "",
    lineAfter,
    "",
  ].join("\n");
}

function documentOf(rows: string[], lineAfter: string) {
  return `# Principles\n\n${OPENING}\n\n${SENTENCES}\n${tableOf(rows, lineAfter)}`;
}

const ROW_OF_M1 = "| M-1 | Test | The predicate fails (`checks/a.ts`) |";
const ROW_OF_M2 = "| M-2 | Structure | The plan stops (`checks/b.ts`) |";
const NONE_WITHOUT_A_CHECK = "No principle is without a check.";

function numbersOf(text: string) {
  return principlesOf(text).sentences.map((sentence) => sentence.number);
}

function textsOf(text: string) {
  return principlesOf(text).sentences.map((sentence) => sentence.text);
}

function principlesOfRows(rows: string[]) {
  return principlesOf(documentOf(rows, NONE_WITHOUT_A_CHECK)).rows.map(
    (row) => row.principle,
  );
}

function namedAfterTheTable(lineAfter: string) {
  const { namedWithoutACheck } = principlesOf(
    documentOf([ROW_OF_M1], lineAfter),
  );
  return ["M-1", "M-2", "M-7", "2.1-2"].filter((number) =>
    namedWithoutACheck.includes(number),
  );
}

test("a sentence is read with its number, its mark and its text", () => {
  assert.deepEqual(
    principlesOf(documentOf([ROW_OF_M1, ROW_OF_M2], NONE_WITHOUT_A_CHECK))
      .sentences,
    [
      {
        number: "M-1",
        proposed: true,
        text: "A part is judged by its owners.",
      },
      {
        number: "M-2",
        proposed: false,
        text: "Only a decided outcome is counted.",
      },
    ],
  );
});

test("a number of one group, of letters or of digits, and a number whose groups a dot parts are read", () => {
  assert.deepEqual(numbersOf("- M-2 A.\n- 0-1 B.\n- R-14 C.\n- 2.1-1 D.\n"), [
    "M-2",
    "0-1",
    "R-14",
    "2.1-1",
  ]);
});

test("a number is read with groups of several letters and digits and with several dots", () => {
  assert.deepEqual(numbersOf("- Ab1.c2D.34-56 A.\n"), ["Ab1.c2D.34-56"]);
});

test("an item whose dot parts nothing, at the start, before the hyphen or after another dot, is no sentence", () => {
  assert.deepEqual(numbersOf("- .1-1 A.\n- 2.-1 B.\n- 2..1-1 C.\n"), []);
});

test("an item whose number another character than a dot parts is no sentence", () => {
  assert.deepEqual(numbersOf("- 2/1-1 A.\n- 2_1-1 B.\n- 2 1-1 C.\n"), []);
});

test("a sentence that stands after the table is read", () => {
  assert.deepEqual(
    numbersOf(
      `${documentOf([ROW_OF_M1], NONE_WITHOUT_A_CHECK)}\n## N. New\n\n- N-1 A new sentence.\n`,
    ),
    ["M-1", "M-2", "N-1"],
  );
});

const WITH_A_SENTENCE_ON_THREE_LINES = `## M. Mutation checks

- M-1 (proposed) A part is judged
  by its owners,
and by those alone.

- M-2 Only a decided outcome is counted.
  - A mutant that ran out of time is not decided.
- M-3
  A survivor leads to an act.
## N. Next
`;

test("a sentence is read with the lines that follow it, up to an empty line, the next item or a heading", () => {
  assert.deepEqual(textsOf(WITH_A_SENTENCE_ON_THREE_LINES), [
    "A part is judged by its owners, and by those alone.",
    "Only a decided outcome is counted. - A mutant that ran out of time is not decided.",
    "A survivor leads to an act.",
  ]);
});

test("a sentence ends at an empty line, also when a paragraph follows it", () => {
  assert.deepEqual(textsOf("- M-1 A part.\n\nA paragraph.\n"), ["A part."]);
});

test("a sentence is read to the end of a document that ends without a new line", () => {
  assert.deepEqual(textsOf("- M-3\n  A survivor leads to an act."), [
    "A survivor leads to an act.",
  ]);
});

test("the lines of the opening keep their breaks", () => {
  assert.equal(
    principlesOf("# Principles\n\nLine one.\nLine two.\n\n## Words\n").opening,
    "Line one.\nLine two.",
  );
});

test("the opening is the text before the first section, without the title", () => {
  assert.equal(
    principlesOf(documentOf([ROW_OF_M1], NONE_WITHOUT_A_CHECK)).opening,
    OPENING,
  );
});

test("the words are the text of the section Words", () => {
  assert.equal(
    principlesOf(documentOf([ROW_OF_M1], NONE_WITHOUT_A_CHECK)).words,
    "- Part: a code file.",
  );
});

test("the words are the text of every section Words", () => {
  assert.equal(
    principlesOf(
      `${documentOf([ROW_OF_M1], NONE_WITHOUT_A_CHECK)}\n## Words\n\n- Owns: a test.\n`,
    ).words,
    "- Part: a code file.\n- Owns: a test.",
  );
});

test("the headings of the sections are given in their order", () => {
  assert.deepEqual(
    principlesOf(documentOf([ROW_OF_M1], NONE_WITHOUT_A_CHECK)).headings,
    ["Words", "M. Mutation checks", "Checks that keep the principles"],
  );
});

test("a section starts at a line that begins with its mark, and its heading is read without the spaces at its end", () => {
  assert.deepEqual(
    principlesOf(
      "# Principles\n\nRead ## this as text.\n\n## Words  \n\n- Part: a file.\n",
    ).headings,
    ["Words"],
  );
});

test("a row of the table gives its principle, its layer and the paths of its third cell, and the head of the table and the rule under it are no rows", () => {
  assert.deepEqual(
    principlesOf(
      documentOf(
        [
          "| M-1 | Test | Two files (`checks/a.ts`, `checks/b.ts`) |",
          "| M-2 | Structure | A review |",
        ],
        NONE_WITHOUT_A_CHECK,
      ),
    ).rows,
    [
      {
        principle: "M-1",
        layer: "Test",
        paths: ["checks/a.ts", "checks/b.ts"],
      },
      { principle: "M-2", layer: "Structure", paths: [] },
    ],
  );
});

test("a text in code marks outside the third cell of a row is no path", () => {
  assert.deepEqual(
    principlesOf(
      documentOf(
        ["| M-1 | `Test` | A check (`checks/a.ts`) | `gone.ts` |"],
        NONE_WITHOUT_A_CHECK,
      ),
    ).rows,
    [{ principle: "M-1", layer: "`Test`", paths: ["checks/a.ts"] }],
  );
});

test("a row is read with spaces at its end", () => {
  assert.deepEqual(principlesOfRows([`${ROW_OF_M1}  `, ROW_OF_M2]), [
    "M-1",
    "M-2",
  ]);
});

test("a line that only starts or only ends with a bar is no row, and the numbers that it names are named after the table", () => {
  assert.deepEqual(
    [
      namedAfterTheTable("M-2 | is named |"),
      namedAfterTheTable("| M-2 | is named"),
    ],
    [["M-2"], ["M-2"]],
  );
});

test("the line after the table gives the numbers that it names", () => {
  assert.deepEqual(namedAfterTheTable("No check yet: M-2, M-7."), [
    "M-2",
    "M-7",
  ]);
});

test("the line after the table gives a number that holds a dot, also before the full stop of its sentence or of an abbreviation", () => {
  assert.deepEqual(
    [
      namedAfterTheTable("No check yet: 2.1-2, M-7."),
      namedAfterTheTable("No check yet: M-7 and 2.1-2."),
      namedAfterTheTable("No check yet, e.g. 2.1-2"),
    ],
    [["M-7", "2.1-2"], ["M-7", "2.1-2"], ["2.1-2"]],
  );
});

test("the numbers that the lines after the table name are read line by line", () => {
  assert.deepEqual(namedAfterTheTable("Without a check: M-7\nM-2"), [
    "M-2",
    "M-7",
  ]);
});

test("a document without the heading of the table has no row and names no number", () => {
  const principles = principlesOf(
    `# Principles\n\n${OPENING}\n\n${SENTENCES}\nNo check yet: M-2.\n`,
  );
  assert.deepEqual(principles.rows, []);
  assert.equal(principles.namedWithoutACheck.includes("M-2"), false);
});

test("a document that does not exist is read as one without sentences", () => {
  const principles = principlesOf("");
  assert.deepEqual(principles.sentences, []);
  assert.deepEqual(principles.rows, []);
  assert.equal(principles.opening, "");
  assert.equal(principles.words, "");
});

test("an item under a star, an indented item and an item whose number a colon follows are no sentences, and an item of the words that starts with a word and a hyphen, and a number without a text, are", () => {
  const document = [
    "# Principles",
    "",
    "## Words",
    "",
    "- Step-2 is the second step.",
    "- Step-3: the third step.",
    "",
    "## M. Mutation checks",
    "",
    "- M-1 (proposed) A sentence.",
    "* M-7 An item under a star.",
    "  - M-8 An item that is indented.",
    "- M-9",
    "- M-10 A sentence after a number without a text.",
    "",
  ].join("\n");
  assert.deepEqual(numbersOf(document), ["Step-2", "M-1", "M-9", "M-10"]);
  assert.equal(principlesOf(document).sentences[2].text, "");
});
