export const SKILL_THAT_CHANGES_A_SENTENCE = "skills/changing-a-principle";
export const MARK_OF_A_PROPOSED_SENTENCE = "(proposed)";
export const NUMBER_OF_A_PRINCIPLE = /[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*-\d+/;
export const START_OF_A_SECTION = /^## /m;

const HEADING_OF_THE_TABLE = "Checks that keep the principles";
const HEADING_OF_THE_WORDS = "Words";
const START_OF_THE_TITLE = "# ";
const START_OF_A_SENTENCE = new RegExp(
  `^-\\s+(${NUMBER_OF_A_PRINCIPLE.source})\\s`,
  "gm",
);
const START_OF_WHAT_ENDS_A_SENTENCE = /^(-\s|#)/;
const ROW_OF_A_TABLE = /^\|(.*)\|$/;
const RULE_UNDER_THE_HEAD_OF_A_TABLE = /^[\s|:-]+$/;
const PATH_IN_CODE_MARKS = /`([^`]+)`/g;
const CHARACTER_BETWEEN_NUMBERS = /[^A-Za-z0-9-]/;

interface Section {
  heading: string;
  lines: string[];
}

function sectionOf(part: string) {
  const [heading, ...lines] = part.split("\n");
  return { heading: heading.trim(), lines } satisfies Section;
}

function sectionsOf(text: string) {
  const [opening, ...parts] = text.split(START_OF_A_SECTION);
  return { opening, sections: parts.map(sectionOf) };
}

function linesUnder(sections: Section[], heading: string) {
  return sections
    .filter((section) => section.heading === heading)
    .flatMap((section) => section.lines);
}

function endsASentence(line: string) {
  return line === "" || START_OF_WHAT_ENDS_A_SENTENCE.test(line);
}

function textAfterTheNumber(text: string, start: RegExpExecArray) {
  const [first, ...following] = text
    .slice(start.index + start[0].length - 1)
    .split("\n");
  const end = following.findIndex(endsASentence);
  return [first, ...(end === -1 ? following : following.slice(0, end))]
    .map((line) => line.trim())
    .join(" ")
    .trim();
}

function sentenceOf(text: string, start: RegExpExecArray) {
  const afterTheNumber = textAfterTheNumber(text, start);
  const proposed = afterTheNumber.startsWith(MARK_OF_A_PROPOSED_SENTENCE);
  return {
    number: start[1],
    proposed,
    text: proposed
      ? afterTheNumber.slice(MARK_OF_A_PROPOSED_SENTENCE.length).trim()
      : afterTheNumber,
  };
}

function cellsOf(line: string) {
  const row = ROW_OF_A_TABLE.exec(line.trim());
  if (row === null || RULE_UNDER_THE_HEAD_OF_A_TABLE.test(line)) {
    return [];
  }
  return [row[1].split("|").map((cell) => cell.trim())];
}

function rowsOf(lines: string[]) {
  return lines
    .flatMap(cellsOf)
    .slice(1)
    .map((cells) => ({
      principle: cells[0],
      layer: cells[1],
      paths: cells
        .slice(2, 3)
        .flatMap((cell) =>
          Array.from(cell.matchAll(PATH_IN_CODE_MARKS), (path) => path[1]),
        ),
    }));
}

function linesAfterTheTable(lines: string[]) {
  const lastRow = lines.findLastIndex((line) => cellsOf(line).length > 0);
  return lines.slice(lastRow + 1);
}

export function principlesOf(text: string) {
  const { opening, sections } = sectionsOf(text);
  const linesOfTheTable = linesUnder(sections, HEADING_OF_THE_TABLE);
  return {
    opening: opening
      .split("\n")
      .filter((line) => !line.startsWith(START_OF_THE_TITLE))
      .join("\n")
      .trim(),
    headings: sections.map((section) => section.heading),
    words: linesUnder(sections, HEADING_OF_THE_WORDS)
      .filter((line) => line !== "")
      .join("\n"),
    sentences: Array.from(text.matchAll(START_OF_A_SENTENCE), (start) =>
      sentenceOf(text, start),
    ),
    rows: rowsOf(linesOfTheTable),
    namedWithoutACheck: linesAfterTheTable(linesOfTheTable)
      .join("\n")
      .split(CHARACTER_BETWEEN_NUMBERS),
  };
}

export type Principles = ReturnType<typeof principlesOf>;
