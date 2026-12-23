import assert from "node:assert/strict";
import { test } from "node:test";

import { textsToPrintFrom } from "code-checks/scripts/clippy-messages";

const LINT_OF_PARAMETERS = "clippy::too_many_arguments";
const LINT_OF_A_CAST = "clippy::as_conversions";

const PLACE = { file_name: "src/lib.rs", line_start: 1, column_start: 1 };

function spanWrittenBy(macro: string) {
  return { ...PLACE, is_primary: true, expansion: { macro_decl_name: macro } };
}

const SPAN_OF_AN_ALLOCATOR = spanWrittenBy("#[global_allocator]");

const SPAN_THAT_A_PERSON_WROTE = {
  ...PLACE,
  is_primary: true,
  expansion: null,
};

function messageWith(rendered: string, code: string, spans: unknown[]) {
  return {
    reason: "compiler-message",
    message: {
      rendered,
      message: rendered,
      code: { code, explanation: null },
      spans,
    },
  };
}

function outputOfCargo(lines: unknown[]) {
  return lines.map((line) => `${JSON.stringify(line)}\n` as const).join("");
}

test("gives the text of each message in the order of the output, one without a code included, and passes over what cargo says of a build", () => {
  assert.deepEqual(
    textsToPrintFrom(
      outputOfCargo([
        { reason: "compiler-artifact", fresh: true },
        messageWith("a function\n", LINT_OF_PARAMETERS, [
          SPAN_THAT_A_PERSON_WROTE,
        ]),
        {
          reason: "compiler-message",
          message: {
            rendered: "a text\n",
            message: "a text",
            code: null,
            spans: [],
          },
        },
        { reason: "build-finished", success: false },
      ]),
    ),
    ["a function\n", "a text\n"],
  );
});

test("passes over a line that is no object of JSON, which a macro of another crate can print into the output of cargo", () => {
  assert.deepEqual(
    textsToPrintFrom(
      `printed by a macro\n${outputOfCargo([
        messageWith("a cast\n", LINT_OF_A_CAST, []),
      ])}`,
    ),
    ["a cast\n"],
  );
});

test("gives a message on one place once, in its first text, when cargo gives it for two targets and adds a note to one of them", () => {
  const { reason, message } = messageWith("a function\n", LINT_OF_PARAMETERS, [
    SPAN_THAT_A_PERSON_WROTE,
  ]);
  assert.deepEqual(
    textsToPrintFrom(
      outputOfCargo([
        { reason, message: { ...message, rendered: "with a note\n" } },
        { reason, message },
      ]),
    ),
    ["with a note\n"],
  );
});

test("gives both of two messages that differ in the lint, in what they say or in the place alone", () => {
  const { reason, message } = messageWith("a function\n", LINT_OF_PARAMETERS, [
    SPAN_THAT_A_PERSON_WROTE,
  ]);
  for (const other of [
    { ...message, code: { code: LINT_OF_A_CAST } },
    { ...message, message: "another function\n" },
    { ...message, spans: [{ ...SPAN_THAT_A_PERSON_WROTE, line_start: 2 }] },
    { ...message, spans: [{ ...SPAN_THAT_A_PERSON_WROTE, column_start: 2 }] },
    {
      ...message,
      spans: [{ ...SPAN_THAT_A_PERSON_WROTE, file_name: "src/main.rs" }],
    },
    { ...message, spans: [{ ...SPAN_THAT_A_PERSON_WROTE, is_primary: false }] },
  ]) {
    assert.deepEqual(
      textsToPrintFrom(
        outputOfCargo([
          { reason, message },
          { reason, message: { ...other, rendered: "a function\n" } },
        ]),
      ),
      ["a function\n", "a function\n"],
    );
  }
});

test("leaves out the count of parameters of the function that the compiler writes for an allocator", () => {
  assert.deepEqual(
    textsToPrintFrom(
      outputOfCargo([
        messageWith("the allocator\n", LINT_OF_PARAMETERS, [
          { ...PLACE, is_primary: false, expansion: null },
          SPAN_OF_AN_ALLOCATOR,
        ]),
      ]),
    ),
    [],
  );
});

test("gives another lint on an allocator, a function that another macro writes and one that only names an allocator beside its place", () => {
  assert.deepEqual(
    textsToPrintFrom(
      outputOfCargo([
        messageWith("another lint\n", LINT_OF_A_CAST, [SPAN_OF_AN_ALLOCATOR]),
        messageWith("another macro\n", LINT_OF_PARAMETERS, [
          spanWrittenBy("summing!"),
        ]),
        messageWith("beside its place\n", LINT_OF_PARAMETERS, [
          SPAN_THAT_A_PERSON_WROTE,
          { ...SPAN_OF_AN_ALLOCATOR, is_primary: false },
        ]),
      ]),
    ),
    ["another lint\n", "another macro\n", "beside its place\n"],
  );
});

test("refuses a message of another form and a line without a reason", () => {
  for (const line of [
    {
      reason: "compiler-message",
      message: { message: "a text", code: null, spans: [] },
    },
    {
      message: {
        rendered: "a text\n",
        message: "a text",
        code: null,
        spans: [],
      },
    },
  ]) {
    assert.throws(() => textsToPrintFrom(outputOfCargo([line])));
  }
});
