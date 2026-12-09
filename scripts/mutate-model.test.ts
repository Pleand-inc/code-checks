import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { copyOfCodeChecksWith } from "code-checks/scripts/repository-of-a-test";

const script = fileURLToPath(new URL("mutate-model.ts", import.meta.url));

const counter = `module counter {
  var count: int

  action init = count' = 0

  action raise = all {
    count < 2,
    count >=
      0,
    count' = count + 1,
  }

  action step = any {
    raise,
  }
}
`;

const testOfRaising = `
module counterRaises {
  import counter.*

  run raisesTest = init.then(raise).expect(count == 1)
}
`;

const testOfStopping = `
module counterStops {
  import counter.*

  run stopsAtTwoTest = init.then(raise).then(raise).then(raise.fail())
}
`;

const testThatFails = `
module counterFails {
  import counter.*

  run raisesByTwoTest = init.then(raise).expect(count == 2)
}
`;

function newFolder() {
  return mkdtempSync(join(tmpdir(), "code-checks-mutate-model-"));
}

function modelFileWith(text: string) {
  const file = join(newFolder(), "counter.qnt");
  writeFileSync(file, text);
  return file;
}

function mutateModel(args: string[]) {
  const temporaryFolder = newFolder();
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, TMPDIR: temporaryFolder },
  });
  return {
    status: result.status,
    printed: result.stdout.split("\n").filter((line) => line !== ""),
    firstLineOfError: result.stderr.split("\n")[0],
    leftInTemporaryFolder: readdirSync(temporaryFolder),
  };
}

test("prints one line for each mutant that passes the tests of every module, counts as killed a mutant that one module fails and apart a mutant that Quint rejects, exits with 0, and leaves the model and the temporary folder as they were", () => {
  const text = counter + testOfRaising + testOfStopping;
  const file = modelFileWith(text);

  assert.deepEqual(
    [mutateModel([file]), readFileSync(file, "utf8")],
    [
      {
        status: 0,
        printed: [
          `survived ${file}:8 count >= 0 -> true`,
          `survived ${file}:14 raise -> all { false, raise }`,
          "1 killed, 2 survived, 1 rejected by Quint, of 4 mutants",
        ],
        firstLineOfError: "",
        leftInTemporaryFolder: [],
      },
      text,
    ],
  );
});

const codeChecks = fileURLToPath(new URL("..", import.meta.url));

const RECORDS_ITS_START_AND_ITS_END = `#!/bin/sh
echo start >> "$RUNS_OF_QUINT"
"$QUINT_OF_CODE_CHECKS" "$@"
status=$?
echo end >> "$RUNS_OF_QUINT"
exit $status
`;

test("judges the mutants of a model with one quint at a time: no run of quint starts before the one before it ended", () => {
  const runs = join(newFolder(), "runs");
  const file = modelFileWith(counter + testOfRaising + testOfStopping);
  const copy = copyOfCodeChecksWith({ quint: RECORDS_ITS_START_AND_ITS_END });
  const result = spawnSync(
    process.execPath,
    [join(copy, "scripts", "mutate-model.ts"), file],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        RUNS_OF_QUINT: runs,
        QUINT_OF_CODE_CHECKS: join(codeChecks, "node_modules", ".bin", "quint"),
      },
    },
  );
  const recorded = readFileSync(runs, "utf8");
  assert.deepEqual(
    {
      lastLine: result.stdout.trim().split("\n").at(-1),
      overlapped: recorded.replaceAll("start\nend\n", ""),
      severalRuns: recorded.length > "start\nend\n".length * 4,
    },
    {
      lastLine: "1 killed, 2 survived, 1 rejected by Quint, of 4 mutants",
      overlapped: "",
      severalRuns: true,
    },
  );
});

test("exits with 2 and names the model when a test fails without a mutant", () => {
  const file = modelFileWith(counter + testThatFails);

  assert.deepEqual(mutateModel([file]), {
    status: 2,
    printed: [],
    firstLineOfError: `${file}: a test fails without a mutant`,
    leftInTemporaryFolder: [],
  });
});

test("exits with 2 and names the model when no module holds a test", () => {
  const file = modelFileWith(counter);

  assert.deepEqual(mutateModel([file]), {
    status: 2,
    printed: [],
    firstLineOfError: `${file}: no module holds a test`,
    leftInTemporaryFolder: [],
  });
});

test("exits with 2 and names the model when Quint does not parse it", () => {
  const file = modelFileWith("module counter {");

  assert.deepEqual(mutateModel([file]), {
    status: 2,
    printed: [],
    firstLineOfError: `${file}: quint does not parse it`,
    leftInTemporaryFolder: [],
  });
});

test("exits with 2 and prints the usage when no model is named", () => {
  assert.deepEqual(mutateModel([]), {
    status: 2,
    printed: [],
    firstLineOfError: "usage: pnpm run mutate:models <file of a Quint model>",
    leftInTemporaryFolder: [],
  });
});

test("the check starts the Quint that code-checks holds", () => {
  const started = join(newFolder(), "quint-started");
  const copy = copyOfCodeChecksWith({
    quint: `#!${process.execPath}\nrequire("node:fs").writeFileSync(${JSON.stringify(started)}, "");\nprocess.exit(1);\n`,
  });
  spawnSync(process.execPath, [
    join(copy, "scripts", "mutate-model.ts"),
    modelFileWith(counter),
  ]);
  assert.equal(existsSync(started), true);
});
