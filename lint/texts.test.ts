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

const code = "code-checks(no-schema-of-a-bare-text)";
const ruleOfTheTexts = { "code-checks/no-schema-of-a-bare-text": "error" };

const settingsOfCodeChecks = fileURLToPath(
  new URL("../oxlintrc.json", import.meta.url),
);

const sampleFolder = mkdtempSync(join(tmpdir(), "code-checks-texts-"));

after(() => rmSync(sampleFolder, { recursive: true }));

function written(file: string, text: string) {
  const target = join(sampleFolder, file);
  writeFileSync(target, text);
  return target;
}

const settingsWithTheRule = written(
  "with-the-rule.json",
  JSON.stringify({ extends: [settingsOfCodeChecks], rules: ruleOfTheTexts }),
);

const settingsForOneFolder = written(
  "for-one-folder.json",
  JSON.stringify({
    extends: [settingsOfCodeChecks],
    overrides: [{ files: ["**/views/**"], rules: ruleOfTheTexts }],
  }),
);

function fileOf(name: string, schemas: string[]) {
  return written(
    name,
    schemas
      .map((schema, index) => `export const schema${index} = ${schema};\n`)
      .join(""),
  );
}

function reportsOfTheTexts(target: string, settings: string) {
  return reportsOfTheLint(target, settings).filter(
    (report) => report.code === code,
  );
}

function reportsWithTheRule(name: string, schemas: string[]) {
  return reportsOfTheTexts(fileOf(name, schemas), settingsWithTheRule);
}

function eachLineOf(schemas: string[]) {
  return schemas.map((_, index) => ({ code, line: index + 1 }));
}

test("a call of each of the 37 schemas of zod for a text is reported at its line", () => {
  const schemas = [
    "z.string()",
    "z.coerce.string()",
    "z.email()",
    "z.guid()",
    "z.uuid()",
    "z.uuidv4()",
    "z.uuidv6()",
    "z.uuidv7()",
    "z.url()",
    "z.httpUrl()",
    "z.emoji()",
    "z.nanoid()",
    "z.cuid()",
    "z.cuid2()",
    "z.ulid()",
    "z.xid()",
    "z.ksuid()",
    "z.ipv4()",
    "z.mac()",
    "z.ipv6()",
    "z.cidrv4()",
    "z.cidrv6()",
    "z.base64()",
    "z.base64url()",
    "z.e164()",
    "z.creditCard()",
    "z.iban()",
    "z.jwt()",
    'z.stringFormat("even", (text) => text.length % 2 === 0)',
    "z.hostname()",
    "z.hex()",
    "z.currencyCode()",
    'z.hash("sha256")',
    "z.iso.date()",
    "z.iso.datetime()",
    "z.iso.time()",
    "z.iso.duration()",
  ];
  assert.deepEqual(
    [schemas.length, reportsWithTheRule("schemas.ts", schemas)],
    [37, eachLineOf(schemas)],
  );
});

test("a schema of a text with another check, as the key of a record, with a refine of a function, with a transform by the of of a kind, and inside an object that refine follows is reported at each of the five lines", () => {
  const schemas = [
    "z.string().min(1)",
    "z.record(z.string(), z.boolean())",
    'z.string().refine((text) => text !== "")',
    "z.string().transform(orderId.of)",
    "z.object({ id: z.string() }).refine(orderId.is)",
  ];
  assert.deepEqual(
    reportsWithTheRule("without-a-kind.ts", schemas),
    eachLineOf(schemas),
  );
});

test("a schema of a text that a refine with the is of a kind follows, at once, between other checks, after a format of a time, as the key of a record and with a message, is reported at none of the five lines", () => {
  assert.deepEqual(
    reportsWithTheRule("with-a-kind.ts", [
      "z.string().refine(orderId.is)",
      "z.string().min(1).refine(orderId.is).optional()",
      "z.iso.datetime({ local: true }).refine(moment.is)",
      "z.record(z.string().refine(orderId.is), z.boolean())",
      'z.string().refine(orderId.is, { message: "not an order" }).catch(orderId.of("o-0"))',
    ]),
    [],
  );
});

test("a schema of a text that a refine with an is of another thing than a kind follows is not reported", () => {
  assert.deepEqual(
    reportsWithTheRule("another-is.ts", ["z.string().refine(Object.is)"]),
    [],
  );
});

test("a schema of a text is reported where the is stands in no first argument of a refine: in a call of another name, in a second argument, in a refine without an argument, and in a check that is called by a text", () => {
  const schemas = [
    "z.string().check(orderId.is)",
    "z.string().refine(isAnOrder, orderId.is)",
    "z.string().refine()",
    'z.string()["min"](1)',
  ];
  assert.deepEqual(
    reportsWithTheRule("no-first-argument.ts", schemas),
    eachLineOf(schemas),
  );
});

test("a schema of a text is reported where the refine follows a call that the schema does not start: one of an item that it picks, one that its member is given to, and one that makes an object of its member", () => {
  const schemas = [
    "table[z.string()]().refine(orderId.is)",
    "wrapped(z.string().min).refine(orderId.is)",
    "new (z.string().kind)().refine(orderId.is)",
  ];
  assert.deepEqual(
    reportsWithTheRule("another-chain.ts", schemas),
    eachLineOf(schemas),
  );
});

test("the message of a schema of a bare text names refine, is and code-checks/values", () => {
  assert.match(
    outputOfTheLint(
      ["--format", "unix", fileOf("message.ts", ["z.string()"])],
      settingsWithTheRule,
    ),
    /message\.ts:1:\d+: Do not write a schema of a bare text here\. Give the text its kind with refine and the is of a kind made with code-checks\/values\./,
  );
});

test("a schema of a list of words, of one word, of a template literal, of a boolean written as a text and of a number, and a call on the name zod and of the name string are reported at none of the seven lines", () => {
  assert.deepEqual(
    reportsWithTheRule("other-schemas.ts", [
      'z.enum(["a", "b"])',
      'z.literal("a")',
      'z.templateLiteral(["c-", z.number()])',
      "z.stringbool()",
      "z.number()",
      "zod.string()",
      "string()",
    ]),
    [],
  );
});

test("a coercion and a format of a time on a name other than z, a text of another group of z and a format of a time without its group are not reported", () => {
  assert.deepEqual(
    reportsWithTheRule("other-groups.ts", [
      "zod.coerce.string()",
      "zod.iso.date()",
      "z.strict.string()",
      "z.date()",
    ]),
    [],
  );
});

test("the settings of code-checks do not report a schema of a bare text", () => {
  assert.deepEqual(
    reportsOfTheTexts(
      fileOf("under-the-base.ts", ["z.string()"]),
      settingsOfCodeChecks,
    ),
    [],
  );
});

test("settings that turn the rule of the texts on for the files of one folder report the line of a file of that folder, and none of a file of another", () => {
  mkdirSync(join(sampleFolder, "views"));
  mkdirSync(join(sampleFolder, "scripts"));
  assert.deepEqual(
    [join("views", "order.ts"), join("scripts", "order.ts")].map((name) =>
      reportsOfTheTexts(fileOf(name, ["z.string()"]), settingsForOneFolder),
    ),
    [[{ code, line: 1 }], []],
  );
});
