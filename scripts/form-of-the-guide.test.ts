import assert from "node:assert/strict";
import { test } from "node:test";

import { faultsOfTheForm } from "code-checks/scripts/form-of-the-guide";

const ANSWERED = new Set(["GET /works/[identifier]/note", "GET /"]);

const NOT_A_PART = /^the part "(.*)" of its path is neither/;

const NOT_A_COLLECTION = /^POST adds to a collection/;

const NOT_ONE_THING = /^(PUT|PATCH|DELETE) changes one thing/;

const ACTION_OF_ANOTHER_METHOD = /has the action ":start", which POST alone/;

const NAME_OF_AN_ACTION = /^its action "(.*)" is not lower-case letters/;

function assertNoFault(calls: string[]) {
  assert.deepEqual(
    calls.flatMap((call) => faultsOfTheForm(call, ANSWERED)),
    [],
  );
}

function assertOneFault(calls: string[], fault: RegExp) {
  for (const call of calls) {
    const faults = faultsOfTheForm(call, ANSWERED);
    assert.equal(faults.length, 1, `${call}: ${faults.join("; ")}` as const);
    assert.match(faults[0] ?? "", fault);
  }
}

test("GET reads a path of any end, the root and a part with digits and a hyphen among them", () => {
  assertNoFault([
    "GET /",
    "GET /works",
    "GET /works/[identifier]",
    "GET /v2/order-messages/note",
  ]);
});

test("a fixed part with a capital, a dot, an underscore or an action before the end of the path, an empty one and one that takes every path break the form", () => {
  assertOneFault(
    [
      "GET /Works",
      "GET /robots.txt",
      "GET /my_works",
      "GET /works:start/note",
      "GET /works/",
      "GET /works/[...path]",
      "GET /works/[[...path]]",
    ],
    NOT_A_PART,
  );
});

test("POST adds to a collection or does an action, on a collection or on one thing of it", () => {
  assertNoFault([
    "POST /works",
    "POST /works/[identifier]/branches",
    "POST /works:start",
    "POST /works/[identifier]:start-again",
  ]);
});

test("POST at a part that varies, also one whose name ends with s, at a fixed part without s and at the root break the form", () => {
  assertOneFault(
    [
      "POST /works/[identifier]",
      "POST /works/[works]",
      "POST /works/[identifier]/start",
      "POST /",
    ],
    NOT_A_COLLECTION,
  );
});

test("PUT, PATCH and DELETE change a thing that varies or one that a GET of the server answers", () => {
  assertNoFault(
    ["PUT", "PATCH", "DELETE"].flatMap((method) => [
      `${method} /works/[identifier]`,
      `${method} /works/[identifier]/note`,
    ]),
  );
});

test("PUT, PATCH and DELETE at a fixed part that no GET answers break the form, and at the root also when a GET answers it", () => {
  assertOneFault(
    ["PUT", "PATCH", "DELETE"].flatMap((method) => [
      `${method} /works/[identifier]/request`,
      `${method} /`,
    ]),
    NOT_ONE_THING,
  );
});

test("an action with another method than POST breaks the form", () => {
  assertOneFault(
    ["GET", "PUT", "PATCH", "DELETE"].map(
      (method) => `${method} /works/[identifier]:start` as const,
    ),
    ACTION_OF_ANOTHER_METHOD,
  );
});

test("an action that is empty or has a capital or a second colon breaks the form", () => {
  assertOneFault(
    ["POST /works:", "POST /works:startAll", "POST /works:start:all"],
    NAME_OF_AN_ACTION,
  );
});

test("each fault of one call is named", () => {
  assert.equal(faultsOfTheForm("POST /Works/start_it", ANSWERED).length, 3);
});
