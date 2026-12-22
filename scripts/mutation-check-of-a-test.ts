import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { basename, delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

import { column } from "code-checks/scripts/kinds-of-numbers";
import {
  FOLDER_OF_THE_RECORDS,
  recordOfARun,
} from "code-checks/scripts/mutation-records";
import { PATH_OF_THE_REPORT } from "code-checks/scripts/mutation-survivors";
import {
  branchOfGitWith,
  copyOfCodeChecksWith,
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { line } from "code-checks/values/places";
import * as z from "zod";

const mutate = fileURLToPath(new URL("mutate.ts", import.meta.url));

export const CODE_CHECKS = "node_modules/code-checks";

export const STRYKER = `${CODE_CHECKS}/node_modules/.bin/stryker` as const;

export const PACKAGE_OF_STRYKER =
  `${CODE_CHECKS}/node_modules/@stryker-mutator/core/package.json` as const;

export const COMMAND =
  'node --test --test-skip-pattern="a test left out" "lint/**/*.test.ts" "scripts/**/*.test.ts"';

export const MANIFEST = '{ "name": "a-repository", "type": "module" }\n';

const ARGUMENTS_OF_STRYKER = "arguments-of-stryker.json";

export const REPORTS_OF_THE_RUNS = "reports-of-stryker.json";

export const FILES_THAT_STRYKER_WRITES = "files-that-stryker-writes.json";

const STAND_IN_FOR_STRYKER = `#!${process.execPath}
const fs = process.getBuiltinModule("node:fs");
const runs = fs.existsSync("${ARGUMENTS_OF_STRYKER}") ? JSON.parse(fs.readFileSync("${ARGUMENTS_OF_STRYKER}", "utf8")) : [];
runs.push(process.argv.slice(2));
fs.writeFileSync("${ARGUMENTS_OF_STRYKER}", JSON.stringify(runs));
const reports = fs.existsSync("${REPORTS_OF_THE_RUNS}") ? JSON.parse(fs.readFileSync("${REPORTS_OF_THE_RUNS}", "utf8")) : [];
if (reports[runs.length - 1] !== undefined) {
  fs.writeFileSync("${PATH_OF_THE_REPORT}", reports[runs.length - 1]);
}
const written = fs.existsSync("${FILES_THAT_STRYKER_WRITES}") ? JSON.parse(fs.readFileSync("${FILES_THAT_STRYKER_WRITES}", "utf8")) : {};
for (const [file, text] of Object.entries(written)) {
  fs.writeFileSync(file, text);
}
console.log("what StrykerJS prints");
const statuses = (process.env.STATUS_OF_STRYKER ?? "0").split(",");
process.exit(Number(statuses[Math.min(runs.length, statuses.length) - 1]));
` as const;

export const SOURCE_OF_A = "export const x = 1;\n";

export const PART_A = {
  path: "scripts/a.ts",
  layer: "L",
  summary: "A part.",
  owns: ["scripts/a.test.ts"],
  waits: [],
  stays: [],
  from: [],
};

export const PART_B = {
  ...PART_A,
  path: "scripts/b.ts",
  owns: ["scripts/b.test.ts"],
};

export const KINDS = [
  {
    number: "S-1",
    name: "An encoding that only gives a type",
    sentence: "The encoding is there for the type of the text.",
    mutators: ["StringLiteral"],
    from: [],
  },
  {
    number: "S-2",
    name: "A check that only narrows a type",
    sentence: "The check is there for the type of the value.",
    mutators: ["ConditionalExpression"],
    from: [],
  },
];

const argumentsOfTheRuns = z.array(z.array(z.string()));

export function filesOfTheList(entries: unknown[]) {
  return {
    "parts/entries/all.ts":
      `export const entries = ${JSON.stringify(entries)};\n` as const,
  };
}

export function mutateIn(root: string) {
  return join(root, CODE_CHECKS, "scripts", basename(mutate));
}

export function reportWith(files: Record<string, unknown>) {
  return JSON.stringify({ schemaVersion: "1", thresholds: {}, files });
}

export function repositoryOfTheCheck(files: Record<string, string> = {}) {
  const root = branchOfGitWith({
    "package.json": MANIFEST,
    "stryker.config.json": JSON.stringify({
      commandRunner: { command: COMMAND },
    }),
    "scripts/a.ts": SOURCE_OF_A,
    "scripts/b.ts": "",
    "scripts/a.test.ts": 'import { x } from "a-repository/scripts/a";\n',
    "scripts/b.test.ts": 'import { x } from "a-repository/scripts/b";\n',
    ...filesOfTheList([PART_A, PART_B]),
    [PATH_OF_THE_REPORT]: reportWith({}),
    ...files,
  });
  mkdirSync(join(root, "node_modules"));
  symlinkSync(
    copyOfCodeChecksWith({ stryker: STAND_IN_FOR_STRYKER }),
    join(root, CODE_CHECKS),
  );
  writeFilesIn(root, {
    [PACKAGE_OF_STRYKER]: '{ "version": "10.1.1" }\n',
    [`${CODE_CHECKS}/parts/kinds.ts`]:
      `export const kinds = ${JSON.stringify(KINDS)};\n` as const,
  });
  return root;
}

function argumentsOfTheRunsIn(root: string) {
  return argumentsOfTheRuns.parse(
    JSON.parse(readFileSync(join(root, ARGUMENTS_OF_STRYKER), "utf8")),
  );
}

function argumentsOfTheOnlyRunIn(root: string) {
  const [only, ...others] = argumentsOfTheRunsIn(root);
  if (only === undefined || others.length > 0) {
    throw new Error(`StrykerJS ran ${others.length + 1} times, not once`);
  }
  return only;
}

export function checkIn(
  root: string,
  callerArguments: string[],
  statusOfStryker = "0",
) {
  rmSync(join(root, ARGUMENTS_OF_STRYKER), { force: true });
  const check = spawnSync(
    process.execPath,
    [mutateIn(root), ...callerArguments],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: [join(root, "bin"), process.env.PATH].join(delimiter),
        STATUS_OF_STRYKER: statusOfStryker,
      },
    },
  );
  return {
    status: check.status,
    signal: check.signal,
    stdout: check.stdout,
    stderr: check.stderr,
    started: () => existsSync(join(root, ARGUMENTS_OF_STRYKER)),
    argumentsOfEachRun: () => argumentsOfTheRunsIn(root),
    argumentsOfStryker: () => argumentsOfTheOnlyRunIn(root),
  };
}

export function mutatedNamesOf(check: ReturnType<typeof checkIn>) {
  const words = check.argumentsOfStryker();
  return words[words.indexOf("--mutate") + 1];
}

export function recordIn(root: string, path: string) {
  const file = join(root, FOLDER_OF_THE_RECORDS, `${path}.json`);
  if (!existsSync(file)) {
    return undefined;
  }
  return recordOfARun.parse(JSON.parse(readFileSync(file, "utf8")));
}

export function recordedRunIn(root: string, path: string) {
  const check = checkIn(root, ["--mutate", path]);
  if (check.status !== 0 || recordIn(root, path) === undefined) {
    throw new Error(`the first run of ${path} kept no record: ${check.stderr}`);
  }
  return check;
}

export function committedIn(root: string, files: Record<string, string>) {
  writeFilesIn(root, files);
  gitOfATestIn(root, ["add", "-A"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "a change"]);
}

function positionAfter(before: string) {
  const lines = before.split("\n");
  return {
    line: line.of(lines.length),
    column: column.of((lines.at(-1) ?? "").length + 1),
  };
}

export function placeIn(source: string, code: string) {
  const start = source.indexOf(code);
  if (start === -1) {
    throw new Error(`${JSON.stringify(code)} is not in the source`);
  }
  return {
    start: positionAfter(source.slice(0, start)),
    end: positionAfter(source.slice(0, start + code.length)),
  };
}
