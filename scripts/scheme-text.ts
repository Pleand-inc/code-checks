import { type Depth, depth } from "code-checks/scripts/kinds-of-numbers";
import { endOf, textBetween } from "code-checks/scripts/moves-of-a-place";
import { plain } from "code-checks/values/kind";
import { type Line, line, type Place, place } from "code-checks/values/places";

const BLOCK_EDGE = /#\||\|#/g;

const PATTERNS = [
  { kind: "space", pattern: /^#![ \t]*\/[^\n]*|\s+|#\d+=/y },
  { kind: "comment", pattern: /;[^\n]*/y },
  { kind: "leftOut", pattern: /#;/y },
  { kind: "atom", pattern: /"(?:[^"\\]|\\.)*"/sy },
  { kind: "atom", pattern: /\|(?:[^|\\]|\\.)*\|/sy },
  { kind: "atom", pattern: /#\\.[^\s()|";]*/suy },
  { kind: "vector", pattern: /#(?:u8)?\(/y },
  { kind: "list", pattern: /\(/y },
  { kind: "close", pattern: /\)/y },
  { kind: "mark", pattern: /['`]|,@?/y },
  { kind: "atom", pattern: /[^\s()|";]+/y },
] as const;

type KindOfAPiece = (typeof PATTERNS)[number]["kind"];

interface Piece {
  kind: KindOfAPiece;
  end: Place;
}

function endOfTheBlockAt(text: string, start: Place) {
  let opened = 0;
  for (const edge of text.slice(plain(start)).matchAll(BLOCK_EDGE)) {
    opened += edge[0] === "#|" ? 1 : -1;
    if (opened === 0) {
      return place.of(plain(start) + edge.index + edge[0].length);
    }
  }
  return undefined;
}

function pieceAt(text: string, start: Place) {
  if (text.startsWith("#|", plain(start))) {
    const end = endOfTheBlockAt(text, start);
    return end === undefined
      ? undefined
      : ({ kind: "comment", end } satisfies Piece);
  }
  for (const { kind, pattern } of PATTERNS) {
    pattern.lastIndex = plain(start);
    if (pattern.test(text)) {
      return { kind, end: place.of(pattern.lastIndex) } satisfies Piece;
    }
  }
  return undefined;
}

function whatDoesNotEndAt(text: string, start: Place) {
  const mark = text.charAt(plain(start));
  if (mark === '"') {
    return "a string that does not end";
  }
  return mark === "|"
    ? "a symbol that does not end"
    : "a block that does not end";
}

function lineAfter(before: Line, passed: string) {
  return line.of(plain(before) + passed.split("\n").length - 1);
}

interface Token {
  kind: KindOfAPiece;
  text: string;
  line: Line;
}

function readingOf(text: string) {
  const tokens = new Array<Token>();
  let start = place.of(0);
  let lineOfTheStart = line.of(1);
  while (start < endOf(text)) {
    const piece = pieceAt(text, start);
    if (piece === undefined) {
      return {
        tokens,
        broken: { line: lineOfTheStart, form: whatDoesNotEndAt(text, start) },
      };
    }
    const passed = textBetween(text, start, piece.end);
    tokens.push({ kind: piece.kind, text: passed, line: lineOfTheStart });
    lineOfTheStart = lineAfter(lineOfTheStart, passed);
    start = piece.end;
  }
  return { tokens, broken: undefined };
}

const KINDS_OF_A_COMMENT = new Set<KindOfAPiece>(["comment", "leftOut"]);

export function commentLinesOfScheme(text: string) {
  const lines = readingOf(text)
    .tokens.filter(({ kind }) => KINDS_OF_A_COMMENT.has(kind))
    .map((token) => token.line);
  return Array.from(new Set(lines));
}

interface Form extends Token {
  items: Form[];
}

const WORD_OF_A_MARK = new Map([
  ["'", "quote"],
  ["`", "quasiquote"],
  [",", "unquote"],
  [",@", "unquote-splicing"],
]);

function atomOf(text: string, where: Line) {
  return { kind: "atom", text, line: where, items: [] } satisfies Form;
}

function formOpenedBy({ kind, text, line: where }: Token) {
  const word = WORD_OF_A_MARK.get(text);
  const items = word === undefined ? [] : [atomOf(word, where)];
  return { kind, text, line: where, items } satisfies Form;
}

const KINDS_THAT_HOLD_ONE_FORM = new Set<KindOfAPiece>(["mark", "leftOut"]);

const KINDS_THAT_HOLD_FORMS = new Set<KindOfAPiece>([
  "list",
  "vector",
  ...KINDS_THAT_HOLD_ONE_FORM,
]);

function holdsOneForm(form: Form | undefined) {
  return form !== undefined && KINDS_THAT_HOLD_ONE_FORM.has(form.kind);
}

interface Forms {
  whole: Form[];
  open: Form[];
}

function putIn(forms: Forms, form: Form) {
  const holder = forms.open.at(-1);
  if (!holdsOneForm(holder)) {
    (holder?.items ?? forms.whole).push(form);
    return;
  }
  forms.open.pop();
  if (holder?.kind === "mark") {
    holder.items.push(form);
    putIn(forms, holder);
  }
}

function closeAFormOf(forms: Forms) {
  while (holdsOneForm(forms.open.at(-1))) {
    forms.open.pop();
  }
  const closed = forms.open.pop();
  if (closed !== undefined) {
    putIn(forms, closed);
  }
  return closed !== undefined;
}

function formsOf(tokens: Token[]) {
  const forms = { whole: new Array<Form>(), open: new Array<Form>() };
  for (const token of tokens) {
    if (token.kind === "close" && !closeAFormOf(forms)) {
      return { ...forms, closesNothing: token };
    }
    if (token.kind === "atom") {
      putIn(forms, atomOf(token.text, token.line));
    }
    if (KINDS_THAT_HOLD_FORMS.has(token.kind)) {
      forms.open.push(formOpenedBy(token));
    }
  }
  return { ...forms, closesNothing: undefined };
}

function partsOf(form: Form | undefined) {
  return form?.kind === "list"
    ? form.items.filter(({ text }) => text !== ".")
    : [];
}

function parametersOf(form: Form) {
  const [word, second, third] = form.items;
  if (word?.text === "lambda") {
    return partsOf(second);
  }
  if (word?.text === "define" && second?.items.at(0)?.kind === "atom") {
    return partsOf(second).slice(1);
  }
  return word?.text === "let" && second?.kind === "atom" ? partsOf(third) : [];
}

function isData(form: Form) {
  return form.kind === "vector" || form.items.at(0)?.text === "quote";
}

function depthInside(form: Form, outside: Depth) {
  const word = form.kind === "vector" ? undefined : form.items.at(0)?.text;
  if (word === "quasiquote") {
    return depth.of(plain(outside) + 1);
  }
  return word === "unquote" || word === "unquote-splicing"
    ? depth.of(Math.max(plain(outside) - 1, 0))
    : outside;
}

function addFunctionsOf(form: Form, templates: Depth, functions: Form[]) {
  const isCode = plain(templates) === 0;
  if (isCode && isData(form)) {
    return;
  }
  if (isCode && parametersOf(form).length > 3) {
    functions.push(form);
  }
  for (const item of form.items) {
    addFunctionsOf(item, depthInside(form, templates), functions);
  }
}

function linesWithMoreThanThreeParameters(forms: Form[]) {
  const functions = new Array<Form>();
  for (const form of forms) {
    addFunctionsOf(form, depth.of(0), functions);
  }
  return Array.from(new Set(functions.map((form) => form.line)));
}

export function refusedFormsOfScheme(text: string) {
  const { tokens, broken } = readingOf(text);
  const { whole, open, closesNothing } = formsOf(tokens);
  if (closesNothing !== undefined) {
    return [{ line: closesNothing.line, form: "a ) that closes nothing" }];
  }
  if (broken !== undefined) {
    return [broken];
  }
  const [unended] = open;
  if (unended !== undefined) {
    return [{ line: unended.line, form: "a form that does not end" }];
  }
  return linesWithMoreThanThreeParameters(whole).map((where) => ({
    line: where,
    form: "more than three parameters",
  }));
}
