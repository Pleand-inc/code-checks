import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { listingOfTheLint } from "code-checks/scripts/lint-of-a-test";
import * as z from "zod";

const RULES_OF_THE_PLUGIN = [
  "no-comments",
  "no-environment-of-its-own",
  "no-initialized-variable-type",
  "no-intersection-type",
  "no-pnpm-in-a-test",
  "no-return-type",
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

test("the settings of code-checks itself turn on each rule of the plugin", () => {
  assert.deepEqual(
    rulesOfAPlugin(
      rulesOnUnder(
        fileURLToPath(new URL("../.oxlintrc.json", import.meta.url)),
      ),
      "code-checks",
    ),
    RULES_OF_THE_PLUGIN,
  );
});
