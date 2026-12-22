import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  countOfProcesses,
  entryNumber,
} from "code-checks/scripts/kinds-of-numbers";
import {
  entryOfThisProcessWith,
  folderOfATest,
  ledgerWith,
  pidOfAProcessThatEnded,
  programNamed,
  programThatHoldsTheLockOf,
  writeFileOfALedger,
} from "code-checks/scripts/ledger-of-a-test";
import {
  environmentOf,
  pathBefore,
  runTheListing,
} from "code-checks/scripts/room-script-of-a-test";
import * as z from "zod";

const SETTINGS = { limit: 10, memoryFloor: 30, secondsBetweenLooks: 0.05 };

const AT_18_03 = new Date(2026, 11, 8, 18, 3).toISOString();
const AT_18_10 = new Date(2026, 11, 8, 18, 10).toISOString();
const AT_09_05 = new Date(2026, 11, 8, 9, 5).toISOString();

const LINE_OF_THE_BUSY_CORES = /^Busy cores: \d+\.\d$/;

function environmentWithAMemoryOf64(ledger: string) {
  return environmentOf(ledger, {
    PATH: pathBefore(programNamed("sysctl", "echo 64")),
  });
}

function linesOfTheListingOf(ledger: string) {
  const run = runTheListing(environmentWithAMemoryOf64(ledger));
  const [limit, busyCores, ...rest] = run.stdout.split("\n");
  return {
    status: run.status,
    stderr: run.stderr,
    limit,
    busyCores: LINE_OF_THE_BUSY_CORES.test(busyCores ?? ""),
    rest,
  };
}

function contentOf(ledger: string) {
  return Object.fromEntries(
    readdirSync(ledger).map((name) => [
      name,
      readFileSync(join(ledger, name), "utf8"),
    ]),
  );
}

test("the listing of a ledger without entries prints the limit, the busy cores, the free memory with the floor, and that no command runs or waits", () => {
  assert.deepEqual(linesOfTheListingOf(ledgerWith(SETTINGS)), {
    status: 0,
    stderr: "",
    limit: "Limit: 10 processes",
    busyCores: true,
    rest: ["Free memory: 64%, floor 30%", "No command runs or waits.", ""],
  });
});

test("the listing prints each command in the order of the entries, with whether it runs or waits, its time, its count, its folder and its words", () => {
  const ledger = ledgerWith(SETTINGS);
  writeFileOfALedger(
    ledger,
    entryNumber.of(5),
    entryOfThisProcessWith({
      processes: countOfProcesses.of(1),
      folder: "/checkout/of/five",
      command: ["pnpm", "test"],
      asked: AT_18_10,
    }),
  );
  writeFileOfALedger(
    ledger,
    entryNumber.of(4),
    entryOfThisProcessWith({
      processes: countOfProcesses.of(2),
      folder: "/checkout/of/four",
      command: ["quint", "verify", "models/worktree.qnt"],
      started: AT_18_10,
    }),
  );
  writeFileOfALedger(
    ledger,
    entryNumber.of(3),
    entryOfThisProcessWith({
      processes: countOfProcesses.of(6),
      folder: "/checkout/of/three",
      command: ["node", "scripts/mutate.ts"],
      asked: AT_09_05,
    }),
  );
  writeFileOfALedger(
    ledger,
    entryNumber.of(2),
    entryOfThisProcessWith({
      processes: countOfProcesses.of(6),
      folder: "/checkout/of/two",
      command: ["node", "--test"],
      asked: AT_09_05,
      started: AT_18_03,
    }),
  );
  assert.deepEqual(linesOfTheListingOf(ledger).rest, [
    "Free memory: 64%, floor 30%",
    "runs since 18:03, 6 processes, in /checkout/of/two: node --test",
    "waits since 09:05, 6 processes, in /checkout/of/three: node scripts/mutate.ts",
    "runs since 18:10, 2 processes, in /checkout/of/four: quint verify models/worktree.qnt",
    "waits since 18:10, 1 process, in /checkout/of/five: pnpm test",
    "",
  ]);
});

test("the listing leaves out an entry whose process is gone, names a file that is not an entry, and leaves the ledger as it was", () => {
  const ledger = ledgerWith(SETTINGS);
  writeFileOfALedger(ledger, entryNumber.of(1), {
    ...entryOfThisProcessWith({ started: AT_18_03 }),
    pid: pidOfAProcessThatEnded(),
  });
  writeFileSync(join(ledger, "2"), "{");
  const before = contentOf(ledger);
  assert.deepEqual(
    { rest: linesOfTheListingOf(ledger).rest, after: contentOf(ledger) },
    {
      rest: [
        "Free memory: 64%, floor 30%",
        `Not an entry: ${join(ledger, "2")}`,
        "No command runs or waits.",
        "",
      ],
      after: before,
    },
  );
});

test("the listing of a ledger that does not exist says that no command runs or waits, and makes no folder", () => {
  const ledger = join(folderOfATest("ledger"), "missing");
  const run = runTheListing(environmentWithAMemoryOf64(ledger));
  assert.deepEqual(
    {
      status: run.status,
      lastLines: run.stdout.split("\n").slice(-2),
      exists: existsSync(ledger),
    },
    { status: 0, lastLines: ["No command runs or waits.", ""], exists: false },
  );
});

test("the listing says so when the free memory cannot be read", () => {
  const run = runTheListing(
    environmentOf(ledgerWith(SETTINGS), {
      PATH: pathBefore(programNamed("sysctl", "exit 1")),
    }),
  );
  assert.equal(run.stdout.split("\n")[2], "Free memory: not read, floor 30%");
});

test("the listing takes no lock: it prints while another program holds the lock", async () => {
  const ledger = ledgerWith(SETTINGS);
  const other = await programThatHoldsTheLockOf(ledger);
  const run = runTheListing(environmentWithAMemoryOf64(ledger));
  other.stdin.end();
  assert.equal(run.status, 0);
});

test("the listing refuses settings outside their form with the file and the key, and ends with 2", () => {
  const ledger = ledgerWith({ secondsBetweenLooks: 0 });
  const run = runTheListing(environmentWithAMemoryOf64(ledger));
  assert.deepEqual(
    {
      status: run.status,
      stdout: run.stdout,
      names: run.stderr.startsWith(
        `${join(ledger, "settings.json")}: secondsBetweenLooks: `,
      ),
    },
    { status: 2, stdout: "", names: true },
  );
});

test("the listing measures the busy cores for a second when the time between two looks is longer", () => {
  const start = Date.now();
  runTheListing(
    environmentWithAMemoryOf64(
      ledgerWith({ ...SETTINGS, secondsBetweenLooks: 30 }),
    ),
  );
  const milliseconds = Date.now() - start;
  assert.ok(
    milliseconds >= 1000 && milliseconds < 15_000,
    `${milliseconds} ms`,
  );
});

test("pnpm run room starts the listing", () => {
  const { scripts } = z
    .object({ scripts: z.record(z.string(), z.string()) })
    .parse(
      JSON.parse(
        readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"),
      ),
    );
  assert.equal(scripts.room, "node scripts/list-the-room.ts");
});
