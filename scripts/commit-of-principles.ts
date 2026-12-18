import { isDeepStrictEqual } from "node:util";

import {
  NUMBER_OF_A_PRINCIPLE,
  principlesOf,
  START_OF_A_SECTION,
  type Principles,
} from "code-checks/scripts/document-of-principles";

const BRANCH_OF_A_PRINCIPLE = new RegExp(
  `^principle/(${NUMBER_OF_A_PRINCIPLE.source})$`,
);
const WHOLE_NUMBER_OF_A_PRINCIPLE = new RegExp(
  `^${NUMBER_OF_A_PRINCIPLE.source}$`,
);
const START_OF_AN_ENTRY = /^### /m;
const CHARACTERS_BETWEEN_NUMBERS_OF_A_HEADING = /[\s,]+/;

export interface StatesOfADocument {
  staged: string;
  atTheStart: string;
}

function sentencesAt(principles: Principles, number: string) {
  return principles.sentences.filter((sentence) => sentence.number === number);
}

function numbersThatDiffer(staged: Principles, atTheStart: Principles) {
  const numbers = [...atTheStart.sentences, ...staged.sentences].map(
    (sentence) => sentence.number,
  );
  return numbers.filter(
    (number, place) =>
      numbers.indexOf(number) === place &&
      !isDeepStrictEqual(
        sentencesAt(staged, number),
        sentencesAt(atTheStart, number),
      ),
  );
}

function numbersAtTheStartOf(heading: string) {
  const words = heading.split(CHARACTERS_BETWEEN_NUMBERS_OF_A_HEADING);
  const end = words.findIndex(
    (word) => !WHOLE_NUMBER_OF_A_PRINCIPLE.test(word),
  );
  return end === -1 ? words : words.slice(0, end);
}

function entriesOf(record: string, number: string) {
  return record
    .split(START_OF_AN_ENTRY)
    .map((entry) => entry.split(START_OF_A_SECTION)[0])
    .filter((entry) =>
      numbersAtTheStartOf(entry.split("\n")[0]).includes(number),
    );
}

function carriesAnEntryOf(number: string, record: StatesOfADocument) {
  const staged = entriesOf(record.staged, number);
  return (
    staged.length > 0 &&
    !isDeepStrictEqual(staged, entriesOf(record.atTheStart, number))
  );
}

function textsAt(principles: Principles, number: string) {
  return sentencesAt(principles, number).map((sentence) => sentence.text);
}

function leavesTheWordsAndTheTextOf(
  number: string,
  staged: Principles,
  atTheStart: Principles,
) {
  return (
    staged.words === atTheStart.words &&
    isDeepStrictEqual(textsAt(staged, number), textsAt(atTheStart, number))
  );
}

function faultsOnAnotherBranch(branch: string, changed: string[]) {
  const place =
    branch === ""
      ? "HEAD names no branch"
      : (`the branch is ${branch}` as const);
  return changed.map(
    (what) =>
      `${what}: it differs from the start of the branch, and ${place}: a sentence changes on the branch principle/<its number>` as const,
  );
}

export function faultsOfTheCommit(
  branch: string,
  principles: StatesOfADocument,
  record: StatesOfADocument,
) {
  const staged = principlesOf(principles.staged);
  const atTheStart = principlesOf(principles.atTheStart);
  const numbers = numbersThatDiffer(staged, atTheStart);
  const wordsThatDiffer = staged.words === atTheStart.words ? [] : ["Words"];
  const number = BRANCH_OF_A_PRINCIPLE.exec(branch)?.[1];
  if (number === undefined) {
    return faultsOnAnotherBranch(branch, [...numbers, ...wordsThatDiffer]);
  }
  const others = numbers.filter((other) => other !== number);
  if (others.length > 0) {
    return others.map(
      (other) =>
        `${other}: it differs from the start of the branch, on the branch principle/${number}, where ${number} alone changes` as const,
    );
  }
  if (
    leavesTheWordsAndTheTextOf(number, staged, atTheStart) ||
    carriesAnEntryOf(number, record)
  ) {
    return [];
  }
  return [
    `docs/decisions.md: ${number} or the words differ from the start of the branch, and the record holds no new or changed entry of ${number}`,
  ];
}
