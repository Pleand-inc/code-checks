import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { resourcesIn } from "code-checks/scripts/terraform-resources";
import { refusedFormsOfTerraform } from "code-checks/scripts/terraform-text";

const lists = resourcesIn(
  readFileSync(new URL("../terraform/resources.json", import.meta.url), "utf8"),
);

function text(...lines: string[]) {
  return `${lines.join("\n")}\n`;
}

function formsOf(files: Record<string, string>) {
  return refusedFormsOfTerraform(
    Object.entries(files).map(([path, content]) => ({ path, text: content })),
    lists,
  );
}

const PROVIDERS = {
  neon: '{ source = "neondatabase/neon", version = "= 0.19.0-beta.5" }',
  vercel: '{ source = "vercel/vercel", version = "~> 5.33" }',
  github: '{ source = "integrations/github", version = "~> 6.13" }',
  external: '{ source = "hashicorp/external", version = "~> 2.3" }',
  aws: '{ source = "hashicorp/aws", version = "~> 6.0" }',
  http: '{ source = "hashicorp/http", version = "~> 3.5" }',
};

type Provider = keyof typeof PROVIDERS;

function terraformBlockNaming(...providers: Provider[]) {
  return text(
    "terraform {",
    '  required_version = "~> 1.17"',
    "  required_providers {",
    ...providers.map((provider) => `    ${provider} = ${PROVIDERS[provider]}`),
    "  }",
    "}",
  );
}

function formsOfAMainWith(providers: Provider[], ...lines: string[]) {
  return formsOf({
    "terraform.tf": terraformBlockNaming(...providers),
    "main.tf": text(...lines),
  });
}

function formsOfAMain(...lines: string[]) {
  return formsOfAMainWith([], ...lines);
}

function formsOfATerraformBlock(...lines: string[]) {
  return formsOf({ "terraform.tf": text("terraform {", ...lines, "}") });
}

const IGNORED = "ignore_changes";
const PROVISIONER = "a provisioner block";
const DYNAMIC = "a dynamic block";
const EXTERNAL = "the data source external";
const COUNT = "count in a resource block";
const NO_VERSION_OF_TERRAFORM = "the root module names no version of Terraform";
const SECOND_VERSION = "more than one required_version in the root module";
const NO_UPPER_BOUND = "a version constraint without an upper bound";
const NO_VERSION = "a provider without a version";
const PRE_RELEASE = "a pre-release that is not pinned with =";
const NOT_NAMED = "a block of a provider that its module does not name";
const SECRET_WHOLE = "a resource whose secret the state keeps";
const HOLDS_DATA = "a resource that holds data without prevent_destroy = true";
const RULE_NOT_TRUE = "prevent_destroy other than true";
const REMOVED = "a removed block that destroys";

test("a folder without a fault: a terraform block with required_version, a variable, a local value and an output", () => {
  assert.deepEqual(
    formsOfAMain(
      'variable "name" {',
      "  type = string",
      "}",
      "locals {",
      "  greeting = var.name",
      "}",
      'output "greeting" {',
      "  value = local.greeting",
      "}",
    ),
    [],
  );
});

test("ignore_changes in the lifecycle block of a resource, whether it lists attributes or is all", () => {
  assert.deepEqual(
    formsOfAMain(
      'resource "terraform_data" "one" {',
      "  lifecycle {",
      "    ignore_changes = [input]",
      "  }",
      "}",
      'resource "terraform_data" "two" {',
      "  lifecycle { ignore_changes = all }",
      "}",
    ),
    [`main.tf:3: ${IGNORED}`, `main.tf:7: ${IGNORED}`],
  );
});

test("a provisioner block and a dynamic block inside a resource, and a data block of the type external", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["external", "aws"],
      'resource "terraform_data" "main" {',
      '  provisioner "local-exec" {',
      '    command = "echo"',
      "  }",
      "}",
      'resource "aws_security_group" "main" {',
      '  dynamic "rule" {',
      "    for_each = []",
      "    content {}",
      "  }",
      "}",
      'data "external" "version" {',
      '  program = ["echo"]',
      "}",
    ),
    [
      `main.tf:2: ${PROVISIONER}`,
      `main.tf:7: ${DYNAMIC}`,
      `main.tf:12: ${EXTERNAL}`,
    ],
  );
});

test("a data block of the type external nested in a check block", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["external"],
      'check "version" {',
      '  data "external" "version" {',
      '    program = ["echo"]',
      "  }",
      "}",
    ),
    [`main.tf:2: ${EXTERNAL}`],
  );
});

test("a name that only starts with provisioner, dynamic or external is no such form", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["external"],
      'data "external_ids" "all" {}',
      'resource "terraform_data" "main" {',
      "  input = { dynamic_scaling = true }",
      "}",
      'variable "provisioner_role" {',
      "  type = string",
      "}",
    ),
    [],
  );
});

test("count in a resource block, a number or a condition", () => {
  assert.deepEqual(
    formsOfAMain(
      'resource "terraform_data" "two" {',
      "  count = 2",
      "}",
      'resource "terraform_data" "maybe" {',
      "  count = var.enabled ? 1 : 0",
      "}",
    ),
    [`main.tf:2: ${COUNT}`, `main.tf:5: ${COUNT}`],
  );
});

test("count in a data block, in a module block and in a block nested in a resource is no such form", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["neon"],
      'data "neon_branches" "all" {',
      "  count = 2",
      "}",
      'module "part" {',
      '  source = "./part"',
      "  count  = 2",
      "}",
      'resource "terraform_data" "main" {',
      "  nested {",
      "    count = 2",
      "  }",
      "}",
    ),
    [],
  );
});

test("a root module whose terraform block holds required_providers and no required_version", () => {
  assert.deepEqual(
    formsOf({
      "terraform.tf": text(
        "terraform {",
        "  required_providers {",
        `    neon = ${PROVIDERS.neon}`,
        "  }",
        "}",
      ),
    }),
    [`terraform.tf:1: ${NO_VERSION_OF_TERRAFORM}`],
  );
});

test("a root module without a terraform block, whose only terraform block is in a file of tests or of a subfolder", () => {
  assert.deepEqual(
    formsOf({
      "main.tf": text("locals {}"),
      "checks.tftest.hcl": text(
        "terraform {",
        '  required_version = "~> 1.17"',
        "}",
      ),
      "part/terraform.tf": text(
        "terraform {",
        '  required_version = "~> 1.17"',
        "}",
      ),
    }),
    [NO_VERSION_OF_TERRAFORM],
  );
});

test("a backend in a terraform block of its own, beside the terraform block with required_version", () => {
  assert.deepEqual(
    formsOf({
      "terraform.tf": terraformBlockNaming(),
      "backend.tf": text(
        "terraform {",
        '  backend "s3" {',
        '    bucket = "state"',
        "  }",
        "}",
      ),
    }),
    [],
  );
});

test("a second required_version in the root module, in another terraform block", () => {
  assert.deepEqual(
    formsOf({
      "terraform.tf": terraformBlockNaming(),
      "backend.tf": text("terraform {", '  required_version = "~> 1.17"', "}"),
    }),
    [`backend.tf:2: ${SECOND_VERSION}`, `terraform.tf:2: ${SECOND_VERSION}`],
  );
});

test("a module of a subfolder needs no terraform block and no required_version, and its providers are those of its own folder", () => {
  assert.deepEqual(
    formsOf({
      "terraform.tf": terraformBlockNaming("vercel"),
      "part/main.tf": text(
        'resource "neon_project" "main" {',
        "  lifecycle {",
        "    prevent_destroy = true",
        "  }",
        "}",
      ),
      "part/terraform.tf": text(
        "terraform {",
        "  required_providers {",
        `    neon = ${PROVIDERS.neon}`,
        "  }",
        "}",
      ),
      "other/main.tf": text(
        'resource "vercel_project" "main" {',
        "  lifecycle {",
        "    prevent_destroy = true",
        "  }",
        "}",
      ),
    }),
    [`other/main.tf:1: ${NOT_NAMED}`],
  );
});

test("a version constraint without an upper bound, of required_version and of a provider, and one that is no string", () => {
  assert.deepEqual(
    formsOfATerraformBlock(
      '  required_version = ">= 0.0.0"',
      "  required_providers {",
      '    vercel = { source = "vercel/vercel", version = ">= 5.0" }',
      '    github = { source = "integrations/github", version = "!= 5.1.0" }',
      '    aws = { source = "hashicorp/aws", version = var.version }',
      "  }",
    ),
    [
      `terraform.tf:2: ${NO_UPPER_BOUND}`,
      `terraform.tf:4: ${NO_UPPER_BOUND}`,
      `terraform.tf:5: ${NO_UPPER_BOUND}`,
      `terraform.tf:6: ${NO_UPPER_BOUND}`,
    ],
  );
});

test("a version constraint with an upper bound: ~>, a bare version, = and <", () => {
  assert.deepEqual(
    formsOfATerraformBlock(
      '  required_version = "~> 1.17"',
      "  required_providers {",
      '    vercel = { source = "vercel/vercel", version = "1.17.3" }',
      '    neon = { source = "neondatabase/neon", version = "= 0.19.0-beta.5" }',
      '    github = { source = "integrations/github", version = ">= 1.11, < 2.0.0" }',
      '    aws = { source = "hashicorp/aws", version = ">= 1.11, <= 2.0.0" }',
      "  }",
    ),
    [],
  );
});

test("a provider without a version, and one written as a version alone", () => {
  assert.deepEqual(
    formsOfATerraformBlock(
      '  required_version = "~> 1.17"',
      "  required_providers {",
      '    neon = { source = "neondatabase/neon" }',
      '    vercel = { source = "vercel/vercel", version = "~> 5.33" }',
      '    aws = "~> 6.0"',
      "  }",
    ),
    [`terraform.tf:4: ${NO_VERSION}`],
  );
});

test("a pre-release that is not written = <version>", () => {
  assert.deepEqual(
    formsOfATerraformBlock(
      '  required_version = "~> 1.17"',
      "  required_providers {",
      '    neon = { source = "neondatabase/neon", version = "~> 0.19.0-beta.5" }',
      '    vercel = { source = "vercel/vercel", version = ">= 0.19.0-beta.5" }',
      '    github = { source = "integrations/github", version = "0.19.0-beta.5" }',
      '    aws = { source = "hashicorp/aws", version = "= 0.19.0-beta.5, < 1.0.0" }',
      '    external = { source = "hashicorp/external", version = "0.19.10-beta.1" }',
      "  }",
    ),
    [
      `terraform.tf:4: ${PRE_RELEASE}`,
      `terraform.tf:5: ${NO_UPPER_BOUND}`,
      `terraform.tf:5: ${PRE_RELEASE}`,
      `terraform.tf:6: ${PRE_RELEASE}`,
      `terraform.tf:7: ${PRE_RELEASE}`,
      `terraform.tf:8: ${PRE_RELEASE}`,
    ],
  );
});

test("a pre-release pinned with =, with or without a space after it, with numbers of two digits and with a space at its end", () => {
  assert.deepEqual(
    formsOfATerraformBlock(
      '  required_version = "~> 1.17"',
      "  required_providers {",
      '    neon = { source = "neondatabase/neon", version = "=0.19.0-beta.5" }',
      '    vercel = { source = "vercel/vercel", version = "= 10.0.0-rc.1" }',
      '    github = { source = "integrations/github", version = "= 0.19.10-beta.1 " }',
      "  }",
    ),
    [],
  );
});

test("a resource, a data and an ephemeral block of a provider that the module does not name", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["vercel"],
      'resource "neon_project" "main" {',
      "  lifecycle {",
      "    prevent_destroy = true",
      "  }",
      "}",
      'data "neon_branches" "all" {}',
      'ephemeral "neon_role" "owner" {}',
      'resource "vercelx_project" "other" {}',
    ),
    [
      `main.tf:1: ${NOT_NAMED}`,
      `main.tf:6: ${NOT_NAMED}`,
      `main.tf:7: ${NOT_NAMED}`,
      `main.tf:8: ${NOT_NAMED}`,
    ],
  );
});

test("a data block of a provider that the module does not name nested in a check block", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["vercel"],
      'check "branches" {',
      '  data "neon_branches" "all" {}',
      "}",
    ),
    [`main.tf:2: ${NOT_NAMED}`],
  );
});

test("the blocks of a named provider and those of the provider that Terraform has built in", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["neon", "http"],
      'resource "neon_project" "main" {',
      "  lifecycle {",
      "    prevent_destroy = true",
      "  }",
      "}",
      'ephemeral "neon_role" "owner" {}',
      'data "http" "page" {}',
      'resource "terraform_data" "main" {}',
      'data "terraform_remote_state" "other" {}',
    ),
    [],
  );
});

test("each argument of the first list in a resource of its type keeps a secret in the state", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["vercel", "aws"],
      'resource "vercel_project_environment_variable" "url" {',
      '  value = "a"',
      "}",
      'resource "vercel_shared_environment_variable" "url" {',
      '  value = "a"',
      "}",
      'resource "aws_ssm_parameter" "url" {',
      '  value = "a"',
      "}",
      'resource "aws_db_instance" "main" {',
      '  password = "a"',
      "}",
    ),
    [
      "main.tf:2: value, which keeps a secret in the state, in place of value_wo",
      "main.tf:5: value, which keeps a secret in the state, in place of value_wo",
      "main.tf:8: value, which keeps a secret in the state, in place of value_wo",
      "main.tf:11: password, which keeps a secret in the state, in place of password_wo",
    ],
  );
});

test("a write-only argument, and an argument of the name of the list in a resource of another type", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["vercel"],
      'resource "vercel_project_environment_variable" "url" {',
      "  value_wo         = ephemeral.neon_role.owner.password",
      "  value_wo_version = 1",
      "}",
      'resource "vercel_project" "main" {',
      '  value = "a"',
      "  lifecycle {",
      "    prevent_destroy = true",
      "  }",
      "}",
    ),
    [],
  );
});

test("a resource of the second list keeps its secret in the state whole", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["github", "neon"],
      'resource "github_actions_environment_secret" "key" {}',
      'resource "neon_api_key" "key" {}',
    ),
    [`main.tf:1: ${SECRET_WHOLE}`, `main.tf:2: ${SECRET_WHOLE}`],
  );
});

test("a resource of the third list without prevent_destroy = true: without a lifecycle block, with a variable, or with the rule in a block that is not lifecycle", () => {
  assert.deepEqual(
    formsOfAMainWith(
      ["neon"],
      'resource "neon_project" "bare" {}',
      'resource "neon_project" "chosen" {',
      "  lifecycle {",
      "    prevent_destroy = var.protected",
      "  }",
      "}",
      'resource "neon_project" "elsewhere" {',
      "  settings {",
      "    prevent_destroy = true",
      "  }",
      "}",
    ),
    [
      `main.tf:1: ${HOLDS_DATA}`,
      `main.tf:2: ${HOLDS_DATA}`,
      `main.tf:4: ${RULE_NOT_TRUE}`,
      `main.tf:7: ${HOLDS_DATA}`,
    ],
  );
});

test("a prevent_destroy whose value is other than the bare word true, in the lifecycle block of a resource of any type: false, the string false, !true and (false)", () => {
  assert.deepEqual(
    ["false", '"false"', "!true", "(false)"].map((value) =>
      formsOfAMain(
        'resource "terraform_data" "main" {',
        "  lifecycle {",
        `    prevent_destroy = ${value}`,
        "  }",
        "}",
      ),
    ),
    Array.from({ length: 4 }, () => [`main.tf:3: ${RULE_NOT_TRUE}`]),
  );
});

test("prevent_destroy = true in the lifecycle block of a resource of any type is no such form", () => {
  assert.deepEqual(
    formsOfAMain(
      'resource "terraform_data" "main" {',
      "  lifecycle {",
      "    prevent_destroy = true",
      "  }",
      "}",
    ),
    [],
  );
});

test("a removed block without a lifecycle block, or with destroy = true", () => {
  assert.deepEqual(
    formsOfAMain(
      "removed {",
      "  from = terraform_data.old",
      "}",
      "removed {",
      "  from = terraform_data.older",
      "  lifecycle {",
      "    destroy = true",
      "  }",
      "}",
    ),
    [`main.tf:1: ${REMOVED}`, `main.tf:4: ${REMOVED}`],
  );
});

test("a removed block that lets the object go with destroy = false", () => {
  assert.deepEqual(
    formsOfAMain(
      "removed {",
      "  from = terraform_data.old",
      "  lifecycle {",
      "    destroy = false",
      "  }",
      "}",
    ),
    [],
  );
});

test("the words of a form inside a string, a heredoc, a line comment in a lifecycle block and a block comment are no form", () => {
  assert.deepEqual(
    formsOfAMain(
      'resource "terraform_data" "main" {',
      '  input = "provisioner count ignore_changes"',
      "  triggers_replace = <<EOT",
      'dynamic "rule" {',
      "EOT",
      "  lifecycle {",
      "    # prevent_destroy = false",
      "  }",
      "  /* count = 2 */",
      "}",
    ),
    [],
  );
});

test("a brace inside a string does not end the block, so count on the next line is read", () => {
  assert.deepEqual(
    formsOfAMain(
      'resource "terraform_data" "main" {',
      '  input = "${"}"} and {"',
      "  count = 2",
      "}",
    ),
    [`main.tf:3: ${COUNT}`],
  );
});

test("the faults of a file of tests are read, and the faults of each file are given by the path of the file and in the order of the lines", () => {
  assert.deepEqual(
    formsOf({
      "terraform.tf": terraformBlockNaming(),
      "tests/main.tftest.hcl": text(
        'run "main" {',
        '  dynamic "x" {',
        "    content {}",
        "  }",
        "}",
      ),
      "main.tf": text(
        "locals {}",
        'resource "terraform_data" "a" {',
        "  count = 2",
        "}",
        "",
        "",
        "",
        "",
        "",
        'resource "terraform_data" "b" {',
        "  count = 2",
        "}",
      ),
    }),
    [
      `main.tf:3: ${COUNT}`,
      `main.tf:11: ${COUNT}`,
      `tests/main.tftest.hcl:2: ${DYNAMIC}`,
    ],
  );
});
