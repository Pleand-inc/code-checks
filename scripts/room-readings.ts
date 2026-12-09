import { spawnSync } from "node:child_process";
import { cpus } from "node:os";

const WHOLE_NUMBER = /^\d+$/;

const SECONDS_OF_A_FIRST_MEASURE = 1;

export function timesOfTheCores() {
  return cpus().map((core) => core.times);
}

export type TimesOfACore = ReturnType<typeof timesOfTheCores>[number];

function spentIn(times: TimesOfACore) {
  return times.user + times.nice + times.sys + times.irq + times.idle;
}

function sumOf(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0);
}

export function busyCoresBetween(
  earlier: TimesOfACore[],
  later: TimesOfACore[],
) {
  const spent = sumOf(later.map(spentIn)) - sumOf(earlier.map(spentIn));
  const idle =
    sumOf(later.map((times) => times.idle)) -
    sumOf(earlier.map((times) => times.idle));
  if (spent <= 0) {
    return 0;
  }
  return ((spent - idle) / spent) * later.length;
}

export function freeMemoryReadWith(program: string) {
  const level = spawnSync(program, ["-n", "kern.memorystatus_level"]);
  const printed = String(level.stdout).trim();
  if (level.status !== 0 || !WHOLE_NUMBER.test(printed)) {
    return undefined;
  }
  return Number(printed);
}

export interface Readings {
  busyCores: number;
  freeMemory: ReturnType<typeof freeMemoryReadWith>;
}

export function secondsOfAFirstMeasure(secondsBetweenLooks: number) {
  return Math.min(SECONDS_OF_A_FIRST_MEASURE, secondsBetweenLooks);
}
