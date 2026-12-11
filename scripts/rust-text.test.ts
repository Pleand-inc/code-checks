import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLinesOfRust,
  refusedFormsOfRust,
} from "code-checks/scripts/rust-text";

function text(...lines: string[]) {
  return lines.join("\n");
}

function formsOf(...lines: string[]) {
  return refusedFormsOfRust(text(...lines)).map(
    ({ line, form }) => `${line} ${form}`,
  );
}

const LIFETIME = "a lifetime with a name";
const ASSERTION = "an assertion outside test code";
const CLOSURE = "a closure with more than three parameters";

test("a comment: the line where a line comment, a block comment or a documentation comment starts, once a line", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text(
        "let one = 1; // one",
        "let two = 2;",
        "/* three",
        "   more */ let four = 4;",
        "/// five",
        "//! six",
        "/** seven */ /* and again */",
        "/*! eight */",
      ),
    ),
    [1, 3, 5, 6, 7, 8],
  );
});

test("a comment: a block comment inside a block comment ends at the outer end", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text("/* outer /* inner */", "let hidden = 1; // still inside */", ""),
    ),
    [1],
  );
});

test("a comment: an attribute doc that gives a text, on an item and on a crate, and not one that gives none", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text(
        '#[doc = "Reads the price."]',
        "struct Price;",
        '#![doc = "The crate."]',
        "#[doc(hidden)]",
        "#[derive(Debug)]",
        "struct Hidden;",
      ),
    ),
    [1, 3],
  );
});

test("a comment: its characters inside a string, a byte string, a raw string or after the character of a quote are no comment", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text(
        'let address = "https://example.com/*";',
        String.raw`let words = "quote \" // inside";`,
        'let lines = "first',
        '  // second";',
        'let bytes = b"//";',
        'let raw = r#"a " // b"#;',
        String.raw`let quote = '"'; let slashes = "//";`,
        String.raw`let escaped = '\''; let stars = "/*";`,
      ),
    ),
    [],
  );
});

test("a comment: a raw string without hashes ends at its first quote, whatever stands before it", () => {
  assert.deepEqual(
    commentLinesOfRust(text(String.raw`let folder = r"C:\"; // the root`)),
    [1],
  );
});

test("a comment: a comment after a lifetime on its line", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text("fn first<'a>(text: &'a str) -> &'a str { // the first word"),
    ),
    [1],
  );
});

test("a lifetime: each declaration of one with a name, on a type, a function, an impl, a trait and a bound", () => {
  assert.deepEqual(
    formsOf(
      "struct Borrowed<'a> { text: &'a str }",
      "enum Either<'a> { Text(&'a str) }",
      "union Raw<'a> { text: &'a str }",
      "type Words<'a> = Vec<&'a str>;",
      "fn longer<'a>(left: &'a str, right: &'a str) -> &'a str { left }",
      "impl<'a> Borrowed<'a> {}",
      "trait Reader<'a> {}",
      "fn each<F>(reader: F) where F: for<'a> Fn(&'a str) {}",
      "struct Pair<",
      "    'a,",
      "    'b,",
      "> { left: &'a str, right: &'b str }",
    ),
    [1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map((line) => `${line} ${LIFETIME}`),
  );
});

test("a lifetime: one without a declared name, the label of a loop and a comparison are not reported", () => {
  assert.deepEqual(
    formsOf(
      "struct Named { name: &'static str }",
      "fn show(formatter: &mut fmt::Formatter<'_>) {}",
      "fn name_of(person: &Person) -> &str { &person.name }",
      "fn count() { 'outer: loop { break 'outer; } }",
      "fn smaller(left: u8, right: u8) -> bool { left < right }",
      "fn held(words: Words<'static>) {}",
      "impl Reader for Words<'static> {}",
    ),
    [],
  );
});

test("a lifetime: one that bounds another, or stands inside a parameter of a parameter, is not a second declaration", () => {
  assert.deepEqual(
    formsOf(
      "struct Longer<'a, T: Reader<'a>> { text: &'a T }",
      "",
      "struct Outlives<'a: 'static> { text: &'a str }",
    ),
    [`1 ${LIFETIME}`, `3 ${LIFETIME}`],
  );
});

test("async: the keyword before a function, a block and a closure, and not a raw identifier of that name", () => {
  assert.deepEqual(
    formsOf(
      "async fn read() {}",
      "fn start() { let later = async { 1 }; }",
      "fn make() { let later = async move || 1; }",
      "fn r#async() {}",
      "fn asynchronous() {}",
    ),
    ["1 async", "2 async", "3 async"],
  );
});

test("macro_rules!: the declaration of a macro, and not a name without its mark", () => {
  assert.deepEqual(
    formsOf(
      "macro_rules! twice { ($value:expr) => { $value * 2 }; }",
      "fn rules() { let macro_rules = 1; }",
    ),
    ["1 macro_rules!"],
  );
});

test("an attribute that lowers a level: allow and expect, on an item, on a crate and inside cfg_attr, also one cfg_attr inside another", () => {
  assert.deepEqual(
    formsOf(
      "#[expect(unused)]",
      "#![expect(clippy::unwrap_used)]",
      "#[cfg_attr(test, expect(dead_code))]",
      "#[allow(unused)]",
      "#![allow(warnings)]",
      "#[cfg_attr(test, allow(dead_code))]",
      '#[cfg_attr(test, cfg_attr(feature = "fast", allow(dead_code)))]',
    ),
    [1, 2, 3, 4, 5, 6, 7].map(
      (line) => `${line} an attribute that lowers a level`,
    ),
  );
});

test("an attribute that lowers a level: not the word inside another attribute, a word that starts like it, a call or a name", () => {
  assert.deepEqual(
    formsOf(
      '#[should_panic(expected = "the end")]',
      "#[serde(allow(unknown))]",
      "#[allow_internal_unstable(core)]",
      "#[cfg_attr(test, derive(Debug))]",
      'fn number(text: &str) -> u32 { text.parse().expect("a number") }',
      "#[derive(Debug)] struct Expectation { expect: u8, allow: u8 }",
    ),
    [],
  );
});

test("an assertion: each of the six macros outside test code, and not a name without its mark", () => {
  assert.deepEqual(
    formsOf(
      "fn check(value: u8) {",
      "    assert!(value < 10);",
      "    assert_eq!(value, value);",
      "    assert_ne!(value, 11);",
      "    debug_assert!(value < 10);",
      "    debug_assert_eq!(value, value);",
      "    debug_assert_ne!(value, 11);",
      "    let assert = value;",
      "}",
    ),
    [2, 3, 4, 5, 6, 7].map((line) => `${line} ${ASSERTION}`),
  );
});

test("an assertion: one in a test, or in a module of tests, passes, and one after the end of either does not", () => {
  assert.deepEqual(
    formsOf(
      "#[test]",
      "#[should_panic]",
      "fn a_test() { assert!(true); }",
      "fn after_the_test() { assert!(true); }",
      "#[cfg(test)]",
      "mod tests {",
      "    fn helper() { assert_eq!(1, 1); }",
      "    mod deeper { fn helper() { assert_ne!(1, 2); } }",
      "}",
      "fn after_the_module() { assert!(true); }",
    ),
    [`4 ${ASSERTION}`, `10 ${ASSERTION}`],
  );
});

test("an assertion: test code ends at the first brace or semicolon outside brackets", () => {
  assert.deepEqual(
    formsOf(
      "#[cfg(test)]",
      "mod tests;",
      "fn after_the_declaration() { assert!(true); }",
      "#[cfg(test)]",
      "fn sizes(_: [u8; 2], _: (u8, [u8; 1])) { assert!(true); }",
      "#[cfg(not(test))]",
      "fn outside() { assert!(true); }",
      "#[test_case]",
      "fn a_case() { assert!(true); }",
    ),
    [`3 ${ASSERTION}`, `7 ${ASSERTION}`, `9 ${ASSERTION}`],
  );
});

test("a closure: four parameters, with or without their types, after a mark or a word that a value cannot end with", () => {
  assert.deepEqual(
    formsOf(
      "fn sums() {",
      "    let typed = |a: u32, b: u32, c: u32, d: u32| a + b + c + d;",
      "    let bare = move |a, b, c, d| a + b + c + d;",
      "    each(|a, b, c, d| a + b + c + d);",
      "}",
      "fn made() -> impl Fn(u8, u8, u8, u8) -> u8 {",
      "    return |a, b, c, d| a + b + c + d;",
      "}",
    ),
    [2, 3, 4, 7].map((line) => `${line} ${CLOSURE}`),
  );
});

test("a closure: three parameters, a pattern or a type that holds commas, a comma at the end and no parameter", () => {
  assert.deepEqual(
    formsOf(
      "fn sums() {",
      "    let plain = |a, b, c| a + b + c;",
      "    let apart = |(a, b), [c, d], Point { x, y }| a + b + c + d + x + y;",
      "    let typed = |check: fn(u8, u8) -> bool, pairs: Map<u8, (u8, u8)>, total| total;",
      "    let ended = |a, b, c,| a + b + c;",
      "    let none = || 1;",
      "}",
    ),
    [],
  );
});

test("a closure: a bar after a value is an operator, and so are the two bars of an or", () => {
  assert.deepEqual(
    formsOf(
      "fn flags() {",
      "    call(first(a) | b, c, d, e, f[0] | g, h, i, j, k? | l, m, n, o, Flags {} | p, q, r, s, t | u);",
      "    call(ready || waiting, c, d, e, f | g);",
      "    call(1 | b, c, d, e, 'x' | g, h, i, j, 2);",
      "}",
    ),
    [],
  );
});

test("a closure: a bar that opens no parameter list, such as the first bar of a pattern, does not hide a closure after it", () => {
  assert.deepEqual(
    formsOf(
      "fn kind(value: u8) -> u8 {",
      "    match value { | 1 => 1, 2 => 2, 3 => 3, 4 => 4, _ => 0 }",
      "}",
      "fn sums() { each(|a, b, c, d| a + b + c + d); }",
    ),
    [`4 ${CLOSURE}`],
  );
});

test("the characters of a form inside a string or a raw string are no form", () => {
  assert.deepEqual(
    formsOf(
      'let one = "async fn read() {}";',
      'let two = "macro_rules! twice";',
      String.raw`let three = r#"struct Borrowed<'a> { text: &'a str }"#;`,
      'let four = "#[expect(unused)]";',
      'let five = "assert!(ready)";',
      'let six = "|a, b, c, d| a";',
    ),
    [],
  );
});

test("the forms of a file come in the order of their lines, each once a line", () => {
  assert.deepEqual(
    formsOf(
      "fn check() { assert!(true); assert!(true); }",
      "struct Pair<'a, 'b> { left: &'a str, right: &'b str }",
      "async fn read() { assert!(true); }",
    ),
    [`1 ${ASSERTION}`, `2 ${LIFETIME}`, "3 async", `3 ${ASSERTION}`],
  );
});
