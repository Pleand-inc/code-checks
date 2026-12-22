import {
  endOf,
  nextPlace,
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
  start: Place;
  end: Place;
  literal?: string;
}

function startOfTheNextPiece(text: string, from: Place) {
  SPACE.lastIndex = plain(from);
  SPACE.exec(text);
  return place.of(SPACE.lastIndex);
}

function endOfACommentAt(text: string, start: Place) {
  if (text.startsWith("/*", plain(start))) {
    const end = text.indexOf("*/", plain(start) + 2);
    return end === -1 ? endOf(text) : place.of(end + 2);
  }
  LINE_COMMENT.lastIndex = plain(start);
  return LINE_COMMENT.exec(text) === null
    ? undefined
    : place.of(LINE_COMMENT.lastIndex);
}

function endOfATemplate(text: string, edges: RegExp, pieces: Piece[]) {
  let interpolated = false;
  for (;;) {
    const edge = edges.exec(text);
    if (edge === null) {
      return { end: endOf(text), interpolated };
    }
    const after = place.of(edges.lastIndex);
    if (OPENERS_OF_CODE.includes(edge[0])) {
      interpolated = true;
      edges.lastIndex = plain(endOfTheCodeFrom(text, after, pieces));
    } else if (!ESCAPE.test(edge[0])) {
      return { end: after, interpolated };
    }
  }
}

function endOfAQuotedTemplateAt(text: string, start: Place, pieces: Piece[]) {
  const edges = new RegExp(EDGES_OF_A_QUOTED_TEMPLATE, "g");
  edges.lastIndex = plain(start) + 1;
  const { end, interpolated } = endOfATemplate(text, edges, pieces);
  pieces.push({
    kind: "string",
    start,
    end,
    literal: interpolated
      ? undefined
      : text.slice(plain(start) + 1, plain(end) - 1),
  });
  return end;
}

function endOfAHeredocAt(text: string, start: Place, pieces: Piece[]) {
  OPENER_OF_A_HEREDOC.lastIndex = plain(start);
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

function endOfAWordAt(text: string, start: Place) {
  WORD.lastIndex = plain(start);
  return WORD.exec(text) === null ? undefined : place.of(WORD.lastIndex);
}

function pieceAt(text: string, start: Place) {
  const endOfAComment = endOfACommentAt(text, start);
  if (endOfAComment !== undefined) {
    return { kind: "comment", start, end: endOfAComment } as const;
  }
  const endOfAWord = endOfAWordAt(text, start);
  if (endOfAWord !== undefined) {
    return { kind: "word", start, end: endOfAWord } as const;
  }
  return { kind: "symbol", start, end: nextPlace(start) } as const;
}

function endOfThePieceAt(text: string, start: Place, pieces: Piece[]) {
  if (text.startsWith('"', plain(start))) {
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

function endOfTheCodeFrom(text: string, from: Place, pieces: Piece[]) {
  let depth = 0;
  let start = startOfTheNextPiece(text, from);
  while (start < endOf(text)) {
    const end = endOfThePieceAt(text, start, pieces);
    depth += stepOfDepth(text.charAt(plain(start)));
    if (depth < 0) {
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
  let endOfTheLastOuterPiece = place.of(0);
  return pieces
    .toSorted((one, other) => plain(one.start) - plain(other.start))
    .map((piece) => {
      const inner = piece.start < endOfTheLastOuterPiece;
      if (!inner) {
        endOfTheLastOuterPiece = piece.end;
      }
      return { ...piece, inner };
    });
}

function tokensOf(text: string) {
  let linesRead = 1;
  let read = place.of(0);
  return piecesOf(text).map((piece) => {
    linesRead += textBetween(text, read, piece.start).split("\n").length - 1;
    read = piece.start;
    return {
      ...piece,
      text: textBetween(text, piece.start, piece.end),
      line: line.of(linesRead),
    };
  });
}

export type Token = ReturnType<typeof tokensOf>[number];

export function commentLinesOfTerraform(text: string) {
  const lines = tokensOf(text)
    .filter(({ kind }) => kind === "comment")
    .map((token) => token.line);
  return Array.from(new Set(lines));
}

export interface Argument {
  name: string;
  line: Line;
  value: Token[];
}

export interface Body {
  arguments: Argument[];
  blocks: Block[];
}

export interface Block extends Body {
  type: string;
  labels: string[];
  line: Line;
}

const ENDS_OF_A_VALUE = ["\n", "}"];
const ENDS_OF_AN_ITEM = ["\n", "}", ","];
const SIGNS_OF_AN_ITEM = ["=", ":"];

function endOfAValueFrom(tokens: Token[], from: Place, ends: string[]) {
  let depth = 0;
  for (let index = plain(from); index < tokens.length; index += 1) {
    const token = tokens[index];
    if (depth <= 0 && ends.includes(token.text)) {
      return place.of(index);
    }
    depth += stepOfDepth(token.text);
  }
  return endOf(tokens);
}

function isALabel(token: Token) {
  return token.kind === "word" || token.kind === "string";
}

function textOfALabel(token: Token) {
  return token.literal ?? token.text;
}

function endOfABodyFrom(tokens: Token[], from: Place, body: Body) {
  let where = from;
  while (where < endOf(tokens)) {
    if (at(tokens, where).text === "}") {
      return nextPlace(where);
    }
    where = endOfAnItemAt(tokens, where, body);
  }
  return where;
}

function endOfAnArgumentAt(tokens: Token[], start: Place, body: Body) {
  const startOfTheValue = nextPlace(nextPlace(start));
  const end = endOfAValueFrom(tokens, startOfTheValue, ENDS_OF_A_VALUE);
  const name = at(tokens, start);
  body.arguments.push({
    name: name.text,
    line: name.line,
    value: tokens.slice(plain(startOfTheValue), plain(end)),
  });
  return end;
}

function endOfAnItemAt(tokens: Token[], start: Place, body: Body) {
  const token = at(tokens, start);
  const after = nextPlace(start);
  if (token.kind !== "word") {
    return after;
  }
  if (at(tokens, after)?.text === "=") {
    return endOfAnArgumentAt(tokens, start, body);
  }
  let open = after;
  while (open < endOf(tokens) && isALabel(at(tokens, open))) {
    open = nextPlace(open);
  }
  if (at(tokens, open)?.text !== "{") {
    return after;
  }
  const block = {
    type: token.text,
    labels: tokens.slice(plain(after), plain(open)).map(textOfALabel),
    line: token.line,
    arguments: [],
    blocks: [],
  } satisfies Block;
  body.blocks.push(block);
  return endOfABodyFrom(tokens, nextPlace(open), block);
}

export function bodyOfTerraform(text: string) {
  const code = tokensOf(text).filter(
    ({ kind, inner }) => kind !== "comment" && !inner,
  );
  const body = {
    arguments: new Array<Argument>(),
    blocks: new Array<Block>(),
  } satisfies Body;
  let end = place.of(0);
  while (end < endOf(code)) {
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
      const start = place.of(index + 2);
      const end = endOfAValueFrom(value, start, ENDS_OF_AN_ITEM);
      entries.push({
        name: textOfALabel(key),
        line: key.line,
        value: value.slice(plain(start), plain(end)),
      });
      index = plain(end);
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
