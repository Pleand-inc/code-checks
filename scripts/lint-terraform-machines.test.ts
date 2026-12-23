import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { programNamed } from "code-checks/scripts/ledger-of-a-test";

const testsOfTheLint = join(import.meta.dirname, "lint-terraform.test.ts");

const RESULT_OF_A_TEST = /^(ok|not ok) \d+ - (.*)$/;

function folderOfATest(name: string) {
  return mkdtempSync(join(tmpdir(), `code-checks-${name}-`));
}

function testsOfTheLintRunWith(variables: NodeJS.ProcessEnv) {
  const run = spawnSync(
    process.execPath,
    ["--test", "--test-reporter=tap", testsOfTheLint],
    {
      encoding: "utf8",
      env: { ...process.env, NODE_TEST_CONTEXT: undefined, ...variables },
    },
  );
  const results = run.stdout.split("\n").flatMap((line) => {
    const result = RESULT_OF_A_TEST.exec(line.trim());
    return result === null
      ? []
      : [{ passed: result[1] === "ok", name: result[2] }];
  });
  return {
    passed: results.filter(({ passed }) => passed).map(({ name }) => name),
    failed: results.filter(({ passed }) => !passed).map(({ name }) => name),
  };
}

function pathWithGitAlone() {
  const folder = folderOfATest("path-with-git");
  const git = spawnSync("/bin/sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim();
  symlinkSync(git, join(folder, "git"));
  return folder;
}

async function aPortThatRefuses() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (address === null || typeof address === "string") {
    throw new Error("the server of the test has no port");
  }
  return address.port;
}

test("on a machine without terraform, each test of the command that starts it on a folder with a .tf file and gives it no PATH of its own fails", () => {
  const { passed, failed } = testsOfTheLintRunWith({
    PATH: pathWithGitAlone(),
  });
  assert.deepEqual(
    { passed: passed.toSorted(), failed: failed.length > 20 },
    {
      passed: [
        "ends without waiting for input when its standard input is open, with a terraform that waits for a line when init is started without -input=false",
        "says that terraform could not be started, and exits with 2, when it is gone after it gave its version",
        "says that terraform was ended by a signal, and exits with 2, when the signal ends its fmt, its init or its validate",
        "says that terraform was not found, and exits with 2, when PATH holds no terraform, and prints no fault of the text before it",
        "says that terraform was not found, and exits with 2, when the terraform of PATH prints nothing and exits with 1 when it is asked for its version",
        "says that the folder of the sources was not given, and exits with 2, when it is started without --sources, with --sources without a value, with an option that it does not know or with an argument without an option",
        "the files of the lint of Terraform in code-checks: the command, its settings, a test of the command and a test of the reading of the text",
      ],
      failed: true,
    },
  );
});

test("on a machine without the network the tests of the command pass", async () => {
  const proxy = `http://127.0.0.1:${await aPortThatRefuses()}` as const;
  const { failed } = testsOfTheLintRunWith({
    HTTPS_PROXY: proxy,
    HTTP_PROXY: proxy,
  });
  assert.deepEqual(failed, []);
});

test("each test that starts the command on a folder that requires a provider of a registry sets HTTPS_PROXY and HTTP_PROXY itself", () => {
  const log = join(folderOfATest("inits"), "inits");
  const terraform = programNamed(
    "terraform",
    [
      'if [ "$1" = init ] && grep -qs \'source *= *"[a-z]\' *.tf; then',
      '  if [ -n "$HTTPS_PROXY" ] && [ -n "$HTTP_PROXY" ]; then',
      '    echo with >> "$INITS_OF_THE_LINT"',
      "  else",
      '    echo without >> "$INITS_OF_THE_LINT"',
      "  fi",
      "fi",
      "exit 0",
    ].join("\n"),
  );
  testsOfTheLintRunWith({
    PATH: `${dirname(terraform)}:${process.env.PATH ?? ""}`,
    INITS_OF_THE_LINT: log,
    HTTPS_PROXY: "",
    HTTP_PROXY: "",
  });
  const inits = existsSync(log) ? readFileSync(log, "utf8").split("\n") : [];
  assert.deepEqual(
    { with: inits.includes("with"), without: inits.includes("without") },
    { with: true, without: false },
  );
});
