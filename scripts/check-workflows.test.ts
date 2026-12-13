import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

const codeChecks = join(import.meta.dirname, "..");

const check = join(import.meta.dirname, "check-workflows.ts");

const SCRIPT_OF_THE_CHECK = join("scripts", "check-workflows.ts");

const FILES_OF_THE_CHECK = [
  "package.json",
  SCRIPT_OF_THE_CHECK,
  join("scripts", "workflow-faults.ts"),
];

const NOT_A_WORKFLOW = "not a workflow that the check can read";

function workflowWithTheJob(name: string, runner: string) {
  return `on: pull_request\njobs:\n  ${name}:\n    runs-on: ${runner}\n`;
}

function notAllowed(runner: string) {
  return `the runner ${runner} is not one that the repository allows: ubuntu-slim`;
}

const ON_MACOS = workflowWithTheJob("check", "macos-latest");

const CHECK_IS_ON_MACOS = `check: ${notAllowed("macos-latest")}`;

const SAVES_A_CACHE =
  "the step of actions/cache@v5 saves a cache, and no push starts the workflow";

const NOT_ONE_LABEL = "its runner is not one label that the check can read";

const BROKEN = "jobs: [";

function workflowWhoseJobSavesACache(name: string) {
  return `${workflowWithTheJob(name, "ubuntu-slim")}    steps:\n      - uses: actions/cache@v5\n`;
}

const RUNNER_IS_A_LIST = workflowWithTheJob("test", "[self-hosted, linux]");

function startedIn(root: string, words: string[]) {
  const run = spawnSync(process.execPath, words, {
    cwd: root,
    encoding: "utf8",
  });
  return { status: run.status, printed: run.stdout, usage: run.stderr };
}

function checkOf(files: Record<string, string>) {
  return startedIn(repositoryOfGitWith(files), [
    check,
    "--runner",
    "ubuntu-slim",
  ]);
}

test("the check names the job of a file that ends with .yml and of one that ends with .yaml", () => {
  assert.deepEqual(
    checkOf({
      ".github/workflows/one.yml": ON_MACOS,
      ".github/workflows/two.yaml": ON_MACOS,
    }).printed,
    `.github/workflows/one.yml: ${CHECK_IS_ON_MACOS}\n.github/workflows/two.yaml: ${CHECK_IS_ON_MACOS}\n`,
  );
});

test("the check that a repository holds in a folder code-checks, which has a workflow of its own with a fault, reads the workflows of the repository it is started in", () => {
  const root = repositoryOfGitWith({
    ".github/workflows/check.yml": workflowWithTheJob("check", "ubuntu-slim"),
    "code-checks/.github/workflows/check.yml": ON_MACOS,
  });
  for (const file of FILES_OF_THE_CHECK) {
    cpSync(join(codeChecks, file), join(root, "code-checks", file));
  }
  symlinkSync(
    join(codeChecks, "node_modules"),
    join(root, "code-checks", "node_modules"),
  );
  assert.deepEqual(
    startedIn(root, [
      join("code-checks", SCRIPT_OF_THE_CHECK),
      "--runner",
      "ubuntu-slim",
    ]),
    { status: 0, printed: "", usage: "" },
  );
});

test("the check reads no file of another ending and no file of a folder under the folder of workflows", () => {
  assert.deepEqual(
    checkOf({
      ".github/workflows/notes.txt": ON_MACOS,
      ".github/workflows/drafts/old.yml": ON_MACOS,
    }),
    { status: 0, printed: "", usage: "" },
  );
});

test("the check ends with 0 and prints nothing in a repository without a folder of workflows", () => {
  assert.deepEqual(checkOf({ "README.md": "text\n" }), {
    status: 0,
    printed: "",
    usage: "",
  });
});

test("the check started without a runner ends with 2, prints how it is used on the standard error, and names no job and no file", () => {
  const run = startedIn(
    repositoryOfGitWith({
      ".github/workflows/check.yml": ON_MACOS,
      ".github/workflows/broken.yml": BROKEN,
    }),
    [check],
  );
  assert.deepEqual(
    { status: run.status, printed: run.printed },
    { status: 2, printed: "" },
  );
  assert.match(run.usage, /^usage: check-workflows\.ts --runner <label>/);
});

test("the check prints the fault of each file on a line that starts with the path of the file, and with the name of the job when the fault is of a job, in the order of the names of the files and not of the kinds of fault, and ends with 1", () => {
  assert.deepEqual(
    checkOf({
      ".github/workflows/e.yml": RUNNER_IS_A_LIST,
      ".github/workflows/d.yml": BROKEN,
      ".github/workflows/c.yml": workflowWhoseJobSavesACache("pack"),
      ".github/workflows/b.yml": workflowWithTheJob("build", "macos-latest"),
      ".github/workflows/a.yml": workflowWhoseJobSavesACache("check"),
    }),
    {
      status: 1,
      printed: [
        `.github/workflows/a.yml: check: ${SAVES_A_CACHE}`,
        `.github/workflows/b.yml: build: ${notAllowed("macos-latest")}`,
        `.github/workflows/c.yml: pack: ${SAVES_A_CACHE}`,
        `.github/workflows/d.yml: ${NOT_A_WORKFLOW}`,
        `.github/workflows/e.yml: test: ${NOT_ONE_LABEL}`,
        "",
      ].join("\n"),
      usage: "",
    },
  );
});

test("the check ends with 1 on one fault alone, whichever kind it is of", () => {
  assert.deepEqual(
    [
      ON_MACOS,
      RUNNER_IS_A_LIST,
      workflowWhoseJobSavesACache("check"),
      BROKEN,
    ].map(
      (workflow) => checkOf({ ".github/workflows/check.yml": workflow }).status,
    ),
    [1, 1, 1, 1],
  );
});

test("the check prints nothing and ends with 0 on a workflow without a fault", () => {
  assert.deepEqual(
    checkOf({
      ".github/workflows/check.yml": `${workflowWithTheJob("check", "ubuntu-slim")}    steps:\n      - run: pnpm test\n`,
    }),
    { status: 0, printed: "", usage: "" },
  );
});

test("the check names a file that is not a workflow on a line with its path and no job, and still names the job of the workflow beside it", () => {
  assert.deepEqual(
    checkOf({
      ".github/workflows/broken.yml": BROKEN,
      ".github/workflows/check.yml": ON_MACOS,
    }).printed,
    `.github/workflows/broken.yml: ${NOT_A_WORKFLOW}\n.github/workflows/check.yml: ${CHECK_IS_ON_MACOS}\n`,
  );
});
