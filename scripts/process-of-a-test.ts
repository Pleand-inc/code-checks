import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { getSystemErrorName } from "node:util";

import * as z from "zod";

const MILLISECONDS_BETWEEN_TWO_LOOKS = 20;

const MILLISECONDS_THAT_A_STAND_IN_WAITS = 5_000;

export const WAITS_AND_ENDS_BY_ITSELF =
  `setTimeout(() => {}, ${MILLISECONDS_THAT_A_STAND_IN_WAITS});` as const;

const WAIT_OF_ITS_OWN =
  /\bsetInterval\s*\(|\bsetTimeout\s*\(\s*(?:\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null)|function\s*\(\s*\)\s*\{\s*\})\s*,\s*\d/g;

function lineAt(text: string, index: number) {
  return text.slice(0, index).split("\n").length;
}

export function linesWithAWaitOfItsOwn(text: string) {
  return Array.from(text.matchAll(WAIT_OF_ITS_OWN), (call) =>
    lineAt(text, call.index),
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
      (line) => `${file}:${line}` as const,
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
  const line = await linesOf(stream).next();
  if (line.done === true) {
    throw outputEnded();
  }
  return line.value;
}

const endOfAProcess = z.tuple([z.number().nullable(), z.string().nullable()]);

function hasEnded(started: ChildProcess) {
  return started.exitCode !== null || started.signalCode !== null;
}

function failureOfTheStart(errorNumber: number) {
  const code = getSystemErrorName(errorNumber);
  return Object.assign(new Error(`the process could not be started: ${code}`), {
    code,
  });
}

export async function statusAtTheEndOf(started: ChildProcess) {
  if (started.exitCode !== null && started.exitCode < 0) {
    throw failureOfTheStart(started.exitCode);
  }
  if (hasEnded(started)) {
    return started.exitCode;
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
