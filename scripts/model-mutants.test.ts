import assert from "node:assert/strict";
import { test } from "node:test";

import {
  modulesWithTests,
  mutantOf,
  parsedModelOf,
  placesOf,
  replacedTextOf,
} from "code-checks/scripts/model-mutants";
import type { Place as PlaceOfAJunct } from "code-checks/scripts/model-mutants";
import { line, place } from "code-checks/values/places";

type StartEndAndLineById = Record<string, unknown[]>;

function modelOf(modules: unknown[], rangeById: StartEndAndLineById) {
  const map = Object.fromEntries(
    Object.entries(rangeById).map(([id, [start, end, onLine]]) => [
      id,
      [
        0,
        { line: onLine, col: 0, index: start },
        { line: onLine, col: 0, index: end },
      ],
    ]),
  );
  return parsedModelOf(
    JSON.stringify({ modules }),
    JSON.stringify({ sourceIndex: { 0: "model.qnt" }, map }),
  );
}

function moduleOf(declarations: unknown[]) {
  return { name: "model", declarations };
}

function junctionOf(opcode: string, args: unknown[]) {
  return { kind: "app", opcode, args };
}

function definitionOf(qualifier: string, expr: unknown) {
  return { kind: "def", qualifier, name: "defined", expr };
}

function junctionsOf(expr: unknown, rangeById: StartEndAndLineById) {
  return placesOf(
    modelOf([moduleOf([definitionOf("action", expr)])], rangeById),
  ).map(({ junction }) => junction);
}

const JUNCTIONS = ["and", "actionAll", "or", "actionAny"] as const;

test("takes a junct of a conjunction and of a disjunction, of a state and of an action, as a place", () => {
  assert.deepEqual(
    JUNCTIONS.map((opcode) =>
      junctionsOf(junctionOf(opcode, [{ id: 1 }]), { 1: [0, 0, 0] }),
    ),
    [["and"], ["actionAll"], ["or"], ["actionAny"]],
  );
});

test("gives the places of a junction inside another expression in the order of the text, with the line counted from 1", () => {
  const inside = {
    kind: "app",
    opcode: "ite",
    args: [{ id: 9 }, junctionOf("and", [{ id: 2 }, { id: 1 }])],
  };

  assert.deepEqual(
    placesOf(
      modelOf([moduleOf([definitionOf("def", inside)])], {
        1: [4, 8, 0],
        2: [20, 21, 3],
      }),
    ),
    [
      { start: 4, end: 8, line: 1, junction: "and" },
      { start: 20, end: 21, line: 4, junction: "and" },
    ],
  );
});

test("takes a conjunction inside a conjunction, and a disjunction inside a disjunction, as its juncts only, and a junction of the other kind as a junct too", () => {
  const ranges = {
    1: [0, 0, 0],
    2: [2, 2, 0],
    3: [4, 4, 0],
    4: [0, 2, 0],
  };

  assert.deepEqual(
    [
      ["actionAll", "and"],
      ["actionAny", "or"],
      ["and", "or"],
    ].map(([outer, inner]) =>
      junctionsOf(
        junctionOf(outer, [
          { id: 4, ...junctionOf(inner, [{ id: 1 }, { id: 2 }]) },
          { id: 3 },
        ]),
        ranges,
      ),
    ),
    [
      ["and", "and", "actionAll"],
      ["or", "or", "actionAny"],
      ["and", "or", "or", "and"],
    ],
  );
});

test("derives no place from a run", () => {
  assert.deepEqual(
    placesOf(
      modelOf(
        [moduleOf([definitionOf("run", junctionOf("and", [{ id: 1 }]))])],
        { 1: [0, 0, 0] },
      ),
    ),
    [],
  );
});

test("fails on a junct that the source map gives no position for", () => {
  assert.throws(
    () => junctionsOf(junctionOf("and", [{ id: 7 }]), {}),
    /no position for the node 7/,
  );
});

test("fails on a source map of more than one file, and names the files", () => {
  assert.throws(
    () =>
      parsedModelOf(
        JSON.stringify({ modules: [] }),
        JSON.stringify({ sourceIndex: { 0: "a.qnt", 1: "b.qnt" }, map: {} }),
      ),
    /a\.qnt, b\.qnt/,
  );
});

test("fails on a tree without modules", () => {
  assert.throws(() =>
    parsedModelOf(
      JSON.stringify({ declarations: [] }),
      JSON.stringify({ sourceIndex: { 0: "a.qnt" }, map: {} }),
    ),
  );
});

for (const [what, start] of [
  ["under 0", -1],
  ["with a fraction", 0.5],
] as const) {
  test(`fails on a source map with a position ${what}`, () => {
    assert.throws(
      () =>
        modelOf([moduleOf([definitionOf("action", {})])], { 1: [start, 4, 0] }),
      { name: "ZodError" },
    );
  });
}

test("replaces the text of a place up to and with its last character", () => {
  const conjunct = {
    start: place.of(0),
    end: place.of(4),
    line: line.of(1),
    junction: "and",
  } satisfies PlaceOfAJunct;

  assert.deepEqual(
    [
      replacedTextOf("x < 2 and y", conjunct),
      mutantOf("x < 2 and y", conjunct),
    ],
    ["x < 2", "true and y"],
  );
});

test("writes true for a conjunct, false for a disjunct of a state, and a branch that is never taken for a disjunct of an action", () => {
  const ofB = { start: place.of(3), end: place.of(3), line: line.of(1) };

  assert.deepEqual(
    JUNCTIONS.map((junction) => mutantOf("a, b, c", { ...ofB, junction })),
    ["a, true, c", "a, true, c", "a, false, c", "a, all { false, b }, c"],
  );
});

test("names the modules that hold a run whose name ends with Test", () => {
  assert.deepEqual(
    modulesWithTests(
      modelOf(
        [
          {
            name: "tested",
            declarations: [{ qualifier: "run", name: "stopsTest" }],
          },
          {
            name: "withPrefixOfARun",
            declarations: [{ qualifier: "run", name: "TestedSoFar" }],
          },
          {
            name: "withDefinition",
            declarations: [{ qualifier: "val", name: "stopsTest" }],
          },
        ],
        {},
      ),
    ),
    ["tested"],
  );
});
