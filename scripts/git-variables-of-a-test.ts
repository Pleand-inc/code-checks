import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";

import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  gitOfATestIn,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const NAME_THAT_A_PERSON_SETS_TOO = "GIT_CONFIG_COUNT";

const NAMES_THAT_GIT_DOES_NOT_LIST = [
  "GIT_NAMESPACE",
  "GIT_ATTR_SOURCE",
  "GIT_LITERAL_PATHSPECS",
  "GIT_GLOB_PATHSPECS",
  "GIT_NOGLOB_PATHSPECS",
  "GIT_ICASE_PATHSPECS",
  "GIT_QUARANTINE_PATH",
  "GIT_OBJECT_STORAGE_FORMAT",
  "GIT_REF_STORAGE_FORMAT",
  "GIT_REFERENCE_BACKEND",
];

export function namesOfTheVariablesOfACommandOfGit() {
  const listed = spawnSync("git", ["rev-parse", "--local-env-vars"], {
    encoding: "utf8",
    env: variablesWithoutThoseOfACommandOfGit(),
  }).stdout.split("\n");
  return [
    ...listed.filter(
      (name) => name !== "" && name !== NAME_THAT_A_PERSON_SETS_TOO,
    ),
    ...NAMES_THAT_GIT_DOES_NOT_LIST,
  ];
}

export function variablesOfACommandOfGit() {
  return Object.fromEntries(
    namesOfTheVariablesOfACommandOfGit().map((name) => [name, "1"]),
  );
}

export function variablesThatNameAnotherRepository() {
  const other = repositoryOfGitWith({ "other.txt": "" });
  gitOfATestIn(other, ["add", "-A"]);
  const folder = { GIT_DIR: join(other, ".git") };
  const files = { GIT_WORK_TREE: other };
  const index = { GIT_INDEX_FILE: join(other, ".git", "index") };
  return [folder, files, index, { ...folder, ...files, ...index }];
}

export function optionThatIgnores(name: string) {
  const file = join(folderOfATest("ignored"), "names");
  writeFileSync(file, `${name}\n`);
  return { key: "core.excludesFile", value: file };
}

export function settingsForEachCommandThatIgnore(name: string) {
  const { key, value } = optionThatIgnores(name);
  const settings = join(folderOfATest("settings"), "config");
  writeFileSync(settings, `[core]\n\texcludesFile = ${value}\n`);
  const inAFile = { GIT_CONFIG_GLOBAL: settings };
  const inVariables = {
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: key,
    GIT_CONFIG_VALUE_0: value,
  };
  return [inAFile, inVariables];
}

export function placeOf(program: string) {
  return spawnSync("/bin/sh", ["-c", `command -v ${program}`], {
    encoding: "utf8",
  }).stdout.trim();
}

export function programsThatWriteDownTheirVariables(names: string[]) {
  const records = folderOfATest("records");
  const folders = names.map((name) =>
    dirname(
      programNamed(
        name,
        [
          String.raw`env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p' >> '${join(records, name)}'`,
          `exec '${placeOf(name)}' "$@"`,
        ].join("\n"),
      ),
    ),
  );
  const ofACommandOfGit = new Set(namesOfTheVariablesOfACommandOfGit());
  function variablesGivenTo(name: string) {
    const written = readFileSync(join(records, name), "utf8").split("\n");
    return written.filter((variable) => ofACommandOfGit.has(variable));
  }
  return {
    path: [...folders, process.env.PATH].join(delimiter),
    writtenDown: () =>
      Object.fromEntries(
        names
          .filter((name) => existsSync(join(records, name)))
          .map((name) => [name, Array.from(new Set(variablesGivenTo(name)))]),
      ),
  };
}
