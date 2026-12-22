import assert from "node:assert/strict";
import { cpus } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { cores, type Cores } from "code-checks/scripts/kinds-of-numbers";
import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  busyCoresBetween,
  freeMemoryReadWith,
  secondsOfAFirstMeasure,
  timesOfTheCores,
} from "code-checks/scripts/room-readings";
import type { TimesOfACore } from "code-checks/scripts/room-readings";
import { plain } from "code-checks/values/kind";
import { seconds } from "code-checks/values/time";

const NO_TIME = { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };

function coresWith(count: Cores, times: Partial<TimesOfACore>) {
  return Array.from({ length: plain(count) }, () => ({ ...NO_TIME, ...times }));
}

const TEN_CORES_AT_THE_START = coresWith(cores.of(10), {
  user: 500,
  idle: 9500,
});

const AFTER_A_MINUTE_WITH_EIGHT_BUSY = [
  ...coresWith(cores.of(8), { user: 60_500, idle: 9500 }),
  ...coresWith(cores.of(2), { user: 500, idle: 69_500 }),
];

const TEN_SECONDS_AFTER_THE_EIGHT_ENDED = [
  ...coresWith(cores.of(8), { user: 60_500, idle: 19_500 }),
  ...coresWith(cores.of(2), { user: 500, idle: 79_500 }),
];

test("the busy cores are the share of the time of all cores that was not idle, times the count of cores", () => {
  assert.equal(
    busyCoresBetween(TEN_CORES_AT_THE_START, AFTER_A_MINUTE_WITH_EIGHT_BUSY),
    8,
  );
});

test("work that ended before the earlier reading is not in the busy cores", () => {
  assert.equal(
    busyCoresBetween(
      AFTER_A_MINUTE_WITH_EIGHT_BUSY,
      TEN_SECONDS_AFTER_THE_EIGHT_ENDED,
    ),
    0,
  );
});

for (const kind of ["user", "nice", "sys", "irq"] as const) {
  test(`time of the kind ${kind} is busy time`, () => {
    assert.equal(
      busyCoresBetween(
        coresWith(cores.of(4), {}),
        coresWith(cores.of(4), { [kind]: 250, idle: 750 }),
      ),
      1,
    );
  });
}

test("no core is busy between two readings of the same moment", () => {
  assert.equal(
    busyCoresBetween(TEN_CORES_AT_THE_START, TEN_CORES_AT_THE_START),
    0,
  );
});

test("the times are read for each core of the machine", () => {
  const times = timesOfTheCores();
  assert.deepEqual(
    {
      cores: times.length,
      everyCoreHasIdleTime: times.every((core) => core.idle > 0),
    },
    { cores: cpus().length, everyCoreHasIdleTime: true },
  );
});

test("the free memory is the whole number that the program prints", () => {
  assert.equal(freeMemoryReadWith(programNamed("sysctl", "echo 24")), 24);
});

test("the program is asked for kern.memorystatus_level alone", () => {
  assert.equal(
    freeMemoryReadWith(
      programNamed(
        "sysctl",
        '[ "$*" = "-n kern.memorystatus_level" ] && echo 61',
      ),
    ),
    61,
  );
});

test(
  "macOS gives a free memory from 0 to 100",
  { skip: process.platform !== "darwin" },
  () => {
    const level = freeMemoryReadWith("sysctl");
    assert.ok(level !== undefined && plain(level) <= 100);
  },
);

const VALUES_THAT_CANNOT_BE_READ = {
  "a program that fails after it printed a number": programNamed(
    "sysctl",
    "echo 24; exit 1",
  ),
  "a program that prints no number": programNamed("sysctl", "echo unknown"),
  "a program that prints a number with a fraction": programNamed(
    "sysctl",
    "echo 24.5",
  ),
  "a program that prints a number of 309 digits": programNamed(
    "sysctl",
    `echo ${"9".repeat(309)}`,
  ),
  "a program that prints nothing": programNamed("sysctl", "true"),
  "a program that does not exist": join(folderOfATest("program"), "sysctl"),
};

for (const [what, program] of Object.entries(VALUES_THAT_CANNOT_BE_READ)) {
  test(`${what} gives no free memory`, () => {
    assert.equal(freeMemoryReadWith(program), undefined);
  });
}

test("the first measure lasts a second, or the time between two looks when that is shorter", () => {
  assert.deepEqual(
    [
      secondsOfAFirstMeasure(seconds.of(30)),
      secondsOfAFirstMeasure(seconds.of(1)),
      secondsOfAFirstMeasure(seconds.of(0.05)),
    ],
    [1, 1, 0.05],
  );
});
