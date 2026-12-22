import { isDeepStrictEqual } from "node:util";

import { rangeOf } from "code-checks/scripts/mutation-survivors";
import type {
  FileOfARun,
  MutantOfAReport,
} from "code-checks/scripts/mutation-survivors";
import { plain } from "code-checks/values/kind";

function ranOutOfTime(mutant: MutantOfAReport) {
  return mutant.status === "Timeout";
}

function placeOfAMutant(path: string, mutant: MutantOfAReport) {
  const { line, column } = mutant.location.start;
  return `${path}:${plain(line)}:${plain(column)} ${mutant.mutatorName}` as const;
}

function mutantsIn(files: FileOfARun[]) {
  return files.flatMap(({ path, file }) =>
    file.mutants.map((mutant) => ({ path, mutant })),
  );
}

type PlacedMutant = ReturnType<typeof mutantsIn>[number];

function mutantsOutOfTimeIn(files: FileOfARun[]) {
  return mutantsIn(files).filter(({ mutant }) => ranOutOfTime(mutant));
}

export function placesOutOfTimeIn(files: FileOfARun[]) {
  return mutantsOutOfTimeIn(files).map(({ path, mutant }) =>
    placeOfAMutant(path, mutant),
  );
}

export function rangesOutOfTimeIn(files: FileOfARun[]) {
  return [
    ...new Set(
      mutantsOutOfTimeIn(files).map(({ path, mutant }) =>
        rangeOf(path, mutant.location),
      ),
    ),
  ];
}

function isTheMutant(one: PlacedMutant, other: PlacedMutant) {
  return (
    one.path === other.path &&
    one.mutant.mutatorName === other.mutant.mutatorName &&
    one.mutant.replacement === other.mutant.replacement &&
    isDeepStrictEqual(one.mutant.location, other.mutant.location)
  );
}

function mutantAfterTheRunAlone(placed: PlacedMutant, alone: PlacedMutant[]) {
  const { mutant } = placed;
  if (!ranOutOfTime(mutant)) {
    return { mutant, leftOut: false };
  }
  const judged = alone.find((other) => isTheMutant(placed, other));
  if (judged === undefined) {
    return { mutant, leftOut: true };
  }
  return {
    mutant: { ...mutant, status: judged.mutant.status },
    leftOut: false,
  };
}

export function filesAfterTheRunAlone(
  first: FileOfARun[],
  alone: FileOfARun[],
) {
  const mutantsAlone = mutantsIn(alone);
  const judged = first.map(({ name, path, file }) => ({
    name,
    path,
    file,
    mutants: file.mutants.map((mutant) =>
      mutantAfterTheRunAlone({ path, mutant }, mutantsAlone),
    ),
  }));
  return {
    files: judged.map(
      ({ name, path, file, mutants }) =>
        ({
          name,
          path,
          file: { ...file, mutants: mutants.map(({ mutant }) => mutant) },
        }) satisfies FileOfARun,
    ),
    leftOut: judged.flatMap(({ path, mutants }) =>
      mutants
        .filter(({ leftOut }) => leftOut)
        .map(({ mutant }) => placeOfAMutant(path, mutant)),
    ),
  };
}
