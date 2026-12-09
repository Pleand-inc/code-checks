import type {
  Mutant,
  Part,
  PlanOfAPart,
  Reading,
} from "code-checks/scripts/mutation-facts";
import {
  keepsM1,
  keepsM2,
  keepsM3,
  keepsM4,
} from "code-checks/scripts/mutation-principles";

export function principleThatThePlanBreaks(plan: PlanOfAPart[], parts: Part[]) {
  if (!keepsM1(plan, parts)) {
    return "M-1";
  }
  if (!keepsM4(plan, parts)) {
    return "M-4";
  }
  return undefined;
}

export function principleThatTheReadingBreaks(
  reading: Reading,
  mutants: Mutant[],
) {
  if (!keepsM2(reading, mutants)) {
    return "M-2";
  }
  if (!keepsM3(reading, mutants)) {
    return "M-3";
  }
  return undefined;
}
