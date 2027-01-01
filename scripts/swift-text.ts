import { basename } from "node:path";

import {
  endOf,
  nextPlace,
  placeAfter,
  textBetween,
} from "code-checks/scripts/moves-of-a-place";
import { plain } from "code-checks/values/kind";
import { at, line, type Place, place } from "code-checks/values/places";

const SPACE = /\s*/y;
const LINE_COMMENT = /\/\/[^\n]*/y;
const BLOCK_COMMENT_EDGE = /\/\*|\*\//g;
const OPENER_OF_A_PATTERN = /(#+)\//y;
const OPENER_OF_A_STRING = /(#*)("""|")/y;
const WORD = /`[^`\n]+`|[\p{XID_Start}_$]\p{XID_Continue}*/uy;

interface Piece {
  kind?: "comment" | "word";
  start: Place;
  end: Place;
}

function startOfTheNextPiece(text: string, from: Place) {
  SPACE.lastIndex = plain(from);
  SPACE.exec(text);
  return place.of(SPACE.lastIndex);
}

function endOfABlockComment(text: string, start: Place) {
  let opened = 0;
  let closed = 0;
  for (const edge of text.slice(plain(start)).matchAll(BLOCK_COMMENT_EDGE)) {
    opened += Number(edge[0] === "/*");
    closed += Number(edge[0] === "*/");
    if (opened === closed) {
      return place.of(plain(start) + edge.index + edge[0].length);
    }
  }
  return endOf(text);
}

function endOfACommentAt(text: string, start: Place) {
  if (text.startsWith("/*", plain(start))) {
    return endOfABlockComment(text, start);
  }
  LINE_COMMENT.lastIndex = plain(start);
  return LINE_COMMENT.exec(text) === null
    ? undefined
    : place.of(LINE_COMMENT.lastIndex);
}

function endOfAPatternAt(text: string, start: Place) {
  OPENER_OF_A_PATTERN.lastIndex = plain(start);
  const opener = OPENER_OF_A_PATTERN.exec(text);
  if (opener === null) {
    return undefined;
  }
  const closer = new RegExp(`/${opener[1]}`, "g");
  closer.lastIndex = OPENER_OF_A_PATTERN.lastIndex;
  return closer.exec(text) === null ? endOf(text) : place.of(closer.lastIndex);
}

function endOfAWordAt(text: string, start: Place) {
  WORD.lastIndex = plain(start);
  return WORD.exec(text) === null ? undefined : place.of(WORD.lastIndex);
}

function edgesOfAStringOpenedBy(hashes: string, quotes: string) {
  const endOfTheLine = quotes === '"' ? "|\\n" : "";
  return new RegExp(`\\\\${hashes}|${quotes}${hashes}${endOfTheLine}`, "g");
}

function endOfAStringAt(text: string, start: Place, pieces: Piece[]) {
  OPENER_OF_A_STRING.lastIndex = plain(start);
  const opener = OPENER_OF_A_STRING.exec(text);
  if (opener === null) {
    return undefined;
  }
  const edges = edgesOfAStringOpenedBy(opener[1], opener[2]);
  let startOfThePiece = start;
  edges.lastIndex = plain(placeAfter(start, opener[0]));
  for (;;) {
    const edge = edges.exec(text);
    if (edge === null) {
      return endOf(text);
    }
    if (!edge[0].startsWith("\\")) {
      const end = place.of(edges.lastIndex);
      pieces.push({ start: startOfThePiece, end });
      return end;
    }
    if (text[edges.lastIndex] === "(") {
      const open = place.of(edges.lastIndex);
      pieces.push(
        { start: startOfThePiece, end: open },
        { start: open, end: nextPlace(open) },
      );
      startOfThePiece = endOfTheCodeFrom(text, nextPlace(open), pieces);
      edges.lastIndex = plain(startOfThePiece);
    } else {
      edges.lastIndex += 1;
    }
  }
}

function endOfThePieceAt(text: string, start: Place, pieces: Piece[]) {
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
  const end = nextPlace(start);
  pieces.push({ start, end });
  return end;
}

function endOfTheCodeFrom(text: string, from: Place, pieces: Piece[]) {
  let opened = 0;
  let start = startOfTheNextPiece(text, from);
  while (start < endOf(text)) {
    const end = endOfThePieceAt(text, start, pieces);
    const mark = text.charAt(plain(start));
    opened += Number(mark === "(") - Number(mark === ")");
    if (opened < 0) {
      return end;
    }
    start = startOfTheNextPiece(text, end);
  }
  return endOf(text);
}

function piecesOf(text: string) {
  const pieces = new Array<Piece>();
  let end = place.of(0);
  while (end < endOf(text)) {
    end = endOfTheCodeFrom(text, end, pieces);
  }
  return pieces;
}

function linesBetween(text: string, from: Place, to: Place) {
  return textBetween(text, from, to).split("\n").length - 1;
}

function tokensOf(text: string) {
  let linesRead = 1;
  let read = place.of(0);
  return piecesOf(text).map((piece) => {
    linesRead += linesBetween(text, read, piece.start);
    read = piece.start;
    return {
      ...piece,
      text: textBetween(text, piece.start, piece.end),
      line: line.of(linesRead),
    };
  });
}

type Token = ReturnType<typeof tokensOf>[number];

export function commentLinesOfSwift(text: string) {
  const lines = tokensOf(text)
    .filter(({ kind }) => kind === "comment")
    .map((token) => token.line);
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

function closeOfTheLevelFrom(code: Token[], from: Place) {
  let depth = 0;
  for (let index = plain(from); index < code.length; index += 1) {
    depth += stepOfDepth(code[index]);
    if (depth < 0) {
      return place.of(index);
    }
  }
  return endOf(code);
}

function placeOfTheNext(code: Token[], from: Place, text: string) {
  const index = code.slice(plain(from)).findIndex((token) => is(token, text));
  return index === -1 ? endOf(code) : place.of(plain(from) + index);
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

function isCalledAsAFunction(code: Token[], where: Place) {
  const index = plain(where);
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
    (token, index) =>
      isOneOf(token, calls) && isCalledAsAFunction(code, place.of(index)),
  );
}

const ATTRIBUTES_THAT_TURN_A_CHECK_OFF = [
  "unchecked",
  "preconcurrency",
  "safe",
  "diagnose",
];

const MARKS_BEFORE_THE_NAME_OF_A_CASE = ["case", "."];

function endOfTheNamesBeforeADot(code: Token[], start: Place) {
  let index = plain(start);
  while (isAWord(code[index]) && is(code[index + 1], ".")) {
    index += 2;
  }
  return place.of(index);
}

const PIECE_THAT_GOES_ON_WITH_AN_EXPRESSION = /^(?:[-=+*/%<>&|^~!?.]|as|is)$/;

function isAnExpressionThatEndsWithACallOf(
  code: Token[],
  where: Place,
  name: string,
) {
  const open = nextPlace(where);
  if (!is(at(code, where), name) || !is(at(code, open), "(")) {
    return false;
  }
  const after = at(code, nextPlace(closeOfTheLevelFrom(code, nextPlace(open))));
  return (
    after === undefined ||
    !PIECE_THAT_GOES_ON_WITH_AN_EXPRESSION.test(after.text)
  );
}

function isACallThatHasNoFormWithoutAPointer(code: Token[], start: Place) {
  const member = endOfTheNamesBeforeADot(code, start);
  return isAnExpressionThatEndsWithACallOf(
    code,
    member,
    member === start ? "SecItemCopyMatching" : "canEvaluatePolicy",
  );
}

function marksThatTurnACheckOff(code: Token[]) {
  return code.filter(
    (token, index) =>
      (is(token, "unsafe") &&
        !isOneOf(code[index - 1], MARKS_BEFORE_THE_NAME_OF_A_CASE) &&
        !isACallThatHasNoFormWithoutAPointer(
          code,
          nextPlace(place.of(index)),
        )) ||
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

function typeNamedAfterThrows(code: Token[], where: Place) {
  const start = nextPlace(nextPlace(where));
  return code.slice(plain(start), plain(closeOfTheLevelFrom(code, start)));
}

function typeThatAnAliasNames(code: Token[], where: Place) {
  const equals = placeOfTheNext(code, where, "=");
  const afterEquals = code.slice(plain(nextPlace(equals)));
  return afterEquals.filter((token) => token.line === afterEquals[0].line);
}

function throwsWithoutAType(code: Token[]) {
  return code.filter(
    (token, index) => is(token, "throws") && !is(code[index + 1], "("),
  );
}

function failuresNamedAsOfAnyKind(code: Token[]) {
  return code.filter((token, index) => {
    if (is(token, "throws") && is(code[index + 1], "(")) {
      return isAFailureOfAnyKind(typeNamedAfterThrows(code, place.of(index)));
    }
    if (is(token, "typealias")) {
      return isAFailureOfAnyKind(typeThatAnAliasNames(code, place.of(index)));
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

function isFinal(code: Token[], where: Place) {
  const index = plain(where);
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
      !isFinal(code, place.of(index)),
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

const WORDS_OF_A_CALL_THAT_IS_WAITED_FOR = ["async", "await"];

const QUESTIONS_TO_THE_TASK_THAT_RUNS = [
  "sleep",
  "isCancelled",
  "checkCancellation",
];

function questionsToTheTaskThatRuns(code: Token[]) {
  return code.filter(
    (token, index) =>
      is(token, "Task") &&
      is(code[index + 1], ".") &&
      isOneOf(code[index + 2], QUESTIONS_TO_THE_TASK_THAT_RUNS),
  );
}

function codeThatNobodyWaitsFor(code: Token[]) {
  const questions = questionsToTheTaskThatRuns(code);
  return codeBesideItsCaller(code).filter(
    (token) =>
      !isOneOf(token, WORDS_OF_A_CALL_THAT_IS_WAITED_FOR) &&
      !questions.includes(token),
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

function opensAListOfTypes(code: Token[], where: Place) {
  const index = plain(where);
  return (
    is(code[index], "<") &&
    isAWord(code[index - 1]) &&
    code[index - 1].end === code[index].start
  );
}

function closeOfTheListOfTypesAt(code: Token[], open: Place) {
  let opened = 0;
  const close = code.findIndex((token, index) => {
    if (index < plain(open)) {
      return false;
    }
    opened += Number(is(token, "<"));
    opened -= Number(is(token, ">") && !is(code[index - 1], "-"));
    return opened === 0;
  });
  return close === -1 ? endOf(code) : place.of(close);
}

function startsOfThePartsAt(code: Token[], open: Place) {
  const starts = [nextPlace(open)];
  let depth = 0;
  for (let index = plain(open) + 1; index < code.length; index += 1) {
    if (opensAListOfTypes(code, place.of(index))) {
      index = plain(closeOfTheListOfTypesAt(code, place.of(index)));
      continue;
    }
    const step = stepOfDepth(code[index]);
    if (depth + step < 0) {
      return starts;
    }
    if (depth === 0 && is(code[index], ",")) {
      starts.push(place.of(index + 1));
    }
    depth += step;
  }
  return [];
}

function holdsMoreThanThreeParts(code: Token[], open: Place) {
  return startsOfThePartsAt(code, open).length > 3;
}

const DECLARATIONS_AFTER_A_DOT_OR_NOT = ["init", "subscript"];

function declaresParameters(code: Token[], where: Place) {
  const index = plain(where);
  return (
    is(code[index], "func") ||
    (isOneOf(code[index], DECLARATIONS_AFTER_A_DOT_OR_NOT) &&
      !is(code[index - 1], "."))
  );
}

const FUNCTION_THAT_A_FRAMEWORK_ASKS =
  "urlSession(_:task:willPerformHTTPRedirection:newRequest:)";

function functionDeclaredAt(code: Token[], where: Place, open: Place) {
  const labels = startsOfThePartsAt(code, open).map(
    (start) => `${at(code, start)?.text}:` as const,
  );
  return `${at(code, nextPlace(where))?.text}(${labels.join("")})` as const;
}

function listsOfMoreThanThreeDeclaredParameters(code: Token[]) {
  return code.flatMap((_token, index) => {
    const where = place.of(index);
    if (!declaresParameters(code, where)) {
      return [];
    }
    const open = placeOfTheNext(code, where, "(");
    return holdsMoreThanThreeParts(code, open) &&
      functionDeclaredAt(code, where, open) !== FUNCTION_THAT_A_FRAMEWORK_ASKS
      ? code.slice(plain(open), plain(nextPlace(open)))
      : [];
  });
}

function startOfTheParametersOfABlock(code: Token[], open: Place) {
  let start = nextPlace(open);
  while (is(at(code, start), "@")) {
    start = nextPlace(nextPlace(start));
  }
  return is(at(code, start), "[")
    ? nextPlace(closeOfTheLevelFrom(code, nextPlace(start)))
    : start;
}

const ENDS_OF_WHERE_THE_HEAD_OF_A_CLOSURE_MAY_BE = ["{", "}", "=", "in"];

function isFollowedByIn(code: Token[], from: Place) {
  const end = code
    .slice(plain(from))
    .find((token) =>
      isOneOf(token, ENDS_OF_WHERE_THE_HEAD_OF_A_CLOSURE_MAY_BE),
    );
  return is(end, "in");
}

function namesMoreThanThreeParametersBeforeIn(code: Token[], start: Place) {
  let names = 0;
  let index = plain(start);
  while (isAWord(code[index]) && is(code[index + 1], ",")) {
    names += 1;
    index += 2;
  }
  return names > 2 && is(code[index + 1], "in");
}

function takesMoreThanThreeParameters(code: Token[], open: Place) {
  const start = startOfTheParametersOfABlock(code, open);
  if (!is(at(code, start), "(")) {
    return namesMoreThanThreeParametersBeforeIn(code, start);
  }
  const close = closeOfTheLevelFrom(code, nextPlace(start));
  return isFollowedByIn(code, close) && holdsMoreThanThreeParts(code, start);
}

const FOURTH_PARAMETER_WITHOUT_A_NAME = /\$(?:[3-9]|\d\d)/;

function closuresWithMoreThanThreeParameters(code: Token[]) {
  return code.filter(
    (token, index) =>
      (isAWord(token) && FOURTH_PARAMETER_WITHOUT_A_NAME.test(token.text)) ||
      (is(token, "{") && takesMoreThanThreeParameters(code, place.of(index))),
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

const END_OF_WHAT_MAY_BE_MISSING = /[\p{XID_Continue}`)\]}>?]$/u;

function isRightAfter(token: Token | undefined, before: Token | undefined) {
  return token !== undefined && before?.end === token.start;
}

function missingValuesTakenAsIfTheyWereThere(code: Token[]) {
  return code.filter((token, index) => {
    const before = code[index - 1];
    const after = code[index + 1];
    return (
      is(token, "!") &&
      isRightAfter(token, before) &&
      END_OF_WHAT_MAY_BE_MISSING.test(before.text) &&
      !(is(after, "=") && isRightAfter(after, token))
    );
  });
}

function formsOfAProgram(code: Token[]) {
  return [
    {
      form: "a failure without its kinds",
      found: [...throwsWithoutAType(code), ...failuresNamedAsOfAnyKind(code)],
    },
    {
      form: "code that runs beside its caller",
      found: codeBesideItsCaller(code),
    },
    {
      form: "the import of a test framework",
      found: importsOfATestFramework(code),
    },
  ];
}

function formsOfAnApp(code: Token[]) {
  const isATest = importsOfATestFramework(code).length > 0;
  return [
    {
      form: "a failure without its kinds",
      found: [
        ...(isATest ? [] : throwsWithoutAType(code)),
        ...failuresNamedAsOfAnyKind(code),
      ],
    },
    {
      form: "code that nobody waits for",
      found: codeThatNobodyWaitsFor(code),
    },
    {
      form: "a missing value taken as if it were there",
      found: isATest ? missingValuesTakenAsIfTheyWereThere(code) : [],
    },
  ];
}

function formsOfEachFile(code: Token[], file: string) {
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
    {
      form: "a value without its type",
      found: code.filter((token) => isOneOf(token, VALUES_WITHOUT_A_TYPE)),
    },
    {
      form: "a class that is not final",
      found: classesThatAreNotFinal(code),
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
  ];
}

function codeOf(text: string) {
  return tokensOf(text).filter((token) => token.kind !== "comment");
}

function linesOfTheForms(forms: { form: string; found: Token[] }[]) {
  return forms
    .flatMap(({ form, found }) =>
      found.map((token) => ({ line: token.line, form })),
    )
    .filter(
      (one, index, all) =>
        all.findIndex(
          (other) => other.line === one.line && other.form === one.form,
        ) === index,
    )
    .toSorted((one, other) => plain(one.line) - plain(other.line));
}

export function refusedFormsOfSwift(text: string, file: string) {
  const code = codeOf(text);
  return linesOfTheForms([
    ...formsOfEachFile(code, file),
    ...formsOfAProgram(code),
  ]);
}

export function refusedFormsOfAnApp(text: string, file: string) {
  const code = codeOf(text);
  return linesOfTheForms([
    ...formsOfEachFile(code, file),
    ...formsOfAnApp(code),
  ]);
}
