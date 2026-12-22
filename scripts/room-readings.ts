import { spawnSync } from "node:child_process";
import { cpus } from "node:os";

import {
  type Cores,
  cores,
  percent,
} from "code-checks/scripts/kinds-of-numbers";
import { plain } from "code-checks/values/kind";
import { milliseconds, type Seconds, seconds } from "code-checks/values/time";

const WHOLE_NUMBER = /^\d+$/;

const SECONDS_OF_A_FIRST_MEASURE = 1;

export function timesOfTheCores() {
  return cpus().map((core) => core.times);
}

export type TimesOfACore = ReturnType<typeof timesOfTheCores>[number];

function spentIn(times: TimesOfACore) {
  return milliseconds.of(
    times.user + times.nice + times.sys + times.irq + times.idle,
  );
}

function idleIn(times: TimesOfACore) {
  return milliseconds.of(times.idle);
}

export function busyCoresBetween(
  earlier: TimesOfACore[],
  later: TimesOfACore[],
) {
  const spent =
    plain(milliseconds.sum(later.map(spentIn))) -
    plain(milliseconds.sum(earlier.map(spentIn)));
  const idle =
    plain(milliseconds.sum(later.map(idleIn))) -
    plain(milliseconds.sum(earlier.map(idleIn)));
  if (spent <= 0) {
    return cores.of(0);
  }
  return cores.of(((spent - idle) / spent) * later.length);
}

export function freeMemoryReadWith(program: string) {
  const level = spawnSync(program, ["-n", "kern.memorystatus_level"]);
  const printed = String(level.stdout).trim();
  if (level.status !== 0 || !WHOLE_NUMBER.test(printed)) {
    return undefined;
  }
  const share = Number(printed);
  return percent.is(share) ? percent.of(share) : undefined;
}

export interface Readings {
  busyCores: Cores;
  freeMemory: ReturnType<typeof freeMemoryReadWith>;
}

export function secondsOfAFirstMeasure(secondsBetweenLooks: Seconds) {
  return seconds.of(
    Math.min(SECONDS_OF_A_FIRST_MEASURE, plain(secondsBetweenLooks)),
  );
}
