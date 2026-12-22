import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

import {
  commentLineNumbers,
  syntaxOf,
} from "code-checks/scripts/comment-lines";
import { plain } from "code-checks/values/kind";

const GENERATED_FILES = ["pnpm-lock.yaml", ".terraform.lock.hcl"];

const { values: options } = parseArgs({
  options: {
    root: {
      type: "string",
      default: process.cwd(),
    },
  },
});

function filesNotIgnored() {
  const listing = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: options.root, encoding: "utf8" },
  );
  if (listing.status !== 0) {
    throw new Error(`git ls-files failed\n${listing.stderr}`);
  }
  return listing.stdout.split("\0").toSorted();
}

function commentsOf(file: string) {
  const syntax = syntaxOf(file);
  const path = join(options.root, file);
  if (
    syntax === undefined ||
    GENERATED_FILES.includes(basename(file)) ||
    !existsSync(path)
  ) {
    return [];
  }
  return commentLineNumbers(syntax, readFileSync(path, "utf8")).map(
    (line) => `${file}:${plain(line)}` as const,
  );
}

function run() {
  const comments = filesNotIgnored().flatMap(commentsOf);
  if (comments.length > 0) {
    console.log(comments.join("\n"));
    process.exitCode = 1;
  }
}

try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
