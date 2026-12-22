import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  outputOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";

const bare = "code-checks(no-bare-number)";
const schema = "code-checks(no-schema-of-a-bare-number)";
const rulesOfTheNumbers = {
  "code-checks/no-bare-number": "error",
  "code-checks/no-schema-of-a-bare-number": "error",
};

const settingsOfCodeChecks = fileURLToPath(
  new URL("../oxlintrc.json", import.meta.url),
);

const sampleFolder = mkdtempSync(join(tmpdir(), "code-checks-numbers-"));

after(() => rmSync(sampleFolder, { recursive: true }));

const settingsWithTheRules = join(sampleFolder, "with-the-rules.json");
writeFileSync(
  settingsWithTheRules,
  JSON.stringify({ extends: [settingsOfCodeChecks], rules: rulesOfTheNumbers }),
);

const settingsForOneFolder = join(sampleFolder, "for-one-folder.json");
writeFileSync(
  settingsForOneFolder,
  JSON.stringify({
    extends: [settingsOfCodeChecks],
    overrides: [{ files: ["**/views/**"], rules: rulesOfTheNumbers }],
  }),
);

const theTypeAndTheSchema = [
  'import * as z from "zod";',
  "export function at(index: number) { return index; }",
  "export const read = z.number();",
];

function written(file: string, lines: string[]) {
  const target = join(sampleFolder, file);
  writeFileSync(target, `${lines.join("\n")}\n`);
  return target;
}

function reportsOfTheNumbers(target: string, settings: string) {
  return reportsOfTheLint(target, settings).filter(
    ({ code }) => code === bare || code === schema,
  );
}

function linesOf(code: string, lines: string[]) {
  return lines.map((_, index) => ({ code, line: index + 1 }));
}

test("the type number of a parameter, of a returned value, of a variable, of an alias, as an argument of a type, of the items of a list, in a union, and as the key of an index signature and of a mapped type is reported at each of the nine lines", () => {
  const lines = [
    "export function leftOf(days: number) { return days; }",
    "export function count(): number { return 1; }",
    "export const first: number = 1;",
    "export type Amount = number;",
    "export type Amounts = Record<string, number>;",
    "export interface Bars { values: number[] }",
    "export interface Slot { at: number | undefined }",
    "export type Signature = { [place: number]: string };",
    "export type Mapped = { [Place in number]: string };",
  ];
  assert.deepEqual(
    reportsOfTheNumbers(written("bare.ts", lines), settingsWithTheRules),
    linesOf(bare, lines),
  );
});

test("the type number whose own member a type picks is reported", () => {
  const lines = ['export type Fixed = number["toFixed"];'];
  assert.deepEqual(
    reportsOfTheNumbers(written("member.ts", lines), settingsWithTheRules),
    linesOf(bare, lines),
  );
});

test("a call of a private member that is named number is not reported", () => {
  assert.deepEqual(
    reportsOfTheNumbers(
      written("private.ts", [
        "export class Schemas {",
        "  #number() { return 1; }",
        "  static read(z: Schemas) { return z.#number(); }",
        "}",
      ]),
      settingsWithTheRules,
    ),
    [],
  );
});

test("number as the index that picks the items of a type, in a template literal type, as a name, as a key and in a text, and the type bigint, are not reported", () => {
  assert.deepEqual(
    reportsOfTheNumbers(
      written("no-number.ts", [
        "const steps = ['first', 'second'] as const;",
        "export type Step = (typeof steps)[number];",
        "export type NumberOfAPart = `C-${number}`;",
        "export const parts = { number: '1' };",
        "const { number } = parts;",
        "export const said = [number, 'number'];",
        "export function large(given: bigint) { return given; }",
      ]),
      settingsWithTheRules,
    ),
    [],
  );
});

test("a call of each of the eight schemas of zod for a number is reported at its line", () => {
  const lines = [
    "export const first = z.number();",
    "export const second = z.int();",
    "export const third = z.int32();",
    "export const fourth = z.uint32();",
    "export const fifth = z.float32();",
    "export const sixth = z.float64();",
    "export const seventh = z.nan();",
    "export const eighth = z.coerce.number();",
  ];
  assert.deepEqual(
    reportsOfTheNumbers(written("schemas.ts", lines), settingsWithTheRules),
    linesOf(schema, lines),
  );
});

test("a schema of a text, a coerced text, a call on a name other than z, a call of a bare name, a coercion of another name and a member read by a text are not reported", () => {
  assert.deepEqual(
    reportsOfTheNumbers(
      written("other-calls.ts", [
        "export const text = z.string();",
        "export const coerced = z.coerce.string();",
        "export const other = zod.number();",
        "export const called = number();",
        "export const elsewhere = zod.coerce.number();",
        "export const strict = z.strict.number();",
        "export const computed = z['number']();",
        "export const deep = z[coerce].number();",
      ]),
      settingsWithTheRules,
    ),
    [],
  );
});

test("the message of the type names code-checks/values, and the message of the schema says to give the number its kind", () => {
  const output = outputOfTheLint(
    ["--format", "unix", written("messages.ts", theTypeAndTheSchema)],
    settingsWithTheRules,
  );
  assert.match(
    output,
    /messages\.ts:2:\d+: Do not write the type number here\. Give the number its kind with code-checks\/values/,
  );
  assert.match(
    output,
    /messages\.ts:3:\d+: Do not write a schema of a bare number here\. Use a schema that gives the number its kind/,
  );
});

test("the settings of code-checks report neither the type number nor a schema of a number", () => {
  assert.deepEqual(
    reportsOfTheNumbers(
      written("under-the-base.ts", theTypeAndTheSchema),
      settingsOfCodeChecks,
    ),
    [],
  );
});

test("settings that turn the two rules on for the files of one folder report both lines of a file of that folder, and none of a file of another", () => {
  mkdirSync(join(sampleFolder, "views"));
  mkdirSync(join(sampleFolder, "scripts"));
  assert.deepEqual(
    [join("views", "goal.ts"), join("scripts", "goal.ts")].map((file) =>
      reportsOfTheNumbers(
        written(file, theTypeAndTheSchema),
        settingsForOneFolder,
      ),
    ),
    [
      [
        { code: bare, line: 2 },
        { code: schema, line: 3 },
      ],
      [],
    ],
  );
});
