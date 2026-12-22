import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  listingOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";
import { writeFilesIn } from "code-checks/scripts/repository-of-a-test";
import { trackedFilesIn } from "code-checks/scripts/tracked-files";
import * as z from "zod";

const bare = { code: "code-checks(no-bare-number)", line: 2 };
const schema = { code: "code-checks(no-schema-of-a-bare-number)", line: 3 };

const theTypeAndTheSchema = [
  'import * as z from "zod";',
  "export function at(index: number) { return index; }",
  "export const read = z.number();",
  "",
].join("\n");

const FILES_OF_EACH_FOLDER = [
  "commitlint.config.ts",
  "lint/more.ts",
  "parts/more.ts",
  "scripts/more.ts",
  "scripts/more.test.ts",
  "values/more.ts",
];

const FILES_THAT_MAKE_A_KIND = [
  "values/hours.ts",
  "values/kind.ts",
  "values/sets.ts",
];

const FILE_OF_THE_SCHEMAS = "scripts/schemas-of-numbers.ts";

function settingsNamed(name: string) {
  return fileURLToPath(new URL(`../${name}`, import.meta.url));
}

const samples = mkdtempSync(join(tmpdir(), "code-checks-own-"));

after(() => rmSync(samples, { recursive: true }));

writeFilesIn(samples, {
  "own.json": JSON.stringify({ extends: [settingsNamed("oxlintrc.own.json")] }),
  ...Object.fromEntries(
    [
      ...FILES_OF_EACH_FOLDER,
      ...FILES_THAT_MAKE_A_KIND,
      FILE_OF_THE_SCHEMAS,
    ].map((path) => [path, theTypeAndTheSchema]),
  ),
});

function reportsOfTheNumbersIn(path: string) {
  return reportsOfTheLint(
    join(samples, path),
    join(samples, "own.json"),
  ).filter(({ code }) => code === bare.code || code === schema.code);
}

test("the own settings of code-checks report a parameter of the type number and a call of z.number() in a file of each folder, a test file and a file of values/ among them", () => {
  assert.deepEqual(
    FILES_OF_EACH_FOLDER.map(reportsOfTheNumbersIn),
    FILES_OF_EACH_FOLDER.map(() => [bare, schema]),
  );
});

test("the own settings of code-checks report a call of z.number() in values/hours.ts, values/kind.ts and values/sets.ts, and no parameter of the type number", () => {
  assert.deepEqual(
    FILES_THAT_MAKE_A_KIND.map(reportsOfTheNumbersIn),
    FILES_THAT_MAKE_A_KIND.map(() => [schema]),
  );
});

test("the own settings of code-checks report a parameter of the type number in scripts/schemas-of-numbers.ts, and no call of z.number()", () => {
  assert.deepEqual(reportsOfTheNumbersIn(FILE_OF_THE_SCHEMAS), [bare]);
});

const listed = z.object({ rules: z.record(z.string(), z.unknown()) });

function rulesUnder(settings: string) {
  const { rules } = listed.parse(
    JSON.parse(listingOfTheLint(["--print-config"], settings)),
  );
  return Object.entries(rules).map(([name, set]) =>
    JSON.stringify([name, set]),
  );
}

const written = z.strictObject({
  $schema: z.string(),
  extends: z.array(z.string()),
  rules: z.record(z.string(), z.string()),
  overrides: z.array(
    z.strictObject({
      files: z.array(z.string()),
      rules: z.record(z.string(), z.string()),
    }),
  ),
});

const asWritten = written.parse(
  JSON.parse(readFileSync(settingsNamed("oxlintrc.own.json"), "utf8")),
);

test("the own settings of code-checks extend oxlintrc.json alone, and set the two rules of the numbers and no other", () => {
  assert.deepEqual(
    {
      extended: asWritten.extends,
      forEveryFile: Object.keys(asWritten.rules).toSorted(),
      forSomeFiles: asWritten.overrides
        .flatMap(({ rules }) => Object.keys(rules))
        .toSorted(),
    },
    {
      extended: ["./oxlintrc.json"],
      forEveryFile: [
        "code-checks/no-bare-number",
        "code-checks/no-schema-of-a-bare-number",
      ],
      forSomeFiles: [
        "code-checks/no-bare-number",
        "code-checks/no-schema-of-a-bare-number",
      ],
    },
  );
});

test("the own settings of code-checks leave the three files that make a kind out of the rule on the type, the file of the schemas out of the rule on a schema, and no other file out of either", () => {
  assert.deepEqual(
    asWritten.overrides.map(({ files, rules }) => ({ files, rules })),
    [
      {
        files: FILES_THAT_MAKE_A_KIND,
        rules: { "code-checks/no-bare-number": "off" },
      },
      {
        files: [FILE_OF_THE_SCHEMAS],
        rules: { "code-checks/no-schema-of-a-bare-number": "off" },
      },
    ],
  );
});

const TURNS_OFF_A_RULE_OF_THE_NUMBERS =
  /(?:oxlint|eslint)-disable(?:-next-line|-line)?(?:[^\S\n]*(?:\*\/|--|$)|[^\n]*\bno-(?:schema-of-a-)?bare-number\b)/m;

function turnsOffARuleOfTheNumbers(text: string) {
  return TURNS_OFF_A_RULE_OF_THE_NUMBERS.test(text);
}

const DIRECTIVES = {
  "one rule for the next line":
    "// oxlint%-next-line code-checks/no-bare-number",
  "one rule among others for the file":
    "/* eslint% no-console, code-checks/no-schema-of-a-bare-number */",
  "every rule for the file": "/* oxlint% */",
  "every rule for its line": "const a = 1; // oxlint%-line\nconst b = 2;",
  "every rule, with a reason": "// oxlint%-next-line -- a reason",
};

for (const [what, directive] of Object.entries(DIRECTIVES)) {
  test(`a line that turns off ${what} is found`, () => {
    assert.equal(
      turnsOffARuleOfTheNumbers(directive.replace("%", "-disable")),
      true,
    );
  });
}

test("no file that git tracks in code-checks holds a line that turns off a rule of the numbers, or every rule", () => {
  const root = join(import.meta.dirname, "..");
  assert.deepEqual(
    trackedFilesIn(root)
      .filter(
        ({ path, link }) =>
          !link &&
          turnsOffARuleOfTheNumbers(readFileSync(join(root, path), "utf8")),
      )
      .map(({ path }) => path),
    [],
  );
});

test("the own settings of code-checks add the two rules of the numbers to those of oxlintrc.json, and change no other", () => {
  const base = rulesUnder(settingsNamed("oxlintrc.json"));
  const own = rulesUnder(settingsNamed("oxlintrc.own.json"));
  assert.deepEqual(
    {
      added: own.filter((rule) => !base.includes(rule)).toSorted(),
      lost: base.filter((rule) => !own.includes(rule)),
    },
    {
      added: [
        '["code-checks/no-bare-number","deny"]',
        '["code-checks/no-schema-of-a-bare-number","deny"]',
      ],
      lost: [],
    },
  );
});
