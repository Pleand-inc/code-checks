import { basename } from "node:path";

import * as z from "zod";

const FLAG_OF_A_LEVEL = {
  forbid: "-F",
  deny: "-D",
  allow: "-A",
  "force-warn": "--force-warn",
} as const;

const levels = ["forbid", "deny", "allow", "force-warn"] as const;

const levelsForm = z.array(
  z.strictObject({ lint: z.string().min(1), level: z.enum(levels) }),
);

export function argumentsOfTheLevels(json: string, leftOut?: string) {
  return levelsForm
    .parse(JSON.parse(json))
    .filter(({ lint }) => lint !== leftOut)
    .flatMap(({ lint, level }) => [FLAG_OF_A_LEVEL[level], lint]);
}

const SETTINGS_FILES = [
  "clippy.toml",
  ".clippy.toml",
  "rustfmt.toml",
  ".rustfmt.toml",
];

const SPACE_OR_QUOTE = /[\s"']/g;
const HEADING_OF_A_TABLE = /^\[([^\]]*)\]/;
const KEY = /^([\w.-]+)=/g;
const KEY_OF_AN_INLINE_TABLE = /[{,]([\w.-]+)=/g;
const TABLE_OF_LINTS = /^(?:workspace\.)?lints(?:\.|$)/;
const FLAGS_OF_THE_COMPILER = /rustflags/i;
const FILE_OF_THE_SETTINGS_OF_CARGO = /(?:^|\/)\.cargo\//;

function pathsSetBy(line: string, table: string) {
  return Array.from(line.matchAll(KEY), ([, key]) => [
    `${table}${key}`,
    ...Array.from(
      line.matchAll(KEY_OF_AN_INLINE_TABLE),
      ([, inner]) => `${table}${key}.${inner}` as const,
    ),
  ]).flat();
}

function linesOfTheLintsOf(manifest: string) {
  let table = "";
  return manifest.split("\n").flatMap((line, index) => {
    const bare = line.replaceAll(SPACE_OR_QUOTE, "");
    const heading = HEADING_OF_A_TABLE.exec(bare)?.[1];
    table = heading === undefined ? table : `${heading}.`;
    const paths = heading === undefined ? pathsSetBy(bare, table) : [heading];
    return paths.some((path) => TABLE_OF_LINTS.test(path)) ? [index + 1] : [];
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
      (line) => `${file}:${line}: a table of lints of its own` as const,
    );
  }
  if (FILE_OF_THE_SETTINGS_OF_CARGO.test(file)) {
    return linesWithFlagsOfTheCompiler(text).map(
      (line) => `${file}:${line}: flags of the compiler of its own` as const,
    );
  }
  return [];
}
