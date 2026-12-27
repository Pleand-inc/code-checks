import {
  endOf,
  nextPlace,
  placeAfter,
  textBetween,
} from "code-checks/scripts/moves-of-a-place";
import { plain } from "code-checks/values/kind";
import {
  at,
  type Line,
  line,
  type Place,
  place,
} from "code-checks/values/places";

const BLOCK_COMMENT_EDGE = /\/\*|\*\//g;

function endOfTheOpener(_text: string, start: Place, opener: string) {
  return placeAfter(start, opener);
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

function endOfARawString(text: string, start: Place, opener: string) {
  const closer = `"${opener.slice(opener.indexOf("r") + 1, -1)}` as const;
  const close = text.indexOf(closer, plain(placeAfter(start, opener)));
  return close === -1 ? endOf(text) : placeAfter(place.of(close), closer);
}

const SHAPES = [
  { kind: "comment", opener: /\/\/[^\n]*/y, end: endOfTheOpener },
  { kind: "comment", opener: /\/\*/y, end: endOfABlockComment },
  { kind: "literal", opener: /[bc]?r#*"/y, end: endOfARawString },
  {
    kind: "literal",
    opener: /"(?:[^"\\]|\\[\s\S])*"/y,
    end: endOfTheOpener,
  },
  {
    kind: "literal",
    opener: /'(?:\\(?:'|[^'\n]+)|[^\\'\n])'/uy,
    end: endOfTheOpener,
  },
  {
    kind: "lifetime",
    opener: /'[\p{XID_Start}_]\p{XID_Continue}*/uy,
    end: endOfTheOpener,
  },
  {
    kind: "word",
    opener: /(?:r#)?[\p{XID_Start}_]\p{XID_Continue}*|\d\w*/uy,
    end: endOfTheOpener,
  },
  { kind: "mark", opener: /\S/y, end: endOfTheOpener },
] as const;

const SPACE = /\s*/y;

function startOfTheNextToken(text: string, from: Place) {
  SPACE.lastIndex = plain(from);
  SPACE.exec(text);
  return place.of(SPACE.lastIndex);
}

function linesBetween(text: string, from: Place, to: Place) {
  return textBetween(text, from, to).split("\n").length - 1;
}

function tokenAt(text: string, start: Place) {
  for (const shape of SHAPES) {
    shape.opener.lastIndex = plain(start);
    const opener = shape.opener.exec(text)?.[0];
    if (opener !== undefined) {
      const end = shape.end(text, start, opener);
      return { kind: shape.kind, text: textBetween(text, start, end), end };
    }
  }
  return undefined;
}

interface Token extends NonNullable<ReturnType<typeof tokenAt>> {
  line: Line;
}

function tokensOf(text: string) {
  const tokens = new Array<Token>();
  let linesRead = 1;
  let end = place.of(0);
  for (;;) {
    const start = startOfTheNextToken(text, end);
    const token = tokenAt(text, start);
    if (token === undefined) {
      return tokens;
    }
    linesRead += linesBetween(text, end, start);
    tokens.push({ ...token, line: line.of(linesRead) });
    linesRead += linesBetween(text, start, token.end);
    end = token.end;
  }
}

function is(token: Token | undefined, text: string) {
  return token?.text === text;
}

function isOneOf(token: Token | undefined, texts: readonly string[]) {
  return token !== undefined && texts.includes(token.text);
}

const OPENING = ["(", "[", "{"];
const CLOSING = [")", "]", "}"];

function stepOfDepth(token: Token) {
  if (OPENING.includes(token.text)) {
    return 1;
  }
  return CLOSING.includes(token.text) ? -1 : 0;
}

function endOfTheLevelFrom(
  code: Token[],
  from: Place,
  ends: readonly string[],
) {
  let depth = 0;
  for (let index = plain(from); index < code.length; index += 1) {
    const step = stepOfDepth(code[index]);
    if (depth + step < 0 || (depth === 0 && isOneOf(code[index], ends))) {
      return place.of(index);
    }
    depth += step;
  }
  return endOf(code);
}

function closeOfTheLevelFrom(code: Token[], from: Place) {
  return endOfTheLevelFrom(code, from, []);
}

function attributesOf(code: Token[]) {
  return code.flatMap((token, index) => {
    const marksWhatHoldsIt = is(code[index + 1], "!");
    const open = index + 1 + Number(marksWhatHoldsIt);
    if (!is(token, "#") || !is(code[open], "[")) {
      return [];
    }
    const close = closeOfTheLevelFrom(code, place.of(open + 1));
    return [
      {
        line: token.line,
        marksWhatHoldsIt,
        close,
        inside: code.slice(open + 1, plain(close)),
      },
    ];
  });
}

type Attribute = ReturnType<typeof attributesOf>[number];

function holds(
  { inside }: Attribute,
  names: readonly string[],
  follower: string,
) {
  const holdsOtherAttributes = is(inside[0], "cfg_attr");
  return inside.some(
    (token, index) =>
      (index === 0 || holdsOtherAttributes) &&
      isOneOf(token, names) &&
      is(inside[index + 1], follower),
  );
}

export function commentLinesOfRust(text: string) {
  const tokens = tokensOf(text);
  const linesOfDocumentation = attributesOf(tokens)
    .filter((attribute) => holds(attribute, ["doc"], "="))
    .map((attribute) => attribute.line);
  const lines = tokens
    .filter(
      (token) =>
        token.kind === "comment" || linesOfDocumentation.includes(token.line),
    )
    .map((token) => token.line);
  return Array.from(new Set(lines));
}

const ATTRIBUTES_THAT_LOWER_A_LEVEL = ["allow", "expect"];

const MARKS_OF_TEST_CODE = ["test", "cfg ( test )"];

function marksTestCode({ inside }: Attribute) {
  return MARKS_OF_TEST_CODE.includes(
    inside.map((token) => token.text).join(" "),
  );
}

function endOfWhatIsMarkedBy(code: Token[], attribute: Attribute) {
  const after = nextPlace(attribute.close);
  if (attribute.marksWhatHoldsIt) {
    return closeOfTheLevelFrom(code, after);
  }
  const end = endOfTheLevelFrom(code, after, [";", "{"]);
  return is(at(code, end), "{")
    ? closeOfTheLevelFrom(code, nextPlace(end))
    : end;
}

function testCodeOf(code: Token[]) {
  return new Set(
    attributesOf(code)
      .filter(marksTestCode)
      .flatMap((attribute) =>
        code.slice(
          plain(attribute.close),
          plain(endOfWhatIsMarkedBy(code, attribute)),
        ),
      ),
  );
}

const ASSERTIONS = [
  "assert",
  "assert_eq",
  "assert_ne",
  "debug_assert",
  "debug_assert_eq",
  "debug_assert_ne",
];

function assertionsOutsideTestCode(code: Token[]) {
  const testCode = testCodeOf(code);
  return code.filter(
    (token, index) =>
      isOneOf(token, ASSERTIONS) &&
      is(code[index + 1], "!") &&
      !testCode.has(token),
  );
}

const ITEMS_THAT_DECLARE_PARAMETERS = [
  "struct",
  "enum",
  "union",
  "type",
  "fn",
  "trait",
];

function opensADeclarationOfParameters(code: Token[], where: Place) {
  const index = plain(where);
  return (
    is(code[index], "<") &&
    (isOneOf(code[index - 1], ["impl", "for"]) ||
      isOneOf(code[index - 2], ITEMS_THAT_DECLARE_PARAMETERS))
  );
}

const MARKS_BETWEEN_LIFETIMES = [":", "+", ","];

function declaresOrBoundsALifetime(token: Token | undefined) {
  return token?.kind === "lifetime" || isOneOf(token, MARKS_BETWEEN_LIFETIMES);
}

function lifetimesDeclaredFrom(code: Token[], open: Place) {
  const declared = new Array<Token>();
  for (
    let index = plain(open) + 1;
    declaresOrBoundsALifetime(code[index]);
    index += 1
  ) {
    if (isOneOf(code[index - 1], ["<", ","])) {
      declared.push(code[index]);
    }
  }
  return declared;
}

function lifetimesWithAName(code: Token[]) {
  return code.flatMap((_token, index) =>
    opensADeclarationOfParameters(code, place.of(index))
      ? lifetimesDeclaredFrom(code, place.of(index))
      : [],
  );
}

function valuesDroppedIntoAnUnderscore(code: Token[]) {
  return code.filter((token, index) => {
    if (!is(token, "_")) {
      return false;
    }
    if (is(code[index - 1], "let")) {
      return isOneOf(code[index + 1], ["=", ":"]);
    }
    return (
      is(code[index + 1], "=") &&
      !is(code[index + 2], ">") &&
      !is(code[index - 1], ":")
    );
  });
}

const WORDS_BEFORE_A_CLOSURE = ["move", "return"];
const MARKS_AFTER_A_VALUE = [")", "]", "?", ".", "|"];

function endsAValue(code: Token[], where: Place) {
  const index = plain(where);
  const before = code[index - 1];
  if (before === undefined) {
    return false;
  }
  if (is(before, "}")) {
    return before.line === code[index].line;
  }
  if (before.kind === "mark") {
    return MARKS_AFTER_A_VALUE.includes(before.text);
  }
  return !isOneOf(before, WORDS_BEFORE_A_CLOSURE);
}

const MARKS_THAT_OPEN_A_BRACKET = [...OPENING, "<"];

function closesABracket(code: Token[], where: Place) {
  const index = plain(where);
  return (
    CLOSING.includes(code[index].text) ||
    (is(code[index], ">") && !is(code[index - 1], "-"))
  );
}

function parametersOfTheClosureAt(code: Token[], open: Place) {
  let commas = 0;
  let opened = 0;
  let closed = 0;
  for (
    let index = plain(open) + 1;
    index < code.length && closed <= opened;
    index += 1
  ) {
    const isOutsideBrackets = opened === closed;
    if (isOutsideBrackets && is(code[index], "|")) {
      return commas + Number(!is(code[index - 1], ","));
    }
    commas += Number(isOutsideBrackets && is(code[index], ","));
    opened += Number(isOneOf(code[index], MARKS_THAT_OPEN_A_BRACKET));
    closed += Number(closesABracket(code, place.of(index)));
  }
  return 0;
}

function openOfTheBracketsAround(code: Token[], where: Place) {
  let depth = 0;
  for (let index = plain(where) - 1; index >= 0; index -= 1) {
    const step = stepOfDepth(code[index]);
    if (depth + step > 0) {
      return place.of(index);
    }
    depth += step;
  }
  return undefined;
}

const WORDS_BEFORE_PARENTHESES_OF_NO_CALL = [
  "if",
  "while",
  "match",
  "return",
  "in",
  "break",
  "mut",
];
const MARKS_THAT_END_A_CALLED_VALUE = [")", "]"];

function opensTheArgumentsOfACall(code: Token[], open: Place) {
  const index = plain(open);
  const before = code[index - 1];
  if (!is(code[index], "(") || before === undefined) {
    return false;
  }
  if (before.kind === "word") {
    return !isOneOf(before, WORDS_BEFORE_PARENTHESES_OF_NO_CALL);
  }
  return (
    isOneOf(before, MARKS_THAT_END_A_CALLED_VALUE) ||
    (is(before, ">") && !is(code[index - 2], "="))
  );
}

function isAnArgumentOfACall(code: Token[], where: Place) {
  const open = openOfTheBracketsAround(code, where);
  return open !== undefined && opensTheArgumentsOfACall(code, open);
}

function closuresWithTooManyParameters(code: Token[]) {
  return code.filter(
    (token, index) =>
      is(token, "|") &&
      !endsAValue(code, place.of(index)) &&
      parametersOfTheClosureAt(code, place.of(index)) > 3 &&
      !isAnArgumentOfACall(code, place.of(index)),
  );
}

function refusedFormsIn(code: Token[]) {
  return [
    { form: "a lifetime with a name", found: lifetimesWithAName(code) },
    { form: "async", found: code.filter((token) => is(token, "async")) },
    {
      form: "macro_rules!",
      found: code.filter(
        (token, index) => is(token, "macro_rules") && is(code[index + 1], "!"),
      ),
    },
    {
      form: "an attribute that lowers a level",
      found: attributesOf(code).filter((attribute) =>
        holds(attribute, ATTRIBUTES_THAT_LOWER_A_LEVEL, "("),
      ),
    },
    {
      form: "an assertion outside test code",
      found: assertionsOutsideTestCode(code),
    },
    {
      form: "a value dropped into an underscore",
      found: valuesDroppedIntoAnUnderscore(code),
    },
    {
      form: "a closure with more than three parameters",
      found: closuresWithTooManyParameters(code),
    },
  ];
}

export function refusedFormsOfRust(text: string) {
  const code = tokensOf(text).filter((token) => token.kind !== "comment");
  return refusedFormsIn(code)
    .flatMap(({ form, found }) =>
      found.map((holder) => ({ line: holder.line, form })),
    )
    .filter(
      (one, index, all) =>
        all.findIndex(
          (other) => other.line === one.line && other.form === one.form,
        ) === index,
    )
    .toSorted((one, other) => plain(one.line) - plain(other.line));
}
