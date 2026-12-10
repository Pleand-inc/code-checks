import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  Mutant,
  Part,
  PlanOfAPart,
  Reading,
} from "code-checks/scripts/mutation-facts";
import {
  principleThatThePlanBreaks,
  principleThatTheReadingBreaks,
} from "code-checks/scripts/mutation-stops";

const OWNER = "scripts/a.test.ts";

const PART_WITH_A_RECORD = {
  path: "scripts/a.ts",
  owns: [OWNER],
  record: "one",
  watched: "unchanged",
  versions: "same",
} satisfies Part;

const RUN_OF_THE_PART = {
  path: "scripts/a.ts",
  runs: true,
  whole: false,
  tests: [OWNER],
} satisfies PlanOfAPart;

const TIMED_OUT = {
  id: "1",
  status: "Timeout",
  stay: undefined,
  mutator: "unlisted",
} satisfies Mutant;

const SURVIVOR = { ...TIMED_OUT, status: "Survived" } satisfies Mutant;

test("a plan that runs a part without owners breaks M-1", () => {
  assert.equal(
    principleThatThePlanBreaks(
      [RUN_OF_THE_PART],
      [{ ...PART_WITH_A_RECORD, owns: [], watched: "changed" }],
    ),
    "M-1",
  );
});

test("a plan that runs a part whose watched files and versions did not change since its record breaks M-4", () => {
  assert.equal(
    principleThatThePlanBreaks([RUN_OF_THE_PART], [PART_WITH_A_RECORD]),
    "M-4",
  );
});

test("a plan that runs a part whose watched file changed keeps the principles", () => {
  assert.equal(
    principleThatThePlanBreaks(
      [RUN_OF_THE_PART],
      [{ ...PART_WITH_A_RECORD, watched: "changed" }],
    ),
    undefined,
  );
});

test("a reading that counts a mutant that ran out of time as killed breaks M-2", () => {
  assert.equal(
    principleThatTheReadingBreaks(
      { mutants: [{ id: "1", count: "killed" }], noLongerStaying: [] },
      [TIMED_OUT],
    ),
    "M-2",
  );
});

test("a reading that counts a survivor in neither the count of a known kind nor that of an act breaks M-3", () => {
  assert.equal(
    principleThatTheReadingBreaks(
      { mutants: [{ id: "1", count: "needs a check" }], noLongerStaying: [] },
      [SURVIVOR],
    ),
    "M-3",
  );
});

test("a reading that counts a survivor once as needing an act keeps the principles", () => {
  const reading = {
    mutants: [{ id: "1", count: "needs an act" }],
    noLongerStaying: [],
  } satisfies Reading;
  assert.equal(principleThatTheReadingBreaks(reading, [SURVIVOR]), undefined);
});
