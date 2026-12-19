import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { resourcesIn } from "code-checks/scripts/terraform-resources";

const settings = readFileSync(
  new URL("../terraform/resources.json", import.meta.url),
  "utf8",
);

function secret(resource: string, argument: string, writeOnly: string) {
  return { resource, argument, writeOnly };
}

test("the settings name the arguments that keep a secret in the state with their write-only argument, the resources whose secret the state keeps and the resources that hold data, and no other entry", () => {
  assert.deepEqual(resourcesIn(settings), {
    argumentsThatKeepASecret: [
      secret("vercel_project_environment_variable", "value", "value_wo"),
      secret("vercel_shared_environment_variable", "value", "value_wo"),
      secret("aws_ssm_parameter", "value", "value_wo"),
      secret("aws_db_instance", "password", "password_wo"),
    ],
    resourcesWhoseSecretTheStateKeeps: [
      "github_actions_secret",
      "github_actions_environment_secret",
      "neon_api_key",
      "neon_org_api_key",
      "neon_service_credential",
      "cloudflare_api_token",
      "cloudflare_account_token",
      "vercel_project_environment_variables",
    ],
    resourcesThatHoldData: [
      "neon_project",
      "neon_branch",
      "neon_database",
      "vercel_project",
      "github_repository",
      "cloudflare_r2_bucket",
    ],
  });
});

test("settings with a key that the form does not name, with a list missing, or with a name that is no name of Terraform are refused", () => {
  const lists = {
    argumentsThatKeepASecret: [],
    resourcesWhoseSecretTheStateKeeps: [],
    resourcesThatHoldData: [],
  };
  assert.deepEqual(
    [
      { ...lists, more: [] },
      { ...lists, resourcesThatHoldData: undefined },
      { ...lists, resourcesThatHoldData: ["neon project"] },
      { ...lists, resourcesThatHoldData: ["neon_project", "_neon"] },
      lists,
    ].map((written) => {
      try {
        return resourcesIn(JSON.stringify(written)).resourcesThatHoldData;
      } catch {
        return "refused";
      }
    }),
    ["refused", "refused", "refused", "refused", []],
  );
});
