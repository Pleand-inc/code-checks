import assert from "node:assert/strict";
import { test } from "node:test";

import {
  callsAtTheBaseIn,
  readingOfTheCalls,
} from "code-checks/scripts/file-of-calls";

const LISTS = { guide: ["GET /works"], before: [], caller: {} };

function faultsIn(content: unknown) {
  return readingOfTheCalls(JSON.stringify(content)).faults;
}

test("a file of the form is read without a fault, with comparedBy and without it, indented by tabs too", () => {
  const calls = {
    "apps/web": LISTS,
    "apps/vault": { ...LISTS, comparedBy: "apps/vault/calls.test.ts" },
  };
  assert.deepEqual(readingOfTheCalls(JSON.stringify(calls, undefined, "\t")), {
    calls,
    faults: [],
  });
});

test("a text that is no JSON is one fault of one line, and no calls", () => {
  const { calls, faults } = readingOfTheCalls('{\n  "apps/web": x\n}\n');
  assert.equal(calls, undefined);
  assert.equal(faults.length, 1);
  assert.match(faults[0] ?? "", /^calls\.json: it is no JSON: .*$/);
});

test("a further key of a server is a fault that names the server and the key", () => {
  assert.deepEqual(faultsIn({ "apps/web": { ...LISTS, later: [] } }), [
    'calls.json: apps/web: Unrecognized key: "later"',
  ]);
});

test("each list that is missing and each value of another form is a fault that names its place", () => {
  const faults = faultsIn({
    "apps/web": { caller: { "GET /works": 1 }, before: [] },
    "apps/vault": [],
  });
  assert.deepEqual(
    faults.map((fault) => fault.split(": ").slice(0, -1).join(": ")),
    [
      "calls.json: apps/web: guide: Invalid input",
      "calls.json: apps/web: caller: GET /works: Invalid input",
      "calls.json: apps/vault: Invalid input",
    ],
  );
});

test("a name that stands twice in one object is a fault with its place: a server, a list and a call of caller", () => {
  assert.deepEqual(
    readingOfTheCalls(
      `{
        "apps/web": {
          "guide": [], "before": [], "before": [],
          "caller": { "GET /a": "x", "GET /a": "y", "GET /b": "x" }
        },
        "apps/vault": { "guide": [], "before": [], "caller": { "GET /a": "x" } },
        "apps/vault": { "guide": [], "before": [], "caller": {} }
      }`,
    ).faults,
    [
      "apps/vault: this name stands twice: keep one of the two",
      "apps/web: before: this name stands twice: keep one of the two",
      "apps/web: caller: GET /a: this name stands twice: keep one of the two",
    ],
  );
});

test("the file at the base is read for its lists before alone, whatever other keys a server has", () => {
  assert.deepEqual(
    [
      '{ "apps/web": { "before": ["GET /a"], "later": 1 }, "apps/vault": {} }',
      '{ "apps/web": { "before": "GET /a" } }',
      "{",
    ].map((text) => callsAtTheBaseIn(text)?.["apps/web"]?.before),
    [["GET /a"], undefined, undefined],
  );
});
