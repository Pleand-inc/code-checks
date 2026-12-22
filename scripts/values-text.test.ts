import assert from "node:assert/strict";
import { test } from "node:test";

import { anyText, filled, matching, textKindOf } from "code-checks/values/text";
import * as z from "zod";

const digits = matching(/^\d+$/);
const orderId = textKindOf(["order", "id"], filled);
const code = textKindOf(["code"], digits);

test("a text of a kind is the text it was made from to typeof, as JSON, in a template literal, in the parameters of an address and in a sort", () => {
  const order = orderId.of("o-1");
  assert.deepEqual(
    [
      typeof order,
      JSON.stringify({ order }),
      `/orders/${order}`,
      new URLSearchParams({ order }).toString(),
      [orderId.of("o-2"), orderId.of("o-10"), order].toSorted(),
    ],
    [
      "string",
      '{"order":"o-1"}',
      "/orders/o-1",
      "order=o-1",
      ["o-1", "o-10", "o-2"],
    ],
  );
});

test("a kind of a set of texts that the test makes is made from a text of that set, and throws for another", () => {
  const prefixed = textKindOf(["prefixed"], {
    holds: (text) => text.startsWith("o-"),
  });
  assert.equal(prefixed.of("o-1"), "o-1");
  assert.throws(() => prefixed.of("p-1"), new RangeError("not prefixed"));
});

test("a kind of any text is made from the empty text, and a kind of the filled texts and one of a pattern of digits throw for it", () => {
  assert.equal(textKindOf(["note"], anyText).of(""), "");
  assert.throws(() => orderId.of(""), RangeError);
  assert.throws(() => code.of(""), RangeError);
});

test("of the empty text, 12 and a12, the set of any text holds the three, the filled texts and the pattern of a digit hold the last two, and the pattern of digits alone holds 12", () => {
  assert.deepEqual(
    [anyText, filled, digits, matching(/\d/)].map((set) =>
      ["", "12", "a12"].filter((text) => set.holds(text)),
    ),
    [["", "12", "a12"], ["12", "a12"], ["12"], ["12", "a12"]],
  );
});

test("the set of a pattern with the flag g holds a text on each of three calls, and the set of one with the flag y on each of two", () => {
  const global = matching(/^\d+$/g);
  const sticky = matching(/\d+/y);
  assert.deepEqual(
    [global, global, global, sticky, sticky].map((set) => set.holds("12")),
    [true, true, true, true, true],
  );
});

test("a text outside the set of a kind throws a RangeError with not and the names of the kind, and without the text", () => {
  assert.throws(() => orderId.of(""), new RangeError("not order id"));
  assert.throws(() => code.of("a12"), new RangeError("not code"));
});

test("a text inside the set of a kind is made, and is the text it was made from", () => {
  assert.deepEqual([orderId.of("o-1"), code.of("12")], ["o-1", "12"]);
});

test("a kind of text made from a number that JSON gave throws a RangeError with not and the names of the kind", () => {
  assert.throws(
    () => Reflect.apply(code.of, undefined, [JSON.parse("12")]),
    new RangeError("not code"),
  );
});

test("a kind of text tells a text of its set, and tells neither the empty text, nor a number, nor undefined", () => {
  assert.deepEqual(
    ["o-1", "", 5, undefined].map((value) => orderId.is(value)),
    [true, false, false, false],
  );
});

test("a schema of zod with refine and the is of a kind parses a text of the set into that text, and fails without throwing on the empty text and on a number, the last as an invalid type", () => {
  const schema = z.string().refine(orderId.is);
  const ofANumber = schema.safeParse(5);
  assert.deepEqual(
    [
      schema.parse("o-1"),
      schema.safeParse("").success,
      ofANumber.success,
      ofANumber.error?.issues.map((issue) => issue.code),
    ],
    ["o-1", false, false, ["invalid_type"]],
  );
});
