import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

import {
  commentLineNumbers,
  syntaxOf,
} from "code-checks/scripts/comment-lines";
import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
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

function commentsOf(file: string) {
  const syntax = syntaxOf(file);
  if (syntax === undefined || GENERATED_FILES.includes(basename(file))) {
    return [];
  }
  return commentLineNumbers(
    syntax,
    readFileSync(join(options.root, file), "utf8"),
  ).map((line) => `${file}:${plain(line)}` as const);
}

function run() {
  const comments = filesNotIgnoredIn(options.root).flatMap(commentsOf);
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
