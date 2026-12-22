import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  listingOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";
import * as z from "zod";

const RULES_OF_THE_PLUGIN = [
  "no-bare-number",
  "no-comments",
  "no-environment-of-its-own",
  "no-initialized-variable-type",
  "no-intersection-type",
  "no-literal-union-in-a-parameter",
  "no-pnpm-in-a-test",
  "no-return-type",
  "no-schema-of-a-bare-number",
  "no-shape-written-twice",
  "no-widened-template",
];

const settingsInUse = z.object({
  rules: z.record(
    z.string(),
    z.union([
      z.string(),
      z.tuple([z.string()], z.unknown()).transform(([severity]) => severity),
    ]),
  ),
});

function rulesOnUnder(settings: string) {
  return Object.entries(
    settingsInUse.parse(
      JSON.parse(listingOfTheLint(["--print-config"], settings)),
    ).rules,
  )
    .filter(([, severity]) => severity !== "allow")
    .map(([name]) => name);
}

function rulesOfAPlugin(names: string[], plugin: string) {
  return names
    .filter((name) => name.startsWith(`${plugin}/`))
    .map((name) => name.slice(plugin.length + 1))
    .toSorted();
}

test("oxlintrc.json turns on each rule of the plugin under the name code-checks, and no rule of a plugin named home", () => {
  const on = rulesOnUnder(
    fileURLToPath(new URL("../oxlintrc.json", import.meta.url)),
  );
  assert.deepEqual(
    {
      codeChecks: rulesOfAPlugin(on, "code-checks"),
      home: rulesOfAPlugin(on, "home"),
    },
    { codeChecks: RULES_OF_THE_PLUGIN, home: [] },
  );
});

const settingsOfCodeChecks = fileURLToPath(
  new URL("../oxlintrc.json", import.meta.url),
);

const sampleFolder = mkdtempSync(join(tmpdir(), "code-checks-settings-"));

after(() => rmSync(sampleFolder, { recursive: true }));

const settingsThatExtend = join(sampleFolder, "extending.json");
writeFileSync(
  settingsThatExtend,
  JSON.stringify({ extends: [settingsOfCodeChecks] }),
);

const CALL_WITH_ONE_ARGUMENT = [
  "export function tell(holder) {",
  '  holder.port.postMessage("one");',
  "}",
  "",
].join("\n");

const LINTS_OF_THE_CALL = [
  { file: "port.ts", settings: settingsOfCodeChecks },
  { file: "port.js", settings: settingsOfCodeChecks },
  { file: "extended.ts", settings: settingsThatExtend },
];

function reportsOfUnicorn(target: string, settings: string) {
  return reportsOfTheLint(target, settings).filter(({ code }) =>
    code?.startsWith("unicorn("),
  );
}

for (const { file, settings } of LINTS_OF_THE_CALL) {
  test(`a call of postMessage with one argument in ${file} is not reported under ${settings === settingsOfCodeChecks ? "the settings of code-checks" : "settings that extend them"}`, () => {
    const target = join(sampleFolder, file);
    writeFileSync(target, CALL_WITH_ONE_ARGUMENT);
    assert.deepEqual(reportsOfUnicorn(target, settings), []);
  });
}

const SEVERITIES_THAT_TURN_OFF = new Set<unknown>(["off", "allow", 0]);

const rulesAsWritten = z.object({ rules: z.record(z.string(), z.unknown()) });

test("oxlintrc.json turns off the rule on the target origin of postMessage and no other rule", () => {
  const { rules } = rulesAsWritten.parse(
    JSON.parse(readFileSync(settingsOfCodeChecks, "utf8")),
  );
  assert.deepEqual(
    Object.entries(rules)
      .filter(([, written]) =>
        SEVERITIES_THAT_TURN_OFF.has(
          Array.isArray(written) ? written[0] : written,
        ),
      )
      .map(([name]) => name),
    ["unicorn/require-post-message-target-origin"],
  );
});

test("another rule of the category suspicious still reports under the settings of code-checks", () => {
  const target = join(sampleFolder, "shadow.ts");
  writeFileSync(
    target,
    [
      "export const count = 1;",
      "export function next() {",
      "  const count = 2;",
      "  return count;",
      "}",
      "",
    ].join("\n"),
  );
  assert.deepEqual(
    reportsOfTheLint(target, settingsOfCodeChecks).filter(
      ({ code }) => code === "eslint(no-shadow)",
    ),
    [{ code: "eslint(no-shadow)", line: 3 }],
  );
});

const SETTINGS_THAT_THE_TOOLS_FIND = [".oxlintrc.json", ".oxfmtrc.json"];

const { scripts } = z
  .object({
    scripts: z.object({
      lint: z.string(),
      format: z.string(),
      "format:check": z.string(),
    }),
  })
  .parse(
    JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ),
  );

test("the lint and the format of code-checks name their settings, and code-checks holds no settings that Oxlint or Oxfmt find by themselves in a checkout that holds it", () => {
  assert.deepEqual(
    {
      lint: scripts.lint,
      format: scripts.format,
      formatCheck: scripts["format:check"],
      found: SETTINGS_THAT_THE_TOOLS_FIND.filter((file) =>
        existsSync(new URL(`../${file}`, import.meta.url)),
      ),
    },
    {
      lint: "oxlint --deny-warnings --config oxlintrc.own.json",
      format: "oxfmt --config oxfmtrc.json",
      formatCheck: "oxfmt --check --config oxfmtrc.json",
      found: [],
    },
  );
});
