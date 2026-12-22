import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import type { Entry, Kind } from "code-checks/parts/forms";
import {
  checkIn,
  filesOfTheList,
  PART_A,
  PART_B,
  placeIn,
  recordedRunIn,
  recordIn,
  repositoryOfTheCheck,
  reportWith,
} from "code-checks/scripts/mutation-check-of-a-test";
import {
  linesOfTheOutcomes,
  rowsOf,
} from "code-checks/scripts/mutation-outcomes";
import { readingOf } from "code-checks/scripts/mutation-reading";
import { PATH_OF_THE_REPORT } from "code-checks/scripts/mutation-survivors";
import type { MutantOfAReport } from "code-checks/scripts/mutation-survivors";
import { writeFilesIn } from "code-checks/scripts/repository-of-a-test";
import { type Kind as KindOf, kindOf, plain } from "code-checks/values/kind";
import { count } from "code-checks/values/sets";

const SOURCE = [
  'import { readFileSync } from "node:fs";',
  "",
  "export function textOf(file: string) {",
  '  if (!("x" in process.env)) return undefined;',
  '  return readFileSync(file, "utf8");',
  "}",
  "",
].join("\n");

const WAIT = { on: "the end of a command", bound: "a minute" };

const ENCODING = { code: 'readFileSync(file, "utf8")', kind: "S-1" };

const KINDS_OF_TWO_MUTATORS = [
  {
    number: "S-1",
    name: "A value that its readers pass over",
    sentence: "Each reader gives the same result for the mutant's value.",
    mutators: ["ArrayDeclaration", "StringLiteral"],
    from: [],
  },
] satisfies Kind[];

const RUN_OF_THE_SURVIVORS = "pnpm run mutate --survivors";

const RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME =
  "A mutant that ran out of time again alone counts as killed only when it makes the code run without end. A reading of the code does not show that: run the mutant in a copy of its file, on a short input and with a time limit, and name that run in the design.";

interface MutantOfTheCase {
  status: MutantOfAReport["status"];
  mutatorName: Kind["mutators"][number];
  code: string;
  replacement?: string;
}

function repositoryOfAPart(entry: Partial<Entry>) {
  return repositoryOfTheCheck({
    "scripts/a.ts": SOURCE,
    ...filesOfTheList([{ ...PART_A, ...entry }]),
  });
}

function reportOfIn(root: string, source: string, mutants: unknown[]) {
  writeFilesIn(root, {
    [PATH_OF_THE_REPORT]: reportWith({ "scripts/a.ts": { source, mutants } }),
  });
}

function mutantsOfTheCase(source: string, mutants: MutantOfTheCase[]) {
  return mutants.map(({ status, mutatorName, code, replacement }, index) => ({
    id: String(index + 1),
    status,
    mutatorName,
    replacement,
    location: placeIn(source, code),
  }));
}

function checkOf(entry: Partial<Entry>, mutants: MutantOfTheCase[]) {
  const root = repositoryOfAPart(entry);
  reportOfIn(root, SOURCE, mutantsOfTheCase(SOURCE, mutants));
  return checkIn(root, ["--mutate", "scripts/a.ts"]);
}

const countOfMutants = kindOf(["count", "mutants"], count);

function countsOf(sizes: KindOf<typeof countOfMutants>[]) {
  const [killed, check, stays, act] = sizes.map(plain);
  return `killed: ${killed}\nneeds a check: ${check}\nstays as a known kind: ${stays}\nneeds an act: ${act}\n`;
}

function placeOf({ status, mutatorName, code }: MutantOfTheCase) {
  const { line, column } = placeIn(SOURCE, code).start;
  return `scripts/a.ts:${plain(line)}:${plain(column)} ${status} ${mutatorName}`;
}

function entryWith(stays: Entry["stays"], waits: Entry["waits"]) {
  return {
    path: "scripts/a.ts",
    layer: "L",
    summary: "A part.",
    owns: ["scripts/a.test.ts"],
    waits,
    stays,
    from: [],
  } satisfies Entry;
}

function rowsOfTheCase(entry: Entry, mutants: MutantOfTheCase[]) {
  return rowsOf(
    entry,
    { source: SOURCE, mutants: mutantsOfTheCase(SOURCE, mutants) },
    KINDS_OF_TWO_MUTATORS,
  );
}

function factsOf(stays: Entry["stays"], mutants: MutantOfTheCase[]) {
  return rowsOfTheCase(entryWith(stays, []), mutants).map(({ fact }) => fact);
}

function linesAfterStryker(stdout: string) {
  return stdout.slice(stdout.indexOf("what StrykerJS prints\n") + 22);
}

const KILLED = {
  status: "Killed",
  mutatorName: "StringLiteral",
  code: '"node:fs"',
} satisfies MutantOfTheCase;

const TIMED_OUT = {
  status: "Timeout",
  mutatorName: "BlockStatement",
  code: "return undefined;",
} satisfies MutantOfTheCase;

const SURVIVOR_OF_THE_ENCODING = {
  status: "Survived",
  mutatorName: "StringLiteral",
  code: '"utf8"',
} satisfies MutantOfTheCase;

const SURVIVOR_ELSEWHERE = {
  status: "Survived",
  mutatorName: "ConditionalExpression",
  code: "textOf",
} satisfies MutantOfTheCase;

test("a mutant that stays whose code is not in the file stands at no place, not even at the start of the file", () => {
  assert.deepEqual(
    factsOf(
      [{ code: "the code of no place", kind: "S-1" }],
      [{ status: "Survived", mutatorName: "StringLiteral", code: "import" }],
    ),
    [{ id: "1", status: "Survived", stay: undefined, mutator: "unlisted" }],
  );
});

test("a survivor of the second mutator that the kind of its mutant that stays lists is listed", () => {
  const stay = { code: ENCODING.code, kind: "S-1" };
  assert.deepEqual(factsOf([stay], [SURVIVOR_OF_THE_ENCODING]), [
    { id: "1", status: "Survived", stay, mutator: "listed" },
  ]);
});

test("a survivor whose mutant that stays names a kind that the kinds do not hold is unlisted", () => {
  const stay = { code: ENCODING.code, kind: "S-99" };
  assert.deepEqual(factsOf([stay], [SURVIVOR_OF_THE_ENCODING]), [
    { id: "1", status: "Survived", stay, mutator: "unlisted" },
  ]);
});

test("a mutant that needs a check is listed with each wait of its part", () => {
  const entry = entryWith([], [WAIT, { on: "a signal", bound: "a second" }]);
  const rows = rowsOfTheCase(entry, [TIMED_OUT]);
  const reading = readingOf(
    rows.map(({ fact }) => fact),
    [],
    false,
  );
  assert.ok(
    linesOfTheOutcomes([{ entry, rows, reading }]).includes(
      `${placeOf(TIMED_OUT)}, again when it ran alone; waits: the end of a command, bounded by a minute; a signal, bounded by a second`,
    ),
  );
});

const BLOCK_OF_THE_FUNCTION = SOURCE.slice(
  SOURCE.indexOf("{\n"),
  SOURCE.indexOf("}\n") + 1,
);

for (const [what, source, code, lines] of [
  [
    "within the first line of the source",
    SOURCE,
    '"node:fs"',
    [
      '- import { readFileSync } from "node:fs";',
      "+ import { readFileSync } from R;",
    ],
  ],
  [
    "within a later line",
    SOURCE,
    '!("x" in process.env)',
    [
      '-   if (!("x" in process.env)) return undefined;',
      "+   if (R) return undefined;",
    ],
  ],
  [
    "over several lines",
    SOURCE,
    BLOCK_OF_THE_FUNCTION,
    [
      "- export function textOf(file: string) {",
      '-   if (!("x" in process.env)) return undefined;',
      '-   return readFileSync(file, "utf8");',
      "- }",
      "+ export function textOf(file: string) R",
    ],
  ],
  [
    "in a last line that has no end",
    "const a = 1;\nconst b = a",
    "= a",
    ["- const b = a", "+ const b R"],
  ],
] as const) {
  test(`a mutant whose location stands ${what} has the lines of its location as the source holds them, each after "- ", and as its replacement makes them, each after "+ "`, () => {
    const [row] = rowsOf(
      entryWith([], []),
      {
        source,
        mutants: mutantsOfTheCase(source, [
          { ...TIMED_OUT, code, replacement: "R" },
        ]),
      },
      KINDS_OF_TWO_MUTATORS,
    );
    assert.deepEqual(row?.lines, lines);
  });
}

test('a replacement of two lines gives two lines after "+ "', () => {
  const [row] = rowsOfTheCase(entryWith([], []), [
    { ...TIMED_OUT, replacement: "{\n}" },
  ]);
  assert.deepEqual(row?.lines, [
    '-   if (!("x" in process.env)) return undefined;',
    '+   if (!("x" in process.env)) {',
    "+ }",
  ]);
});

test("a mutant that needs a check is listed with its lines under its place, one without a replacement and one that needs an act without lines, and only the one that ran out of time as out of time again alone", () => {
  const entry = entryWith([], []);
  const notRun = {
    ...KILLED,
    status: "RuntimeError",
  } satisfies MutantOfTheCase;
  const rows = rowsOfTheCase(entry, [
    { ...TIMED_OUT, replacement: "{}" },
    notRun,
    { ...SURVIVOR_ELSEWHERE, replacement: "R" },
  ]);
  const reading = readingOf(
    rows.map(({ fact }) => fact),
    [],
    false,
  );
  assert.deepEqual(linesOfTheOutcomes([{ entry, rows, reading }]), [
    "killed: 0",
    "needs a check: 2",
    "stays as a known kind: 0",
    "needs an act: 1",
    "The mutants that need a check:",
    RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME,
    `${placeOf(TIMED_OUT)}, again when it ran alone; waits: none`,
    '-   if (!("x" in process.env)) return undefined;',
    '+   if (!("x" in process.env)) {}',
    `${placeOf(notRun)}; waits: none`,
    "The mutants that need an act:",
    placeOf(SURVIVOR_ELSEWHERE),
  ]);
});

function outcomeOf(mutants: MutantOfTheCase[]) {
  const entry = entryWith([], []);
  const rows = rowsOfTheCase(entry, mutants);
  const reading = readingOf(
    rows.map(({ fact }) => fact),
    [],
    false,
  );
  return { entry, rows, reading };
}

const NOT_RUN = {
  ...KILLED,
  status: "RuntimeError",
} satisfies MutantOfTheCase;

test("a list whose one mutant ran out of time holds the run that answers it right under its heading, and the place of the mutant right under that line", () => {
  assert.deepEqual(linesOfTheOutcomes([outcomeOf([TIMED_OUT])]), [
    "killed: 0",
    "needs a check: 1",
    "stays as a known kind: 0",
    "needs an act: 0",
    "The mutants that need a check:",
    RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME,
    `${placeOf(TIMED_OUT)}, again when it ran alone; waits: none`,
  ]);
});

test("a list of two parts, the first with a mutant that did not run and the second with two that ran out of time, holds the run that answers them once, right under its heading", () => {
  const secondOutOfTime = {
    ...TIMED_OUT,
    code: '"utf8"',
  } satisfies MutantOfTheCase;
  assert.deepEqual(
    linesOfTheOutcomes([
      outcomeOf([NOT_RUN]),
      outcomeOf([TIMED_OUT, secondOutOfTime]),
    ]),
    [
      "killed: 0",
      "needs a check: 3",
      "stays as a known kind: 0",
      "needs an act: 0",
      "The mutants that need a check:",
      RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME,
      `${placeOf(NOT_RUN)}; waits: none`,
      `${placeOf(TIMED_OUT)}, again when it ran alone; waits: none`,
      `${placeOf(secondOutOfTime)}, again when it ran alone; waits: none`,
    ],
  );
});

test("a list of a mutant that ended with RuntimeError and one that ended with CompileError holds the place of the first right under its heading, and no run that answers a mutant out of time", () => {
  const notCompiled = {
    ...TIMED_OUT,
    status: "CompileError",
  } satisfies MutantOfTheCase;
  assert.deepEqual(linesOfTheOutcomes([outcomeOf([NOT_RUN, notCompiled])]), [
    "killed: 0",
    "needs a check: 2",
    "stays as a known kind: 0",
    "needs an act: 0",
    "The mutants that need a check:",
    `${placeOf(NOT_RUN)}; waits: none`,
    `${placeOf(notCompiled)}; waits: none`,
  ]);
});

test("a run with 10 mutants killed, 1 that ran out of time, 2 survivors of a known kind and 1 other survivor prints the counts 10, 1, 2 and 1, and lists the one that ran out of time and the other survivor with their places", () => {
  const check = checkOf({ waits: [WAIT], stays: [ENCODING] }, [
    ...Array.from({ length: 10 }, () => KILLED),
    TIMED_OUT,
    SURVIVOR_OF_THE_ENCODING,
    { ...SURVIVOR_OF_THE_ENCODING, status: "NoCoverage" },
    SURVIVOR_ELSEWHERE,
  ]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(
    linesAfterStryker(check.stdout),
    `The mutants that ran out of time, 1, run again one at a time:\n${placeOf(TIMED_OUT).replace(" Timeout", "")}\nwhat StrykerJS prints\n${countsOf([10, 1, 2, 1].map(countOfMutants.of))}The mutants that need a check:\n${RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME}\n${placeOf(TIMED_OUT)}, again when it ran alone; waits: the end of a command, bounded by a minute\nThe mutants that need an act:\n${placeOf(SURVIVOR_ELSEWHERE)}\n${RUN_OF_THE_SURVIVORS}\n`,
  );
});

test("a mutant that ended with RuntimeError needs a check and is not counted as killed, and is listed with its place and the waits of a part that waits on nothing", () => {
  const notRun = {
    ...TIMED_OUT,
    status: "RuntimeError",
  } satisfies MutantOfTheCase;
  const check = checkOf({}, [notRun]);
  assert.equal(
    linesAfterStryker(check.stdout),
    `${countsOf([0, 1, 0, 0].map(countOfMutants.of))}The mutants that need a check:\n${placeOf(notRun)}; waits: none\n`,
  );
});

for (const status of ["Survived", "NoCoverage"] as const) {
  test(`a mutant of StringLiteral that ended with ${status} on the code of a mutant that stays of S-1 stays as a known kind`, () => {
    const check = checkOf({ stays: [ENCODING] }, [
      { ...SURVIVOR_OF_THE_ENCODING, status },
    ]);
    assert.ok(
      linesAfterStryker(check.stdout).startsWith(
        countsOf([0, 0, 1, 0].map(countOfMutants.of)),
      ),
      check.stdout,
    );
    assert.doesNotMatch(check.stdout, /^The mutants that need an act:$/m);
  });
}

for (const [what, survivor] of [
  [
    "of another mutator on the code of a mutant that stays",
    { ...SURVIVOR_OF_THE_ENCODING, mutatorName: "ConditionalExpression" },
  ],
  ["in a place where the part names no mutant that stays", KILLED],
] as const) {
  test(`a survivor ${what} needs an act and is listed with its place`, () => {
    const other = { ...survivor, status: "Survived" } satisfies MutantOfTheCase;
    const check = checkOf({ stays: [ENCODING] }, [
      SURVIVOR_OF_THE_ENCODING,
      other,
    ]);
    assert.equal(
      linesAfterStryker(check.stdout),
      `${countsOf([0, 0, 1, 1].map(countOfMutants.of))}The mutants that need an act:\n${placeOf(other)}\n${RUN_OF_THE_SURVIVORS}\n`,
    );
  });
}

test("a survivor whose place holds the code of a mutant that stays stays as a known kind", () => {
  const check = checkOf(
    { stays: [{ code: '"x" in process.env', kind: "S-2" }] },
    [
      {
        status: "Survived",
        mutatorName: "ConditionalExpression",
        code: '!("x" in process.env)',
      },
    ],
  );
  assert.ok(
    linesAfterStryker(check.stdout).startsWith(
      countsOf([0, 0, 1, 0].map(countOfMutants.of)),
    ),
    check.stdout,
  );
});

test("of two mutants that stay at the place of a survivor, the survivor stays as the one whose kind lists its mutator", () => {
  const check = checkOf(
    {
      stays: [
        { code: ENCODING.code, kind: "S-2" },
        { code: '"utf8"', kind: "S-1" },
      ],
    },
    [SURVIVOR_OF_THE_ENCODING],
  );
  assert.match(check.stdout, /^stays as a known kind: 1$/m);
  assert.doesNotMatch(check.stdout, /^The mutants that need an act:$/m);
});

test("after a run of the whole file a mutant that stays and that no survivor matched is listed and needs an act", () => {
  const check = checkOf({ stays: [ENCODING] }, [
    { ...SURVIVOR_OF_THE_ENCODING, status: "Killed" },
  ]);
  assert.equal(
    linesAfterStryker(check.stdout),
    `${countsOf([1, 0, 0, 1].map(countOfMutants.of))}The mutants that stay and that no survivor matched:\nscripts/a.ts: ${JSON.stringify(ENCODING.code)} (S-1)\n`,
  );
});

test("a part that the report does not hold reads as a run without mutants", () => {
  const root = repositoryOfAPart({ stays: [ENCODING] });
  writeFilesIn(root, { [PATH_OF_THE_REPORT]: reportWith({}) });
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.ok(
    linesAfterStryker(check.stdout).startsWith(
      countsOf([0, 0, 0, 1].map(countOfMutants.of)),
    ),
    check.stdout,
  );
});

test("a part is read from its own file of a report that holds the file of another part before it", () => {
  const root = repositoryOfAPart({});
  writeFilesIn(root, {
    [PATH_OF_THE_REPORT]: reportWith({
      "scripts/b.ts": {
        source: SOURCE,
        mutants: mutantsOfTheCase(SOURCE, [SURVIVOR_ELSEWHERE]),
      },
      "scripts/a.ts": {
        source: SOURCE,
        mutants: mutantsOfTheCase(SOURCE, [KILLED]),
      },
    }),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.ok(
    linesAfterStryker(check.stdout).startsWith(
      countsOf([1, 0, 0, 0].map(countOfMutants.of)),
    ),
    check.stdout,
  );
});

test("after a run on the lines of the branch a mutant that stays outside those lines is not listed as no longer staying", () => {
  const root = repositoryOfAPart({ stays: [ENCODING] });
  recordedRunIn(root, "scripts/a.ts");
  const changedSource = SOURCE.replace('"x"', '"y"');
  writeFileSync(join(root, "scripts/a.ts"), changedSource);
  reportOfIn(
    root,
    changedSource,
    mutantsOfTheCase(changedSource, [
      { ...SURVIVOR_ELSEWHERE, code: '!("y" in process.env)' },
    ]),
  );
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.match(check.argumentsOfStryker().join(" "), / scripts\/a\.ts:4-4 /);
  assert.ok(
    linesAfterStryker(check.stdout).startsWith(
      countsOf([0, 0, 0, 1].map(countOfMutants.of)),
    ),
    check.stdout,
  );
  assert.doesNotMatch(check.stdout, /no survivor matched/);
});

function mutantsOfOneId(statuses: readonly MutantOfAReport["status"][]) {
  return statuses.map((status) => ({
    id: "1",
    status,
    mutatorName: "StringLiteral",
    location: placeIn(SOURCE, '"utf8"'),
  }));
}

for (const [principle, statuses] of [
  ["M-2", ["Timeout", "Killed"]],
  ["M-3", ["Survived", "Killed"]],
] as const) {
  test(`a reading that breaks ${principle}, of a report that gives two mutants one id, names ${principle}, keeps no record and ends with the status 2`, () => {
    const root = repositoryOfAPart({});
    reportOfIn(root, SOURCE, mutantsOfOneId(statuses));
    const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
    assert.equal(check.status, 2);
    assert.equal(
      check.stderr,
      `the reading of scripts/a.ts breaks ${principle}\nno record of the run was kept\n`,
    );
    assert.equal(recordIn(root, "scripts/a.ts"), undefined);
  });
}

test("the readings of two parts of one run that break a principle are named each on a line of its own", () => {
  const root = repositoryOfTheCheck({
    "scripts/a.ts": SOURCE,
    "scripts/b.ts": SOURCE,
    ...filesOfTheList([PART_A, { ...PART_B, owns: PART_A.owns }]),
  });
  const file = {
    source: SOURCE,
    mutants: mutantsOfOneId(["Survived", "Killed"]),
  };
  writeFilesIn(root, {
    [PATH_OF_THE_REPORT]: reportWith({
      "scripts/a.ts": file,
      "scripts/b.ts": file,
    }),
  });
  const check = checkIn(root, ["--mutate", "scripts/a.ts,scripts/b.ts"]);
  assert.equal(
    check.stderr,
    "the reading of scripts/a.ts breaks M-3\nthe reading of scripts/b.ts breaks M-3\nno record of the run was kept\n",
  );
});
