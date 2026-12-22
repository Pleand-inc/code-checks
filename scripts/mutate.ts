import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, normalize } from "node:path";

import { changedCodeFilesIn } from "code-checks/parts/check";
import type { Entry, Kind } from "code-checks/parts/forms";
import { entryOf, listIn } from "code-checks/parts/read";
import {
  holdsARange,
  narrowedNamesIn,
} from "code-checks/scripts/lines-of-the-branch";
import {
  filesAfterTheRunAlone,
  placesOutOfTimeIn,
  rangesOutOfTimeIn,
} from "code-checks/scripts/mutants-alone";
import {
  argumentsWithTheNames,
  commandOf,
  fileOfAName,
  givenNamesOf,
  strykerConfiguration,
  survivorsAskedIn,
} from "code-checks/scripts/mutate-arguments";
import type {
  PartKeptOut,
  PartThatRuns,
} from "code-checks/scripts/mutation-facts";
import {
  linesOfTheOutcomes,
  rowsOf,
} from "code-checks/scripts/mutation-outcomes";
import type { Outcome } from "code-checks/scripts/mutation-outcomes";
import { planOfAPart } from "code-checks/scripts/mutation-plan";
import { readingOf } from "code-checks/scripts/mutation-reading";
import {
  commitIn,
  keepRecordIn,
  standingOf,
  versionsIn,
} from "code-checks/scripts/mutation-records";
import type { RecordOfARun } from "code-checks/scripts/mutation-records";
import {
  principleThatThePlanBreaks,
  principleThatTheReadingBreaks,
} from "code-checks/scripts/mutation-stops";
import {
  filesOfTheReport,
  holdsASurvivor,
  keepTheReportOfTheRunsIn,
  reportIn,
  reportOfARunIn,
  reportWithTheFiles,
  survivorsIn,
} from "code-checks/scripts/mutation-survivors";
import type { FileOfARun } from "code-checks/scripts/mutation-survivors";
import { linesOfTheParts } from "code-checks/scripts/parts-of-the-check";
import {
  filesOfPatterns,
  isATestFile,
} from "code-checks/scripts/tests-of-files";
import { plain } from "code-checks/values/kind";
import { type ExitStatus, exitStatus } from "code-checks/values/processes";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const USAGE =
  "usage: pnpm run mutate [--mutate <files> | --survivors] [options of StrykerJS]";

const RUN_OF_THE_SURVIVORS = "pnpm run mutate --survivors";

const root = process.cwd();

const codeChecks = join(import.meta.dirname, "..");

interface PartOfTheCheck {
  names: string[];
  entry: Entry;
  standing: ReturnType<typeof standingOf>;
}

interface PartThatTheCheckRuns {
  part: PartOfTheCheck;
  planned: PartThatRuns;
}

interface RunOfStryker {
  group: PartThatTheCheckRuns[];
  tests: string[];
  names: string[];
  command: string;
}

interface ReportsOfARun {
  files: FileOfARun[];
  kept: ReturnType<typeof reportOfARunIn>;
}

function namesOfTheSurvivors(callerArguments: string[]) {
  if (givenNamesOf(callerArguments) !== undefined) {
    throw new Error(`--survivors takes the place of --mutate\n${USAGE}`);
  }
  const { names, gone } = survivorsIn(root, reportIn(root));
  for (const path of gone) {
    console.log(`gone since the report: ${path}`);
  }
  if (names.length === 0) {
    console.log(
      "no mutant of the report survived, had no test or ran out of time",
    );
    return undefined;
  }
  return names;
}

function namesOfAGivenName(name: string) {
  if (name.includes("*")) {
    return filesOfPatterns(root, [name]).filter((file) => !isATestFile(file));
  }
  const file = fileOfAName(name);
  return [`${normalize(file)}${name.slice(file.length)}`];
}

function askedNames(callerArguments: string[]) {
  if (survivorsAskedIn(callerArguments)) {
    return namesOfTheSurvivors(callerArguments);
  }
  const given = givenNamesOf(callerArguments);
  if (given === undefined) {
    return changedCodeFilesIn(root);
  }
  return given.flatMap((name) => namesOfAGivenName(name));
}

function partsOfTheCheck(names: string[], entries: Entry[]) {
  const files = [...new Set(names.map((name) => fileOfAName(name)))];
  const found = files.flatMap((file) => {
    const entry = entryOf(file, entries);
    return entry === undefined ? [] : [{ file, entry }];
  });
  const withoutAnEntry = files.filter(
    (file) => !found.some((ofAFile) => ofAFile.file === file),
  );
  if (withoutAnEntry.length > 0) {
    throw new Error(
      withoutAnEntry
        .map((file) => `${file}: no entry of parts/ names it` as const)
        .join("\n"),
    );
  }
  const now = versionsIn(codeChecks);
  return found.map(
    ({ file, entry }) =>
      ({
        names: names.filter((name) => fileOfAName(name) === file),
        entry,
        standing: standingOf(root, entry, now),
      }) satisfies PartOfTheCheck,
  );
}

function lineOfAPartKeptOut(
  planned: PartKeptOut,
  record: RecordOfARun | undefined,
) {
  if (planned.keptOutBy === "M-1") {
    return `kept out by M-1, no test owns it: ${planned.path}` as const;
  }
  return `kept out by M-4, nothing that it watches changed since ${String(record?.commit)}: ${planned.path}` as const;
}

function partsThatRun(parts: PartOfTheCheck[]) {
  const plannedParts = parts.map((part) => ({
    part,
    planned: planOfAPart(part.standing.part),
  }));
  const broken = principleThatThePlanBreaks(
    plannedParts.map(({ planned }) => planned),
    parts.map(({ standing }) => standing.part),
  );
  if (broken !== undefined) {
    throw new Error(`the plan breaks ${broken}; StrykerJS was not started`);
  }
  return plannedParts.flatMap(({ part, planned }) => {
    if (!planned.runs) {
      console.log(lineOfAPartKeptOut(planned, part.standing.record));
      return [];
    }
    return [{ part, planned } satisfies PartThatTheCheckRuns];
  });
}

function namesForStryker({ part, planned }: PartThatTheCheckRuns) {
  if (planned.whole) {
    return [planned.path];
  }
  return narrowedNamesIn(root, part.names);
}

function testsOf(group: PartThatTheCheckRuns[]) {
  return [...new Set(group.flatMap(({ planned }) => planned.tests))].toSorted();
}

function runsOfStryker(running: PartThatTheCheckRuns[]) {
  const { command } = strykerConfiguration.parse(
    JSON.parse(readFileSync(join(root, "stryker.config.json"), "utf8")),
  ).commandRunner;
  const groups = Map.groupBy(running, (run) => JSON.stringify(testsOf([run])));
  return [...groups.values()].map(
    (group) =>
      ({
        group,
        tests: testsOf(group),
        names: group.flatMap((run) => namesForStryker(run)),
        command: commandOf(command, testsOf(group)),
      }) satisfies RunOfStryker,
  );
}

function outcomesOf(
  group: PartThatTheCheckRuns[],
  kinds: Kind[],
  files: FileOfARun[],
) {
  return group.map(({ part, planned }) => {
    const file = files.find(({ path }) => path === planned.path)?.file ?? {
      source: "",
      mutants: [],
    };
    const rows = rowsOf(part.entry, file, kinds);
    return {
      entry: part.entry,
      rows,
      reading: readingOf(
        rows.map(({ fact }) => fact),
        part.entry.stays,
        planned.whole,
      ),
    } satisfies Outcome;
  });
}

function readTheRun(
  group: PartThatTheCheckRuns[],
  kinds: Kind[],
  files: FileOfARun[],
) {
  const outcomes = outcomesOf(group, kinds, files);
  const broken = outcomes.flatMap(({ entry, reading, rows }) => {
    const principle = principleThatTheReadingBreaks(
      reading,
      rows.map(({ fact }) => fact),
    );
    return principle === undefined
      ? []
      : [`the reading of ${entry.path} breaks ${principle}`];
  });
  if (broken.length > 0) {
    throw new Error(`${broken.join("\n")}\nno record of the run was kept`);
  }
  return outcomes;
}

function ranOnGivenRangesAlone({ part, planned }: PartThatTheCheckRuns) {
  return !planned.whole && part.names.every((name) => holdsARange(name));
}

function keepTheRecordsOf(running: PartThatTheCheckRuns[]) {
  const commit = commitIn(root);
  const now = versionsIn(codeChecks);
  const recorded = running.filter((run) => !ranOnGivenRangesAlone(run));
  for (const { part } of recorded) {
    keepRecordIn(root, {
      path: part.entry.path,
      commit,
      node: now.node,
      stryker: now.stryker,
      hashes: part.standing.hashes,
      stays: part.entry.stays,
    });
  }
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function statusOfStryker(wordsOfTheRun: string[]) {
  return new Promise<ExitStatus>((resolve, reject) => {
    const stryker = spawn(
      join(codeChecks, "node_modules", ".bin", "stryker"),
      ["run", ...wordsOfTheRun],
      { stdio: "inherit" },
    );
    const passOn = (signal: NodeJS.Signals) => {
      stryker.kill(signal);
    };
    const stopPassingOn = () => {
      for (const signal of SIGNALS_PASSED_ON) {
        process.off(signal, passOn);
      }
    };
    for (const signal of SIGNALS_PASSED_ON) {
      process.on(signal, passOn);
    }
    stryker.on("error", (error) => {
      reject(new Error(`stryker: ${error.message}`));
    });
    stryker.on("exit", (status) => {
      stopPassingOn();
      resolve(exitStatus.of(status ?? 1));
    });
  });
}

function lineOfTheTests({ group, tests }: RunOfStryker) {
  const paths = group.map(({ planned }) => planned.path).join(", ");
  return `The tests of ${paths}, ${tests.length}:\n${tests.join("\n")}` as const;
}

function reportsOfTheRun() {
  return {
    files: filesOfTheReport(root, reportIn(root)),
    kept: reportOfARunIn(root),
  } satisfies ReportsOfARun;
}

function reportsWithTheRunAlone(first: ReportsOfARun) {
  const { files, leftOut } = filesAfterTheRunAlone(
    first.files,
    filesOfTheReport(root, reportIn(root)),
  );
  if (leftOut.length > 0) {
    throw new Error(
      `the run alone gave no status to:\n${leftOut.join("\n")}\nno record of the run was kept`,
    );
  }
  return {
    files,
    kept: reportWithTheFiles(first.kept, files),
  } satisfies ReportsOfARun;
}

async function reportsAfterTheRunAlone(
  callerArguments: string[],
  command: string,
  first: ReportsOfARun,
) {
  const ranges = rangesOutOfTimeIn(first.files);
  if (ranges.length === 0) {
    return first;
  }
  const places = placesOutOfTimeIn(first.files);
  console.log(
    `The mutants that ran out of time, ${places.length}, run again one at a time:\n${places.join("\n")}`,
  );
  const status = await statusOfStryker([
    ...argumentsWithTheNames(callerArguments, ranges),
    "--concurrency",
    "1",
    "--commandRunner.command",
    command,
  ]);
  try {
    if (plain(status) !== 0) {
      process.exitCode = plain(status);
      return undefined;
    }
    return reportsWithTheRunAlone(first);
  } finally {
    keepTheReportOfTheRunsIn(root, [first.kept]);
  }
}

async function runTheParts(
  callerArguments: string[],
  running: PartThatTheCheckRuns[],
  kinds: Kind[],
) {
  const runs = runsOfStryker(running);
  console.log(linesOfTheParts(running.map(({ planned }) => planned.path)));
  const outcomes = [];
  const reports = [];
  for (const run of runs) {
    console.log(lineOfTheTests(run));
    const status = await statusOfStryker([
      ...argumentsWithTheNames(callerArguments, run.names),
      "--commandRunner.command",
      run.command,
    ]);
    if (plain(status) !== 0) {
      process.exitCode = plain(status);
      return;
    }
    const judged = await reportsAfterTheRunAlone(
      callerArguments,
      run.command,
      reportsOfTheRun(),
    );
    if (judged === undefined) {
      return;
    }
    outcomes.push(...readTheRun(run.group, kinds, judged.files));
    reports.push(judged.kept);
  }
  keepTheReportOfTheRunsIn(root, reports);
  keepTheRecordsOf(running);
  for (const line of linesOfTheOutcomes(outcomes)) {
    console.log(line);
  }
  if (holdsASurvivor(reportIn(root))) {
    console.log(RUN_OF_THE_SURVIVORS);
  }
}

async function startTheCheck(callerArguments: string[]) {
  const names = askedNames(callerArguments);
  if (names === undefined) {
    return;
  }
  const { entries, kinds } = await listIn(root);
  const running = partsThatRun(partsOfTheCheck(names, entries));
  if (running.length === 0) {
    console.log("no part is left to run");
    return;
  }
  await runTheParts(callerArguments, running, kinds);
}

try {
  await startTheCheck(process.argv.slice(2));
} catch (error) {
  console.error(messageOf(error));
  process.exitCode = 2;
}
