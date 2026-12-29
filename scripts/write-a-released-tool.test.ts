import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { folderOfATest } from "code-checks/scripts/ledger-of-a-test";
import {
  addressIn,
  computerWith,
  COUNTER,
  MIXER,
  pathInTheOrigin,
  releaseIn,
  repositoryThatNames,
  runAReleasedTool,
  runOf,
  sumsOf,
  SYSTEMS_OF_A_RELEASE,
  textOfTheTools,
  writeAReleasedTool,
} from "code-checks/scripts/released-tools-of-a-test";
import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

const WORDS_THAT_NAME_THE_COUNTER = [
  COUNTER.tool,
  "--repository",
  COUNTER.repository,
  "--version",
  COUNTER.version,
];

const WRITES_THE_COUNTER = [writeAReleasedTool, ...WORDS_THAT_NAME_THE_COUNTER];

const PRINTS_THAT_IT_RAN = { counter: "echo ran" };

function toolsWrittenIn(root: string) {
  return readFileSync(join(root, "released-tools.json"), "utf8");
}

test("in a repository without released-tools.json, the script ends with 0 and the file holds the one entry with the repository, the version and the four checksums of the release", () => {
  const origin = folderOfATest("origin");
  const entry = releaseIn(origin, COUNTER, PRINTS_THAT_IT_RAN);
  const root = repositoryOfGitWith({});
  const run = runOf(WRITES_THE_COUNTER, {
    folder: root,
    variables: computerWith(origin).variables,
  });
  assert.deepEqual(run, { status: 0, signal: null, stdout: "", stderr: "" });
  assert.equal(toolsWrittenIn(root), textOfTheTools({ counter: entry }));
});

test("a later version replaces the entry of its tool, and the entry of the other tool is as it was", () => {
  const origin = folderOfATest("origin");
  const earlier = releaseIn(origin, COUNTER, PRINTS_THAT_IT_RAN);
  const mixer = releaseIn(origin, MIXER, { mixer: "echo mixed" });
  const later = releaseIn(
    origin,
    { ...COUNTER, version: "1.10.0" },
    { counter: "echo later" },
  );
  const root = repositoryThatNames({ counter: earlier, mixer });
  const run = runOf([...WRITES_THE_COUNTER.slice(0, -1), "1.10.0"], {
    folder: root,
    variables: computerWith(origin).variables,
  });
  assert.equal(run.status, 0);
  assert.equal(toolsWrittenIn(root), textOfTheTools({ counter: later, mixer }));
});

test("the entry that the script wrote of a tool whose name and repository were made up for the run is run by run-a-released-tool.ts", () => {
  const origin = folderOfATest("origin");
  const tool = `tool-${randomUUID()}`;
  const repository = `owner-${randomUUID()}/${tool}`;
  releaseIn(
    origin,
    { tool, repository, version: "0.3.12" },
    {
      [tool]: "echo ran",
    },
  );
  const more = {
    folder: repositoryOfGitWith({}),
    variables: computerWith(origin).variables,
  };
  const written = runOf(
    [
      writeAReleasedTool,
      tool,
      "--repository",
      repository,
      "--version",
      "0.3.12",
    ],
    more,
  );
  assert.equal(written.status, 0);
  assert.equal(runOf([runAReleasedTool, tool], more).stdout, "ran\n");
});

test("the address of the checksums begins with what RELEASED_TOOLS_ORIGIN names, and with https://github.com where it is not set", () => {
  const { variables, addressesAskedFor } = computerWith(
    folderOfATest("origin"),
    { curl: "exit 22" },
  );
  const folder = repositoryOfGitWith({});
  for (const origin of ["https://mirror.example/github", undefined]) {
    runOf(WRITES_THE_COUNTER, {
      folder,
      variables: { ...variables, RELEASED_TOOLS_ORIGIN: origin },
    });
  }
  const path = pathInTheOrigin(COUNTER, "SHA256SUMS");
  assert.deepEqual(addressesAskedFor(), [
    `https://mirror.example/github/${path}`,
    `https://github.com/${path}`,
  ]);
});

test("a release whose SHA256SUMS lacks one of the four archives, whichever it is, ends the script with 1 and the name of that archive, and released-tools.json is as it was", () => {
  const origin = folderOfATest("origin");
  const { variables } = computerWith(origin);
  const entry = releaseIn(origin, COUNTER, PRINTS_THAT_IT_RAN);
  const root = repositoryThatNames({ counter: entry });
  const before = toolsWrittenIn(root);
  for (const system of SYSTEMS_OF_A_RELEASE) {
    const others = Object.entries(entry.sha256).filter(
      ([other]) => other !== system,
    );
    writeFileSync(
      join(origin, pathInTheOrigin(COUNTER, "SHA256SUMS")),
      sumsOf(Object.fromEntries(others), COUNTER.tool),
    );
    const run = runOf(WRITES_THE_COUNTER, { folder: root, variables });
    assert.equal(run.status, 1);
    assert.deepEqual(run.stderr.match(/counter-\w+-\w+\.tar\.gz/g), [
      `counter-${system}.tar.gz`,
    ]);
    assert.equal(toolsWrittenIn(root), before);
  }
});

test("a version without a file at the address of SHA256SUMS ends the script with 1 and the address, and released-tools.json is as it was, also where there is none", () => {
  const origin = folderOfATest("origin");
  const { variables } = computerWith(origin);
  const mixer = releaseIn(origin, MIXER, { mixer: "echo mixed" });
  const root = repositoryThatNames({ mixer });
  const without = repositoryOfGitWith({});
  const before = toolsWrittenIn(root);
  for (const folder of [root, without]) {
    const run = runOf(WRITES_THE_COUNTER, { folder, variables });
    assert.equal(run.status, 1);
    assert.ok(
      run.stderr.includes(
        addressIn(origin, pathInTheOrigin(COUNTER, "SHA256SUMS")),
      ),
      run.stderr,
    );
  }
  assert.equal(toolsWrittenIn(root), before);
  assert.equal(existsSync(join(without, "released-tools.json")), false);
});

test("the script without the name of a tool, without --version, without --repository, with the version 1.0, with a repository without a slash, with two tools or with an option of another name ends with 2, prints how it is called and asks for no address", () => {
  const { variables, addressesAskedFor } = computerWith(
    folderOfATest("origin"),
  );
  const folder = repositoryOfGitWith({});
  const [tool, ...named] = WORDS_THAT_NAME_THE_COUNTER;
  const repository = ["--repository", COUNTER.repository];
  const version = ["--version", COUNTER.version];
  for (const words of [
    named,
    [tool, ...repository],
    [tool, ...version],
    [tool, ...repository, "--version", "1.0"],
    [tool, "--repository", "counter", ...version],
    [tool, "mixer", ...named],
    [tool, ...named, "--force"],
  ]) {
    const run = runOf([writeAReleasedTool, ...words], { folder, variables });
    assert.deepEqual(
      { status: run.status, stdout: run.stdout },
      { status: 2, stdout: "" },
    );
    assert.match(run.stderr, /^usage: write-a-released-tool\.ts <tool> /);
  }
  assert.deepEqual(addressesAskedFor(), []);
});

test("a file that holds an entry of another tool with a version of two numbers ends the script with 1, is named with its fault, stays as it was, and no address is asked for", () => {
  const origin = folderOfATest("origin");
  const { variables, addressesAskedFor } = computerWith(origin);
  const entry = releaseIn(origin, COUNTER, PRINTS_THAT_IT_RAN);
  const root = repositoryThatNames({ mixer: { ...entry, version: "2.10" } });
  const before = toolsWrittenIn(root);
  const run = runOf(WRITES_THE_COUNTER, { folder: root, variables });
  assert.equal(run.status, 1);
  assert.match(
    run.stderr,
    /^released-tools\.json: mixer: version: is not three numbers/,
  );
  assert.equal(toolsWrittenIn(root), before);
  assert.deepEqual(addressesAskedFor(), []);
});
