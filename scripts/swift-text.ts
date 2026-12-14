import { basename } from "node:path";

const SPACE = /\s*/y;
const LINE_COMMENT = /\/\/[^\n]*/y;
const BLOCK_COMMENT_EDGE = /\/\*|\*\//g;
const OPENER_OF_A_PATTERN = /(#+)\//y;
const OPENER_OF_A_STRING = /(#*)("""|")/y;
const WORD = /`[^`\n]+`|[\p{XID_Start}_$]\p{XID_Continue}*/uy;

interface Piece {
  kind?: "comment" | "word";
  start: number;
  end: number;
}

function startOfTheNextPiece(text: string, from: number) {
  SPACE.lastIndex = from;
  SPACE.exec(text);
  return SPACE.lastIndex;
}

function endOfABlockComment(text: string, start: number) {
  let opened = 0;
  let closed = 0;
  for (const edge of text.slice(start).matchAll(BLOCK_COMMENT_EDGE)) {
    opened += Number(edge[0] === "/*");
    closed += Number(edge[0] === "*/");
    if (opened === closed) {
      return start + edge.index + edge[0].length;
    }
  }
  return text.length;
}

function endOfACommentAt(text: string, start: number) {
  if (text.startsWith("/*", start)) {
    return endOfABlockComment(text, start);
  }
  LINE_COMMENT.lastIndex = start;
  return LINE_COMMENT.exec(text) === null ? undefined : LINE_COMMENT.lastIndex;
}

function endOfAPatternAt(text: string, start: number) {
  OPENER_OF_A_PATTERN.lastIndex = start;
  const opener = OPENER_OF_A_PATTERN.exec(text);
  if (opener === null) {
    return undefined;
  }
  const closer = new RegExp(`/${opener[1]}`, "g");
  closer.lastIndex = OPENER_OF_A_PATTERN.lastIndex;
  return closer.exec(text) === null ? text.length : closer.lastIndex;
}

function endOfAWordAt(text: string, start: number) {
  WORD.lastIndex = start;
  return WORD.exec(text) === null ? undefined : WORD.lastIndex;
}

function edgesOfAStringOpenedBy(hashes: string, quotes: string) {
  const endOfTheLine = quotes === '"' ? "|\\n" : "";
  return new RegExp(`\\\\${hashes}|${quotes}${hashes}${endOfTheLine}`, "g");
}

function endOfAStringAt(text: string, start: number, pieces: Piece[]) {
  OPENER_OF_A_STRING.lastIndex = start;
  const opener = OPENER_OF_A_STRING.exec(text);
  if (opener === null) {
    return undefined;
  }
  const edges = edgesOfAStringOpenedBy(opener[1], opener[2]);
  let startOfThePiece = start;
  edges.lastIndex = start + opener[0].length;
  for (;;) {
    const edge = edges.exec(text);
    if (edge === null) {
      pieces.push({ start: startOfThePiece, end: text.length });
      return text.length;
    }
    if (!edge[0].startsWith("\\")) {
      pieces.push({ start: startOfThePiece, end: edges.lastIndex });
      return edges.lastIndex;
    }
    if (text[edges.lastIndex] === "(") {
      const open = edges.lastIndex;
      pieces.push(
        { start: startOfThePiece, end: open },
        { start: open, end: open + 1 },
      );
      startOfThePiece = endOfTheCodeFrom(text, open + 1, pieces);
      edges.lastIndex = startOfThePiece;
    } else {
      edges.lastIndex += 1;
    }
  }
}

function endOfThePieceAt(text: string, start: number, pieces: Piece[]) {
  const endOfAComment = endOfACommentAt(text, start);
  if (endOfAComment !== undefined) {
    pieces.push({ kind: "comment", start, end: endOfAComment });
    return endOfAComment;
  }
  const endOfAPattern = endOfAPatternAt(text, start);
  if (endOfAPattern !== undefined) {
    pieces.push({ start, end: endOfAPattern });
    return endOfAPattern;
  }
  const endOfAString = endOfAStringAt(text, start, pieces);
  if (endOfAString !== undefined) {
    return endOfAString;
  }
  const endOfAWord = endOfAWordAt(text, start);
  if (endOfAWord !== undefined) {
    pieces.push({ kind: "word", start, end: endOfAWord });
    return endOfAWord;
  }
  pieces.push({ start, end: start + 1 });
  return start + 1;
}

function endOfTheCodeFrom(text: string, from: number, pieces: Piece[]) {
  let opened = 0;
  let start = startOfTheNextPiece(text, from);
  while (start < text.length) {
    const end = endOfThePieceAt(text, start, pieces);
    opened += Number(text[start] === "(") - Number(text[start] === ")");
    if (opened < 0) {
      return end;
    }
    start = startOfTheNextPiece(text, end);
  }
  return text.length;
}

function piecesOf(text: string) {
  const pieces = new Array<Piece>();
  let end = 0;
  while (end < text.length) {
    end = endOfTheCodeFrom(text, end, pieces);
  }
  return pieces;
}

function linesBetween(text: string, from: number, to: number) {
  return text.slice(from, to).split("\n").length - 1;
}

function tokensOf(text: string) {
  let line = 1;
  let read = 0;
  return piecesOf(text).map((piece) => {
    line += linesBetween(text, read, piece.start);
    read = piece.start;
    return { ...piece, text: text.slice(piece.start, piece.end), line };
  });
}

type Token = ReturnType<typeof tokensOf>[number];

export function commentLinesOfSwift(text: string) {
  const lines = tokensOf(text)
    .filter(({ kind }) => kind === "comment")
    .map(({ line }) => line);
  return Array.from(new Set(lines));
}

function is(token: Token | undefined, text: string) {
  return token?.text === text;
}

function isOneOf(token: Token | undefined, texts: readonly string[]) {
  return texts.some((text) => is(token, text));
}

function isAWord(token: Token | undefined) {
  return token?.kind === "word";
}

function isAWordThatStartsWith(token: Token, start: string) {
  return isAWord(token) && token.text.startsWith(start);
}

const OPENING = ["(", "[", "{"];
const CLOSING = [")", "]", "}"];

function stepOfDepth(token: Token) {
  return (
    Number(OPENING.includes(token.text)) - Number(CLOSING.includes(token.text))
  );
}

function closeOfTheLevelFrom(code: Token[], from: number) {
  let depth = 0;
  for (let index = from; index < code.length; index += 1) {
    depth += stepOfDepth(code[index]);
    if (depth < 0) {
      return index;
    }
  }
  return code.length;
}

function indexOfTheNext(code: Token[], from: number, text: string) {
  const index = code.slice(from).findIndex((token) => is(token, text));
  return index === -1 ? code.length : from + index;
}

function wordsAfterAnAt(code: Token[], names: readonly string[]) {
  return code.filter(
    (token, index) => isOneOf(token, names) && is(code[index - 1], "@"),
  );
}

function droppedFailures(code: Token[]) {
  return code.filter(
    (token, index) => is(token, "try") && is(code[index + 1], "?"),
  );
}

function valuesDroppedIntoAnUnderscore(code: Token[]) {
  return code.filter(
    (token, index) => is(token, "_") && is(code[index + 1], "="),
  );
}

const CALLS_THAT_END_THE_PROGRAM = [
  "fatalError",
  "preconditionFailure",
  "assertionFailure",
  "precondition",
  "assert",
  "abort",
];

const NAME_WITH_A_CAPITAL = /^\p{Lu}/u;

function startsWithACapital(token: Token | undefined) {
  return token !== undefined && NAME_WITH_A_CAPITAL.test(token.text);
}

const WORDS_BEFORE_A_NAME_THAT_IS_DECLARED = ["func", "case"];

function isCalledAsAFunction(code: Token[], index: number) {
  if (
    !is(code[index + 1], "(") ||
    isOneOf(code[index - 1], WORDS_BEFORE_A_NAME_THAT_IS_DECLARED)
  ) {
    return false;
  }
  return !is(code[index - 1], ".") || startsWithACapital(code[index - 2]);
}

function callsThatEndTheProgram(code: Token[], file: string) {
  const calls =
    basename(file) === "main.swift"
      ? CALLS_THAT_END_THE_PROGRAM
      : [...CALLS_THAT_END_THE_PROGRAM, "exit"];
  return code.filter(
    (token, index) => isOneOf(token, calls) && isCalledAsAFunction(code, index),
  );
}

const ATTRIBUTES_THAT_TURN_A_CHECK_OFF = [
  "unchecked",
  "preconcurrency",
  "safe",
  "diagnose",
];

const MARKS_BEFORE_THE_NAME_OF_A_CASE = ["case", "."];

function marksThatTurnACheckOff(code: Token[]) {
  return code.filter(
    (token, index) =>
      (is(token, "unsafe") &&
        !isOneOf(code[index - 1], MARKS_BEFORE_THE_NAME_OF_A_CASE)) ||
      (is(code[index - 1], "@") &&
        (isOneOf(token, ATTRIBUTES_THAT_TURN_A_CHECK_OFF) ||
          token.text.startsWith("_"))),
  );
}

const NAMES_OF_THE_FAILURE_OF_ANY_KIND = ["Error", "Swift.Error"];

function isAFailureOfAnyKind(type: Token[]) {
  return (
    is(type[0], "any") ||
    NAMES_OF_THE_FAILURE_OF_ANY_KIND.includes(
      type.map(({ text }) => text).join(""),
    )
  );
}

function typeNamedAfterThrows(code: Token[], index: number) {
  return code.slice(index + 2, closeOfTheLevelFrom(code, index + 2));
}

function typeThatAnAliasNames(code: Token[], index: number) {
  const afterEquals = code.slice(indexOfTheNext(code, index, "=") + 1);
  return afterEquals.filter((token) => token.line === afterEquals[0].line);
}

function failuresWithoutKinds(code: Token[]) {
  return code.filter((token, index) => {
    if (is(token, "throws")) {
      return (
        !is(code[index + 1], "(") ||
        isAFailureOfAnyKind(typeNamedAfterThrows(code, index))
      );
    }
    if (is(token, "typealias")) {
      return isAFailureOfAnyKind(typeThatAnAliasNames(code, index));
    }
    return is(token, "rethrows");
  });
}

const VALUES_WITHOUT_A_TYPE = [
  "Any",
  "AnyObject",
  "AnyHashable",
  "JSONSerialization",
  "PropertyListSerialization",
];

const MARKS_AFTER_THE_NAME_OF_A_CLASS = ["{", ":", "<"];

function isFinal(code: Token[], index: number) {
  return code
    .slice(0, index)
    .some((token) => token.line === code[index].line && is(token, "final"));
}

function classesThatAreNotFinal(code: Token[]) {
  return code.filter(
    (token, index) =>
      is(token, "class") &&
      isAWord(code[index + 1]) &&
      !is(code[index + 1], "subscript") &&
      isOneOf(code[index + 2], MARKS_AFTER_THE_NAME_OF_A_CLASS) &&
      !isFinal(code, index),
  );
}

const WORDS_OF_CODE_BESIDE_ITS_CALLER = [
  "async",
  "await",
  "actor",
  "Task",
  "Thread",
  "OperationQueue",
  "Timer",
  "RunLoop",
];

const STARTS_OF_A_NAME_OF_CODE_BESIDE_ITS_CALLER = ["Dispatch", "pthread_"];

function codeBesideItsCaller(code: Token[]) {
  return code.filter(
    (token) =>
      isOneOf(token, WORDS_OF_CODE_BESIDE_ITS_CALLER) ||
      STARTS_OF_A_NAME_OF_CODE_BESIDE_ITS_CALLER.some((start) =>
        isAWordThatStartsWith(token, start),
      ),
  );
}

const ATTRIBUTES_THAT_HIDE_CODE = [
  "propertyWrapper",
  "resultBuilder",
  "dynamicMemberLookup",
  "dynamicCallable",
];

const WORDS_THAT_HIDE_CODE = ["callAsFunction", "willSet", "didSet"];

const PLACES_OF_AN_OPERATOR = ["infix", "prefix", "postfix"];

const MARKS_AFTER_THE_NAME_OF_A_MACRO = ["(", "<"];

function codeThatItsPlaceOfUseDoesNotShow(code: Token[]) {
  return code.filter((token, index) => {
    if (is(token, "macro")) {
      return (
        isAWord(code[index + 1]) &&
        isOneOf(code[index + 2], MARKS_AFTER_THE_NAME_OF_A_MACRO)
      );
    }
    if (is(token, "operator")) {
      return isOneOf(code[index - 1], PLACES_OF_AN_OPERATOR);
    }
    return (
      isOneOf(token, WORDS_THAT_HIDE_CODE) ||
      isAWordThatStartsWith(token, "ExpressibleBy")
    );
  });
}

function opensAListOfTypes(code: Token[], index: number) {
  return (
    is(code[index], "<") &&
    isAWord(code[index - 1]) &&
    code[index - 1].end === code[index].start
  );
}

function closeOfTheListOfTypesAt(code: Token[], open: number) {
  let opened = 0;
  const close = code.findIndex((token, index) => {
    if (index < open) {
      return false;
    }
    opened += Number(is(token, "<"));
    opened -= Number(is(token, ">") && !is(code[index - 1], "-"));
    return opened === 0;
  });
  return close === -1 ? code.length : close;
}

function commasOfTheListAt(code: Token[], open: number) {
  let commas = 0;
  let depth = 0;
  for (let index = open + 1; index < code.length; index += 1) {
    if (opensAListOfTypes(code, index)) {
      index = closeOfTheListOfTypesAt(code, index);
      continue;
    }
    const step = stepOfDepth(code[index]);
    if (depth + step < 0) {
      return commas;
    }
    commas += Number(depth === 0 && is(code[index], ","));
    depth += step;
  }
  return 0;
}

function holdsMoreThanThreeParts(code: Token[], open: number) {
  return commasOfTheListAt(code, open) > 2;
}

const DECLARATIONS_AFTER_A_DOT_OR_NOT = ["init", "subscript"];

function declaresParameters(code: Token[], index: number) {
  return (
    is(code[index], "func") ||
    (isOneOf(code[index], DECLARATIONS_AFTER_A_DOT_OR_NOT) &&
      !is(code[index - 1], "."))
  );
}

function listsOfMoreThanThreeDeclaredParameters(code: Token[]) {
  return code.flatMap((_token, index) => {
    if (!declaresParameters(code, index)) {
      return [];
    }
    const open = indexOfTheNext(code, index, "(");
    return holdsMoreThanThreeParts(code, open) ? [code[open]] : [];
  });
}

function startOfTheParametersOfABlock(code: Token[], open: number) {
  let start = open + 1;
  while (is(code[start], "@")) {
    start += 2;
  }
  return is(code[start], "[")
    ? closeOfTheLevelFrom(code, start + 1) + 1
    : start;
}

const ENDS_OF_WHERE_THE_HEAD_OF_A_CLOSURE_MAY_BE = ["{", "}", "=", "in"];

function isFollowedByIn(code: Token[], from: number) {
  const end = code
    .slice(from)
    .find((token) =>
      isOneOf(token, ENDS_OF_WHERE_THE_HEAD_OF_A_CLOSURE_MAY_BE),
    );
  return is(end, "in");
}

function namesMoreThanThreeParametersBeforeIn(code: Token[], start: number) {
  let names = 0;
  let index = start;
  while (isAWord(code[index]) && is(code[index + 1], ",")) {
    names += 1;
    index += 2;
  }
  return names > 2 && is(code[index + 1], "in");
}

function takesMoreThanThreeParameters(code: Token[], open: number) {
  const start = startOfTheParametersOfABlock(code, open);
  if (!is(code[start], "(")) {
    return namesMoreThanThreeParametersBeforeIn(code, start);
  }
  const close = closeOfTheLevelFrom(code, start + 1);
  return isFollowedByIn(code, close) && holdsMoreThanThreeParts(code, start);
}

const FOURTH_PARAMETER_WITHOUT_A_NAME = /\$(?:[3-9]|\d\d)/;

function closuresWithMoreThanThreeParameters(code: Token[]) {
  return code.filter(
    (token, index) =>
      (isAWord(token) && FOURTH_PARAMETER_WITHOUT_A_NAME.test(token.text)) ||
      (is(token, "{") && takesMoreThanThreeParameters(code, index)),
  );
}

const TEST_FRAMEWORKS = ["XCTest", "Testing"];

function importsOfATestFramework(code: Token[]) {
  return code.filter(
    (token, index) =>
      is(token, "import") &&
      (isOneOf(code[index + 1], TEST_FRAMEWORKS) ||
        isOneOf(code[index + 2], TEST_FRAMEWORKS)),
  );
}

function refusedFormsIn(code: Token[], file: string) {
  return [
    { form: "try?", found: droppedFailures(code) },
    {
      form: "@discardableResult",
      found: wordsAfterAnAt(code, ["discardableResult"]),
    },
    {
      form: "a value dropped into an underscore",
      found: valuesDroppedIntoAnUnderscore(code),
    },
    {
      form: "a call that ends the program",
      found: callsThatEndTheProgram(code, file),
    },
    {
      form: "a mark that turns a check off",
      found: marksThatTurnACheckOff(code),
    },
    { form: "a failure without its kinds", found: failuresWithoutKinds(code) },
    {
      form: "a value without its type",
      found: code.filter((token) => isOneOf(token, VALUES_WITHOUT_A_TYPE)),
    },
    {
      form: "a class that is not final",
      found: classesThatAreNotFinal(code),
    },
    {
      form: "code that runs beside its caller",
      found: codeBesideItsCaller(code),
    },
    {
      form: "code that its place of use does not show",
      found: [
        ...wordsAfterAnAt(code, ATTRIBUTES_THAT_HIDE_CODE),
        ...codeThatItsPlaceOfUseDoesNotShow(code),
      ],
    },
    {
      form: "more than three parameters",
      found: [
        ...listsOfMoreThanThreeDeclaredParameters(code),
        ...closuresWithMoreThanThreeParameters(code),
      ],
    },
    {
      form: "the import of a test framework",
      found: importsOfATestFramework(code),
    },
  ];
}

export function refusedFormsOfSwift(text: string, file: string) {
  const code = tokensOf(text).filter((token) => token.kind !== "comment");
  return refusedFormsIn(code, file)
    .flatMap(({ form, found }) => found.map(({ line }) => ({ line, form })))
    .filter(
      (one, index, all) =>
        all.findIndex(
          (other) => other.line === one.line && other.form === one.form,
        ) === index,
    )
    .toSorted((one, other) => one.line - other.line);
}
