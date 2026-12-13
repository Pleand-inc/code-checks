import assert from "node:assert/strict";
import { test } from "node:test";

import { faultsOfTheWorkflow } from "code-checks/scripts/workflow-faults";

const SLIM_AND_ARM = ["ubuntu-slim", "ubuntu-24.04-arm"];

const NOT_A_WORKFLOW = "not a workflow that the check can read";

const NOT_A_JOB = "not a job that the check can read";

const NOT_ONE_LABEL = "its runner is not one label that the check can read";

const STEP_OF_THE_CACHE = "      - uses: actions/cache@v5\n";

function savesACache(action: string) {
  return `check: the step of ${action} saves a cache, and no push starts the workflow`;
}

function workflowOfOneJob(on: string, steps: string) {
  return `${on}jobs:\n  check:\n    runs-on: ubuntu-slim\n    steps:\n${steps}`;
}

function faultsOfOneJob(on: string, steps: string) {
  return faultsOfTheWorkflow(workflowOfOneJob(on, steps), SLIM_AND_ARM);
}

test("jobs on the two runners that are allowed have no fault", () => {
  assert.deepEqual(
    faultsOfTheWorkflow(
      "on: pull_request\njobs:\n  check:\n    runs-on: ubuntu-slim\n  build:\n    runs-on: ubuntu-24.04-arm\n",
      SLIM_AND_ARM,
    ),
    [],
  );
});

test("each job on another runner is named with its label and with every label that is allowed", () => {
  assert.deepEqual(
    faultsOfTheWorkflow(
      "on: pull_request\njobs:\n  check:\n    runs-on: ubuntu-slim\n  build:\n    runs-on: macos-latest\n  pack:\n    runs-on: windows-latest\n",
      SLIM_AND_ARM,
    ),
    [
      "build: the runner macos-latest is not one that the repository allows: ubuntu-slim, ubuntu-24.04-arm",
      "pack: the runner windows-latest is not one that the repository allows: ubuntu-slim, ubuntu-24.04-arm",
    ],
  );
});

test("the faults of one workflow stand in the order of its jobs, and for a job its runner before its steps in their order", () => {
  assert.deepEqual(
    faultsOfTheWorkflow(
      [
        "on: pull_request",
        "jobs:",
        "  check:",
        "    runs-on: macos-latest",
        "    steps:",
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          cache: pnpm",
        "      - uses: actions/cache@v5",
        "  build:",
        "    runs-on: [self-hosted, linux]",
        "",
      ].join("\n"),
      ["ubuntu-slim"],
    ),
    [
      "check: the runner macos-latest is not one that the repository allows: ubuntu-slim",
      savesACache("actions/setup-node@v6"),
      savesACache("actions/cache@v5"),
      `build: ${NOT_ONE_LABEL}`,
    ],
  );
});

test("a job whose runner is a list, a mapping or an expression, and a job without a runner, are each named as one whose runner the check cannot read", () => {
  assert.deepEqual(
    faultsOfTheWorkflow(
      [
        "on: pull_request",
        "jobs:",
        "  listed:",
        "    runs-on: [self-hosted, linux]",
        "  grouped:",
        "    runs-on:",
        "      group: large",
        "  chosen:",
        "    runs-on: ${{ matrix.os }}",
        "  called:",
        "    uses: ./.github/workflows/other.yml",
        "",
      ].join("\n"),
      ["ubuntu-slim"],
    ),
    [
      `listed: ${NOT_ONE_LABEL}`,
      `grouped: ${NOT_ONE_LABEL}`,
      `chosen: ${NOT_ONE_LABEL}`,
      `called: ${NOT_ONE_LABEL}`,
    ],
  );
});

test("in a workflow of pull requests, a step that sets cache to a name or to true, and a step of actions/cache or of actions/cache/save at a tag, a commit or a branch, are each named with their action", () => {
  assert.deepEqual(
    faultsOfOneJob(
      "on: pull_request\n",
      [
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          cache: pnpm",
        "      - uses: actions/setup-java@v5",
        "        with:",
        "          cache: true",
        "      - uses: actions/cache@v5",
        "      - uses: actions/cache@3d3c42e5aac5ba805825da76410c181273ba90b1",
        "      - uses: actions/cache/save@main",
        "",
      ].join("\n"),
    ),
    [
      savesACache("actions/setup-node@v6"),
      savesACache("actions/setup-java@v5"),
      savesACache("actions/cache@v5"),
      savesACache("actions/cache@3d3c42e5aac5ba805825da76410c181273ba90b1"),
      savesACache("actions/cache/save@main"),
    ],
  );
});

test("a step that sets cache and names no action is named as a step of no action", () => {
  assert.deepEqual(
    faultsOfOneJob(
      "on: pull_request\n",
      "      - with:\n          cache: pnpm\n",
    ),
    [savesACache("no action")],
  );
});

test("a step of actions/cache/restore, a step that sets cache to false or to the empty text, a step whose inputs hold no cache, and a step without an action save no cache", () => {
  assert.deepEqual(
    faultsOfOneJob(
      "on: pull_request\n",
      [
        "      - uses: actions/cache/restore@v5",
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          node-version: 26",
        "      - uses: actions/setup-node@v6",
        "        with:",
        "          cache: false",
        "      - uses: actions/setup-node@v6",
        "        with:",
        '          cache: ""',
        "      - run: pnpm test",
        "",
      ].join("\n"),
    ),
    [],
  );
});

test("a workflow whose on is the text push, a list that holds push or a mapping that holds push may save a cache", () => {
  assert.deepEqual(
    [
      "on: push\n",
      "on: [push, pull_request]\n",
      "on:\n  push:\n    branches: [develop]\n",
    ].map((on) => faultsOfOneJob(on, STEP_OF_THE_CACHE)),
    [[], [], []],
  );
});

test("a workflow whose on is another text, a list without push or a mapping without push, and a workflow without on, may save no cache", () => {
  assert.deepEqual(
    [
      "on: pull_request\n",
      "on: [pull_request, workflow_dispatch]\n",
      'on:\n  schedule:\n    - cron: "0 0 * * *"\n',
      "",
    ].map((on) => faultsOfOneJob(on, STEP_OF_THE_CACHE)),
    Array.from({ length: 4 }, () => [savesACache("actions/cache@v5")]),
  );
});

test("a text that YAML does not take because it names one job twice, a mapping without jobs, a list, and jobs that are a text are each not a workflow that the check can read", () => {
  assert.deepEqual(
    [
      "on: push\njobs:\n  check:\n    runs-on: ubuntu-slim\n  check:\n    runs-on: ubuntu-slim\n",
      "name: check\n",
      "- check\n",
      "jobs: none\n",
    ].map((text) => faultsOfTheWorkflow(text, SLIM_AND_ARM)),
    Array.from({ length: 4 }, () => [NOT_A_WORKFLOW]),
  );
});

test("in a workflow that a push starts, a job that is a text, a job whose steps are a text, whose step is a text, whose step names its action with a number, or whose step has a text as its inputs, is each named as a job that the check cannot read, and the job beside them on another runner is still named", () => {
  assert.deepEqual(
    faultsOfTheWorkflow(
      [
        "on: push",
        "jobs:",
        "  text: none",
        "  steps:",
        "    runs-on: ubuntu-slim",
        "    steps: none",
        "  step:",
        "    runs-on: ubuntu-slim",
        "    steps:",
        "      - none",
        "  action:",
        "    runs-on: ubuntu-slim",
        "    steps:",
        "      - uses: 5",
        "  inputs:",
        "    runs-on: ubuntu-slim",
        "    steps:",
        "      - with: none",
        "  build:",
        "    runs-on: macos-latest",
        "",
      ].join("\n"),
      ["ubuntu-slim"],
    ),
    [
      `text: ${NOT_A_JOB}`,
      `steps: ${NOT_A_JOB}`,
      `step: ${NOT_A_JOB}`,
      `action: ${NOT_A_JOB}`,
      `inputs: ${NOT_A_JOB}`,
      "build: the runner macos-latest is not one that the repository allows: ubuntu-slim",
    ],
  );
});
