import { dirname } from "node:path";

import {
  bodyOfTerraform,
  entriesOfAnObject,
  isTheWord,
  literalOf,
} from "code-checks/scripts/terraform-reading";
import type {
  Argument,
  Block,
  Body,
} from "code-checks/scripts/terraform-reading";
import type { Resources } from "code-checks/scripts/terraform-resources";
import { plain } from "code-checks/values/kind";
import type { Line } from "code-checks/values/places";

export interface FileOfTerraform {
  path: string;
  text: string;
}

interface Found {
  line: Line;
  form: string;
}

const PART_WITH_AN_UPPER_BOUND = /^\s*(?:~>|<=?|=)?\s*\d/;
const PRE_RELEASE = /\d\.\d+\.\d+-/;
const PRE_RELEASE_PINNED = /^\s*=\s*\d+\.\d+\.\d+-[^\s,]+\s*$/;
const BLOCKS_OF_A_PROVIDER = ["resource", "data", "ephemeral"];
const BUILT_IN_PROVIDER = "terraform";
const NO_VERSION_OF_TERRAFORM = "the root module names no version of Terraform";

function typeOf(block: Block) {
  return block.labels[0] ?? "";
}

function everyBlockIn(body: Body) {
  const found = [...body.blocks];
  for (let index = 0; index < found.length; index += 1) {
    found.push(...found[index].blocks);
  }
  return found;
}

function blocksOf(body: Body, type: string) {
  return body.blocks.filter((block) => block.type === type);
}

function dataBlocksInTheChecksOf(body: Body) {
  return blocksOf(body, "check").flatMap((block) => blocksOf(block, "data"));
}

function argumentsNamed(blocks: Block[], name: string) {
  return blocks.flatMap((block) =>
    block.arguments.filter((argument) => argument.name === name),
  );
}

function lifecyclesOf(block: Block) {
  return blocksOf(block, "lifecycle");
}

function holdsTheRule(block: Block, rule: string, word: string) {
  return argumentsNamed(lifecyclesOf(block), rule).some(({ value }) =>
    isTheWord(value, word),
  );
}

function hasNoUpperBound(constraint: Argument) {
  const literal = literalOf(constraint.value);
  return (
    literal === undefined ||
    !literal.split(",").some((part) => PART_WITH_AN_UPPER_BOUND.test(part))
  );
}

function isAPreReleaseNotPinned(constraint: Argument) {
  const literal = literalOf(constraint.value) ?? "";
  return PRE_RELEASE.test(literal) && !PRE_RELEASE_PINNED.test(literal);
}

function entriesOfTheProvidersIn(body: Body) {
  return blocksOf(body, "terraform")
    .flatMap((block) => blocksOf(block, "required_providers"))
    .flatMap((block) => block.arguments);
}

function versionOfAProvider(entry: Argument) {
  const parts = entriesOfAnObject(entry.value);
  if (parts.length === 0) {
    return entry;
  }
  return parts.find(({ name }) => name === "version");
}

function formsOfTheVersions(body: Body) {
  const entries = entriesOfTheProvidersIn(body);
  const versions = [
    ...argumentsNamed(blocksOf(body, "terraform"), "required_version"),
    ...entries.flatMap((entry) => versionOfAProvider(entry) ?? []),
  ];
  return [
    {
      form: "a provider without a version",
      found: entries.filter((entry) => versionOfAProvider(entry) === undefined),
    },
    {
      form: "a version constraint without an upper bound",
      found: versions.filter(hasNoUpperBound),
    },
    {
      form: "a pre-release that is not pinned with =",
      found: versions.filter(isAPreReleaseNotPinned),
    },
  ];
}

function isOfAProviderNotNamed(block: Block, providers: Set<string>) {
  const type = typeOf(block);
  const provider = type.split("_")[0] ?? type;
  return (
    BLOCKS_OF_A_PROVIDER.includes(block.type) &&
    provider !== BUILT_IN_PROVIDER &&
    !providers.has(provider)
  );
}

function formsOfTheLists(resources: Block[], lists: Resources) {
  return [
    ...lists.argumentsThatKeepASecret.map(
      ({ resource, argument, writeOnly }) => ({
        form: `${argument}, which keeps a secret in the state, in place of ${writeOnly}` as const,
        found: argumentsNamed(
          resources.filter((block) => typeOf(block) === resource),
          argument,
        ),
      }),
    ),
    {
      form: "a resource whose secret the state keeps",
      found: resources.filter((block) =>
        lists.resourcesWhoseSecretTheStateKeeps.includes(typeOf(block)),
      ),
    },
    {
      form: "a resource that holds data without prevent_destroy = true",
      found: resources.filter(
        (block) =>
          lists.resourcesThatHoldData.includes(typeOf(block)) &&
          !holdsTheRule(block, "prevent_destroy", "true"),
      ),
    },
  ];
}

function formsIn(body: Body, lists: Resources, providers: Set<string>) {
  const resources = blocksOf(body, "resource");
  const lifecycles = resources.flatMap(lifecyclesOf);
  const everyBlock = everyBlockIn(body);
  return [
    {
      form: "ignore_changes",
      found: argumentsNamed(lifecycles, "ignore_changes"),
    },
    {
      form: "a provisioner block",
      found: everyBlock.filter(({ type }) => type === "provisioner"),
    },
    {
      form: "a dynamic block",
      found: everyBlock.filter(({ type }) => type === "dynamic"),
    },
    {
      form: "the data source external",
      found: [
        ...blocksOf(body, "data"),
        ...dataBlocksInTheChecksOf(body),
      ].filter((block) => typeOf(block) === "external"),
    },
    {
      form: "count in a resource block",
      found: argumentsNamed(resources, "count"),
    },
    {
      form: "prevent_destroy other than true",
      found: argumentsNamed(lifecycles, "prevent_destroy").filter(
        ({ value }) => !isTheWord(value, "true"),
      ),
    },
    {
      form: "a removed block that destroys",
      found: blocksOf(body, "removed").filter(
        (block) => !holdsTheRule(block, "destroy", "false"),
      ),
    },
    {
      form: "a block of a provider that its module does not name",
      found: [...body.blocks, ...dataBlocksInTheChecksOf(body)].filter(
        (block) => isOfAProviderNotNamed(block, providers),
      ),
    },
    ...formsOfTheVersions(body),
    ...formsOfTheLists(resources, lists),
  ].flatMap(({ form, found }) =>
    found.map(({ line }) => ({ line, form }) satisfies Found),
  );
}

interface ReadFile {
  path: string;
  body: Body;
}

function isOfTheModuleIn(file: ReadFile, folder: string) {
  return file.path.endsWith(".tf") && dirname(file.path) === folder;
}

function providersOfTheModuleIn(files: ReadFile[], folder: string) {
  return new Set(
    files
      .filter((file) => isOfTheModuleIn(file, folder))
      .flatMap(({ body }) => entriesOfTheProvidersIn(body))
      .map(({ name }) => name),
  );
}

function terraformBlocksOfTheRootModule(files: ReadFile[]) {
  return files
    .filter((file) => isOfTheModuleIn(file, "."))
    .flatMap(({ path, body }) =>
      blocksOf(body, "terraform").map((block) => ({ path, block })),
    );
}

function formsOfTheRootModule(
  blocks: ReturnType<typeof terraformBlocksOfTheRootModule>,
) {
  const versions = blocks.flatMap(({ path, block }) =>
    argumentsNamed([block], "required_version").map(({ line }) => ({
      path,
      line,
    })),
  );
  if (versions.length === 0) {
    return blocks.map(({ path, block }) => ({
      path,
      line: block.line,
      form: NO_VERSION_OF_TERRAFORM,
    }));
  }
  return versions.length > 1
    ? versions.map((version) => ({
        ...version,
        form: "more than one required_version in the root module",
      }))
    : [];
}

export function refusedFormsOfTerraform(
  files: FileOfTerraform[],
  lists: Resources,
) {
  const read = files.map(({ path, text }) => ({
    path,
    body: bodyOfTerraform(text),
  }));
  const blocksOfTheRoot = terraformBlocksOfTheRootModule(read);
  const faults = [
    ...read.flatMap(({ path, body }) =>
      formsIn(body, lists, providersOfTheModuleIn(read, dirname(path))).map(
        (found) => ({ path, ...found }),
      ),
    ),
    ...formsOfTheRootModule(blocksOfTheRoot),
  ]
    .toSorted(
      (one, other) =>
        one.path.localeCompare(other.path) ||
        plain(one.line) - plain(other.line),
    )
    .map(({ path, line, form }) => `${path}:${plain(line)}: ${form}` as const);
  return blocksOfTheRoot.length === 0
    ? [...faults, NO_VERSION_OF_TERRAFORM]
    : faults;
}
