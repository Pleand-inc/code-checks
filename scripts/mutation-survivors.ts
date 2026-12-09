import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

import * as z from "zod";

export const PATH_OF_THE_REPORT = "reports/mutation/mutation.json";

const STATUSES_RUN_AGAIN = new Set(["Survived", "NoCoverage", "Timeout"]);

const positionInAFile = z.object({ line: z.number(), column: z.number() });

const reportOfStryker = z.object({
  files: z.record(
    z.string(),
    z.object({
      source: z.string(),
      mutants: z.array(
        z.object({
          status: z.string(),
          location: z.object({ start: positionInAFile, end: positionInAFile }),
        }),
      ),
    }),
  ),
});

type ReportOfStryker = z.infer<typeof reportOfStryker>;

type FileOfAReport = ReportOfStryker["files"][string];

export function reportIn(root: string) {
  try {
    return reportOfStryker.parse(
      JSON.parse(readFileSync(join(root, PATH_OF_THE_REPORT), "utf8")),
    );
  } catch {
    throw new Error(`no report to read: ${PATH_OF_THE_REPORT}`);
  }
}

function survivorsOf(file: FileOfAReport) {
  return file.mutants.filter((mutant) => STATUSES_RUN_AGAIN.has(mutant.status));
}

export function holdsASurvivor(report: ReportOfStryker) {
  return Object.values(report.files).some(
    (file) => survivorsOf(file).length > 0,
  );
}

function rangeOf(
  path: string,
  { start, end }: FileOfAReport["mutants"][number]["location"],
) {
  return `${path}:${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`;
}

export function survivorsIn(root: string, report: ReportOfStryker) {
  const files = Object.entries(report.files)
    .map(([name, file]) => ({
      path: isAbsolute(name) ? relative(root, name) : name,
      file,
      survivors: survivorsOf(file),
    }))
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
