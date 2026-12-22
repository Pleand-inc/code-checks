import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { getSystemErrorName } from "node:util";

import { statusOfAnEnd } from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import { line } from "code-checks/values/places";
import { exitStatus } from "code-checks/values/processes";
import * as z from "zod";

const MILLISECONDS_BETWEEN_TWO_LOOKS = 20;

const MILLISECONDS_THAT_A_STAND_IN_WAITS = 5_000;

export const WAITS_AND_ENDS_BY_ITSELF =
  `setTimeout(() => {}, ${MILLISECONDS_THAT_A_STAND_IN_WAITS});` as const;

const WAIT_OF_ITS_OWN =
  /\bsetInterval\s*\(|\bsetTimeout\s*\(\s*(?:\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null)|function\s*\(\s*\)\s*\{\s*\})\s*,\s*\d/g;

function lineAfter(before: string) {
  return line.of(before.split("\n").length);
}

export function linesWithAWaitOfItsOwn(text: string) {
  return Array.from(text.matchAll(WAIT_OF_ITS_OWN), (call) =>
    lineAfter(text.slice(0, call.index)),
  );
}

const FILES_THAT_STAND_INS_ARE_WRITTEN_IN = [
  "lint/**/*.test.ts",
  "scripts/**/*.test.ts",
  "scripts/*-of-a-test.ts",
];

export function filesThatStandInsAreWrittenIn(repository: string) {
  return globSync(FILES_THAT_STAND_INS_ARE_WRITTEN_IN, {
    cwd: repository,
  }).toSorted();
}

export function waitsOfTheirOwnIn(repository: string) {
  return filesThatStandInsAreWrittenIn(repository).flatMap((file) =>
    linesWithAWaitOfItsOwn(readFileSync(join(repository, file), "utf8")).map(
      (found) => `${file}:${plain(found)}` as const,
    ),
  );
}

function outputEnded() {
  return new Error("the output ended before the next line");
}

function readLinesOf(stream: Readable) {
  const reader = createInterface({ input: stream, crlfDelay: Infinity });
  function closeTheReader() {
    reader.close();
  }
  stream.once("close", closeTheReader);
  reader.once("close", () => {
    stream.off("close", closeTheReader);
  });
  return reader[Symbol.asyncIterator]();
}

const linesOfTheOutputs = new WeakMap<
  Readable,
  ReturnType<typeof readLinesOf>
>();

function linesOf(stream: Readable) {
  const read = linesOfTheOutputs.get(stream);
  if (read !== undefined) {
    return read;
  }
  const lines = readLinesOf(stream);
  linesOfTheOutputs.set(stream, lines);
  return lines;
}

function endedBeforeTheFirstWait(stream: Readable) {
  return (
    !linesOfTheOutputs.has(stream) && (stream.readableEnded || stream.destroyed)
  );
}

export async function nextLineOf(stream: Readable) {
  if (endedBeforeTheFirstWait(stream)) {
    throw outputEnded();
  }
  const next = await linesOf(stream).next();
  if (next.done === true) {
    throw outputEnded();
  }
  return next.value;
}

const endOfAProcess = z.tuple([
  statusOfAnEnd.nullable(),
  z.string().nullable(),
]);

function hasEnded(started: ChildProcess) {
  return started.exitCode !== null || started.signalCode !== null;
}

function failureOfTheStart(code: string) {
  return Object.assign(new Error(`the process could not be started: ${code}`), {
    code,
  });
}

function statusOf(ended: ChildProcess) {
  return ended.exitCode === null ? null : exitStatus.of(ended.exitCode);
}

export async function statusAtTheEndOf(started: ChildProcess) {
  if (started.exitCode !== null && started.exitCode < 0) {
    throw failureOfTheStart(getSystemErrorName(started.exitCode));
  }
  if (hasEnded(started)) {
    return statusOf(started);
  }
  const [status] = endOfAProcess.parse(await once(started, "exit"));
  return status;
}

export async function writtenBeforeTheEnd(started: ChildProcess, file: string) {
  while (!existsSync(file)) {
    if (hasEnded(started)) {
      return existsSync(file);
    }
    await wait(MILLISECONDS_BETWEEN_TWO_LOOKS);
  }
  return true;
}
