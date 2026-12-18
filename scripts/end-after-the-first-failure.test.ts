import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

const moduleOfTheRun = fileURLToPath(
  new URL("end-after-the-first-failure.ts", import.meta.url),
);

const NOTES = "notes.txt";

const REASON_OF_A_LATER_TEST = "an earlier test of this file failed";

const START_OF_A_FILE = `import { appendFileSync } from "node:fs";
import { after, suite, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
const note = (text) => appendFileSync("${NOTES}", text + "\\n");
const fail = () => { throw new Error("a fault"); };
`;

function notesIn(root: string) {
  const file = join(root, NOTES);
  return existsSync(file)
    ? readFileSync(file, "utf8").trimEnd().split("\n")
    : [];
}

function runOf(files: Record<string, string>) {
  const root = repositoryOfGitWith({
    "package.json": '{ "type": "module" }\n',
    ...Object.fromEntries(
      Object.entries(files).map(([file, tests]) => [
        file,
        `${START_OF_A_FILE}${tests}`,
      ]),
    ),
  });
  const run = spawnSync(
    process.execPath,
    [
      "--test",
      "--test-reporter=tap",
      "--import",
      moduleOfTheRun,
      ...Object.keys(files),
    ],
    {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    },
  );
  return {
    status: run.status,
    notes: notesIn(root),
    failed: Array.from(
      run.stdout.matchAll(
        /^\s*not ok \d+ - (?<name>.+)$[^]*?^\s*error: '(?<reason>.+)'$/gm,
      ),
      ([, name, reason]) => `${name}: ${reason}`,
    ),
  };
}

test("two tests after a failed one fail without running their bodies, and the run ends with 1", () => {
  assert.deepEqual(
    runOf({
      "a.test.ts": `test("one", fail);
test("two", () => note("two"));
test("three", () => note("three"));
`,
    }),
    {
      status: 1,
      notes: [],
      failed: [
        "one: a fault",
        `two: ${REASON_OF_A_LATER_TEST}`,
        `three: ${REASON_OF_A_LATER_TEST}`,
      ],
    },
  );
});

test("the tests of a file that all pass run, and the run ends with 0", () => {
  assert.deepEqual(
    runOf({
      "a.test.ts": `test("one", () => note("one"));
test("two", () => note("two"));
`,
    }),
    { status: 0, notes: ["one", "two"], failed: [] },
  );
});

test("a test after a skipped one and one that fails as expected runs, and the run ends with 0", () => {
  assert.deepEqual(
    runOf({
      "a.test.ts": `test("skipped", { skip: true }, fail);
test("expected to fail", { expectFailure: true }, fail);
test("after them", () => note("after them"));
`,
    }),
    { status: 0, notes: ["after them"], failed: [] },
  );
});

test("the tests of a file run when a test of another file failed", () => {
  const { status, notes } = runOf({
    "a.test.ts": `test("one", fail);
test("two", () => note("two of a"));
`,
    "b.test.ts": `test("one", () => note("one of b"));
test("two", () => note("two of b"));
`,
  });
  assert.equal(status, 1);
  assert.deepEqual(notes, ["one of b", "two of b"]);
});

test("the body of a later test that would go on does not begin after a failure", () => {
  assert.deepEqual(
    runOf({
      "a.test.ts": `test("one", fail);
test("goes on", async () => { note("began"); await wait(5000); });
`,
    }),
    {
      status: 1,
      notes: [],
      failed: ["one: a fault", `goes on: ${REASON_OF_A_LATER_TEST}`],
    },
  );
});

test("what a failed test and its file registered to run after them runs", () => {
  assert.deepEqual(
    runOf({
      "a.test.ts": `after(() => note("after the file"));
test("one", (context) => { context.after(() => note("after the test")); fail(); });
test("two", () => note("two"));
`,
    }),
    {
      status: 1,
      notes: ["after the test", "after the file"],
      failed: ["one: a fault", `two: ${REASON_OF_A_LATER_TEST}`],
    },
  );
});

test("a test that still runs when another fails goes on to its end and to what it registered, and a test that begins later does not run", () => {
  const { status, notes } = runOf({
    "a.test.ts": `suite("at once", { concurrency: 2 }, () => {
  test("goes on", async (context) => {
    context.after(() => note("after the test"));
    await wait(300);
    note("the rest of the test");
  });
  test("fails", fail);
  test("begins later", () => note("begins later"));
});
`,
  });
  assert.equal(status, 1);
  assert.deepEqual(notes, ["the rest of the test", "after the test"]);
});

for (const [what, todo] of [
  ["that is declared as todo", `test("one", { todo: true }, fail);`],
  [
    "that says so in its body",
    `test("one", (context) => { context.todo(); fail(); });`,
  ],
] as const) {
  test(`a test after a failed todo test ${what} runs, and the run ends with 0`, () => {
    const { status, notes } = runOf({
      "a.test.ts": `${todo}
test("two", () => note("two"));
`,
    });
    assert.equal(status, 0);
    assert.deepEqual(notes, ["two"]);
  });
}

for (const [what, start] of [
  ["holds a todo test", `test("later", { todo: true });`],
  ["holds TODO in a string and no todo test", `note("TODO");`],
] as const) {
  test(`a file that ${what} runs the tests after a failed one, and the run ends with 1`, () => {
    const { status, notes } = runOf({
      "a.test.ts": `${start}
test("one", fail);
test("two", () => note("two"));
`,
    });
    assert.equal(status, 1);
    assert.equal(notes.at(-1), "two");
  });
}
