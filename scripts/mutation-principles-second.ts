import type {
  Mutant,
  Part,
  PlanOfAPart,
  Reading,
  ReadingOfAMutant,
} from "code-checks/scripts/mutation-facts";

const countsOfASurvivor = [
  "stays as a known kind",
  "needs an act",
] as const satisfies readonly ReadingOfAMutant["count"][];

function isPlanned(planOfAPart: PlanOfAPart) {
  return planOfAPart.runs;
}

function ownersAt(parts: Part[], path: string) {
  return parts.find((part) => part.path === path)?.owns ?? [];
}

function areAmongOwners(tests: string[], owners: string[]) {
  return owners.length > 0 && tests.every((test) => owners.includes(test));
}

function shouldBePlanned(part: Part) {
  return (
    part.record === "none" ||
    part.watched === "changed" ||
    part.versions === "different"
  );
}

function isPlannedIn(plan: PlanOfAPart[], path: string) {
  return plan.some(
    (planOfAPart) => planOfAPart.path === path && isPlanned(planOfAPart),
  );
}

function ranOutOfTime(mutants: Mutant[], id: string) {
  return mutants.some(
    (mutant) => mutant.id === id && mutant.status === "Timeout",
  );
}

function isSurvivor(mutant: Mutant) {
  return mutant.status === "Survived" || mutant.status === "NoCoverage";
}

function readingsOf(reading: Reading, id: string) {
  return reading.mutants.filter(
    (readingOfAMutant) => readingOfAMutant.id === id,
  );
}

function isCountedOnceAsASurvivor(readings: ReadingOfAMutant[]) {
  return (
    readings.length === 1 &&
    readings.every((readingOfAMutant) =>
      countsOfASurvivor.some((count) => count === readingOfAMutant.count),
    )
  );
}

export function keepsM1(plan: PlanOfAPart[], parts: Part[]) {
  return plan
    .filter(isPlanned)
    .every((planned) =>
      areAmongOwners(planned.tests, ownersAt(parts, planned.path)),
    );
}

export function keepsM2(reading: Reading, mutants: Mutant[]) {
  return reading.mutants
    .filter((readingOfAMutant) => readingOfAMutant.count === "killed")
    .every((killed) => !ranOutOfTime(mutants, killed.id));
}

export function keepsM3(reading: Reading, mutants: Mutant[]) {
  return mutants
    .filter(isSurvivor)
    .every((survivor) =>
      isCountedOnceAsASurvivor(readingsOf(reading, survivor.id)),
    );
}

export function keepsM4(plan: PlanOfAPart[], parts: Part[]) {
  return parts
    .filter((part) => part.owns.length > 0)
    .every((part) => isPlannedIn(plan, part.path) === shouldBePlanned(part));
}
