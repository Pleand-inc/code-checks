import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  optionThatIgnores,
  programsThatWriteDownTheirVariables,
  settingsForEachCommandThatIgnore,
  variablesOfACommandOfGit,
  variablesThatNameAnotherRepository,
} from "code-checks/scripts/git-variables-of-a-test";
import { startedByTheHookOf } from "code-checks/scripts/hook-of-a-test";
import {
  programNamed,
  withVariables,
} from "code-checks/scripts/ledger-of-a-test";
import { statusAtTheEndOf } from "code-checks/scripts/process-of-a-test";
import {
  emptyFilesWithTwoMillionBytesOfPaths,
  gitOfATestIn,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  worktreeOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";

const script = fileURLToPath(new URL("lint-terraform.ts", import.meta.url));

const codeChecks = join(import.meta.dirname, "..");

const MILLISECONDS_BEFORE_A_START_IS_ENDED = 10_000;

function text(...lines: string[]) {
  return `${lines.join("\n")}\n`;
}

const VERSION_OF_TERRAFORM = text(
  "terraform {",
  '  required_version = "~> 1.17"',
  "}",
);

const REQUIRES_NEON = text(
  "terraform {",
  '  required_version = "~> 1.17"',
  "  required_providers {",
  "    neon = {",
  '      source  = "neondatabase/neon"',
  '      version = "= 0.19.0-beta.5"',
  "    }",
  "  }",
  "}",
);

const LOCK_FILE_OF_NEON = text(
  '# This file is maintained automatically by "terraform init".',
  "# Manual edits may be lost in future updates.",
  "",
  'provider "registry.terraform.io/neondatabase/neon" {',
  '  version     = "0.19.0-beta.5"',
  '  constraints = "0.19.0-beta.5"',
  "  hashes = [",
  '    "h1:p10A0uo+tJ6KPfEq62LnFRbt7KTOKnsLh9XMxVxs3AM=",',
  '    "zh:05466eac0d811e1bb84866dd473981a5d75cee52631c06a55caaafcc24ea3520",',
  "  ]",
  "}",
);

const MAIN_WITHOUT_A_FAULT = text(
  'variable "name" {',
  "  type    = string",
  '  default = "a"',
  "}",
  "",
  "locals {",
  "  greeting = var.name",
  "}",
  "",
  'output "greeting" {',
  "  value = local.greeting",
  "}",
);

const RESOURCE_WITH_COUNT = text(
  'resource "terraform_data" "main" {',
  "  count = 2",
  "}",
);

const RESOURCE_WITH_A_PROVISIONER = text(
  'resource "terraform_data" "main" {',
  '  provisioner "local-exec" {',
  '    command = "echo"',
  "  }",
  "}",
);

function folderWith(files: Record<string, string>) {
  return repositoryOfGitWith({
    "terraform.tf": VERSION_OF_TERRAFORM,
    ...files,
  });
}

function lintStartedIn(
  folder: string,
  more: { words?: string[]; variables?: NodeJS.ProcessEnv } = {},
) {
  const run = spawnSync(
    process.execPath,
    [script, ...(more.words ?? ["--sources", "."])],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, ...more.variables },
    },
  );
  const output = `${run.stdout}${run.stderr}`;
  return { status: run.status, output, lines: output.split("\n") };
}

function whatStopped(run: ReturnType<typeof lintStartedIn>) {
  return { status: run.status, firstLine: run.lines[0] };
}

function printedAndStatus(folder: string, printed: string[]) {
  const run = lintStartedIn(folder);
  return {
    status: run.status,
    printed: printed.filter((line) => run.lines.includes(line)),
  };
}

async function variablesWithoutTheNetwork() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (address === null || typeof address === "string") {
    throw new Error("the server of the test has no port");
  }
  const proxy = `http://127.0.0.1:${address.port}` as const;
  return { HTTPS_PROXY: proxy, HTTP_PROXY: proxy };
}

function filesAndBytesIn(folder: string) {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((path) => !path.startsWith(".git"))
    .toSorted()
    .map((path) => {
      const file = join(folder, path);
      return statSync(file).isFile()
        ? `${path} ${readFileSync(file, "base64")}`
        : path;
    });
}

function terraformThatAnswers(lines: string) {
  return programNamed("terraform", lines);
}

function pathWith(program: string) {
  return `${dirname(program)}:${process.env.PATH ?? ""}`;
}

test("exits with 0 on a folder whose terraform.tf names the version of Terraform and whose main.tf declares a variable, a local value and an output", () => {
  const run = lintStartedIn(folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT }));
  assert.equal(run.status, 0, run.output);
});

test("prints a fault of terraform fmt with its file, a fault of terraform validate and a fault of the text with their file and their line, and exits with 1", () => {
  const run = lintStartedIn(
    folderWith({
      "spaced.tf": text("locals {", " a = 1", "}"),
      "refers.tf": text('output "b" {', "  value = var.nope", "}"),
      "count.tf": RESOURCE_WITH_COUNT,
    }),
  );
  assert.deepEqual(
    {
      status: run.status,
      form: run.lines.includes("spaced.tf"),
      validation: run.output.includes("on refers.tf line 2,"),
      text: run.lines.includes("count.tf:2: count in a resource block"),
    },
    { status: 1, form: true, validation: true, text: true },
  );
});

test("lints the folder that --sources names when it is started in the folder above", () => {
  const folder = repositoryOfGitWith({
    "infra/terraform.tf": VERSION_OF_TERRAFORM,
    "infra/main.tf": RESOURCE_WITH_COUNT,
  });
  const run = lintStartedIn(folder, { words: ["--sources", "infra"] });
  assert.deepEqual(
    {
      status: run.status,
      text: run.lines.includes("main.tf:2: count in a resource block"),
    },
    { status: 1, text: true },
  );
});

test("prints each tracked .tf, .tfvars and .tftest.hcl file that is out of the form of terraform fmt: a line indented by one space, spaces before = and an argument of a run block that is not indented", () => {
  const folder = folderWith({
    "main.tf": text("locals {", " a = 1", "}"),
    "values.tfvars": text('name   = "a"'),
    "tests/main.tftest.hcl": text('run "main" {', "command = plan", "}"),
  });
  gitOfATestIn(folder, ["add", "-A"]);
  assert.deepEqual(
    printedAndStatus(folder, [
      "main.tf",
      "values.tfvars",
      "tests/main.tftest.hcl",
    ]),
    {
      status: 1,
      printed: ["main.tf", "values.tfvars", "tests/main.tftest.hcl"],
    },
  );
});

test("prints a dynamic block of a file of tests with its file and its line", () => {
  const folder = folderWith({
    "tests/main.tftest.hcl": text(
      'run "main" {',
      '  dynamic "rule" {',
      "    for_each = []",
      "    content {}",
      "  }",
      "}",
    ),
  });
  assert.deepEqual(
    printedAndStatus(folder, ["tests/main.tftest.hcl:2: a dynamic block"]),
    { status: 1, printed: ["tests/main.tftest.hcl:2: a dynamic block"] },
  );
});

test("prints a provisioner block of a file of a subfolder by its path from the folder, with its line", () => {
  const folder = folderWith({
    "main.tf": text('module "part" {', '  source = "./part"', "}"),
    "part/main.tf": RESOURCE_WITH_A_PROVISIONER,
  });
  assert.deepEqual(
    printedAndStatus(folder, ["part/main.tf:2: a provisioner block"]),
    { status: 1, printed: ["part/main.tf:2: a provisioner block"] },
  );
});

test("does not read a .tf or a .tfvars file that git ignores, and reads a .tf file that git does not track", () => {
  const folder = folderWith({
    ".gitignore": text("ignored.tf", "ignored.tfvars"),
    "main.tf": MAIN_WITHOUT_A_FAULT,
    "ignored.tf": text(
      'resource "terraform_data" "ignored" {',
      "  lifecycle {",
      "     ignore_changes = all",
      "  }",
      "}",
    ),
    "ignored.tfvars": text('name   = "a"'),
  });
  gitOfATestIn(folder, ["add", ".gitignore", "main.tf", "terraform.tf"]);
  const ignored = lintStartedIn(folder);
  writeFilesIn(folder, {
    "new.tf": text(
      'resource "terraform_data" "new" {',
      "  lifecycle {",
      "    prevent_destroy = false",
      "  }",
      "}",
    ),
  });
  assert.deepEqual(
    {
      ignored: {
        status: ignored.status,
        printed: ignored.lines.includes("ignored.tfvars"),
      },
      untracked: printedAndStatus(folder, [
        "new.tf:3: prevent_destroy other than true",
      ]),
    },
    {
      ignored: { status: 0, printed: false },
      untracked: {
        status: 1,
        printed: ["new.tf:3: prevent_destroy other than true"],
      },
    },
  );
});

test("prints a Terraform file in JSON of the folder or of a subfolder by its path, and passes over one that git ignores", () => {
  const folder = folderWith({
    ".gitignore": text("ignored.tf.json"),
    "main.tf": MAIN_WITHOUT_A_FAULT,
    "main.tf.json": '{"locals": {"a": 1}}\n',
    "tests/main.tftest.json": '{"run": {"main": {"command": "plan"}}}\n',
    "ignored.tf.json": '{"locals": {"b": 1}}\n',
  });
  assert.deepEqual(
    printedAndStatus(folder, [
      "main.tf.json: a Terraform file in JSON",
      "tests/main.tftest.json: a Terraform file in JSON",
      "ignored.tf.json: a Terraform file in JSON",
    ]),
    {
      status: 1,
      printed: [
        "main.tf.json: a Terraform file in JSON",
        "tests/main.tftest.json: a Terraform file in JSON",
      ],
    },
  );
});

test("exits with 0 when the only Terraform file in JSON is one that git ignores", () => {
  const folder = folderWith({
    ".gitignore": text("ignored.tf.json"),
    "main.tf": MAIN_WITHOUT_A_FAULT,
    "ignored.tf.json": '{"locals": {"b": 1}}\n',
  });
  assert.equal(lintStartedIn(folder).status, 0);
});

test("does not read a tracked file that is gone from the folder", () => {
  const folder = folderWith({
    "main.tf": MAIN_WITHOUT_A_FAULT,
    "gone.tf": RESOURCE_WITH_COUNT,
  });
  gitOfATestIn(folder, ["add", "-A"]);
  rmSync(join(folder, "gone.tf"));
  assert.equal(lintStartedIn(folder).status, 0);
});

const OUT_OF_THE_FORM = text("locals {", " a = 1", "}");

test("does not read, in a hook of a linked worktree, a file that the .gitignore at its top names", () => {
  const worktree = worktreeOfGitWith({
    ".gitignore": "made\n",
    "servers/terraform.tf": VERSION_OF_TERRAFORM,
  });
  writeFilesIn(worktree, { "servers/made/list.tf": OUT_OF_THE_FORM });
  const { status, stdout } = startedByTheHookOf(worktree, [
    process.execPath,
    script,
    "--sources",
    "servers",
  ]);
  assert.deepEqual(
    { status, printed: stdout.includes("made/list.tf") },
    { status: 0, printed: false },
  );
});

test("reads the files of the folder when variables of git name another repository, its files or its index, or the three", () => {
  const repository = repositoryOfGitWith({
    "servers/terraform.tf": VERSION_OF_TERRAFORM,
    "servers/main.tf": OUT_OF_THE_FORM,
  });
  gitOfATestIn(repository, ["add", "-A"]);
  writeFilesIn(repository, { "servers/.gitignore": "main.tf\n" });
  const words = ["--sources", "servers"];
  const others = variablesThatNameAnotherRepository();
  assert.deepEqual(
    others.map((variables) => {
      const { status, lines } = lintStartedIn(repository, { words, variables });
      return { status, printed: lines.includes("main.tf") };
    }),
    others.map(() => ({ status: 1, printed: true })),
  );
});

test("reads a file that a setting of the one commit whose hook starts it ignores", () => {
  const worktree = worktreeOfGitWith({ "terraform.tf": VERSION_OF_TERRAFORM });
  writeFilesIn(worktree, { "new.tf": OUT_OF_THE_FORM });
  const { key, value } = optionThatIgnores("new.tf");
  const { status, stdout } = startedByTheHookOf(
    worktree,
    [process.execPath, script, "--sources", "."],
    { optionsOfGit: ["-c", `${key}=${value}`] },
  );
  assert.deepEqual(
    { status, printed: stdout.split("\n").includes("new.tf") },
    { status: 1, printed: true },
  );
});

function whatIsWrittenDownBy(program: string) {
  const { path, writtenDown } = programsThatWriteDownTheirVariables([program]);
  const { status } = lintStartedIn(folderWith({}), {
    variables: { ...variablesOfACommandOfGit(), PATH: path },
  });
  return { status, writtenDown: writtenDown() };
}

test("gives git none of the variables of a command of git", () => {
  assert.deepEqual(whatIsWrittenDownBy("git"), {
    status: 0,
    writtenDown: { git: [] },
  });
});

test("gives terraform none of the variables of a command of git", () => {
  assert.deepEqual(whatIsWrittenDownBy("terraform"), {
    status: 0,
    writtenDown: { terraform: [] },
  });
});

test("does not read a file that the settings of git for each command ignore, those of GIT_CONFIG_GLOBAL and those of GIT_CONFIG_COUNT", () => {
  const folder = folderWith({ "new.tf": OUT_OF_THE_FORM });
  assert.deepEqual(
    settingsForEachCommandThatIgnore("new.tf").map((variables) => {
      const { status, lines } = lintStartedIn(folder, { variables });
      return { status, printed: lines.includes("new.tf") };
    }),
    [
      { status: 0, printed: false },
      { status: 0, printed: false },
    ],
  );
});

function repositoryOfAModule() {
  const repository = repositoryOfGitWith({ "main.tf": MAIN_WITHOUT_A_FAULT });
  gitOfATestIn(repository, ["add", "-A"]);
  gitOfATestIn(repository, ["commit", "-q", "-m", "the module"]);
  gitOfATestIn(repository, ["tag", "v1"]);
  return repository;
}

function moduleFrom(source: string) {
  return text('module "part" {', `  source = "${source}"`, "}");
}

test("leaves the index of a linked worktree as it was, and exits with 0, when a hook starts it, without the network, on a module from a git source with the name of a tag", async () => {
  const worktree = worktreeOfGitWith({
    "servers/terraform.tf": VERSION_OF_TERRAFORM,
    "servers/main.tf": moduleFrom(
      `git::file://${repositoryOfAModule()}?ref=v1`,
    ),
  });
  const before = gitOfATestIn(worktree, ["ls-files", "--stage"]);
  const { status } = withVariables(await variablesWithoutTheNetwork(), () =>
    startedByTheHookOf(worktree, [
      process.execPath,
      script,
      "--sources",
      "servers",
    ]),
  );
  assert.deepEqual(
    { status, index: gitOfATestIn(worktree, ["ls-files", "--stage"]) },
    { status: 0, index: before },
  );
});

test("takes a module from the address that the settings of GIT_CONFIG_COUNT put in place of one that does not answer", async () => {
  const run = lintStartedIn(
    folderWith({
      "main.tf": moduleFrom("git::https://example.invalid/module"),
    }),
    {
      variables: {
        ...(await variablesWithoutTheNetwork()),
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.file://${repositoryOfAModule()}.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://example.invalid/module",
      },
    },
  );
  assert.equal(run.status, 0, run.output);
});

test("counts the one required_version of a file once while a merge of it is open", () => {
  const folder = folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT });
  leaveInAnOpenMerge(folder, "terraform.tf");
  const run = lintStartedIn(folder);
  assert.equal(run.status, 0, run.output);
});

const LONG_NAME = "a".repeat(200);

const LONG_FOLDER = [LONG_NAME, LONG_NAME, LONG_NAME].join("/");

const PATHS_THAT_NO_ONE_COMMAND_TAKES = Array.from(
  { length: 1_400 },
  (_, index) => `${LONG_FOLDER}/${LONG_NAME}-${1_000 + index}.tf` as const,
);

test("prints each file that is out of the form once and in the order of the files, and exits with 1, on a folder whose paths take more than one command holds", () => {
  const [first] = PATHS_THAT_NO_ONE_COMMAND_TAKES;
  const run = lintStartedIn(
    folderWith({
      ...Object.fromEntries(
        PATHS_THAT_NO_ONE_COMMAND_TAKES.map((path) => [path, ""]),
      ),
      [first]: OUT_OF_THE_FORM,
      "values.tfvars": text('name   = "a"'),
    }),
  );
  assert.deepEqual(
    {
      long: PATHS_THAT_NO_ONE_COMMAND_TAKES.join("").length > 1_100_000,
      status: run.status,
      printed: run.lines.filter((line) => /\.(?:tf|tfvars)$/.test(line)),
    },
    { long: true, status: 1, printed: [first, "values.tfvars"] },
  );
});

test("exits with 1 when the first of two commands of terraform fmt alone finds a file that is out of the form, and with 0 when none does", () => {
  const [first, ...others] = PATHS_THAT_NO_ONE_COMMAND_TAKES.slice(0, 200);
  assert.deepEqual(
    [MAIN_WITHOUT_A_FAULT, OUT_OF_THE_FORM].map((source) => {
      const { status } = lintStartedIn(
        folderWith({
          ...Object.fromEntries(others.map((path) => [path, ""])),
          [first]: source,
        }),
      );
      return status;
    }),
    [0, 1],
  );
});

test("reads the one .tf file of a folder whose other files take more than two million bytes of paths", () => {
  assert.deepEqual(
    printedAndStatus(
      repositoryOfGitWith({
        ...emptyFilesWithTwoMillionBytesOfPaths(),
        "main.tf": OUT_OF_THE_FORM,
      }),
      ["main.tf"],
    ),
    { status: 1, printed: ["main.tf"] },
  );
});

test("says that the folder of the sources was not given, and exits with 2, when it is started without --sources, with --sources without a value, with an option that it does not know or with an argument without an option", () => {
  const folder = folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT });
  const starts = [
    [],
    ["--sources"],
    ["--sources", ".", "--other"],
    ["--sources", ".", "more"],
  ];
  assert.deepEqual(
    starts.map((words) => whatStopped(lintStartedIn(folder, { words }))),
    starts.map(() => ({
      status: 2,
      firstLine: "the folder of the sources was not given",
    })),
  );
});

test("says that the folder of the sources was not found, and exits with 2, when --sources names nothing that is there or names a file", () => {
  const folder = folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT });
  const notFound = {
    status: 2,
    firstLine: "the folder of the sources was not found",
  };
  assert.deepEqual(
    ["nowhere", "main.tf"].map((sources) =>
      whatStopped(lintStartedIn(folder, { words: ["--sources", sources] })),
    ),
    [notFound, notFound],
  );
});

test("says that terraform was not found, and exits with 2, when PATH holds no terraform, and prints no fault of the text before it", () => {
  const empty = mkdtempSync(join(tmpdir(), "code-checks-path-"));
  assert.deepEqual(
    [MAIN_WITHOUT_A_FAULT, RESOURCE_WITH_A_PROVISIONER].map((main) => {
      const run = lintStartedIn(folderWith({ "main.tf": main }), {
        variables: { PATH: empty },
      });
      return { ...whatStopped(run), lines: run.lines.length };
    }),
    [
      { status: 2, firstLine: "terraform was not found", lines: 2 },
      { status: 2, firstLine: "terraform was not found", lines: 2 },
    ],
  );
});

test("says that terraform was not found, and exits with 2, when the terraform of PATH prints nothing and exits with 1 when it is asked for its version", () => {
  assert.deepEqual(
    whatStopped(
      lintStartedIn(folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT }), {
        variables: { PATH: pathWith(terraformThatAnswers("exit 1")) },
      }),
    ),
    { status: 2, firstLine: "terraform was not found" },
  );
});

test("says that terraform could not be started, and exits with 2, when it is gone after it gave its version", () => {
  const programs = [
    programNamed("git", String.raw`printf 'main.tf\0'`),
    terraformThatAnswers('/bin/rm "$0"'),
  ];
  assert.deepEqual(
    whatStopped(
      lintStartedIn(folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT }), {
        variables: {
          PATH: programs.map((program) => dirname(program)).join(":"),
        },
      }),
    ),
    { status: 2, firstLine: "terraform could not be started" },
  );
});

test("says that terraform was ended by a signal, and exits with 2, when the signal ends its fmt, its init or its validate", () => {
  const folder = folderWith({ "main.tf": RESOURCE_WITH_A_PROVISIONER });
  const words = ["fmt", "init", "validate"];
  assert.deepEqual(
    words.map((word) => {
      const terraform = terraformThatAnswers(
        `[ "$1" != ${word} ] || kill -KILL $$`,
      );
      const { status, output } = lintStartedIn(folder, {
        variables: { PATH: pathWith(terraform) },
      });
      return { status, output };
    }),
    words.map(() => ({
      status: 2,
      output: "terraform was ended by the signal SIGKILL\n",
    })),
  );
});

test("says that git ls-files failed, and exits with 2, in a folder outside a repository of git", () => {
  const folder = mkdtempSync(join(tmpdir(), "code-checks-sources-"));
  writeFilesIn(folder, { "main.tf": VERSION_OF_TERRAFORM });
  assert.deepEqual(whatStopped(lintStartedIn(folder)), {
    status: 2,
    firstLine: "git ls-files failed",
  });
});

test("says that the folder holds no .tf file, and exits with 2, when its only Terraform file is a .tfvars file or its only .tf file is one that git ignores", () => {
  const noTf = { status: 2, firstLine: "the folder holds no .tf file" };
  assert.deepEqual(
    [
      repositoryOfGitWith({ "values.tfvars": text('name = "a"') }),
      repositoryOfGitWith({
        ".gitignore": text("main.tf"),
        "main.tf": VERSION_OF_TERRAFORM,
      }),
    ].map((folder) => whatStopped(lintStartedIn(folder))),
    [noTf, noTf],
  );
});

test("prints the error of terraform validate with its file and its line for a reference that no file declares", () => {
  const run = lintStartedIn(
    folderWith({ "main.tf": text('output "b" {', "  value = var.nope", "}") }),
  );
  assert.deepEqual(
    {
      status: run.status,
      validation: run.output.includes("on main.tf line 2,"),
      error: run.output.includes("Reference to undeclared input variable"),
    },
    { status: 1, validation: true, error: true },
  );
});

test("prints what terraform init printed and does not start terraform validate, without the network, on a folder that requires a provider and holds no lock file", async () => {
  const run = lintStartedIn(
    repositoryOfGitWith({ "terraform.tf": REQUIRES_NEON }),
    {
      variables: await variablesWithoutTheNetwork(),
    },
  );
  assert.deepEqual(
    {
      status: run.status,
      init: run.output.includes("Failed to query available provider packages"),
      validation: run.output.includes("Missing required provider"),
    },
    { status: 1, init: true, validation: false },
  );
});

test("exits with 0, without the network and without a key, on a folder whose terraform block holds a backend of S3", async () => {
  const folder = repositoryOfGitWith({
    "terraform.tf": text(
      "terraform {",
      '  required_version = "~> 1.17"',
      '  backend "s3" {',
      '    bucket = "state"',
      '    key    = "main.tfstate"',
      '    region = "ap-northeast-2"',
      "  }",
      "}",
    ),
    "main.tf": MAIN_WITHOUT_A_FAULT,
  });
  const run = lintStartedIn(folder, {
    variables: {
      ...(await variablesWithoutTheNetwork()),
      AWS_ACCESS_KEY_ID: "",
      AWS_SECRET_ACCESS_KEY: "",
      AWS_PROFILE: "",
    },
  });
  assert.equal(run.status, 0, run.output);
});

test("ends without waiting for input when its standard input is open, with a terraform that waits for a line when init is started without -input=false", async () => {
  const terraform = terraformThatAnswers(
    [
      'case " $* " in',
      '  *" init "*) case " $* " in *" -input=false "*) ;; *) read line ;; esac ;;',
      "esac",
      "exit 0",
    ].join("\n"),
  );
  const started = spawn(process.execPath, [script, "--sources", "."], {
    cwd: folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT }),
    env: { ...process.env, PATH: pathWith(terraform) },
    stdio: ["pipe", "ignore", "ignore"],
    timeout: MILLISECONDS_BEFORE_A_START_IS_ENDED,
  });
  const status = await statusAtTheEndOf(started);
  started.stdin.end();
  assert.equal(status, 0);
});

function mirrorWithAProvider() {
  const mirror = mkdtempSync(join(tmpdir(), "code-checks-mirror-"));
  const platform = `${process.platform}_${process.arch === "x64" ? "amd64" : process.arch}`;
  const folder = join(mirror, "example.com", "test", "fake", "1.0.0", platform);
  mkdirSync(folder, { recursive: true });
  const provider = join(folder, "terraform-provider-fake_v1.0.0");
  writeFileSync(provider, "#!/bin/sh\nexit 1\n");
  chmodSync(provider, 0o755);
  const settings = join(mirror, "terraform.tfrc");
  writeFileSync(
    settings,
    text(
      "provider_installation {",
      "  filesystem_mirror {",
      `    path = "${mirror}"`,
      "  }",
      "}",
    ),
  );
  return settings;
}

test("prints what terraform init printed, exits with 1 and writes no lock file, on a folder that requires a provider of a mirror on the machine and holds no lock file", async () => {
  const folder = repositoryOfGitWith({
    "terraform.tf": text(
      "terraform {",
      '  required_version = "~> 1.17"',
      "  required_providers {",
      '    fake = { source = "example.com/test/fake", version = "1.0.0" }',
      "  }",
      "}",
    ),
  });
  const run = lintStartedIn(folder, {
    variables: {
      ...(await variablesWithoutTheNetwork()),
      TF_CLI_CONFIG_FILE: mirrorWithAProvider(),
    },
  });
  assert.deepEqual(
    {
      status: run.status,
      init: run.output.includes("Provider dependency changes detected"),
      files: readdirSync(folder).toSorted(),
    },
    { status: 1, init: true, files: [".git", "terraform.tf"] },
  );
});

test("leaves the temporary folder of the machine empty and writes no .terraform into the folder of the sources, whether the validation passes or fails", () => {
  const temporary = mkdtempSync(join(tmpdir(), "code-checks-tmpdir-"));
  const passing = folderWith({
    "main.tf": text('module "part" {', '  source = "./part"', "}"),
    "part/main.tf": MAIN_WITHOUT_A_FAULT,
  });
  const failing = folderWith({
    "main.tf": text('module "part" {', '  source = "./part"', "}"),
    "part/main.tf": text('output "b" {', "  value = var.nope", "}"),
  });
  assert.deepEqual(
    [passing, failing].map((folder) => ({
      status: lintStartedIn(folder, { variables: { TMPDIR: temporary } })
        .status,
      temporary: readdirSync(temporary),
      sources: readdirSync(folder).toSorted(),
    })),
    [
      {
        status: 0,
        temporary: [],
        sources: [".git", "main.tf", "part", "terraform.tf"],
      },
      {
        status: 1,
        temporary: [],
        sources: [".git", "main.tf", "part", "terraform.tf"],
      },
    ],
  );
});

test("leaves the bytes of a file that terraform fmt reports as they were", () => {
  const folder = folderWith({ "main.tf": text("locals {", " a = 1", "}") });
  const before = filesAndBytesIn(folder);
  const status = lintStartedIn(folder).status;
  assert.deepEqual(
    { status, after: filesAndBytesIn(folder) },
    { status: 1, after: before },
  );
});

test("leaves a folder that requires no provider and holds no lock file without .terraform and without a lock file", () => {
  const folder = folderWith({ "main.tf": MAIN_WITHOUT_A_FAULT });
  const { status } = lintStartedIn(folder);
  assert.deepEqual(
    { status, files: readdirSync(folder).toSorted() },
    { status: 0, files: [".git", "main.tf", "terraform.tf"] },
  );
});

test("leaves the files and the lock file of a folder that requires a provider as they were, without the network and with a fault of the text", async () => {
  const folder = repositoryOfGitWith({
    "terraform.tf": REQUIRES_NEON,
    ".terraform.lock.hcl": LOCK_FILE_OF_NEON,
    "main.tf": RESOURCE_WITH_COUNT,
  });
  const before = filesAndBytesIn(folder);
  const run = lintStartedIn(folder, {
    variables: await variablesWithoutTheNetwork(),
  });
  assert.deepEqual(
    {
      status: run.status,
      text: run.lines.includes("main.tf:2: count in a resource block"),
      after: filesAndBytesIn(folder),
    },
    { status: 1, text: true, after: before },
  );
});

test("reads the settings of code-checks and not a settings file of the same name in the folder of the sources", async () => {
  const folder = repositoryOfGitWith({
    "terraform.tf": REQUIRES_NEON,
    "main.tf": text('resource "neon_project" "main" {}'),
    "terraform/resources.json": JSON.stringify({
      argumentsThatKeepASecret: [],
      resourcesWhoseSecretTheStateKeeps: [],
      resourcesThatHoldData: [],
    }),
  });
  const run = lintStartedIn(folder, {
    variables: await variablesWithoutTheNetwork(),
  });
  assert.deepEqual(
    {
      status: run.status,
      text: run.lines.includes(
        "main.tf:1: a resource that holds data without prevent_destroy = true",
      ),
    },
    { status: 1, text: true },
  );
});

test("the files of the lint of Terraform in code-checks: the command, its settings, a test of the command and a test of the reading of the text", () => {
  const files = spawnSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    {
      cwd: codeChecks,
      encoding: "utf8",
      env: variablesWithoutThoseOfACommandOfGit(),
    },
  ).stdout.split("\n");
  const ofTheLint = [
    "scripts/lint-terraform.ts",
    "terraform/resources.json",
    "scripts/lint-terraform.test.ts",
    "scripts/terraform-reading.test.ts",
  ];
  assert.deepEqual(
    ofTheLint.filter((file) => files.includes(file)),
    ofTheLint,
  );
});
