import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { namesIn } from "code-checks/scripts/room-entries";
import * as z from "zod";

const DAYS_THAT_ARE_KEPT = 31;

const MILLISECONDS_IN_A_DAY = 86_400_000;

const END_OF_A_NAME = ".jsonl";

const LETTERS_OF_A_DAY = "YYYY-MM-DD".length;

const dayInIso8601 = z.iso.date();

export interface LineOfAWait {
  version: 1;
  session: string;
  asked: string;
  started?: string | undefined;
  ended: string;
}

function dayOf(time: string) {
  return time.slice(0, LETTERS_OF_A_DAY);
}

function firstDayThatIsKept(day: string) {
  const first = Date.parse(day) - DAYS_THAT_ARE_KEPT * MILLISECONDS_IN_A_DAY;
  return dayOf(new Date(first).toISOString());
}

function isOfADayBefore(name: string, first: string) {
  const day = name.slice(0, -END_OF_A_NAME.length);
  return (
    name.endsWith(END_OF_A_NAME) &&
    dayInIso8601.safeParse(day).success &&
    day < first
  );
}

export function removeWhenItCanBe(file: string) {
  try {
    rmSync(file);
  } catch {
    return;
  }
}

export function addLineIn(ledger: string, line: LineOfAWait) {
  const folder = join(ledger, "ended");
  const day = dayOf(line.ended);
  const file = join(folder, `${day}${END_OF_A_NAME}`);
  try {
    mkdirSync(folder, { recursive: true });
    appendFileSync(file, `${JSON.stringify(line)}\n`);
  } catch (error) {
    console.error(
      `${file}: the line of this command was not added: ${String(error)}`,
    );
    return;
  }
  const first = firstDayThatIsKept(day);
  for (const name of namesIn(folder)) {
    if (isOfADayBefore(name, first)) {
      removeWhenItCanBe(join(folder, name));
    }
  }
}
