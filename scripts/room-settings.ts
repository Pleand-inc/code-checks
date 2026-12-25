import { existsSync, readFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { join } from "node:path";

import {
  countOfProcesses,
  percent,
} from "code-checks/scripts/kinds-of-numbers";
import {
  countOfProcessesFromOne,
  percentUpTo100,
  secondsOverZero,
} from "code-checks/scripts/schemas-of-numbers";
import { minutes, seconds } from "code-checks/values/time";
import * as z from "zod";

const WHOLE_NUMBER_OVER_ZERO = /^[1-9]\d*$/;

const NUMBER_WITHOUT_A_SIGN = /^\d+(?:\.\d+)?$/;

const LENGTH_OF_A_WAIT = minutes.of(60);

const valueOfAVariable = z
  .string()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

const variablesOfARun = z.object({
  CLAUDE_CODE_SESSION_ID: valueOfAVariable,
  MACHINE_ROOM_LEDGER: valueOfAVariable,
  MACHINE_ROOM_HELD: valueOfAVariable.pipe(
    z
      .string()
      .regex(WHOLE_NUMBER_OVER_ZERO, "is not a whole number over 0")
      .transform(Number)
      .refine(countOfProcesses.is, "is not a whole number over 0")
      .transform(countOfProcesses.of)
      .optional(),
  ),
  MACHINE_ROOM_PLACED: valueOfAVariable,
  MACHINE_ROOM_WAIT_MINUTES: valueOfAVariable.pipe(
    z
      .string()
      .regex(NUMBER_WITHOUT_A_SIGN, "is not a number over 0")
      .transform(Number)
      .refine(
        (length) => minutes.is(length) && length > 0,
        "is not a number over 0",
      )
      .transform(minutes.of)
      .default(LENGTH_OF_A_WAIT),
  ),
});

const filledWord = z.string().min(1);

export const wordsOfACommand = z.tuple([filledWord], filledWord);

export type WordsOfACommand = z.infer<typeof wordsOfACommand>;

const settingsOfALedger = z.object({
  limit: countOfProcessesFromOne.default(
    countOfProcesses.of(availableParallelism()),
  ),
  memoryFloor: percentUpTo100.default(percent.of(30)),
  secondsBetweenLooks: secondsOverZero.default(seconds.of(5)),
  placer: wordsOfACommand.optional(),
});

export type Settings = z.infer<typeof settingsOfALedger>;

export function countIn(word: string | undefined) {
  if (word === undefined || !WHOLE_NUMBER_OVER_ZERO.test(word)) {
    return undefined;
  }
  const count = Number(word);
  return countOfProcesses.is(count) ? countOfProcesses.of(count) : undefined;
}

export const STATUS_OF_A_REFUSAL = 2;

function refusalOf(
  error: z.ZodError,
  lineOf: (key: string, message: string) => string,
) {
  return new Error(
    error.issues
      .map((issue) => lineOf(issue.path.join("."), issue.message))
      .join("\n"),
  );
}

export function variablesOfTheRoom(environment: NodeJS.ProcessEnv) {
  const read = variablesOfARun.safeParse(environment);
  if (!read.success) {
    throw refusalOf(read.error, (key, message) => `${key} ${message}` as const);
  }
  return {
    ledger:
      read.data.MACHINE_ROOM_LEDGER ??
      join(homedir(), ".local", "state", "machine-room"),
    held: read.data.MACHINE_ROOM_HELD,
    placed: read.data.MACHINE_ROOM_PLACED,
    session: read.data.CLAUDE_CODE_SESSION_ID,
    minutesOfAWait: read.data.MACHINE_ROOM_WAIT_MINUTES,
  };
}

function jsonIn(file: string) {
  try {
    return z.unknown().parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    throw new Error(`${file}: it is not JSON`);
  }
}

export function settingsIn(ledger: string) {
  const file = join(ledger, "settings.json");
  if (!existsSync(file)) {
    return settingsOfALedger.parse({});
  }
  const read = settingsOfALedger.safeParse(jsonIn(file));
  if (!read.success) {
    throw refusalOf(
      read.error,
      (key, message) => `${file}: ${key}: ${message}` as const,
    );
  }
  return read.data;
}
