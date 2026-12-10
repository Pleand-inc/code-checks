import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  Mutant,
  Part,
  PartThatRuns,
  Reading,
  Stay,
} from "code-checks/scripts/mutation-facts";
import {
  keepsM1,
  keepsM2,
  keepsM3,
  keepsM4,
} from "code-checks/scripts/mutation-principles";

const OWNER = "scripts/a.test.ts";

const PART = {
  path: "scripts/a.ts",
  owns: [OWNER],
  record: "one",
  watched: "unchanged",
  versions: "same",
} satisfies Part;

const RUN_OF_THE_PART = {
  path: PART.path,
  runs: true,
  whole: false,
  tests: [OWNER],
} satisfies PartThatRuns;

const SURVIVOR = {
  id: "1",
  status: "Survived",
  stay: undefined,
  mutator: "listed",
} satisfies Mutant;

const STAY = { code: 'readFileSync(file, "utf8")', kind: "S-1" } satisfies Stay;

function readingWith(mutants: Reading["mutants"]) {
  return { mutants, noLongerStaying: [] } satisfies Reading;
}

test("M-1 breaks on a plan that runs a part whose entry names no owner", () => {
  assert.equal(keepsM1([RUN_OF_THE_PART], [{ ...PART, owns: [] }]), false);
});

test("M-1 breaks on a plan that runs a part with a test that does not own it, and keeps a plan that runs it with its owners", () => {
  const withAnotherTest = { ...RUN_OF_THE_PART, tests: ["scripts/b.test.ts"] };
  assert.equal(keepsM1([withAnotherTest], [PART]), false);
  assert.equal(keepsM1([RUN_OF_THE_PART], [PART]), true);
});

test("M-2 breaks on a reading that counts a mutant that ran out of time as killed, and keeps one that counts it as needing a check", () => {
  const timedOut = { ...SURVIVOR, status: "Timeout" } satisfies Mutant;
  assert.equal(
    keepsM2(readingWith([{ id: timedOut.id, count: "killed" }]), [timedOut]),
    false,
  );
  assert.equal(
    keepsM2(readingWith([{ id: timedOut.id, count: "needs a check" }]), [
      timedOut,
    ]),
    true,
  );
});

test("M-3 keeps a reading in which each survivor is counted once, as a known kind or as an act", () => {
  const ofAKnownKind = {
    ...SURVIVOR,
    id: "2",
    status: "NoCoverage",
  } satisfies Mutant;
  assert.equal(
    keepsM3(
      readingWith([
        { id: SURVIVOR.id, count: "needs an act" },
        { id: ofAKnownKind.id, count: "stays as a known kind", stay: STAY },
      ]),
      [SURVIVOR, ofAKnownKind],
    ),
    true,
  );
});

test("M-3 breaks on a reading in which a survivor is in both counts, or in neither", () => {
  const inBoth = readingWith([
    { id: SURVIVOR.id, count: "needs an act" },
    { id: SURVIVOR.id, count: "stays as a known kind", stay: STAY },
  ]);
  const inNeither = readingWith([{ id: SURVIVOR.id, count: "killed" }]);
  assert.equal(keepsM3(inBoth, [SURVIVOR]), false);
  assert.equal(keepsM3(inNeither, [SURVIVOR]), false);
});

test("M-4 breaks on a plan that runs a part with a record whose watched files and versions did not change", () => {
  assert.equal(keepsM4([RUN_OF_THE_PART], [PART]), false);
});

test("M-4 breaks on a plan that leaves out a part whose watched file changed since its record, and keeps one that runs it", () => {
  const changed = { ...PART, watched: "changed" } satisfies Part;
  assert.equal(
    keepsM4([{ path: PART.path, runs: false, keptOutBy: "M-4" }], [changed]),
    false,
  );
  assert.equal(keepsM4([RUN_OF_THE_PART], [changed]), true);
});
