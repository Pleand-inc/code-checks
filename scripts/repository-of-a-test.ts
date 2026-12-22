import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const FOLDERS_THAT_THE_SCRIPTS_IMPORT = ["scripts", "parts", "values"];

const PACKAGES_THAT_THE_SCRIPTS_IMPORT = ["zod"];

const codeChecks = join(import.meta.dirname, "..");

export function writeFilesIn(root: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function folderOfATest(name: string) {
  return realpathSync(mkdtempSync(join(tmpdir(), `code-checks-${name}-`)));
}

export function repositoryOfGitWith(files: Record<string, string>) {
  const root = folderOfATest("repository");
  assert.equal(spawnSync("git", ["init", "--quiet"], { cwd: root }).status, 0);
  writeFilesIn(root, files);
  return root;
}

export function copyOfCodeChecksWith(programs: Record<string, string>) {
  const copy = folderOfATest("copy");
  for (const folder of FOLDERS_THAT_THE_SCRIPTS_IMPORT) {
    cpSync(join(codeChecks, folder), join(copy, folder), { recursive: true });
  }
  cpSync(join(codeChecks, "package.json"), join(copy, "package.json"));
  mkdirSync(join(copy, "node_modules", ".bin"), { recursive: true });
  for (const name of PACKAGES_THAT_THE_SCRIPTS_IMPORT) {
    symlinkSync(
      join(codeChecks, "node_modules", name),
      join(copy, "node_modules", name),
    );
  }
  for (const [name, text] of Object.entries(programs)) {
    const program = join(copy, "node_modules", ".bin", name);
    writeFileSync(program, text);
    chmodSync(program, 0o755);
  }
  return copy;
}

export function gitOfATestIn(root: string, words: string[]) {
  const run = spawnSync(
    "git",
    [
      "-c",
      "user.name=code-checks",
      "-c",
      "user.email=code-checks@example.invalid",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "commit.gpgsign=false",
      ...words,
    ],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(run.status, 0, run.stderr);
}

export function branchOfGitWith(files: Record<string, string>) {
  const root = repositoryOfGitWith(files);
  gitOfATestIn(root, ["checkout", "-q", "-b", "work"]);
  gitOfATestIn(root, ["add", "-A"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "the base"]);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  return root;
}
