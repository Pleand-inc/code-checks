import assert from "node:assert/strict";
import { test } from "node:test";

import { faultsOfTheCommit } from "code-checks/scripts/commit-of-principles";

const M1 = "- M-1 A part is judged by its owners.";
const M2 = "- M-2 Only a decided outcome is counted.";
const M2_REWORDED = "- M-2 Only an outcome that a test decided is counted.";
const M2_PROPOSED = "- M-2 (proposed) Only a decided outcome is counted.";
const M3 = "- M-3 A survivor leads to an act.";
const M3_REWORDED = "- M-3 A survivor leads to a test.";
const M4 = "- M-4 A part runs again when what it watches changed.";
const M4_REWORDED = "- M-4 A part runs again when its file changed.";
const WORD = "- Part: a code file.";
const WORD_REWORDED = "- Part: a file of code or of a model.";
const ROW = "| M-1 | Test | A check (`checks/a.ts`) |";

interface Parts {
  opening: string;
  words: string;
  area: string;
  sentences: string[];
  row: string;
  after: string;
}

const PARTS = {
  opening: "The sentences that are kept.",
  words: WORD,
  area: "M. Mutation checks",
  sentences: [M1, M2, M3, M4],
  row: ROW,
  after: "No principle is without a check.",
} satisfies Parts;

function documentOf(parts: Parts) {
  return [
    "# Principles",
    "",
    parts.opening,
    "",
    "## Words",
    "",
    parts.words,
    "",
    `## ${parts.area}`,
    "",
    ...parts.sentences,
    "",
    "## Checks that keep the principles",
    "",
    "| Principle | Layer | What fails when it breaks |",
    "| --- | --- | --- |",
    parts.row,
    "",
    parts.after,
    "",
  ].join("\n");
}

const AT_THE_START = documentOf(PARTS);

function withSentences(sentences: string[]) {
  return documentOf({ ...PARTS, sentences });
}

const WITH_M2_REWORDED = withSentences([M1, M2_REWORDED, M3, M4]);

function entryOf(heading: string, reason: string) {
  return `### ${heading}\n\n- Reason: ${reason}\n`;
}

function recordOf(entries: string[]) {
  return `# Decisions\n\n## docs/principles.md\n\n${entries.join("\n")}`;
}

const ENTRY_OF_M2 = entryOf("M-2 Only a decided outcome is counted", "first.");
const ENTRY_OF_M3 = entryOf("M-3 A survivor leads to an act", "first.");
const RECORD = recordOf([ENTRY_OF_M2, ENTRY_OF_M3]);
const RECORD_WITH_A_NEW_REASON_OF_M2 = recordOf([
  entryOf("M-2 Only a decided outcome is counted", "second."),
  ENTRY_OF_M3,
]);
const RECORD_NOT_STAGED = { staged: RECORD, atTheStart: RECORD };

function faultsOn(branch: string, staged: string, stagedRecord: string) {
  return faultsOfTheCommit(
    branch,
    { staged, atTheStart: AT_THE_START },
    { staged: stagedRecord, atTheStart: RECORD },
  );
}

const FAULT_OF_M2_ON_A_WORK_BRANCH =
  "M-2: it differs from the start of the branch, and the branch is feat/add-example: a sentence changes on the branch principle/<its number>";

const CHANGES_OF_M2 = {
  reworded: WITH_M2_REWORDED,
  "taken out": withSentences([M1, M3, M4]),
  "given its mark": withSentences([M1, M2_PROPOSED, M3, M4]),
};

for (const [change, staged] of Object.entries(CHANGES_OF_M2)) {
  test(`a sentence that was ${change} is refused on a work branch, and named`, () => {
    assert.deepEqual(faultsOn("feat/add-example", staged, RECORD), [
      FAULT_OF_M2_ON_A_WORK_BRANCH,
    ]);
  });
}

test("a sentence that was added, or that lost its mark, is refused on a work branch, and named", () => {
  const without = withSentences([M1, M3, M4]);
  const proposed = withSentences([M1, M2_PROPOSED, M3, M4]);
  for (const atTheStart of [without, proposed]) {
    assert.deepEqual(
      faultsOfTheCommit(
        "feat/add-example",
        { staged: AT_THE_START, atTheStart },
        RECORD_NOT_STAGED,
      ),
      [FAULT_OF_M2_ON_A_WORK_BRANCH],
    );
  }
});

test("each of two changed sentences is named", () => {
  assert.deepEqual(
    faultsOn(
      "feat/add-example",
      withSentences([M1, M2_REWORDED, M3, M4_REWORDED]),
      RECORD,
    ).map((fault) => fault.split(":")[0]),
    ["M-2", "M-4"],
  );
});

test("a changed word is refused on a work branch", () => {
  assert.deepEqual(
    faultsOn(
      "feat/add-example",
      documentOf({ ...PARTS, words: WORD_REWORDED }),
      RECORD,
    ),
    [
      "Words: it differs from the start of the branch, and the branch is feat/add-example: a sentence changes on the branch principle/<its number>",
    ],
  );
});

test("a sentence that stands after the table is refused on a work branch, and named", () => {
  assert.deepEqual(
    faultsOn(
      "feat/add-example",
      `${AT_THE_START}\n## N. New\n\n- N-1 A new sentence.\n`,
      RECORD,
    ).map((fault) => fault.split(":")[0]),
    ["N-1"],
  );
});

test("a second sentence of a number that exists is refused on a work branch, where it stands", () => {
  const inTheArea = withSentences([M1, M2, M3, "- M-2 Another.", M4]);
  const afterTheTable = `${AT_THE_START}\n## N. New\n\n- M-1 Another.\n`;
  assert.deepEqual(
    [inTheArea, afterTheTable].map((staged) =>
      faultsOn("feat/add-example", staged, RECORD).map(
        (fault) => fault.split(":")[0],
      ),
    ),
    [["M-2"], ["M-1"]],
  );
});

function withASecondLineOfM2(second: string) {
  return withSentences([M1, `${M2}\n  ${second}`, M3, M4]);
}

test("a reworded second line of a sentence is refused on a work branch", () => {
  assert.deepEqual(
    faultsOfTheCommit(
      "feat/add-example",
      {
        staged: withASecondLineOfM2("A wait may run without end."),
        atTheStart: withASecondLineOfM2("A wait gets an end."),
      },
      RECORD_NOT_STAGED,
    ),
    [FAULT_OF_M2_ON_A_WORK_BRANCH],
  );
});

test("a second section Words is refused on a work branch", () => {
  assert.deepEqual(
    faultsOn(
      "feat/add-example",
      `${AT_THE_START}\n## Words\n\n- Owns: anything.\n`,
      RECORD,
    ).map((fault) => fault.split(":")[0]),
    ["Words"],
  );
});

function withASecondSentenceOfM2(second: string) {
  return withSentences([M1, M2, M3, M4, second]);
}

test("a commit that changes the mark of one of two sentences of a number and leaves their texts needs no entry", () => {
  assert.deepEqual(
    faultsOfTheCommit(
      "principle/M-2",
      {
        staged: withASecondSentenceOfM2("- M-2 (proposed) Another."),
        atTheStart: withASecondSentenceOfM2("- M-2 Another."),
      },
      RECORD_NOT_STAGED,
    ),
    [],
  );
});

test("a branch principle/ whose name holds no number is another branch", () => {
  assert.deepEqual(
    faultsOn(
      "principle/wording",
      WITH_M2_REWORDED,
      RECORD_WITH_A_NEW_REASON_OF_M2,
    ),
    [
      "M-2: it differs from the start of the branch, and the branch is principle/wording: a sentence changes on the branch principle/<its number>",
    ],
  );
});

test("a branch that only starts or ends as the branch of a principle is another branch", () => {
  for (const branch of ["feat/principle/M-2", "principle/M-2/again"]) {
    assert.equal(
      faultsOn(branch, WITH_M2_REWORDED, RECORD_WITH_A_NEW_REASON_OF_M2).length,
      1,
    );
  }
});

test("a commit without a branch is refused", () => {
  assert.deepEqual(faultsOn("", WITH_M2_REWORDED, RECORD), [
    "M-2: it differs from the start of the branch, and HEAD names no branch: a sentence changes on the branch principle/<its number>",
  ]);
});

test("on the branch of a principle a sentence of another number is refused, and named", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      withSentences([M1, M2_REWORDED, M3_REWORDED, M4]),
      recordOf([
        entryOf("M-2 Only a decided outcome is counted", "second."),
        entryOf("M-3 A survivor leads to an act", "second."),
      ]),
    ),
    [
      "M-3: it differs from the start of the branch, on the branch principle/M-2, where M-2 alone changes",
    ],
  );
});

const FAULT_OF_THE_RECORD =
  "docs/decisions.md: M-2 or the words differ from the start of the branch, and the record holds no new or changed entry of M-2";

test("a changed sentence without a change of the decision record is refused", () => {
  assert.deepEqual(faultsOn("principle/M-2", WITH_M2_REWORDED, RECORD), [
    FAULT_OF_THE_RECORD,
  ]);
});

test("a change of another entry alone is refused, also of an entry whose number only starts alike", () => {
  const withAnotherReasonOfM3 = recordOf([
    ENTRY_OF_M2,
    entryOf("M-3 A survivor leads to an act", "second."),
  ]);
  const withANewEntryOfM21 = recordOf([
    ENTRY_OF_M2,
    ENTRY_OF_M3,
    entryOf("M-21 Another sentence", "first."),
  ]);
  for (const record of [withAnotherReasonOfM3, withANewEntryOfM21]) {
    assert.deepEqual(faultsOn("principle/M-2", WITH_M2_REWORDED, record), [
      FAULT_OF_THE_RECORD,
    ]);
  }
});

test("a commit that takes the entry of the number out is refused", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      withSentences([M1, M3, M4]),
      recordOf([ENTRY_OF_M3]),
    ),
    [FAULT_OF_THE_RECORD],
  );
});

const CHANGES_ON_THE_BRANCH_OF_M2 = {
  "a reworded sentence": WITH_M2_REWORDED,
  "a sentence that was taken out": withSentences([M1, M3, M4]),
  "a changed word": documentOf({ ...PARTS, words: WORD_REWORDED }),
};

for (const [change, staged] of Object.entries(CHANGES_ON_THE_BRANCH_OF_M2)) {
  test(`${change} with a changed entry of its number is accepted on its branch`, () => {
    assert.deepEqual(
      faultsOn("principle/M-2", staged, RECORD_WITH_A_NEW_REASON_OF_M2),
      [],
    );
  });
}

test("a new sentence with a new entry of its number is accepted on its branch", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-5",
      withSentences([M1, M2, M3, M4, "- M-5 (proposed) A new sentence."]),
      recordOf([
        ENTRY_OF_M2,
        ENTRY_OF_M3,
        entryOf("M-5 A new sentence", "first."),
      ]),
    ),
    [],
  );
});

test("an entry whose heading lists the number among others is an entry of the number", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      WITH_M2_REWORDED,
      recordOf([
        ENTRY_OF_M2,
        ENTRY_OF_M3,
        entryOf("M-3, M-2 Two sentences on the count", "first."),
      ]),
    ),
    [],
  );
});

test("an entry whose heading names the number after other words is no entry of the number", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      WITH_M2_REWORDED,
      recordOf([
        ENTRY_OF_M2,
        entryOf("M-3 The sentence that came after M-2", "second."),
      ]),
    ),
    [FAULT_OF_THE_RECORD],
  );
});

test("an entry whose heading is the number alone is an entry of the number", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      WITH_M2_REWORDED,
      recordOf([entryOf("M-2", "second."), ENTRY_OF_M3]),
    ),
    [],
  );
});

function recordWhoseEntryOfM2Says(reason: string) {
  return recordOf([entryOf("M-2 Only a decided outcome is counted", reason)]);
}

test("an entry starts at a line that begins with its mark", () => {
  assert.deepEqual(
    faultsOfTheCommit(
      "principle/M-2",
      { staged: WITH_M2_REWORDED, atTheStart: AT_THE_START },
      {
        staged: recordWhoseEntryOfM2Says("as ### M-9 says, second."),
        atTheStart: recordWhoseEntryOfM2Says("as ### M-9 says, first."),
      },
    ),
    [],
  );
});

test("an entry ends where the next section of the record starts", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      WITH_M2_REWORDED,
      `${RECORD}\n## docs/scope.md\n\nA new line under another document.\n`,
    ),
    [FAULT_OF_THE_RECORD],
  );
});

test("a commit that only takes the mark off a sentence, or puts it on, needs no entry", () => {
  const proposed = withSentences([M1, M2_PROPOSED, M3, M4]);
  assert.deepEqual(faultsOn("principle/M-2", proposed, RECORD), []);
  assert.deepEqual(
    faultsOfTheCommit(
      "principle/M-2",
      { staged: AT_THE_START, atTheStart: proposed },
      RECORD_NOT_STAGED,
    ),
    [],
  );
});

test("a commit that takes the mark off and rewords the sentence needs an entry", () => {
  assert.deepEqual(
    faultsOfTheCommit(
      "principle/M-2",
      {
        staged: WITH_M2_REWORDED,
        atTheStart: withSentences([M1, M2_PROPOSED, M3, M4]),
      },
      RECORD_NOT_STAGED,
    ),
    [FAULT_OF_THE_RECORD],
  );
});

test("a commit that changes the mark and a word needs an entry", () => {
  assert.deepEqual(
    faultsOn(
      "principle/M-2",
      documentOf({
        ...PARTS,
        words: WORD_REWORDED,
        sentences: [M1, M2_PROPOSED, M3, M4],
      }),
      RECORD,
    ),
    [FAULT_OF_THE_RECORD],
  );
});

const CHANGES_OUTSIDE_THE_SENTENCES = {
  "the opening": documentOf({ ...PARTS, opening: "Another opening." }),
  "the heading of an area": documentOf({ ...PARTS, area: "M. Mutants" }),
  "a row of the table": documentOf({
    ...PARTS,
    row: "| M-1 | Test | Another check (`checks/b.ts`) |",
  }),
  "the line after the table": documentOf({ ...PARTS, after: "None." }),
  nothing: AT_THE_START,
};

for (const [change, staged] of Object.entries(CHANGES_OUTSIDE_THE_SENTENCES)) {
  test(`a commit that changes ${change} of the document is accepted on any branch and without one`, () => {
    for (const branch of ["feat/add-example", "principle/M-2", ""]) {
      assert.deepEqual(faultsOn(branch, staged, RECORD), []);
    }
  });
}

const WITH_A_DOT = "- 2.1-1 A wait gets an end.";
const WITH_A_DOT_REWORDED = "- 2.1-1 A wait gets an end of time.";

function faultsOfARewordedNumberThatHoldsADot(branch: string, record: string) {
  return faultsOfTheCommit(
    branch,
    {
      staged: withSentences([M1, WITH_A_DOT_REWORDED]),
      atTheStart: withSentences([M1, WITH_A_DOT]),
    },
    { staged: record, atTheStart: RECORD },
  );
}

test("a reworded sentence whose number holds a dot is refused on a work branch, and named", () => {
  assert.deepEqual(
    faultsOfARewordedNumberThatHoldsADot("feat/add-example", RECORD),
    [
      "2.1-1: it differs from the start of the branch, and the branch is feat/add-example: a sentence changes on the branch principle/<its number>",
    ],
  );
});

test("a reworded sentence whose number holds a dot is accepted on its branch, by a new entry whose heading lists that number with another", () => {
  assert.deepEqual(
    faultsOfARewordedNumberThatHoldsADot(
      "principle/2.1-1",
      recordOf([
        ENTRY_OF_M2,
        ENTRY_OF_M3,
        entryOf("2.1-1, 2.2-5 A wait gets an end", "first."),
      ]),
    ),
    [],
  );
});

test("a branch principle/ whose name holds more than a number, or a text that is no number, is another branch", () => {
  for (const branch of ["principle/M-2-wording", "principle/2.-1"]) {
    assert.deepEqual(
      faultsOn(branch, WITH_M2_REWORDED, RECORD_WITH_A_NEW_REASON_OF_M2),
      [
        `M-2: it differs from the start of the branch, and the branch is ${branch}: a sentence changes on the branch principle/<its number>`,
      ],
    );
  }
});

function withAfterM2(lines: string[]) {
  return withSentences([M1, M2, ...lines, M3, M4]);
}

const CHANGES_AFTER_THE_END_OF_M2 = {
  "a paragraph after an empty line under a sentence": [
    ["", "A paragraph.", ""],
    ["", "Another paragraph.", ""],
  ],
  "a heading that follows a sentence without an empty line": [
    ["### A heading", ""],
    ["### Another heading", ""],
  ],
};

for (const [change, [atTheStart, staged]] of Object.entries(
  CHANGES_AFTER_THE_END_OF_M2,
)) {
  test(`a commit that changes ${change} is accepted on a work branch`, () => {
    assert.deepEqual(
      faultsOfTheCommit(
        "feat/add-example",
        {
          staged: withAfterM2(staged),
          atTheStart: withAfterM2(atTheStart),
        },
        RECORD_NOT_STAGED,
      ),
      [],
    );
  });
}

test("a reworded sentence that follows the two lines of another without an empty line is named, and the other is not", () => {
  assert.deepEqual(
    faultsOfTheCommit(
      "feat/add-example",
      {
        staged: withSentences([M1, `${M2}\n  A second line.`, M3_REWORDED]),
        atTheStart: withSentences([M1, `${M2}\n  A second line.`, M3]),
      },
      RECORD_NOT_STAGED,
    ).map((fault) => fault.split(":")[0]),
    ["M-3"],
  );
});
