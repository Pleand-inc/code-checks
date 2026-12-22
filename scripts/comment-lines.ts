import { commentLinesOfRust } from "code-checks/scripts/rust-text";
import { commentLinesOfScheme } from "code-checks/scripts/scheme-text";
import { commentLinesOfSwift } from "code-checks/scripts/swift-text";
import { commentLinesOfTerraform } from "code-checks/scripts/terraform-reading";
import { plain } from "code-checks/values/kind";
import { type Line, line as lineOfAFile } from "code-checks/values/places";

const FILE_OF_TERRAFORM_IN_JSON = /\.(?:tf|tftest)\.json$/;
const FILE_OF_TERRAFORM = /\.(?:tf|tfvars|hcl)$/;
const FILE_WITH_SLASH_COMMENTS = /\.(?:qnt|json)$/;
const FILE_WITH_HASH_COMMENTS =
  /\.(?:ya?ml|toml|sh)$|(?:^|\/)\.\w*ignore$|^\.husky\/[^/]+$/;
const DOUBLE_QUOTED_STRING = /"(?:[^"\\]|\\.)*"/g;
const INLINE_CODE = /(`+)(?!`).*?(?<!`)\1(?!`)/g;
const OPENING_FENCE = /^\s*(`{3,}|~{3,})/;
const CLOSING_FENCE = /^\s*(`{3,}|~{3,})\s*$/;
const INTERPRETER_LINE = /^#!(?!\[)/;
const EDITOR_MODE_MARK = "-*-";
const MARK_OF_MARKDOWN = /^<!-- *[A-Za-z0-9-]+ *-->$/;

export function syntaxOf(file: string) {
  if (FILE_OF_TERRAFORM_IN_JSON.test(file)) {
    return undefined;
  }
  if (FILE_OF_TERRAFORM.test(file)) {
    return "terraform";
  }
  if (FILE_WITH_SLASH_COMMENTS.test(file)) {
    return "slash";
  }
  if (file.endsWith(".md")) {
    return "markdown";
  }
  if (file.endsWith(".rs")) {
    return "rust";
  }
  if (file.endsWith(".swift")) {
    return "swift";
  }
  if (file.endsWith(".scm")) {
    return "scheme";
  }
  if (FILE_WITH_HASH_COMMENTS.test(file)) {
    return "hash";
  }
  return undefined;
}

type Syntax = NonNullable<ReturnType<typeof syntaxOf>>;

type SyntaxOfLines = Exclude<Syntax, "rust" | "swift" | "scheme" | "terraform">;

const COMMENT = {
  slash: /\/\/|\/\*/,
  hash: /^\s*#/,
  markdown: /<!--/,
} satisfies Record<SyntaxOfLines, RegExp>;

function closesFence(fence: string, openFence: string) {
  return fence[0] === openFence[0] && fence.length >= openFence.length;
}

export function linesOutsideFences(lines: string[]) {
  let openFence: string | undefined;
  return lines.map((line) => {
    if (openFence === undefined) {
      openFence = OPENING_FENCE.exec(line)?.[1];
      return openFence === undefined ? line : "";
    }
    const fence = CLOSING_FENCE.exec(line)?.[1];
    if (fence !== undefined && closesFence(fence, openFence)) {
      openFence = undefined;
    }
    return "";
  });
}

function searchableLines(syntax: SyntaxOfLines, lines: string[]) {
  if (syntax === "slash") {
    return lines.map((line) => line.replaceAll(DOUBLE_QUOTED_STRING, '""'));
  }
  if (syntax === "markdown") {
    return linesOutsideFences(lines).map((line) =>
      line.replaceAll(INLINE_CODE, ""),
    );
  }
  return lines;
}

function isReadByTool(syntax: Syntax, lines: string[], where: Line) {
  const index = plain(where) - 1;
  const isFirst = index === 0;
  if (syntax === "markdown") {
    return isFirst && MARK_OF_MARKDOWN.test(lines[index]);
  }
  const followsInterpreter = index === 1 && INTERPRETER_LINE.test(lines[0]);
  const namesInterpreter = isFirst && INTERPRETER_LINE.test(lines[index]);
  const setsEditorMode =
    (isFirst || followsInterpreter) &&
    lines[index].split(EDITOR_MODE_MARK).length > 2;
  return namesInterpreter || setsEditorMode;
}

function numbersOfTheLinesWithAComment(syntax: Syntax, text: string) {
  if (syntax === "rust") {
    return commentLinesOfRust(text);
  }
  if (syntax === "swift") {
    return commentLinesOfSwift(text);
  }
  if (syntax === "scheme") {
    return commentLinesOfScheme(text);
  }
  if (syntax === "terraform") {
    return commentLinesOfTerraform(text);
  }
  return searchableLines(syntax, text.split("\n")).flatMap((line, index) =>
    COMMENT[syntax].test(line) ? [lineOfAFile.of(index + 1)] : [],
  );
}

export function commentLineNumbers(syntax: Syntax, text: string) {
  const lines = text.split("\n");
  return numbersOfTheLinesWithAComment(syntax, text).filter(
    (where) => !isReadByTool(syntax, lines, where),
  );
}
