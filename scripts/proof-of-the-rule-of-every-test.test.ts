import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { parse } from "yaml";
import * as z from "zod";

const codeChecks = join(import.meta.dirname, "..");

const rule = join(codeChecks, "every-test", "rule");

const REQUEST_OF_THE_RULE = "every-test/rule/proof/request.json";

const PUBLIC_FUNCTION = /^pub fn (\w+)/gm;

const rootsOfTheRequest = z
  .looseObject({ scope: z.looseObject({ roots: z.array(z.string()) }) })
  .parse(
    JSON.parse(readFileSync(join(codeChecks, REQUEST_OF_THE_RULE), "utf8")),
  ).scope.roots;

const publicFunctionsOfTheRule = Array.from(
  readFileSync(join(rule, "src", "lib.rs"), "utf8").matchAll(PUBLIC_FUNCTION),
  ([, name]) => name,
);

const workflow = z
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

test("each of the four public functions of the rule is a root of the request, and the request names no other root", () => {
  assert.deepEqual(
    {
      roots: rootsOfTheRequest.toSorted(),
      count: publicFunctionsOfTheRule.length,
    },
    { roots: publicFunctionsOfTheRule.toSorted(), count: 4 },
  );
});

test("the workflow proofs runs for a pull request that changes a file of every-test/ or the workflow itself, for a push to main or to develop, and for nothing else", () => {
  assert.deepEqual(workflow.on, {
    push: { branches: ["main", "develop"] },
    pull_request: {
      paths: ["every-test/**", ".github/workflows/proofs.yml"],
    },
  });
});

test("the job of the workflow proofs runs on ubuntu-24.04, a runner of x86-64 Linux", () => {
  assert.equal(workflow.jobs.proofs["runs-on"], "ubuntu-24.04");
});

test("a step of the workflow proofs runs cargo anneal verify on the request of the rule, and holds nothing that keeps a failure from failing the job", () => {
  const steps = workflow.jobs.proofs.steps.filter((step) =>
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
