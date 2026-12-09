import type { Entry } from "code-checks/parts/forms";

export const owners = ["none", "some"] as const;

export const records = ["none", "one"] as const;

export const watchedFiles = ["changed", "unchanged"] as const;

export const versions = ["same", "different"] as const;

export const statuses = [
  "Killed",
  "Survived",
  "NoCoverage",
  "Timeout",
  "RuntimeError",
  "CompileError",
  "Ignored",
  "Pending",
] as const;

export const staysAtThePlace = ["named", "none"] as const;

export const mutatorsOfTheKind = ["listed", "unlisted"] as const;

export const counts = [
  "killed",
  "needs a check",
  "stays as a known kind",
  "needs an act",
] as const;

export type Stay = Entry["stays"][number];

type Count = (typeof counts)[number];

export interface Part extends Pick<Entry, "path" | "owns"> {
  record: (typeof records)[number];
  watched: (typeof watchedFiles)[number];
  versions: (typeof versions)[number];
}

export interface PartThatRuns extends Pick<Entry, "path"> {
  runs: true;
  whole: boolean;
  tests: string[];
}

export interface PartKeptOut extends Pick<Entry, "path"> {
  runs: false;
  keptOutBy: "M-1" | "M-4";
}

export type PlanOfAPart = PartThatRuns | PartKeptOut;

export interface Mutant {
  id: string;
  status: (typeof statuses)[number];
  stay: Stay | undefined;
  mutator: (typeof mutatorsOfTheKind)[number];
}

export interface MutantThatStays extends Pick<Mutant, "id"> {
  count: Extract<Count, "stays as a known kind">;
  stay: Stay;
}

export interface MutantOfAnotherCount extends Pick<Mutant, "id"> {
  count: Exclude<Count, "stays as a known kind">;
}

export type ReadingOfAMutant = MutantThatStays | MutantOfAnotherCount;

export interface Reading {
  mutants: ReadingOfAMutant[];
  noLongerStaying: Stay[];
}
