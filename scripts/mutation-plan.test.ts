import assert from "node:assert/strict";
import { test } from "node:test";

import {
  owners,
  records,
  versions,
  watchedFiles,
} from "code-checks/scripts/mutation-facts";
import type { Part } from "code-checks/scripts/mutation-facts";
import { planOf, planOfAPart } from "code-checks/scripts/mutation-plan";
import { keepsM1, keepsM4 } from "code-checks/scripts/mutation-principles";

const OWNER = "scripts/a.test.ts";

const RECORDED_PART = {
  path: "scripts/a.ts",
  owns: [OWNER],
  record: "one",
  watched: "unchanged",
  versions: "same",
} satisfies Part;

const HELPER = {
  ...RECORDED_PART,
  path: "scripts/helper.ts",
  owns: [],
  record: "none",
} satisfies Part;

function ownsOf(ownersOfTheCase: (typeof owners)[number]) {
  return ownersOfTheCase === "none" ? [] : [OWNER];
}

function casesOfAPart() {
  return owners.flatMap((ownersOfTheCase) =>
    records.flatMap((record) =>
      watchedFiles.flatMap((watched) =>
        versions.map(
          (version) =>
            ({
              path: `scripts/${ownersOfTheCase}-${record}-${watched}-${version}.ts`,
              owns: ownsOf(ownersOfTheCase),
              record,
              watched,
              versions: version,
            }) satisfies Part,
        ),
      ),
    ),
  );
}

test("a part without owners is kept out with M-1, beside a part with owners that runs", () => {
  assert.deepEqual(planOf([HELPER, { ...RECORDED_PART, record: "none" }]), [
    { path: HELPER.path, runs: false, keptOutBy: "M-1" },
    { path: RECORDED_PART.path, runs: true, whole: true, tests: [OWNER] },
  ]);
});

test("a part with a record whose watched files and versions did not change is kept out with M-4", () => {
  assert.deepEqual(planOfAPart(RECORDED_PART), {
    path: RECORDED_PART.path,
    runs: false,
    keptOutBy: "M-4",
  });
});

test("a part with a record runs on the lines of the branch when a file that it watches changed", () => {
  assert.deepEqual(planOfAPart({ ...RECORDED_PART, watched: "changed" }), {
    path: RECORDED_PART.path,
    runs: true,
    whole: false,
    tests: [OWNER],
  });
});

test("a part with a record runs on the lines of the branch when a version differs", () => {
  assert.deepEqual(planOfAPart({ ...RECORDED_PART, versions: "different" }), {
    path: RECORDED_PART.path,
    runs: true,
    whole: false,
    tests: [OWNER],
  });
});

test("a part without a record runs with its whole file", () => {
  assert.deepEqual(planOfAPart({ ...RECORDED_PART, record: "none" }), {
    path: RECORDED_PART.path,
    runs: true,
    whole: true,
    tests: [OWNER],
  });
});

test("the cases of one part are one for each combination of the lists of its facts", () => {
  const cases = casesOfAPart();
  assert.equal(
    cases.length,
    owners.length * records.length * watchedFiles.length * versions.length,
  );
  assert.equal(new Set(cases.map((part) => part.path)).size, cases.length);
});

for (const part of casesOfAPart()) {
  test(`the plan of the case ${part.path} keeps M-1 and M-4`, () => {
    const plan = [planOfAPart(part)];
    assert.ok(keepsM1(plan, [part]), "M-1");
    assert.ok(keepsM4(plan, [part]), "M-4");
  });
}

test("each of two parts planned together gets the plan that it gets alone", () => {
  const cases = casesOfAPart();
  for (const first of cases) {
    for (const second of cases) {
      assert.deepEqual(planOf([first, second]), [
        ...planOf([first]),
        ...planOf([second]),
      ]);
    }
  }
});
