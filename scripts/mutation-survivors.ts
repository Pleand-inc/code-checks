import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

import { statuses } from "code-checks/scripts/mutation-facts";
import {
  numberOfAColumn,
  numberOfALine,
} from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import * as z from "zod";

export const PATH_OF_THE_REPORT = "reports/mutation/mutation.json";

const STATUSES_RUN_AGAIN = new Set(["Survived", "NoCoverage", "Timeout"]);

const positionInAFile = z.object({
  line: numberOfALine,
  column: numberOfAColumn,
});

const reportOfStryker = z.object({
  files: z.record(
    z.string(),
    z.looseObject({
      source: z.string(),
      mutants: z.array(
        z.looseObject({
          id: z.string(),
          mutatorName: z.string(),
          replacement: z.string().optional(),
          status: z.enum(statuses),
          location: z.object({ start: positionInAFile, end: positionInAFile }),
        }),
      ),
    }),
  ),
});

const reportOfARun = z.looseObject({
  files: z.record(z.string(), z.unknown()),
});

type ReportOfStryker = z.infer<typeof reportOfStryker>;

export type FileOfAReport = ReportOfStryker["files"][string];

export type MutantOfAReport = FileOfAReport["mutants"][number];

export function reportIn(root: string) {
  try {
    return reportOfStryker.parse(
      JSON.parse(readFileSync(join(root, PATH_OF_THE_REPORT), "utf8")),
    );
  } catch {
    throw new Error(`no report to read: ${PATH_OF_THE_REPORT}`);
  }
}

export function reportOfARunIn(root: string) {
  return reportOfARun.parse(
    JSON.parse(readFileSync(join(root, PATH_OF_THE_REPORT), "utf8")),
  );
}

export function keepTheReportOfTheRunsIn(
  root: string,
  reports: z.infer<typeof reportOfARun>[],
) {
  writeFileSync(
    join(root, PATH_OF_THE_REPORT),
    JSON.stringify({
      ...reports.at(-1),
      files: Object.fromEntries(
        reports.flatMap(({ files }) => Object.entries(files)),
      ),
    }),
  );
}

export function filesOfTheReport(root: string, report: ReportOfStryker) {
  return Object.entries(report.files).map(([name, file]) => ({
    name,
    path: isAbsolute(name) ? relative(root, name) : name,
    file,
  }));
}

export type FileOfARun = ReturnType<typeof filesOfTheReport>[number];

export function reportWithTheFiles(
  report: z.infer<typeof reportOfARun>,
  files: FileOfARun[],
) {
  return {
    ...report,
    files: Object.fromEntries(files.map(({ name, file }) => [name, file])),
  };
}

function survivorsOf(file: FileOfAReport) {
  return file.mutants.filter((mutant) => STATUSES_RUN_AGAIN.has(mutant.status));
}

export function holdsASurvivor(report: ReportOfStryker) {
  return Object.values(report.files).some(
    (file) => survivorsOf(file).length > 0,
  );
}

export function rangeOf(
  path: string,
  { start, end }: MutantOfAReport["location"],
) {
  return `${path}:${plain(start.line)}:${plain(start.column) - 1}-${plain(end.line)}:${plain(end.column) - 1}` as const;
}

export function survivorsIn(root: string, report: ReportOfStryker) {
  const files = filesOfTheReport(root, report)
    .map(({ path, file }) => ({ path, file, survivors: survivorsOf(file) }))
    .filter(({ survivors }) => survivors.length > 0);
  const gone = files.filter(({ path }) => !existsSync(join(root, path)));
  const names = files
    .filter(({ path }) => existsSync(join(root, path)))
    .flatMap(({ path, file, survivors }) =>
      readFileSync(join(root, path), "utf8") === file.source
        ? survivors.map((survivor) => rangeOf(path, survivor.location))
        : [path],
    );
  return { names, gone: gone.map(({ path }) => path) };
}
