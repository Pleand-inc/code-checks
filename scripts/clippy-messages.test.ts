import assert from "node:assert/strict";
import { test } from "node:test";

import { textsToPrintFrom } from "code-checks/scripts/clippy-messages";

const LINT_OF_PARAMETERS = "clippy::too_many_arguments";
const LINT_OF_A_CAST = "clippy::as_conversions";

function spanWrittenBy(macro: string) {
  return { is_primary: true, expansion: { macro_decl_name: macro } };
}

const SPAN_OF_AN_ALLOCATOR = spanWrittenBy("#[global_allocator]");

const SPAN_THAT_A_PERSON_WROTE = { is_primary: true, expansion: null };

function messageWith(rendered: string, code: string, spans: unknown[]) {
  return {
    reason: "compiler-message",
    message: { rendered, code: { code, explanation: null }, spans },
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
          message: { rendered: "a text\n", code: null, spans: [] },
        },
        { reason: "build-finished", success: false },
      ]),
    ),
    ["a function\n", "a text\n"],
  );
});

test("passes over a line that cargo did not write, which a macro of another crate can print into its output: a text, a text in braces, and an object of JSON without a reason", () => {
  for (const printed of ["printed by a macro", "{ x: 1 }", '{"x":1}']) {
    assert.deepEqual(
      textsToPrintFrom(
        `${printed}\n${outputOfCargo([
          messageWith("a cast\n", LINT_OF_A_CAST, []),
        ])}`,
      ),
      ["a cast\n"],
    );
  }
});

test("gives a text once that cargo gives for two targets, and both of two texts that differ", () => {
  const fault = messageWith("a function\n", LINT_OF_PARAMETERS, [
    SPAN_THAT_A_PERSON_WROTE,
  ]);
  const other = messageWith(
    "a function of another call\n",
    LINT_OF_PARAMETERS,
    [SPAN_THAT_A_PERSON_WROTE],
  );
  assert.deepEqual(textsToPrintFrom(outputOfCargo([fault, other, fault])), [
    "a function\n",
    "a function of another call\n",
  ]);
});

test("leaves out the count of parameters of the function that the compiler writes for an allocator", () => {
  assert.deepEqual(
    textsToPrintFrom(
      outputOfCargo([
        messageWith("the allocator\n", LINT_OF_PARAMETERS, [
          { is_primary: false, expansion: null },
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

test("refuses a message of cargo that has another form", () => {
  assert.throws(() =>
    textsToPrintFrom(
      outputOfCargo([
        { reason: "compiler-message", message: { code: null, spans: [] } },
      ]),
    ),
  );
});
