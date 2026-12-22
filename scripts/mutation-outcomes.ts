import type { Entry, Kind } from "code-checks/parts/forms";
import { kindOf } from "code-checks/parts/read";
import { counts } from "code-checks/scripts/mutation-facts";
import type { Mutant, Reading, Stay } from "code-checks/scripts/mutation-facts";
import {
  countsOf,
  readingOfAMutant,
} from "code-checks/scripts/mutation-reading";
import type {
  FileOfAReport,
  MutantOfAReport,
} from "code-checks/scripts/mutation-survivors";
import { plain } from "code-checks/values/kind";
import { type Place, place } from "code-checks/values/places";

interface Span {
  start: Place;
  end: Place;
}

interface Row {
  mutant: MutantOfAReport;
  lines: string[];
  fact: Mutant;
}

export interface Outcome {
  entry: Entry;
  rows: Row[];
  reading: Reading;
}

function offsetIn(
  source: string,
  { line, column }: MutantOfAReport["location"]["start"],
) {
  const linesBefore = source.split("\n").slice(0, plain(line) - 1);
  return place.of(
    linesBefore.reduce((offset, text) => offset + text.length + 1, 0) +
      plain(column) -
      1,
  );
}

function spanOfAMutant(
  source: string,
  { start, end }: MutantOfAReport["location"],
) {
  return { start: offsetIn(source, start), end: offsetIn(source, end) };
}

function placedStaysIn(source: string, stays: Stay[]) {
  return stays.flatMap((stay) => {
    const start = source.indexOf(stay.code);
    return start === -1
      ? []
      : [
          {
            stay,
            span: {
              start: place.of(start),
              end: place.of(start + stay.code.length),
            },
          },
        ];
  });
}

function holds(outer: Span, inner: Span) {
  return outer.start <= inner.start && inner.end <= outer.end;
}

function standAtOnePlace(mutant: Span, stay: Span) {
  return holds(stay, mutant) || holds(mutant, stay);
}

function factOf(
  mutant: MutantOfAReport,
  staysAtItsPlace: Stay[],
  kinds: Kind[],
) {
  const listsTheMutator = (stay: Stay) =>
    kindOf(stay.kind, kinds)?.mutators.some(
      (name) => name === mutant.mutatorName,
    ) === true;
  const stay = staysAtItsPlace.find(listsTheMutator) ?? staysAtItsPlace[0];
  return {
    id: mutant.id,
    status: mutant.status,
    stay,
    mutator:
      stay !== undefined && listsTheMutator(stay) ? "listed" : "unlisted",
  } satisfies Mutant;
}

function endOfTheLineAt(source: string, offset: Place) {
  const end = source.indexOf("\n", plain(offset));
  return end === -1 ? source.length : end;
}

function linesOfAMutant(source: string, span: Span, replacement: string) {
  const start = plain(span.start);
  const first = source.lastIndexOf("\n", start - 1) + 1;
  const last = endOfTheLineAt(source, span.end);
  const mutated =
    source.slice(first, start) +
    replacement +
    source.slice(plain(span.end), last);
  return [
    ...source
      .slice(first, last)
      .split("\n")
      .map((line) => `- ${line}` as const),
    ...mutated.split("\n").map((line) => `+ ${line}` as const),
  ];
}

export function rowsOf(entry: Entry, file: FileOfAReport, kinds: Kind[]) {
  const placedStays = placedStaysIn(file.source, entry.stays);
  return file.mutants.map((mutant) => {
    const span = spanOfAMutant(file.source, mutant.location);
    return {
      mutant,
      lines:
        mutant.replacement === undefined
          ? []
          : linesOfAMutant(file.source, span, mutant.replacement),
      fact: factOf(
        mutant,
        placedStays
          .filter((placed) => standAtOnePlace(span, placed.span))
          .map(({ stay }) => stay),
        kinds,
      ),
    } satisfies Row;
  });
}

function placeOf(entry: Entry, mutant: MutantOfAReport) {
  const { line, column } = mutant.location.start;
  return `${entry.path}:${plain(line)}:${plain(column)} ${mutant.status} ${mutant.mutatorName}` as const;
}

function waitsOf(entry: Entry) {
  if (entry.waits.length === 0) {
    return "none";
  }
  return entry.waits
    .map(({ on, bound }) => `${on}, bounded by ${bound}` as const)
    .join("; ");
}

function rowsOfTheCount(rows: Row[], count: (typeof counts)[number]) {
  return rows.filter(({ fact }) => readingOfAMutant(fact).count === count);
}

function placesOf(outcomes: Outcome[], count: (typeof counts)[number]) {
  return outcomes.flatMap(({ entry, rows }) =>
    rowsOfTheCount(rows, count).map(({ mutant }) => placeOf(entry, mutant)),
  );
}

const RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME =
  "A mutant that ran out of time again alone counts as killed only when it makes the code run without end. A reading of the code does not show that: run the mutant in a copy of its file, on a short input and with a time limit, and name that run in the design.";

function ranOutOfTime(mutant: MutantOfAReport) {
  return mutant.status === "Timeout";
}

function endAloneOf(mutant: MutantOfAReport) {
  return ranOutOfTime(mutant) ? ", again when it ran alone" : "";
}

function runThatAnswersTheMutantsOutOfTime(outcomes: Outcome[]) {
  return outcomes.some(({ rows }) =>
    rows.some(({ mutant }) => ranOutOfTime(mutant)),
  )
    ? [RUN_THAT_ANSWERS_A_MUTANT_OUT_OF_TIME]
    : [];
}

function linesOfTheChecks({ entry, rows }: Outcome) {
  return rowsOfTheCount(rows, "needs a check").flatMap(({ mutant, lines }) => [
    `${placeOf(entry, mutant)}${endAloneOf(mutant)}; waits: ${waitsOf(entry)}`,
    ...lines,
  ]);
}

function section(heading: string, lines: string[]) {
  return lines.length === 0 ? [] : [heading, ...lines];
}

export function linesOfTheOutcomes(outcomes: Outcome[]) {
  const countsOfTheParts = outcomes.map(({ reading }) => countsOf(reading));
  return [
    ...counts.map(
      (count) =>
        `${count}: ${countsOfTheParts.reduce((sum, ofAPart) => sum + (ofAPart.get(count) ?? 0), 0)}` as const,
    ),
    ...section("The mutants that need a check:", [
      ...runThatAnswersTheMutantsOutOfTime(outcomes),
      ...outcomes.flatMap((outcome) => linesOfTheChecks(outcome)),
    ]),
    ...section(
      "The mutants that need an act:",
      placesOf(outcomes, "needs an act"),
    ),
    ...section(
      "The mutants that stay and that no survivor matched:",
      outcomes.flatMap(({ entry, reading }) =>
        reading.noLongerStaying.map(
          ({ code, kind }) =>
            `${entry.path}: ${JSON.stringify(code)} (${kind})` as const,
        ),
      ),
    ),
  ];
}
