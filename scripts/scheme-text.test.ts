import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLinesOfScheme,
  refusedFormsOfScheme,
} from "code-checks/scripts/scheme-text";
import { plain } from "code-checks/values/kind";

function text(...lines: string[]) {
  return lines.join("\n");
}

function faultsOf(...lines: string[]) {
  return refusedFormsOfScheme(text(...lines)).map(
    ({ line, form }) => `${plain(line)} ${form}` as const,
  );
}

const PARAMETERS = "more than three parameters";
const FORM_WITHOUT_AN_END = "a form that does not end";
const CLOSES_NOTHING = "a ) that closes nothing";

test("a comment: the line of a comment that starts its line and of one after code, once a line", () => {
  assert.deepEqual(
    commentLinesOfScheme(
      text(
        "; the widths",
        "(define width 40) ; the list",
        "(define height 20)",
        "(list 1 #;2 3) ; two marks on one line",
      ),
    ),
    [1, 2, 4],
  );
});

test("a comment: a block inside a block ends at the outer end, and the text after that end is read", () => {
  assert.deepEqual(
    commentLinesOfScheme(
      text(
        "(define width 40)",
        "#| outer #| inner |#",
        "; still inside |#",
        "; after",
      ),
    ),
    [2, 4],
  );
});

test("a comment: a form that is left out is one at the line of its mark, and a comment inside that form is one too", () => {
  assert.deepEqual(
    commentLinesOfScheme(
      text(
        "(list 1 #;(car names) 2)",
        "#;",
        "(car",
        "  names ; the first",
        ")",
      ),
    ),
    [1, 2, 4],
  );
});

const LITERALS_THAT_HOLD_NO_COMMENT = [
  { name: "a string", code: '(list "a ; b" 1)' },
  { name: "a string after an escaped quote", code: String.raw`(f "a \" ; b")` },
  { name: "a string with the marks of a block", code: '(list "#| a |#" 1)' },
  { name: "a string of two lines", code: text('(list "a', '; b" 1)') },
  { name: "a symbol between two |", code: "(list |a;b| 1)" },
  {
    name: "a symbol after an escaped |",
    code: String.raw`(list |a\|;b| 1)`,
  },
  { name: "the character ;", code: String.raw`(list #\; 1)` },
  { name: 'the character "', code: String.raw`(list #\" 1)` },
  { name: "the character |", code: String.raw`(list #\| 1)` },
];

for (const { name, code } of LITERALS_THAT_HOLD_NO_COMMENT) {
  test(`a comment: ${name} holds none, and the comment on the line after it is found`, () => {
    const lineAfterTheCode = code.split("\n").length + 1;
    assert.deepEqual(commentLinesOfScheme(text(code, "; after")), [
      lineAfterTheCode,
    ]);
  });
}

test("a comment: one after characters on its line is found", () => {
  assert.deepEqual(
    commentLinesOfScheme(String.raw`(list #\" #\;) ; two marks`),
    [1],
  );
});

test("a comment: one right after a character is found", () => {
  assert.deepEqual(commentLinesOfScheme(String.raw`#\a; after`), [1]);
});

test("a comment: one right after a name is found, and a ) inside it closes nothing", () => {
  const code = text("(list width; note )", "1)");
  assert.deepEqual(
    { comments: commentLinesOfScheme(code), faults: faultsOf(code) },
    { comments: [1], faults: [] },
  );
});

const TEXTS_THAT_DO_NOT_END = [
  { kind: "string", start: '"a string' },
  { kind: "block", start: "#| a #| block |#" },
  { kind: "symbol", start: "|a symbol" },
];

for (const { kind, start } of TEXTS_THAT_DO_NOT_END) {
  test(`a ${kind} that does not end: the comments before it are given, and neither it nor a comment after it`, () => {
    assert.deepEqual(
      commentLinesOfScheme(
        text("(list 1", "; before", "2)", start, "", "; after"),
      ),
      [2],
    );
  });

  test(`a ${kind} that does not end inside a form is the one fault, at its own line, and no parameters are counted`, () => {
    assert.deepEqual(
      faultsOf("(lambda (a b c d) a)", "", "(list", start, "(car names)"),
      [`4 a ${kind} that does not end`],
    );
  });
}

const FORMS_WITH_FOUR_PARAMETERS = [
  "(define (area a b c d) a)",
  "(lambda (a b c d) a)",
  "(let loop ((a 1) (b 2) (c 3) (d 4)) a)",
  "(define (area a b c . others) a)",
  "(lambda (a b c . others) a)",
];

for (const form of FORMS_WITH_FOUR_PARAMETERS) {
  test(`four parameters: ${form} is refused at the top and in a body`, () => {
    assert.deepEqual(faultsOf(form, "(define (outer)", `  ${form})`), [
      `1 ${PARAMETERS}`,
      `3 ${PARAMETERS}`,
    ]);
  });
}

test("four parameters: the line is the one where the form starts, not that of its parameters", () => {
  assert.deepEqual(
    faultsOf("(define area", "  (lambda", "    (a b", "     c d)", "    a))"),
    [`2 ${PARAMETERS}`],
  );
});

test("four parameters: a function inside a function that has four too is refused at its own line", () => {
  assert.deepEqual(
    faultsOf("(define (area a b c d)", "  (lambda (e f g h) a))"),
    [`1 ${PARAMETERS}`, `2 ${PARAMETERS}`],
  );
});

const FORMS_THAT_PASS = [
  "(define (area a b c) a)",
  "(lambda (a b c) a)",
  "(let loop ((a 1) (b 2) (c 3)) a)",
  "(define (joined separator . texts) separator)",
  "(define (all . texts) texts)",
  "(define (area a b . others) a)",
  "(lambda (a b . others) a)",
  "(lambda texts texts)",
  "(let ((a 1) (b 2) (c 3) (d 4)) a)",
  "(let ((x 1)) (area x 2 3 4))",
  "(let* ((a 1) (b 2) (c 3) (d 4)) a)",
  "(letrec ((a 1) (b 2) (c 3) (d 4)) a)",
  "(area 1 2 3 4)",
  "(define areas (list 1 2 3 4))",
  "(case-lambda ((a b c d) a))",
  "(define-values (a b c d) (values 1 2 3 4))",
  "(define-record-type area (make-area a b c d) area?)",
  "(define ((area a) b c d e) a)",
  "(lambda (a b c #;d) a)",
  "(lambda (a #;#;b c d e) a)",
  String.raw`(lambda (a b) #\( #\) "(" |)|)`,
  "(if #t(area 1)(area 2))",
  String.raw`(list #\( 1)`,
  "(list '|a;b| 1)",
];

for (const form of FORMS_THAT_PASS) {
  test(`no fault: ${form}`, () => {
    assert.deepEqual(faultsOf(form), []);
  });
}

const DATA = [
  "'(lambda (a b c d) a)",
  "(quote (define (area a b c d) a))",
  "`(lambda (a b c d) a)",
  "(quasiquote (lambda (a b c d) a))",
  "'(1 ,(lambda (a b c d) a))",
  "`(1 `(2 ,(lambda (a b c d) a)))",
  "#((lambda (a b c d) a))",
  "#u8((lambda (a b c d) a))",
  "`#((lambda (a b c d) a))",
  "'#0=(lambda (a b c d) a)",
  '"(lambda (a b c d) a)"',
  "; (lambda (a b c d) a)",
  "#| (lambda (a b c d) a) |#",
  "#;(lambda (a b c d) a)",
  "#;'(lambda (a b c d) a)",
];

for (const form of DATA) {
  test(`no code: a function in ${form} is not counted, and one after it is`, () => {
    assert.deepEqual(faultsOf(form, "(lambda (a b c d) a)"), [
      `2 ${PARAMETERS}`,
    ]);
  });
}

const TEMPLATES_THAT_TAKE_CODE = [
  "`(1 ,(map (lambda (a b c d) a) rows))",
  "`(1 ,@(map (lambda (a b c d) a) rows))",
  "(quasiquote (1 (unquote (lambda (a b c d) a))))",
  "(quasiquote (1 (unquote-splicing (lambda (a b c d) a))))",
  "`(1 `(2 ,(3 ,(lambda (a b c d) a))))",
  "`(1 ',(lambda (a b c d) a))",
  "`(1 (quote ,(lambda (a b c d) a)))",
  "`#(1 ,(lambda (a b c d) a))",
  "`#u8(1 ,(lambda (a b c d) a))",
];

for (const form of TEMPLATES_THAT_TAKE_CODE) {
  test(`code in a template: the function in ${form} is counted`, () => {
    assert.deepEqual(faultsOf("(list 1)", form), [`2 ${PARAMETERS}`]);
  });
}

const FUNCTIONS_AFTER_A_LITERAL = [
  String.raw`(list #\" (lambda (a b c d) a) #\")`,
  String.raw`(list #\; (lambda (a b c d) a))`,
  String.raw`(list #\( (lambda (a b c d) a))`,
  "(list '|a;b| (lambda (a b c d) a))",
];

for (const form of FUNCTIONS_AFTER_A_LITERAL) {
  test(`code after a literal: the function in ${form} is counted`, () => {
    assert.deepEqual(faultsOf("(list 1)", form), [`2 ${PARAMETERS}`]);
  });
}

test("a string goes on after a backslash at the end of its line and holds no code, and a function after it is refused", () => {
  assert.deepEqual(
    faultsOf(
      '(define text "a \\',
      '(lambda (a b c d) a)")',
      "(lambda (a b c d) a)",
    ),
    [`3 ${PARAMETERS}`],
  );
});

test("an unquote outside a template leaves the function inside it code", () => {
  assert.deepEqual(faultsOf("(unquote (lambda (a b c d) a))"), [
    `1 ${PARAMETERS}`,
  ]);
});

test("code after data: a mark holds the one form after it, and the form after that is code", () => {
  assert.deepEqual(faultsOf("(list 'a", "  (lambda (a b c d) a))"), [
    `2 ${PARAMETERS}`,
  ]);
});

test("the interpreter line at the start holds no code, whatever its characters, and the same line further down is code", () => {
  assert.deepEqual(
    [
      faultsOf('#!/usr/bin/env -S scheme "(', "(lambda (a b c d) a)"),
      faultsOf("(list 1)", "#!/usr/bin/env scheme ("),
    ],
    [[`2 ${PARAMETERS}`], [`2 ${FORM_WITHOUT_AN_END}`]],
  );
});

test("a directive on the first line, such as #!fold-case, is no interpreter line, and the function after it is refused", () => {
  assert.deepEqual(faultsOf("#!fold-case (lambda (a b c d) a)"), [
    `1 ${PARAMETERS}`,
  ]);
});

test("a form that does not end: the first one at the top is the one fault, not one inside it, and no parameters are counted", () => {
  assert.deepEqual(
    faultsOf(
      "(lambda (a b c d) a)",
      "",
      "",
      "(define (area a)",
      "  (list a)",
      "",
      "",
      "",
      "(define (sum a b c d) a)",
    ),
    [`4 ${FORM_WITHOUT_AN_END}`],
  );
});

test("a form that does not end: a mark at the end of the file, which holds no form", () => {
  assert.deepEqual(faultsOf("(list 1)", "'"), [`2 ${FORM_WITHOUT_AN_END}`]);
});

test("a ) that closes nothing: the first one is the one fault, before a string that does not end and a form that does not end", () => {
  assert.deepEqual(
    faultsOf("(lambda (a b c d) a)", "(list 1))", ")", "(list", '"a'),
    [`2 ${CLOSES_NOTHING}`],
  );
});

test("each mark right before a ) holds nothing, and the ) closes the form around them", () => {
  assert.deepEqual(
    faultsOf("(list 1 ')", "(list 1 #;)", "(list 1 '')", "(list 1)"),
    [],
  );
});

test("what the language reports is no fault: a form and a name that nothing defines, an assignment, a wrong kind and a body that is not indented", () => {
  assert.deepEqual(
    faultsOf(
      "(defun twice (x) x)",
      "(twise 2)",
      "(set! width 1)",
      "(car 1)",
      "(define (area a)",
      "a)",
    ),
    [],
  );
});
