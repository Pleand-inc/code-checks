import type { Part, PlanOfAPart } from "code-checks/scripts/mutation-facts";

function needsARun(part: Part) {
  return (
    part.record === "none" ||
    part.watched === "changed" ||
    part.versions === "different"
  );
}

export function planOfAPart(part: Part) {
  if (part.owns.length === 0) {
    return {
      path: part.path,
      runs: false,
      keptOutBy: "M-1",
    } satisfies PlanOfAPart;
  }
  if (!needsARun(part)) {
    return {
      path: part.path,
      runs: false,
      keptOutBy: "M-4",
    } satisfies PlanOfAPart;
  }
  return {
    path: part.path,
    runs: true,
    whole: part.record === "none",
    tests: part.owns,
  } satisfies PlanOfAPart;
}

export function planOf(parts: Part[]) {
  return parts.map((part) => planOfAPart(part));
}
