const SPACE = /[ \t\r]*/y;
const LINE_COMMENT = /(?:#|\/\/)[^\n]*/y;
const NAME = String.raw`[\p{ID_Start}_][\p{ID_Continue}\-]*`;
const WORD = new RegExp(
  String.raw`${NAME}|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?`,
  "uy",
);
const OPENER_OF_A_HEREDOC = new RegExp(
  String.raw`<<-?(${NAME})[ \t]*\r?\n`,
  "uy",
);
const EDGES_OF_TEMPLATES = String.raw`\$\$\{|%%\{|[$%]\{`;
const BLANK_OF_A_LINE = String.raw`[^\P{White_Space}\r\n]*`;
const EDGES_OF_A_QUOTED_TEMPLATE = String.raw`\\[^]|${EDGES_OF_TEMPLATES}|"|(?=\n)`;
const ESCAPE = /\\|\$\$|%%/;
const OPENERS_OF_CODE = ["${", "%{"];
const OPENING = ["(", "[", "{"];
const CLOSING = [")", "]", "}"];

interface Piece {
  kind: "comment" | "word" | "string" | "heredoc" | "symbol";
  start: number;
  end: number;
  literal?: string;
}

function startOfTheNextPiece(text: string, from: number) {
  SPACE.lastIndex = from;
  SPACE.exec(text);
  return SPACE.lastIndex;
}

function endOfACommentAt(text: string, start: number) {
  if (text.startsWith("/*", start)) {
    const end = text.indexOf("*/", start + 2);
    return end === -1 ? text.length : end + 2;
  }
  LINE_COMMENT.lastIndex = start;
  return LINE_COMMENT.exec(text) === null ? undefined : LINE_COMMENT.lastIndex;
}

function endOfATemplate(text: string, edges: RegExp, pieces: Piece[]) {
  let interpolated = false;
  for (;;) {
    const edge = edges.exec(text);
    if (edge === null) {
      return { end: text.length, interpolated };
    }
    if (OPENERS_OF_CODE.includes(edge[0])) {
      interpolated = true;
      edges.lastIndex = endOfTheCodeFrom(text, edges.lastIndex, pieces);
    } else if (!ESCAPE.test(edge[0])) {
      return { end: edges.lastIndex, interpolated };
    }
  }
}

function endOfAQuotedTemplateAt(text: string, start: number, pieces: Piece[]) {
  const edges = new RegExp(EDGES_OF_A_QUOTED_TEMPLATE, "g");
  edges.lastIndex = start + 1;
  const { end, interpolated } = endOfATemplate(text, edges, pieces);
  pieces.push({
    kind: "string",
    start,
    end,
    literal: interpolated ? undefined : text.slice(start + 1, end - 1),
  });
  return end;
}

function endOfAHeredocAt(text: string, start: number, pieces: Piece[]) {
  OPENER_OF_A_HEREDOC.lastIndex = start;
  const opener = OPENER_OF_A_HEREDOC.exec(text);
  if (opener === null) {
    return undefined;
  }
  const edges = new RegExp(
    String.raw`${EDGES_OF_TEMPLATES}|(?<=\n)${BLANK_OF_A_LINE}${opener[1]}${BLANK_OF_A_LINE}(?=\r?\n)`,
    "gu",
  );
  edges.lastIndex = OPENER_OF_A_HEREDOC.lastIndex;
  const { end } = endOfATemplate(text, edges, pieces);
  pieces.push({ kind: "heredoc", start, end });
  return end;
}

function endOfAWordAt(text: string, start: number) {
  WORD.lastIndex = start;
  return WORD.exec(text) === null ? undefined : WORD.lastIndex;
}

function pieceAt(text: string, start: number) {
  const endOfAComment = endOfACommentAt(text, start);
  if (endOfAComment !== undefined) {
    return { kind: "comment", start, end: endOfAComment } as const;
  }
  const endOfAWord = endOfAWordAt(text, start);
  if (endOfAWord !== undefined) {
    return { kind: "word", start, end: endOfAWord } as const;
  }
  return { kind: "symbol", start, end: start + 1 } as const;
}

function endOfThePieceAt(text: string, start: number, pieces: Piece[]) {
  if (text[start] === '"') {
    return endOfAQuotedTemplateAt(text, start, pieces);
  }
  const endOfAHeredoc = endOfAHeredocAt(text, start, pieces);
  if (endOfAHeredoc !== undefined) {
    return endOfAHeredoc;
  }
  const piece = pieceAt(text, start);
  pieces.push(piece);
  return piece.end;
}

function stepOfDepth(text: string) {
  return Number(OPENING.includes(text)) - Number(CLOSING.includes(text));
}

function endOfTheCodeFrom(text: string, from: number, pieces: Piece[]) {
  let depth = 0;
  let start = startOfTheNextPiece(text, from);
  while (start < text.length) {
    const end = endOfThePieceAt(text, start, pieces);
    depth += stepOfDepth(text[start]);
    if (depth < 0) {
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
  let endOfTheLastOuterPiece = 0;
  return pieces
    .toSorted((one, other) => one.start - other.start)
    .map((piece) => {
      const inner = piece.start < endOfTheLastOuterPiece;
      if (!inner) {
        endOfTheLastOuterPiece = piece.end;
      }
      return { ...piece, inner };
    });
}

function tokensOf(text: string) {
  let line = 1;
  let read = 0;
  return piecesOf(text).map((piece) => {
    line += text.slice(read, piece.start).split("\n").length - 1;
    read = piece.start;
    return { ...piece, text: text.slice(piece.start, piece.end), line };
  });
}

export type Token = ReturnType<typeof tokensOf>[number];

export function commentLinesOfTerraform(text: string) {
  const lines = tokensOf(text)
    .filter(({ kind }) => kind === "comment")
    .map(({ line }) => line);
  return Array.from(new Set(lines));
}

export interface Argument {
  name: string;
  line: number;
  value: Token[];
}

export interface Body {
  arguments: Argument[];
  blocks: Block[];
}

export interface Block extends Body {
  type: string;
  labels: string[];
  line: number;
}

const ENDS_OF_A_VALUE = ["\n", "}"];
const ENDS_OF_AN_ITEM = ["\n", "}", ","];
const SIGNS_OF_AN_ITEM = ["=", ":"];

function endOfAValueFrom(tokens: Token[], from: number, ends: string[]) {
  let depth = 0;
  for (let index = from; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (depth <= 0 && ends.includes(token.text)) {
      return index;
    }
    depth += stepOfDepth(token.text);
  }
  return tokens.length;
}

function isALabel(token: Token) {
  return token.kind === "word" || token.kind === "string";
}

function textOfALabel(token: Token) {
  return token.literal ?? token.text;
}

function endOfABodyFrom(tokens: Token[], from: number, body: Body) {
  let index = from;
  while (index < tokens.length) {
    if (tokens[index].text === "}") {
      return index + 1;
    }
    index = endOfAnItemAt(tokens, index, body);
  }
  return index;
}

function endOfAnArgumentAt(tokens: Token[], start: number, body: Body) {
  const end = endOfAValueFrom(tokens, start + 2, ENDS_OF_A_VALUE);
  body.arguments.push({
    name: tokens[start].text,
    line: tokens[start].line,
    value: tokens.slice(start + 2, end),
  });
  return end;
}

function endOfAnItemAt(tokens: Token[], start: number, body: Body) {
  const token = tokens[start];
  if (token.kind !== "word") {
    return start + 1;
  }
  if (tokens[start + 1]?.text === "=") {
    return endOfAnArgumentAt(tokens, start, body);
  }
  let open = start + 1;
  while (open < tokens.length && isALabel(tokens[open])) {
    open += 1;
  }
  if (tokens[open]?.text !== "{") {
    return start + 1;
  }
  const block = {
    type: token.text,
    labels: tokens.slice(start + 1, open).map(textOfALabel),
    line: token.line,
    arguments: [],
    blocks: [],
  } satisfies Block;
  body.blocks.push(block);
  return endOfABodyFrom(tokens, open + 1, block);
}

export function bodyOfTerraform(text: string) {
  const code = tokensOf(text).filter(
    ({ kind, inner }) => kind !== "comment" && !inner,
  );
  const body = {
    arguments: new Array<Argument>(),
    blocks: new Array<Block>(),
  } satisfies Body;
  let end = 0;
  while (end < code.length) {
    end = endOfABodyFrom(code, end, body);
  }
  return body;
}

function isTheSignOfAnItem(token: Token | undefined) {
  return token !== undefined && SIGNS_OF_AN_ITEM.includes(token.text);
}

export function entriesOfAnObject(value: Token[]) {
  if (value[0]?.text !== "{") {
    return [];
  }
  const entries = new Array<Argument>();
  let index = 1;
  while (index < value.length) {
    const key = value[index];
    if (isALabel(key) && isTheSignOfAnItem(value[index + 1])) {
      const end = endOfAValueFrom(value, index + 2, ENDS_OF_AN_ITEM);
      entries.push({
        name: textOfALabel(key),
        line: key.line,
        value: value.slice(index + 2, end),
      });
      index = end;
    } else {
      index += 1;
    }
  }
  return entries;
}

export function literalOf(value: Token[]) {
  return value.length === 1 ? value[0].literal : undefined;
}

export function isTheWord(value: Token[], word: string) {
  return value.length === 1 && value[0].text === word;
}
