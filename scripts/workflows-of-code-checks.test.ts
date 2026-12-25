import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { parse } from "yaml";
import * as z from "zod";

const codeChecks = join(import.meta.dirname, "..");

const check = join(import.meta.dirname, "check-workflows.ts");

const RUNNERS_OF_CODE_CHECKS = [
  "--runner",
  "macos-latest",
  "--runner",
  "ubuntu-24.04",
];

const SCRIPT_OF_THE_CHECK = `node scripts/check-workflows.ts ${RUNNERS_OF_CODE_CHECKS.join(" ")}`;

const scriptOfTheCheck = z
  .looseObject({ scripts: z.looseObject({ "workflows:check": z.string() }) })
  .parse(JSON.parse(readFileSync(join(codeChecks, "package.json"), "utf8")))
  .scripts["workflows:check"];

const stepsOfTheWorkflow = z
  .looseObject({
    jobs: z.looseObject({
      check: z.looseObject({
        steps: z.array(z.record(z.string(), z.unknown())),
      }),
    }),
  })
  .parse(
    parse(
      readFileSync(
        join(codeChecks, ".github", "workflows", "check.yml"),
        "utf8",
      ),
    ),
  ).jobs.check.steps;

const REQUEST_OF_THE_RULE = "every-test/rule/proof/request.json";

const PUBLIC_FUNCTION = /^pub fn (\w+)/gm;

const rootsOfTheRequest = z
  .looseObject({ scope: z.looseObject({ roots: z.array(z.string()) }) })
  .parse(
    JSON.parse(readFileSync(join(codeChecks, REQUEST_OF_THE_RULE), "utf8")),
  ).scope.roots;

const publicFunctionsOfTheRule = Array.from(
  readFileSync(
    join(codeChecks, "every-test", "rule", "src", "lib.rs"),
    "utf8",
  ).matchAll(PUBLIC_FUNCTION),
  ([, name]) => name,
);

const workflowOfTheProofs = z
  .looseObject({
    on: z.unknown(),
    jobs: z.looseObject({
      proofs: z.looseObject({
        "runs-on": z.unknown(),
        steps: z.array(z.record(z.string(), z.unknown())),
      }),
    }),
  })
  .parse(
    parse(
      readFileSync(
        join(codeChecks, ".github", "workflows", "proofs.yml"),
        "utf8",
      ),
    ),
  );

test("each of the four public functions of the rule of every test is a root of the request of its proof, and the request names no other root", () => {
  assert.deepEqual(
    {
      roots: rootsOfTheRequest.toSorted(),
      count: publicFunctionsOfTheRule.length,
    },
    { roots: publicFunctionsOfTheRule.toSorted(), count: 4 },
  );
});

test("the workflow proofs runs for a pull request that changes a file of every-test/ or the workflow itself, for a push to main or to develop, and for nothing else", () => {
  assert.deepEqual(workflowOfTheProofs.on, {
    push: { branches: ["main", "develop"] },
    pull_request: {
      paths: ["every-test/**", ".github/workflows/proofs.yml"],
    },
  });
});

test("the job of the workflow proofs runs on ubuntu-24.04, a runner of x86-64 Linux", () => {
  assert.equal(workflowOfTheProofs.jobs.proofs["runs-on"], "ubuntu-24.04");
});

test("a step of the workflow proofs runs cargo anneal verify on the request of the rule, and holds nothing that keeps a failure from failing the job", () => {
  const steps = workflowOfTheProofs.jobs.proofs.steps.filter((step) =>
    String(step.run).includes("cargo anneal verify"),
  );
  assert.deepEqual(
    steps.map((step) => ({
      keys: Object.keys(step).toSorted(),
      onTheRequest: String(step.run).includes(
        `cargo anneal verify --request ${REQUEST_OF_THE_RULE} `,
      ),
    })),
    [{ keys: ["name", "run"], onTheRequest: true }],
  );
});

test("the script workflows:check of code-checks starts the check of workflows with the runners macos-latest and ubuntu-24.04 alone", () => {
  assert.equal(scriptOfTheCheck, SCRIPT_OF_THE_CHECK);
});

test("the check of workflows with the runners of code-checks ends with 0 in the checkout of code-checks", () => {
  const run = spawnSync(process.execPath, [check, ...RUNNERS_OF_CODE_CHECKS], {
    cwd: codeChecks,
    encoding: "utf8",
  });
  assert.deepEqual(
    { status: run.status, printed: run.stdout },
    { status: 0, printed: "" },
  );
});

test("a step of the workflow of code-checks holds the run of the script workflows:check and nothing that keeps a fault from failing the job", () => {
  assert.deepEqual(
    stepsOfTheWorkflow.filter((step) =>
      String(step.run).includes("workflows:check"),
    ),
    [{ run: "pnpm run workflows:check" }],
  );
});

test("no step of the workflow of code-checks sets cache or uses actions/cache or actions/cache/save", () => {
  assert.deepEqual(
    stepsOfTheWorkflow.filter(
      (step) =>
        JSON.stringify(step.with ?? {}).includes('"cache"') ||
        /^actions\/cache(\/save)?@/.test(String(step.uses)),
    ),
    [],
  );
});

test("a step of the workflow of code-checks before pnpm test installs Terraform 1.17.3 with hashicorp/setup-terraform pinned by a commit and without its wrapper", () => {
  const setup = stepsOfTheWorkflow.findIndex((step) =>
    String(step.uses).startsWith("hashicorp/setup-terraform@"),
  );
  const tests = stepsOfTheWorkflow.findIndex(
    (step) => step.run === "pnpm test",
  );
  assert.deepEqual(
    {
      before: setup !== -1 && setup < tests,
      pinned: /^hashicorp\/setup-terraform@[0-9a-f]{40}$/.test(
        String(stepsOfTheWorkflow[setup]?.uses),
      ),
      with: stepsOfTheWorkflow[setup]?.with,
    },
    {
      before: true,
      pinned: true,
      with: { terraform_version: "1.17.3", terraform_wrapper: false },
    },
  );
});
