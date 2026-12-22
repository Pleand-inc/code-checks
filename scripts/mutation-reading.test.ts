import assert from "node:assert/strict";
import { test } from "node:test";

import {
  mutatorsOfTheKind,
  statuses,
  staysAtThePlace,
} from "code-checks/scripts/mutation-facts";
import type { Mutant, Stay } from "code-checks/scripts/mutation-facts";
import { keepsM2, keepsM3 } from "code-checks/scripts/mutation-principles";
import {
  countsOf,
  readingOf,
  readingOfAMutant,
} from "code-checks/scripts/mutation-reading";
import { type Kind, kindOf, plain } from "code-checks/values/kind";
import { count } from "code-checks/values/sets";

const STAY_OF_AN_ENCODING = {
  code: 'readFileSync(file, "utf8")',
  kind: "S-1",
} satisfies Stay;

const STAY_OF_A_FALLBACK = {
  code: "rowsOf(root, capability) ?? []",
  kind: "S-3",
} satisfies Stay;

const SURVIVOR = {
  id: "1",
  status: "Survived",
  stay: undefined,
  mutator: "listed",
} satisfies Mutant;

const SURVIVOR_OF_A_KNOWN_KIND = {
  ...SURVIVOR,
  stay: STAY_OF_AN_ENCODING,
} satisfies Mutant;

const STATUSES_OF_THE_OTHER_COUNTS = new Set([
  "Killed",
  "Survived",
  "NoCoverage",
  "Timeout",
]);

const countOfMutants = kindOf(["count", "mutants"], count);

function mutantsWith(size: Kind<typeof countOfMutants>, mutant: Mutant) {
  return Array.from({ length: plain(size) }, (_, index) => ({
    ...mutant,
    id: `${mutant.status}-${index}`,
  }));
}

function stayOf(stayAtThePlace: (typeof staysAtThePlace)[number]) {
  return stayAtThePlace === "none" ? undefined : STAY_OF_AN_ENCODING;
}

function casesOfAMutant() {
  return statuses.flatMap((status) =>
    staysAtThePlace.flatMap((stayAtThePlace) =>
      mutatorsOfTheKind.map(
        (mutator) =>
          ({
            id: `${status}-${stayAtThePlace}-${mutator}`,
            status,
            stay: stayOf(stayAtThePlace),
            mutator,
          }) satisfies Mutant,
      ),
    ),
  );
}

test("a mutant that ran out of time needs a check", () => {
  assert.deepEqual(readingOfAMutant({ ...SURVIVOR, status: "Timeout" }), {
    id: SURVIVOR.id,
    count: "needs a check",
  });
});

test("a mutant whose status is none of Killed, Survived, NoCoverage and Timeout needs a check, whatever its place", () => {
  const others = statuses.filter(
    (status) => !STATUSES_OF_THE_OTHER_COUNTS.has(status),
  );
  assert.deepEqual(
    others.map(
      (status) =>
        readingOfAMutant({ ...SURVIVOR_OF_A_KNOWN_KIND, status }).count,
    ),
    others.map(() => "needs a check"),
  );
});

test("a run of 10 killed, 1 that ran out of time, 2 survivors of a known kind and 1 other survivor gives the counts 10, 1, 2 and 1", () => {
  const reading = readingOf(
    [
      ...mutantsWith(countOfMutants.of(10), { ...SURVIVOR, status: "Killed" }),
      ...mutantsWith(countOfMutants.of(1), { ...SURVIVOR, status: "Timeout" }),
      ...mutantsWith(countOfMutants.of(2), SURVIVOR_OF_A_KNOWN_KIND),
      ...mutantsWith(countOfMutants.of(1), {
        ...SURVIVOR,
        status: "NoCoverage",
      }),
    ],
    [STAY_OF_AN_ENCODING],
    false,
  );
  assert.deepEqual(
    [...countsOf(reading)],
    [
      ["killed", 10],
      ["needs a check", 1],
      ["stays as a known kind", 2],
      ["needs an act", 1],
    ],
  );
});

test("a survivor where its part names a mutant that stays, of a kind that lists its mutator, stays as that kind", () => {
  assert.deepEqual(readingOfAMutant(SURVIVOR_OF_A_KNOWN_KIND), {
    id: SURVIVOR.id,
    count: "stays as a known kind",
    stay: STAY_OF_AN_ENCODING,
  });
});

test("a mutant without a test where its part names a mutant that stays, of a kind that lists its mutator, stays as that kind", () => {
  assert.deepEqual(
    readingOfAMutant({ ...SURVIVOR_OF_A_KNOWN_KIND, status: "NoCoverage" }),
    {
      id: SURVIVOR.id,
      count: "stays as a known kind",
      stay: STAY_OF_AN_ENCODING,
    },
  );
});

test("a survivor where its part names a mutant that stays, of a kind that does not list its mutator, needs an act", () => {
  assert.deepEqual(
    readingOfAMutant({ ...SURVIVOR_OF_A_KNOWN_KIND, mutator: "unlisted" }),
    { id: SURVIVOR.id, count: "needs an act" },
  );
});

test("a survivor where its part names no mutant that stays needs an act", () => {
  assert.deepEqual(readingOfAMutant(SURVIVOR), {
    id: SURVIVOR.id,
    count: "needs an act",
  });
});

test("after a run of the whole file, a mutant that stays which no survivor matched is no longer staying and adds to needs an act alone, and one that a survivor matched stays", () => {
  const reading = readingOf(
    [SURVIVOR_OF_A_KNOWN_KIND],
    [STAY_OF_AN_ENCODING, STAY_OF_A_FALLBACK],
    true,
  );
  assert.deepEqual(reading.noLongerStaying, [STAY_OF_A_FALLBACK]);
  assert.deepEqual(
    [...countsOf(reading)],
    [
      ["killed", 0],
      ["needs a check", 0],
      ["stays as a known kind", 1],
      ["needs an act", 1],
    ],
  );
});

test("after a run of the whole file, a killed mutant matches no mutant that stays", () => {
  assert.deepEqual(
    readingOf(
      [{ ...SURVIVOR_OF_A_KNOWN_KIND, status: "Killed" }],
      [STAY_OF_AN_ENCODING],
      true,
    ).noLongerStaying,
    [STAY_OF_AN_ENCODING],
  );
});

test("after a run on the lines of the branch, no mutant that stays is no longer staying", () => {
  assert.deepEqual(
    readingOf([], [STAY_OF_AN_ENCODING], false).noLongerStaying,
    [],
  );
});

test("the cases of one mutant are one for each combination of the lists of its facts", () => {
  const cases = casesOfAMutant();
  assert.equal(
    cases.length,
    statuses.length * staysAtThePlace.length * mutatorsOfTheKind.length,
  );
  assert.equal(new Set(cases.map((mutant) => mutant.id)).size, cases.length);
});

for (const mutant of casesOfAMutant()) {
  test(`the reading of the case ${mutant.id} keeps M-2 and M-3`, () => {
    const reading = readingOf([mutant], [], true);
    assert.ok(keepsM2(reading, [mutant]), "M-2");
    assert.ok(keepsM3(reading, [mutant]), "M-3");
  });
}
