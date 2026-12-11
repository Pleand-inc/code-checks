const BLOCK_COMMENT_EDGE = /\/\*|\*\//g;

function endOfTheOpener(_text: string, start: number, opener: string) {
  return start + opener.length;
}

function endOfABlockComment(text: string, start: number) {
  let depth = 0;
  for (const edge of text.slice(start).matchAll(BLOCK_COMMENT_EDGE)) {
    depth += edge[0] === "/*" ? 1 : -1;
    if (depth === 0) {
      return start + edge.index + edge[0].length;
    }
  }
  return text.length;
}

function endOfARawString(text: string, start: number, opener: string) {
  const closer = `"${opener.slice(opener.indexOf("r") + 1, -1)}`;
  const close = text.indexOf(closer, start + opener.length);
  return close === -1 ? text.length : close + closer.length;
}

const SHAPES = [
  { kind: "comment", opener: /\/\/[^\n]*/y, end: endOfTheOpener },
  { kind: "comment", opener: /\/\*/y, end: endOfABlockComment },
  { kind: "literal", opener: /[bc]?r#*"/y, end: endOfARawString },
  {
    kind: "literal",
    opener: /[bc]?"(?:[^"\\]|\\[\s\S])*"/y,
    end: endOfTheOpener,
  },
  {
    kind: "literal",
    opener: /b?'(?:\\(?:'|[^'\n]+)|[^\\'\n])'/uy,
    end: endOfTheOpener,
  },
  { kind: "lifetime", opener: /'[A-Za-z_]\w*/y, end: endOfTheOpener },
  { kind: "word", opener: /(?:r#)?[A-Za-z_]\w*|\d\w*/y, end: endOfTheOpener },
  { kind: "mark", opener: /\S/y, end: endOfTheOpener },
] as const;

type Kind = (typeof SHAPES)[number]["kind"];

interface Token {
  kind: Kind;
  text: string;
  line: number;
  end: number;
}

const SPACE = /\s*/y;

function startOfTheNextToken(text: string, from: number) {
  SPACE.lastIndex = from;
  SPACE.exec(text);
  return SPACE.lastIndex;
}

function linesBetween(text: string, from: number, to: number) {
  return text.slice(from, to).split("\n").length - 1;
}

function tokenAt(text: string, start: number) {
  for (const shape of SHAPES) {
    shape.opener.lastIndex = start;
    const opener = shape.opener.exec(text)?.[0];
    if (opener !== undefined) {
      const end = shape.end(text, start, opener);
      return { kind: shape.kind, text: text.slice(start, end), end };
    }
  }
  return undefined;
}

function tokensOf(text: string) {
  const tokens = new Array<Token>();
  let line = 1;
  let end = 0;
  for (;;) {
    const start = startOfTheNextToken(text, end);
    const token = tokenAt(text, start);
    if (token === undefined) {
      return tokens;
    }
    line += linesBetween(text, end, start);
    tokens.push({ ...token, line });
    line += linesBetween(text, start, token.end);
    end = token.end;
  }
}

function isMark(token: Token | undefined, text: string) {
  return token?.kind === "mark" && token.text === text;
}

function isWord(token: Token | undefined, words: readonly string[]) {
  return token?.kind === "word" && words.includes(token.text);
}

const OPENING = ["(", "[", "{"];
const CLOSING = [")", "]", "}"];

function stepOfDepth(token: Token) {
  if (token.kind !== "mark") {
    return 0;
  }
  if (OPENING.includes(token.text)) {
    return 1;
  }
  return CLOSING.includes(token.text) ? -1 : 0;
}

function closeOfTheGroupAt(code: Token[], open: number) {
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    depth += stepOfDepth(code[index]);
    if (depth === 0) {
      return index;
    }
  }
  return code.length - 1;
}

function attributesOf(code: Token[]) {
  return code.flatMap((token, index) => {
    const open = isMark(code[index + 1], "!") ? index + 2 : index + 1;
    if (!isMark(token, "#") || !isMark(code[open], "[")) {
      return [];
    }
    const close = closeOfTheGroupAt(code, open);
    return [{ line: token.line, close, inside: code.slice(open + 1, close) }];
  });
}

type Attribute = ReturnType<typeof attributesOf>[number];

function givesATextOfDocumentation({ inside }: Attribute) {
  return isWord(inside[0], ["doc"]) && isMark(inside[1], "=");
}

export function commentLinesOfRust(text: string) {
  const tokens = tokensOf(text);
  const comments = tokens.filter((token) => token.kind === "comment");
  const attributes = attributesOf(
    tokens.filter((token) => token.kind !== "comment"),
  ).filter(givesATextOfDocumentation);
  const lines = [...comments, ...attributes].map(({ line }) => line);
  return Array.from(new Set(lines)).toSorted((one, other) => one - other);
}

const ATTRIBUTES_THAT_LOWER_A_LEVEL = ["allow", "expect"];

function lowersALevel({ inside }: Attribute) {
  const holdsAnotherAttribute = isWord(inside[0], ["cfg_attr"]);
  return inside.some(
    (token, index) =>
      (index === 0 || holdsAnotherAttribute) &&
      isWord(token, ATTRIBUTES_THAT_LOWER_A_LEVEL) &&
      isMark(inside[index + 1], "("),
  );
}

const MARKS_OF_TEST_CODE = ["test", "cfg ( test )"];

function marksTestCode({ inside }: Attribute) {
  return MARKS_OF_TEST_CODE.includes(
    inside.map((token) => token.text).join(" "),
  );
}

function endOfTheItemAfter(code: Token[], attribute: Attribute) {
  let depth = 0;
  for (let index = attribute.close + 1; index < code.length; index += 1) {
    if (depth === 0 && isMark(code[index], ";")) {
      return index;
    }
    if (depth === 0 && isMark(code[index], "{")) {
      return closeOfTheGroupAt(code, index);
    }
    depth += stepOfDepth(code[index]);
  }
  return code.length - 1;
}

function rangesOfTestCode(code: Token[]) {
  return attributesOf(code)
    .filter(marksTestCode)
    .map((attribute) => ({
      from: attribute.close,
      to: endOfTheItemAfter(code, attribute),
    }));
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
  const ranges = rangesOfTestCode(code);
  return code.filter(
    (token, index) =>
      isWord(token, ASSERTIONS) &&
      isMark(code[index + 1], "!") &&
      !ranges.some(({ from, to }) => from < index && index < to),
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

function opensADeclarationOfParameters(code: Token[], index: number) {
  return (
    isMark(code[index], "<") &&
    (isWord(code[index - 1], ["impl", "for"]) ||
      (code[index - 1]?.kind === "word" &&
        isWord(code[index - 2], ITEMS_THAT_DECLARE_PARAMETERS)))
  );
}

function stepOfAngles(code: Token[], index: number) {
  if (isMark(code[index], "<")) {
    return 1;
  }
  return isMark(code[index], ">") && !isMark(code[index - 1], "-") ? -1 : 0;
}

function lifetimesDeclaredFrom(code: Token[], open: number) {
  const declared = new Array<Token>();
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    depth += stepOfAngles(code, index);
    if (depth === 0) {
      return declared;
    }
    const startsAParameter =
      isMark(code[index - 1], "<") || isMark(code[index - 1], ",");
    if (depth === 1 && code[index].kind === "lifetime" && startsAParameter) {
      declared.push(code[index]);
    }
  }
  return declared;
}

function lifetimesWithAName(code: Token[]) {
  return code.flatMap((_token, index) =>
    opensADeclarationOfParameters(code, index)
      ? lifetimesDeclaredFrom(code, index)
      : [],
  );
}

const WORDS_BEFORE_A_CLOSURE = ["move", "return"];
const MARKS_BEFORE_AN_OPERATOR = [")", "]", "}", "?"];

function endsAValue(token: Token | undefined) {
  if (token === undefined) {
    return false;
  }
  if (token.kind === "mark") {
    return MARKS_BEFORE_AN_OPERATOR.includes(token.text);
  }
  return !isWord(token, WORDS_BEFORE_A_CLOSURE);
}

function stepOfAParameterList(code: Token[], index: number) {
  return stepOfDepth(code[index]) + stepOfAngles(code, index);
}

function parametersOfTheClosureAt(code: Token[], open: number) {
  let depth = 0;
  let parameters = 0;
  let holdsAToken = false;
  for (let index = open + 1; index < code.length; index += 1) {
    if (depth === 0 && isMark(code[index], "|")) {
      return { parameters: parameters + Number(holdsAToken), close: index };
    }
    if (depth === 0 && isMark(code[index], ",")) {
      parameters += Number(holdsAToken);
      holdsAToken = false;
    } else {
      holdsAToken = true;
    }
    depth += stepOfAParameterList(code, index);
  }
  return { parameters: 0, close: open };
}

function closuresWithTooManyParameters(code: Token[]) {
  const closures = new Array<Token>();
  for (let index = 0; index < code.length; index += 1) {
    if (!isMark(code[index], "|")) {
      continue;
    }
    if (endsAValue(code[index - 1])) {
      index += Number(isMark(code[index + 1], "|"));
      continue;
    }
    const { parameters, close } = parametersOfTheClosureAt(code, index);
    if (parameters > 3) {
      closures.push(code[index]);
    }
    index = close;
  }
  return closures;
}

function refusedFormsIn(code: Token[]) {
  return [
    { form: "a lifetime with a name", found: lifetimesWithAName(code) },
    {
      form: "async",
      found: code.filter((token) => isWord(token, ["async"])),
    },
    {
      form: "macro_rules!",
      found: code.filter(
        (token, index) =>
          isWord(token, ["macro_rules"]) && isMark(code[index + 1], "!"),
      ),
    },
    {
      form: "an attribute that lowers a level",
      found: attributesOf(code).filter(lowersALevel),
    },
    {
      form: "an assertion outside test code",
      found: assertionsOutsideTestCode(code),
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
    .flatMap(({ form, found }) => found.map(({ line }) => ({ line, form })))
    .filter(
      (one, index, all) =>
        all.findIndex(
          (other) => other.line === one.line && other.form === one.form,
        ) === index,
    )
    .toSorted((one, other) => one.line - other.line);
}
