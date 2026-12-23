import assert from "node:assert/strict";
import { test } from "node:test";

import {
  namesOfTheVariablesOfACommandOfGit,
  variablesOfACommandOfGit,
} from "code-checks/scripts/git-variables-of-a-test";
import { withVariables } from "code-checks/scripts/ledger-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const VARIABLES_THAT_STAY = {
  GIT_CONFIG_GLOBAL: "/settings/of/a/person",
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "core.excludesFile",
  GIT_CONFIG_VALUE_0: "/names/that/are/ignored",
  GIT_EDITOR: "an-editor",
  A_VARIABLE_OF_A_TEST: "1",
};

test("each variable that git rev-parse --local-env-vars prints but GIT_CONFIG_COUNT, and each of the six that it does not print, is left out, and the settings of git for each command and every other variable stay", () => {
  const names = namesOfTheVariablesOfACommandOfGit();
  const kept = withVariables(
    { ...variablesOfACommandOfGit(), ...VARIABLES_THAT_STAY },
    () => variablesWithoutThoseOfACommandOfGit(),
  );
  assert.deepEqual(
    {
      ofACommandOfGit: names.filter((name) => kept[name] !== undefined),
      others: Object.fromEntries(
        Object.keys(VARIABLES_THAT_STAY).map((name) => [name, kept[name]]),
      ),
    },
    { ofACommandOfGit: [], others: VARIABLES_THAT_STAY },
  );
});
