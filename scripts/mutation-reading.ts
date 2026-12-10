import { counts } from "code-checks/scripts/mutation-facts";
import type {
  Mutant,
  Reading,
  ReadingOfAMutant,
  Stay,
} from "code-checks/scripts/mutation-facts";

export function readingOfAMutant(mutant: Mutant) {
  if (mutant.status === "Killed") {
    return { id: mutant.id, count: "killed" } satisfies ReadingOfAMutant;
  }
  if (mutant.status !== "Survived" && mutant.status !== "NoCoverage") {
    return { id: mutant.id, count: "needs a check" } satisfies ReadingOfAMutant;
  }
  if (mutant.stay !== undefined && mutant.mutator === "listed") {
    return {
      id: mutant.id,
      count: "stays as a known kind",
      stay: mutant.stay,
    } satisfies ReadingOfAMutant;
  }
  return { id: mutant.id, count: "needs an act" } satisfies ReadingOfAMutant;
}

function staysThatMatchedNoSurvivor(
  readings: ReadingOfAMutant[],
  stays: Stay[],
) {
  const matched = new Set(
    readings
      .filter((reading) => reading.count === "stays as a known kind")
      .map((reading) => reading.stay.code),
  );
  return stays.filter((stay) => !matched.has(stay.code));
}

export function readingOf(mutants: Mutant[], stays: Stay[], whole: boolean) {
  const readings = mutants.map((mutant) => readingOfAMutant(mutant));
  return {
    mutants: readings,
    noLongerStaying: whole ? staysThatMatchedNoSurvivor(readings, stays) : [],
  } satisfies Reading;
}

function sizeOf(reading: Reading, count: (typeof counts)[number]) {
  const mutants = reading.mutants.filter(
    (mutant) => mutant.count === count,
  ).length;
  if (count === "needs an act") {
    return mutants + reading.noLongerStaying.length;
  }
  return mutants;
}

export function countsOf(reading: Reading) {
  return new Map(counts.map((count) => [count, sizeOf(reading, count)]));
}
