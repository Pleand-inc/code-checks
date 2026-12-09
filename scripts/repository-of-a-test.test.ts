import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  copyOfCodeChecksWith,
  repositoryOfGitWith,
} from "code-checks/scripts/repository-of-a-test";

const codeChecks = join(import.meta.dirname, "..");

test("a repository of a test is a git repository whose top is its folder, and holds the files it was given", () => {
  const root = repositoryOfGitWith({ "scripts/a.ts": "const a = 1;\n" });
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.deepEqual(
    {
      top: realpathSync(top.stdout.trim()),
      file: readFileSync(join(root, "scripts", "a.ts"), "utf8"),
    },
    { top: root, file: "const a = 1;\n" },
  );
});

function filesIn(root: string, folder: string) {
  return globSync("**", { cwd: join(root, folder) }).toSorted();
}

function sameFileIn(copy: string, path: string) {
  return (
    realpathSync(join(copy, path)) === realpathSync(join(codeChecks, path))
  );
}

test("a copy of code-checks holds the scripts/, the parts/ and the package.json of code-checks, links the packages that the scripts import, and holds each program given, which runs", () => {
  const copy = copyOfCodeChecksWith({
    "a-program": `#!${process.execPath}\nconsole.log("a-program ran");\n`,
  });
  const program = spawnSync(join(copy, "node_modules", ".bin", "a-program"), {
    encoding: "utf8",
  });
  assert.deepEqual(
    {
      scripts: filesIn(copy, "scripts"),
      parts: filesIn(copy, "parts"),
      manifest: readFileSync(join(copy, "package.json"), "utf8"),
      zod: sameFileIn(copy, "node_modules/zod"),
      program: program.stdout,
    },
    {
      scripts: filesIn(codeChecks, "scripts"),
      parts: filesIn(codeChecks, "parts"),
      manifest: readFileSync(join(codeChecks, "package.json"), "utf8"),
      zod: true,
      program: "a-program ran\n",
    },
  );
});
