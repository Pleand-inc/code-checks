import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  counts,
  mutatorsOfTheKind,
  owners,
  records,
  statuses,
  staysAtThePlace,
  versions,
  watchedFiles,
} from "code-checks/scripts/mutation-facts";
import type {
  Mutant,
  Part,
  PartKeptOut,
  PlanOfAPart,
  Reading,
  ReadingOfAMutant,
  Stay,
} from "code-checks/scripts/mutation-facts";
import * as first from "code-checks/scripts/mutation-principles";
import * as second from "code-checks/scripts/mutation-principles-second";

type Principle = "M-1" | "M-2" | "M-3" | "M-4";

interface Case<Given, Facts> {
  given: Given;
  facts: Facts[];
}

type Keeps<Given, Facts> = (given: Given, facts: Facts[]) => boolean;

const PATH = "scripts/a.ts";
const OWNER = "scripts/a.test.ts";
const NOT_AN_OWNER = "scripts/b.test.ts";
const ID = "1";
const STAY_OF_THE_MUTANT = { code: "a === b", kind: "S-1" } satisfies Stay;
const ANOTHER_STAY = { code: "c", kind: "S-2" } satisfies Stay;

const ownersOfAFact = {
  none: [],
  some: [OWNER],
} satisfies Record<(typeof owners)[number], string[]>;

const staysOfAFact = {
  named: STAY_OF_THE_MUTANT,
  none: undefined,
} satisfies Record<(typeof staysAtThePlace)[number], Stay | undefined>;

const PART_THAT_KEEPS_THE_PRINCIPLES = {
  path: "scripts/c.ts",
  owns: ["scripts/c.test.ts"],
  record: "one",
  watched: "unchanged",
  versions: "same",
} satisfies Part;

const PLAN_THAT_KEEPS_THE_PRINCIPLES = {
  path: PART_THAT_KEEPS_THE_PRINCIPLES.path,
  runs: false,
  keptOutBy: "M-4",
} satisfies PartKeptOut;

const MUTANTS_THAT_KEEP_THE_PRINCIPLES = [
  { id: "2", status: "Killed", stay: undefined, mutator: "unlisted" },
  { id: "3", status: "Survived", stay: undefined, mutator: "unlisted" },
] satisfies Mutant[];

const READINGS_THAT_KEEP_THE_PRINCIPLES = [
  { id: "2", count: "killed" },
  { id: "3", count: "needs an act" },
] satisfies ReadingOfAMutant[];

const principlesThatKeepAPartOut = [
  "M-1",
  "M-4",
] as const satisfies readonly PartKeptOut["keptOutBy"][];

function differencesBetween<Given, Facts>(
  firstKeeps: Keeps<Given, Facts>,
  secondKeeps: Keeps<Given, Facts>,
) {
  return (principle: Principle, cases: Case<Given, Facts>[]) =>
    cases
      .filter(
        (each) =>
          firstKeeps(each.given, each.facts) !==
          secondKeeps(each.given, each.facts),
      )
      .map((each) => ({ principle, case: each }));
}

function everyPart() {
  return owners.flatMap((owner) =>
    records.flatMap((record) =>
      watchedFiles.flatMap((watched) =>
        versions.map(
          (version) =>
            ({
              path: PATH,
              owns: ownersOfAFact[owner],
              record,
              watched,
              versions: version,
            }) satisfies Part,
        ),
      ),
    ),
  );
}

function plansOf(part: Part) {
  const testsOfAPlan = [part.owns, [NOT_AN_OWNER], []];
  return [
    ...[true, false].flatMap((whole) =>
      testsOfAPlan.map((tests) => ({
        path: part.path,
        runs: true as const,
        whole,
        tests,
      })),
    ),
    ...principlesThatKeepAPartOut.map((keptOutBy) => ({
      path: part.path,
      runs: false as const,
      keptOutBy,
    })),
  ] satisfies PlanOfAPart[];
}

function casesOfAPart() {
  return everyPart().flatMap((part) =>
    plansOf(part).map(
      (planOfAPart) =>
        ({ given: [planOfAPart], facts: [part] }) satisfies Case<
          PlanOfAPart[],
          Part
        >,
    ),
  );
}

function everyMutant() {
  return statuses.flatMap((status) =>
    staysAtThePlace.flatMap((stay) =>
      mutatorsOfTheKind.map(
        (mutator) =>
          ({
            id: ID,
            status,
            stay: staysOfAFact[stay],
            mutator,
          }) satisfies Mutant,
      ),
    ),
  );
}

function readingsOnceOf(mutant: Mutant) {
  const staysOfAReading = [mutant.stay, ANOTHER_STAY].filter(
    (stay) => stay !== undefined,
  );
  return [
    ...counts
      .filter((count) => count !== "stays as a known kind")
      .map((count) => ({ id: mutant.id, count })),
    ...staysOfAReading.map((stay) => ({
      id: mutant.id,
      count: "stays as a known kind" as const,
      stay,
    })),
  ] satisfies ReadingOfAMutant[];
}

function readingsOf(mutant: Mutant) {
  const once = readingsOnceOf(mutant);
  const twice = once.flatMap((earlier, index) =>
    once.slice(index).map((later) => [earlier, later]),
  );
  return [[], ...once.map((reading) => [reading]), ...twice].map(
    (readings) =>
      ({ mutants: readings, noLongerStaying: [] }) satisfies Reading,
  );
}

function casesOfAMutant() {
  return everyMutant().flatMap((mutant) =>
    readingsOf(mutant).map(
      (reading) =>
        ({ given: reading, facts: [mutant] }) satisfies Case<Reading, Mutant>,
    ),
  );
}

function casesBesideAPartThatKeepsThePrinciples() {
  return casesOfAPart().flatMap(
    (each) =>
      [
        {
          given: [PLAN_THAT_KEEPS_THE_PRINCIPLES, ...each.given],
          facts: [PART_THAT_KEEPS_THE_PRINCIPLES, ...each.facts],
        },
        {
          given: [PLAN_THAT_KEEPS_THE_PRINCIPLES, ...each.given],
          facts: [PART_THAT_KEEPS_THE_PRINCIPLES],
        },
      ] satisfies Case<PlanOfAPart[], Part>[],
  );
}

function casesBesideMutantsThatKeepThePrinciples() {
  return casesOfAMutant().map(
    (each) =>
      ({
        given: {
          mutants: [
            ...READINGS_THAT_KEEP_THE_PRINCIPLES,
            ...each.given.mutants,
          ],
          noLongerStaying: each.given.noLongerStaying,
        },
        facts: [...MUTANTS_THAT_KEEP_THE_PRINCIPLES, ...each.facts],
      }) satisfies Case<Reading, Mutant>,
  );
}

function importsOfTheFirst(source: string) {
  return source
    .split("\n")
    .filter((line) =>
      /["']code-checks\/scripts\/mutation-principles["']/.test(line),
    );
}

test("the first and the second predicates of M-1 and M-4 agree on every plan of every case of a part", () => {
  const cases = casesOfAPart();
  assert.deepEqual(
    [
      ...differencesBetween(first.keepsM1, second.keepsM1)("M-1", cases),
      ...differencesBetween(first.keepsM4, second.keepsM4)("M-4", cases),
    ],
    [],
  );
});

test("the first and the second predicates of M-2 and M-3 agree on every reading of every case of a mutant", () => {
  const cases = casesOfAMutant();
  assert.deepEqual(
    [
      ...differencesBetween(first.keepsM2, second.keepsM2)("M-2", cases),
      ...differencesBetween(first.keepsM3, second.keepsM3)("M-3", cases),
    ],
    [],
  );
});

test("the first and the second predicates of M-1 and M-4 agree on every plan of a part beside a part at another path that keeps them, whether the list holds the part or not", () => {
  const cases = casesBesideAPartThatKeepsThePrinciples();
  assert.deepEqual(
    [
      ...differencesBetween(first.keepsM1, second.keepsM1)("M-1", cases),
      ...differencesBetween(first.keepsM4, second.keepsM4)("M-4", cases),
    ],
    [],
  );
});

test("the first and the second predicates of M-2 and M-3 agree on every reading of a mutant beside a killed mutant and a survivor of other ids that keep them", () => {
  const cases = casesBesideMutantsThatKeepThePrinciples();
  assert.deepEqual(
    [
      ...differencesBetween(first.keepsM2, second.keepsM2)("M-2", cases),
      ...differencesBetween(first.keepsM3, second.keepsM3)("M-3", cases),
    ],
    [],
  );
});

test("the differences name the principle and the one case on which two predicates of M-4 differ", () => {
  const partWithARecordWhoseVersionsDiffer = {
    path: PATH,
    owns: [OWNER],
    record: "one",
    watched: "unchanged",
    versions: "different",
  } satisfies Part;
  const differing = {
    given: [{ path: PATH, runs: true, whole: true, tests: [OWNER] }],
    facts: [partWithARecordWhoseVersionsDiffer],
  } satisfies Case<PlanOfAPart[], Part>;
  const keepsM4ButOnTheDiffering = (plan: PlanOfAPart[], parts: Part[]) =>
    second.keepsM4(plan, parts) !== (plan === differing.given);
  assert.deepEqual(
    differencesBetween(second.keepsM4, keepsM4ButOnTheDiffering)("M-4", [
      ...casesOfAPart(),
      differing,
    ]),
    [{ principle: "M-4", case: differing }],
  );
});

test("an import of the module of the first predicates is named by its line", () => {
  const line =
    'import { keepsM1 } from "code-checks/scripts/mutation-principles";';
  assert.deepEqual(
    importsOfTheFirst(
      `${line}\nimport type { Part } from "code-checks/scripts/mutation-facts";\n`,
    ),
    [line],
  );
});

test("the module of the second predicates imports nothing of the module of the first", () => {
  const source = readFileSync(
    fileURLToPath(
      import.meta.resolve("code-checks/scripts/mutation-principles-second"),
    ),
    "utf8",
  );
  assert.deepEqual(importsOfTheFirst(source), []);
});
