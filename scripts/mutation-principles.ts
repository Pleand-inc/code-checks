import type {
  Mutant,
  Part,
  PlanOfAPart,
  Reading,
} from "code-checks/scripts/mutation-facts";

export function keepsM1(plan: PlanOfAPart[], parts: Part[]) {
  return plan.every((planned) => {
    if (!planned.runs) {
      return true;
    }
    const owners = parts.find((part) => part.path === planned.path)?.owns ?? [];
    return (
      owners.length > 0 && planned.tests.every((test) => owners.includes(test))
    );
  });
}

export function keepsM2(reading: Reading, mutants: Mutant[]) {
  const timedOut = new Set(
    mutants
      .filter((mutant) => mutant.status === "Timeout")
      .map((mutant) => mutant.id),
  );
  return reading.mutants.every(
    (read) => !timedOut.has(read.id) || read.count !== "killed",
  );
}

export function keepsM3(reading: Reading, mutants: Mutant[]) {
  return mutants
    .filter(
      (mutant) =>
        mutant.status === "Survived" || mutant.status === "NoCoverage",
    )
    .every((survivor) => {
      const reads = reading.mutants.filter((read) => read.id === survivor.id);
      return (
        reads.length === 1 &&
        reads.every(
          (read) =>
            read.count === "stays as a known kind" ||
            read.count === "needs an act",
        )
      );
    });
}

export function keepsM4(plan: PlanOfAPart[], parts: Part[]) {
  return parts
    .filter((part) => part.owns.length > 0)
    .every((part) => {
      const due =
        part.record === "none" ||
        part.watched === "changed" ||
        part.versions === "different";
      const planned = plan.some(
        (ofAPart) => ofAPart.path === part.path && ofAPart.runs,
      );
      return planned === due;
    });
}
