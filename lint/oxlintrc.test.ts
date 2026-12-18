import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { listingOfTheLint } from "code-checks/scripts/lint-of-a-test";
import * as z from "zod";

const RULES_OF_THE_PLUGIN = [
  "no-comments",
  "no-environment-of-its-own",
  "no-initialized-variable-type",
  "no-intersection-type",
  "no-literal-union-in-a-parameter",
  "no-pnpm-in-a-test",
  "no-return-type",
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
      lint: "oxlint --deny-warnings --config oxlintrc.json",
      format: "oxfmt --config oxfmtrc.json",
      formatCheck: "oxfmt --check --config oxfmtrc.json",
      found: [],
    },
  );
});
