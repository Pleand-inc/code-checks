import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import {
  namesOfTheVariablesOfACommandOfGit,
  programsThatWriteDownTheirVariables,
  settingsForEachCommandThatIgnore,
  variablesOfACommandOfGit,
  variablesThatNameAnotherRepository,
} from "code-checks/scripts/git-variables-of-a-test";
import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

function outputWith(variables: NodeJS.ProcessEnv, words: string[]) {
  const given = Object.entries(variables).map(
    ([name, value]) => `${name}=${value}` as const,
  );
  return spawnSync("env", [...given, "git", ...words], {
    cwd: repositoryOfGitWith({ "new.txt": "" }),
    encoding: "utf8",
    env: variablesWithoutThoseOfACommandOfGit(),
  }).stdout;
}

test("the variables of a command of git hold one that git lists and one that it does not, and not the one that a person sets too", () => {
  const names = namesOfTheVariablesOfACommandOfGit();
  assert.deepEqual(
    ["GIT_DIR", "GIT_NAMESPACE", "GIT_CONFIG_COUNT"].map((name) =>
      names.includes(name),
    ),
    [true, true, false],
  );
});

test("a program that writes down its variables gives the name of each variable of a command of git that it got, and starts the real one, and one that is not started gives nothing", () => {
  const { path, writtenDown } = programsThatWriteDownTheirVariables([
    "git",
    "cargo",
  ]);
  const version = outputWith({ PATH: path, GIT_PREFIX: "config/" }, [
    "--version",
  ]);
  assert.deepEqual(
    { started: version.startsWith("git version"), writtenDown: writtenDown() },
    { started: true, writtenDown: { git: ["GIT_PREFIX"] } },
  );
});

test("each variable of a command of git has a value, so that a program that gets it writes it down", () => {
  const { path, writtenDown } = programsThatWriteDownTheirVariables(["git"]);
  outputWith({ ...variablesOfACommandOfGit(), PATH: path }, ["--version"]);
  assert.deepEqual(
    writtenDown().git?.toSorted(),
    namesOfTheVariablesOfACommandOfGit().toSorted(),
  );
});

test("the variables that name another repository are its folder, its files and its index, and the three together, with which git lists the file of that one", () => {
  const others = variablesThatNameAnotherRepository();
  assert.deepEqual(
    {
      names: others.map((variables) => Object.keys(variables)),
      listed: outputWith({ ...others.at(-1) }, ["ls-files"]),
    },
    {
      names: [
        ["GIT_DIR"],
        ["GIT_WORK_TREE"],
        ["GIT_INDEX_FILE"],
        ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"],
      ],
      listed: "other.txt\n",
    },
  );
});

test("the settings of git for each command that ignore a name keep git from listing a file of that name", () => {
  const words = ["ls-files", "--others", "--exclude-standard"];
  assert.deepEqual(
    [{}, ...settingsForEachCommandThatIgnore("new.txt")].map((variables) =>
      outputWith(variables, words),
    ),
    ["new.txt\n", "", ""],
  );
});
