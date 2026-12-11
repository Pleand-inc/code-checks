import { basename } from "node:path";

import * as z from "zod";

const FLAG_OF_A_LEVEL = { forbid: "-F", deny: "-D", allow: "-A" } as const;

const levels = ["forbid", "deny", "allow"] as const;

const levelsForm = z.array(
  z.strictObject({ lint: z.string().min(1), level: z.enum(levels) }),
);

export function argumentsOfTheLevels(json: string) {
  return levelsForm
    .parse(JSON.parse(json))
    .flatMap(({ lint, level }) => [FLAG_OF_A_LEVEL[level], lint]);
}

const SETTINGS_FILES = [
  "clippy.toml",
  ".clippy.toml",
  "rustfmt.toml",
  ".rustfmt.toml",
];

const HEADING_OF_A_TABLE = /^\s*\[+\s*([^\]\s]+)\s*\]+/;
const KEY = /^\s*([\w.-]+)\s*=/;
const TABLE_OF_LINTS = /^(?:workspace\.)?lints(?:\.|$)/;
const FLAGS_OF_THE_COMPILER = /rustflags/i;
const FILE_OF_THE_SETTINGS_OF_CARGO = /(?:^|\/)\.cargo\//;

function keyUnder(table: string, line: string) {
  const key = KEY.exec(line)?.[1];
  if (key === undefined) {
    return undefined;
  }
  return table === "" ? key : `${table}.${key}`;
}

function linesOfTheLintsOf(manifest: string) {
  let table = "";
  return manifest.split("\n").flatMap((line, index) => {
    const heading = HEADING_OF_A_TABLE.exec(line)?.[1];
    table = heading ?? table;
    const path = heading ?? keyUnder(table, line);
    return path !== undefined && TABLE_OF_LINTS.test(path) ? [index + 1] : [];
  });
}

function linesWithFlagsOfTheCompiler(text: string) {
  return text
    .split("\n")
    .flatMap((line, index) =>
      FLAGS_OF_THE_COMPILER.test(line) ? [index + 1] : [],
    );
}

export function settingsOfItsOwnIn(file: string, text: string) {
  if (SETTINGS_FILES.includes(basename(file))) {
    return [`${file}: a settings file of its own`];
  }
  if (basename(file) === "Cargo.toml") {
    return linesOfTheLintsOf(text).map(
      (line) => `${file}:${line}: a table of lints of its own`,
    );
  }
  if (FILE_OF_THE_SETTINGS_OF_CARGO.test(file)) {
    return linesWithFlagsOfTheCompiler(text).map(
      (line) => `${file}:${line}: flags of the compiler of its own`,
    );
  }
  return [];
}
