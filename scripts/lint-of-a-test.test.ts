import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import {
  listingOfTheLint,
  outputOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";

const folder = mkdtempSync(join(tmpdir(), "code-checks-lint-of-a-test-"));

after(() => rmSync(folder, { recursive: true }));

writeFileSync(
  join(folder, "plugin.js"),
  [
    "export default {",
    '  meta: { name: "sample" },',
    "  rules: {",
    '    "reports-a-debugger": {',
    "      create(context) {",
    "        return {",
    "          DebuggerStatement(node) {",
    '            context.report({ node, message: "a debugger" });',
    "          },",
    "        };",
    "      },",
    "    },",
    "    throws: {",
    "      create() {",
    "        return {",
    "          Program() {",
    '            throw new Error("the rule broke");',
    "          },",
    "        };",
    "      },",
    "    },",
    "  },",
    "};",
    "",
  ].join("\n"),
);

function settingsThatTurnOn(name: string, rules: string[]) {
  const settings = join(folder, `${name}.json`);
  writeFileSync(
    settings,
    JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: ["./plugin.js"],
      rules: Object.fromEntries(rules.map((rule) => [rule, "error"])),
    }),
  );
  return settings;
}

function fileOf(name: string, lines: string[]) {
  const file = join(folder, name);
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

const oneRule = settingsThatTurnOn("one-rule", ["no-debugger"]);

test("the rows of a rule of Oxlint and of a rule of a plugin that report in turn come in the order of the lines, each with the code of its rule", () => {
  assert.deepEqual(
    reportsOfTheLint(
      fileOf("in-turn.js", [
        "debugger;",
        "var first = 1;",
        "debugger;",
        "var second = 2;",
        "export { first, second };",
      ]),
      settingsThatTurnOn("two-rules", ["sample/reports-a-debugger", "no-var"]),
    ),
    [
      { code: "sample(reports-a-debugger)", line: 1 },
      { code: "eslint(no-var)", line: 2 },
      { code: "sample(reports-a-debugger)", line: 3 },
      { code: "eslint(no-var)", line: 4 },
    ],
  );
});

test("a diagnostic with two labels gives one row, at the line of its first label", () => {
  assert.deepEqual(
    reportsOfTheLint(
      fileOf("two-labels.js", [
        "export const kept = {",
        "  name: 1,",
        "  other: 2,",
        "  name: 3,",
        "};",
      ]),
      settingsThatTurnOn("two-labels", ["no-dupe-keys"]),
    ),
    [{ code: "eslint(no-dupe-keys)", line: 2 }],
  );
});

test("a rule of a plugin that throws makes the reader throw the message of Oxlint with that of the rule", () => {
  assert.throws(
    () =>
      reportsOfTheLint(
        fileOf("thrown-on.js", ["export const kept = 1;"]),
        settingsThatTurnOn("a-rule-that-throws", ["sample/throws"]),
      ),
    /Error running JS plugin[\s\S]*the rule broke/,
  );
});

test("a rule that throws beside a rule that reports makes the reader throw, and gives no row", () => {
  assert.throws(
    () =>
      reportsOfTheLint(
        fileOf("thrown-on-beside-a-report.js", [
          "debugger;",
          "export const kept = 1;",
        ]),
        settingsThatTurnOn("a-rule-that-throws-beside-another", [
          "no-debugger",
          "sample/throws",
        ]),
      ),
    /Error running JS plugin[\s\S]*the rule broke/,
  );
});

test("a file that a rule reports gives its row and a file that no rule reports gives none, and neither throws", () => {
  assert.deepEqual(
    reportsOfTheLint(
      fileOf("reported.js", ["export const kept = 1;", "debugger;"]),
      oneRule,
    ),
    [{ code: "eslint(no-debugger)", line: 2 }],
  );
  assert.deepEqual(
    reportsOfTheLint(fileOf("passed.js", ["export const kept = 1;"]), oneRule),
    [],
  );
});

test("the output of the lint is the text that Oxlint prints for a file", () => {
  assert.match(
    outputOfTheLint(
      ["--format", "unix", fileOf("printed.js", ["debugger;"])],
      oneRule,
    ),
    /printed\.js:1:1: /,
  );
});

test("the listing of the lint is the text of the settings that Oxlint prints", () => {
  assert.match(listingOfTheLint(["--print-config"], oneRule), /"no-debugger"/);
});
