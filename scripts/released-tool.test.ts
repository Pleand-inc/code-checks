import assert from "node:assert/strict";
import { accessSync, appendFileSync, constants, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  folderOfATest,
  withVariables,
} from "code-checks/scripts/ledger-of-a-test";
import { programOfTheReleasedTool } from "code-checks/scripts/released-tool";
import {
  addressIn,
  archiveOfThisMachine,
  computerWith,
  COUNTER,
  MIXER,
  placeIn,
  releaseIn,
  repositoryThatNames,
  runAReleasedTool,
  runOf,
  systemOfThisMachine,
} from "code-checks/scripts/released-tools-of-a-test";

function messageOfTheRefusal(work: () => string) {
  try {
    return `it gave ${work()}`;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

test("the function gives the path of the program in the cache folder at once, and the file at that path can be executed", () => {
  const origin = folderOfATest("origin");
  const entry = releaseIn(origin, COUNTER, { counter: "echo ran" });
  const { cache, variables } = computerWith(origin);
  const root = repositoryThatNames({ counter: entry });
  const program = withVariables(variables, () =>
    programOfTheReleasedTool(root, COUNTER.tool),
  );
  assert.equal(program, placeIn(cache, COUNTER.tool, entry));
  accessSync(program, constants.X_OK);
});

test("a file that does not fit, a download that fails, an archive with another checksum, an archive without the program and a name that the file does not hold each make the function throw the message that the script prints", () => {
  const origin = folderOfATest("origin");
  const { variables } = computerWith(origin);
  const counter = releaseIn(origin, COUNTER, { counter: "echo ran" });
  const mixer = releaseIn(origin, MIXER, { mixer: "echo mixed" });
  const other = releaseIn(
    origin,
    { ...COUNTER, version: "1.1.0" },
    { other: "echo other" },
  );
  rmSync(join(origin, archiveOfThisMachine(COUNTER)));
  appendFileSync(join(origin, archiveOfThisMachine(MIXER)), "x");
  const cases = [
    {
      tools: { counter: { ...counter, version: "1.0" } },
      tool: "counter",
      says: "version: is not three numbers",
    },
    {
      tools: { counter },
      tool: "counter",
      says: addressIn(origin, archiveOfThisMachine(COUNTER)),
    },
    {
      tools: { mixer },
      tool: "mixer",
      says: mixer.sha256[systemOfThisMachine] ?? "no checksum",
    },
    {
      tools: { counter: other },
      tool: "counter",
      says: "the archive holds no file counter",
    },
    {
      tools: { counter, mixer },
      tool: "other",
      says: "counter, mixer",
    },
  ];
  for (const { tools, tool, says } of cases) {
    const root = repositoryThatNames(tools);
    const message = messageOfTheRefusal(() =>
      withVariables(variables, () => programOfTheReleasedTool(root, tool)),
    );
    assert.ok(message.includes(says), message);
    const run = runOf([runAReleasedTool, tool], { folder: root, variables });
    assert.equal(run.stderr, `${message}\n`);
  }
});
