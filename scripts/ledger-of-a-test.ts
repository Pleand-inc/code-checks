import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Entry } from "code-checks/scripts/room-entries";
import {
  programOfTheLockOn,
  wordsThatLock,
} from "code-checks/scripts/room-lock";
import type { ProgramOfTheLock } from "code-checks/scripts/room-lock";
import { startOfThisProcess } from "code-checks/scripts/room-processes";
import * as z from "zod";

const NAME_OF_AN_ENTRY = /^\d+$/;

const WORDS_THAT_DO_NOT_WAIT = {
  lockf: ["-t", "0"],
  flock: ["--nonblock", "--conflict-exit-code", "75"],
} satisfies Record<ProgramOfTheLock, string[]>;

export const programOfTheLock = programOfTheLockOn(process.platform);

export const SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH = {
  limit: 1000,
  memoryFloor: 0,
  secondsBetweenLooks: 0.05,
};

export function entryWrittenIn(ledger: string, number: number) {
  return z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(readFileSync(join(ledger, String(number)), "utf8")));
}

export function folderOfATest(name: string) {
  return mkdtempSync(join(tmpdir(), `code-checks-${name}-`));
}

export function ledgerWith(settings: unknown) {
  const ledger = folderOfATest("ledger");
  writeFileSync(join(ledger, "settings.json"), JSON.stringify(settings));
  return ledger;
}

export function entryOfThisProcessWith(parts: Partial<Entry>) {
  return {
    version: 1,
    pid: process.pid,
    processStarted: startOfThisProcess(),
    processes: 1,
    folder: "/folder/of/a/command",
    command: ["a-command", "its word"],
    asked: "2026-12-08T09:00:00.000Z",
    ...parts,
  } satisfies Entry;
}

export function writeFileOfALedger(
  ledger: string,
  number: number,
  content: unknown,
) {
  writeFileSync(join(ledger, String(number)), JSON.stringify(content));
}

export function numbersIn(ledger: string) {
  return readdirSync(ledger)
    .filter((name) => NAME_OF_AN_ENTRY.test(name))
    .map(Number)
    .toSorted((first, second) => first - second);
}

export async function programThatHoldsTheLockOf(ledger: string) {
  const program = spawn(
    programOfTheLock,
    [
      ...wordsThatLock(programOfTheLock, join(ledger, "lock")),
      "/bin/sh",
      "-c",
      "echo held; read _",
    ],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  await once(program.stdout, "data");
  return program;
}

export function statusOfAProgramThatDoesNotWaitForTheLockOf(ledger: string) {
  return spawnSync(programOfTheLock, [
    ...WORDS_THAT_DO_NOT_WAIT[programOfTheLock],
    ...wordsThatLock(programOfTheLock, join(ledger, "lock")),
    "true",
  ]).status;
}

export function pidOfAProcessThatEnded() {
  return spawnSync(process.execPath, ["-e", ""]).pid;
}

export function programNamed(name: string, script: string) {
  const program = join(folderOfATest("program"), name);
  writeFileSync(program, `#!/bin/sh\n${script}\n`);
  chmodSync(program, 0o755);
  return program;
}

export function withVariables<Result>(
  variables: Record<string, string>,
  work: () => Result,
) {
  const before = Object.keys(variables).map(
    (name) => [name, process.env[name]] as const,
  );
  Object.assign(process.env, variables);
  try {
    return work();
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}
