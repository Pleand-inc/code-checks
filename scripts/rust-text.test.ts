import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLinesOfRust,
  refusedFormsOfRust,
} from "code-checks/scripts/rust-text";
import { plain } from "code-checks/values/kind";

function text(...lines: string[]) {
  return lines.join("\n");
}

function formsOf(...lines: string[]) {
  return refusedFormsOfRust(text(...lines)).map(
    ({ line, form }) => `${plain(line)} ${form}`,
  );
}

const LIFETIME = "a lifetime with a name";
const ASSERTION = "an assertion outside test code";
const DROPPED = "a value dropped into an underscore";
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

test("a comment: a block comment inside a block comment ends at the outer end, and the text after that end is read", () => {
  const lines = [
    "let product = left /* outer /* inner */ async fn hidden() {} */* right;",
    "// after",
    "async fn read() {}",
  ];
  assert.deepEqual(
    {
      comments: commentLinesOfRust(text(...lines)),
      forms: formsOf(...lines),
    },
    { comments: [1, 2], forms: ["3 async"] },
  );
});

test("a comment: an attribute doc that gives a text, on an item, on a crate and inside cfg_attr, and not one that gives none or a key of another attribute", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text(
        '#[doc = "Reads the price."]',
        "struct Price;",
        '#![doc = "The crate."]',
        '#[cfg_attr(feature = "long", doc = "Reads it slowly.")]',
        "#[doc(hidden)]",
        "#[derive(Debug)]",
        '#[serde(rename = "price", doc = "kept")]',
        "struct Hidden;",
      ),
    ),
    [1, 3, 4],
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
        'let raw_bytes = br#"a " // b"#;',
        'let plain = r"//";',
        String.raw`let quote = '"'; let slashes = "//";`,
        String.raw`let escaped = '\''; let stars = "/*";`,
      ),
    ),
    [],
  );
});

test("a comment: a raw string ends at its first quote with its hashes, whatever stands before it, and the text after it is read", () => {
  assert.deepEqual(
    commentLinesOfRust(
      text(
        String.raw`let folder = r"C:\"; // the root`,
        'let bytes = br#"a " b"#;',
        "// after",
      ),
    ),
    [1, 3],
  );
});

test("a comment: a raw string that never ends holds the rest of the text", () => {
  assert.deepEqual(
    commentLinesOfRust(text('let raw = r#"never closed', "// inside it")),
    [],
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

test("a lifetime: each declaration of one with a name, on a type, a function, an impl, a trait and a bound, also after a name outside ASCII", () => {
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
      "struct Café<'a> { name: &'a str }",
      "struct Pair<",
      "    'a,",
      "    'b,",
      "> { left: &'a str, right: &'b str }",
    ),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12].map((line) => `${line} ${LIFETIME}`),
  );
});

test("a lifetime: one without a declared name, the label of a loop, a comparison and the bound or the default of a type are not reported", () => {
  assert.deepEqual(
    formsOf(
      "struct Named { name: &'static str }",
      "fn show(formatter: &mut fmt::Formatter<'_>) {}",
      "fn name_of(person: &Person) -> &str { &person.name }",
      "fn count() { 'outer: loop { break 'outer; } }",
      "fn smaller(left: u8, right: u8) -> bool { left < right }",
      "fn held(words: Words<'static>) {}",
      "impl Reader for Words<'static> {}",
      "struct Held<T: 'static> { value: T }",
      "struct Kept<T = Cow<'static, str>> { value: T }",
    ),
    [],
  );
});

test("a lifetime: one that bounds another, after a colon or a plus, or stands inside a parameter of a parameter, is not a second declaration", () => {
  assert.deepEqual(
    formsOf(
      "struct Longer<'a, T: Reader<'a>> { text: &'a T }",
      "struct Outlives<",
      "    'a:",
      "        'static,",
      "    'b,",
      "> { text: &'a str, more: &'b str }",
      "struct Bounded<'a: 'static +",
      "    'a,",
      "    'b> { text: &'a str, more: &'b str }",
    ),
    [1, 3, 5, 7, 9].map((line) => `${line} ${LIFETIME}`),
  );
});

test("a lifetime: a declaration that the text ends in", () => {
  assert.deepEqual(formsOf("struct Borrowed<'a"), [`1 ${LIFETIME}`]);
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

test("an attribute that lowers a level: not the word inside another attribute, a word that starts like it, a call, a name or an index", () => {
  assert.deepEqual(
    formsOf(
      '#[should_panic(expected = "the end")]',
      "#[serde(allow(unknown))]",
      "#[allow_internal_unstable(core)]",
      "#[cfg_attr(test, derive(Debug))]",
      'fn number(text: &str) -> u32 { text.parse().expect("a number") }',
      "#[derive(Debug)] struct Expectation { expect: u8, allow: u8 }",
      "fn level(levels: &[u8]) -> u8 { levels[allow(1)] }",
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

test("an assertion: a mark of test code that starts with #! marks the file or the module that holds it, to its end", () => {
  assert.deepEqual(
    [
      formsOf(
        "#![cfg(test)]",
        "use super::*;",
        "fn helper() { assert_eq!(1, 1); }",
      ),
      formsOf(
        "mod tests {",
        "    #![cfg(test)]",
        "    use super::*;",
        "    fn helper() { assert_eq!(1, 1); }",
        "}",
        "fn after_the_module() { assert!(true); }",
      ),
    ],
    [[], [`6 ${ASSERTION}`]],
  );
});

test("an assertion: test code that never closes, or a mark of test code that nothing follows, reaches the end of the text", () => {
  assert.deepEqual(
    [
      formsOf(
        "#[cfg(test)]",
        "mod tests {",
        "    fn helper() { assert!(true); }",
      ),
      formsOf("fn check() { assert!(true); }", "#[test]"),
    ],
    [[], [`1 ${ASSERTION}`]],
  );
});

test("a value dropped into an underscore: with let, with a type, and without let", () => {
  assert.deepEqual(
    formsOf(
      "fn dropped() {",
      '    let _ = fallible("1").ok();',
      '    let _: Result<u8, Failure> = fallible("2");',
      '    _ = fallible("3");',
      "}",
    ),
    [2, 3, 4].map((line) => `${line} ${DROPPED}`),
  );
});

test("a value dropped into an underscore: not an underscore inside a pattern, one that stands for a type, a name that starts with one or the arm of a match", () => {
  assert.deepEqual(
    formsOf(
      "fn kept(pair: (u8, u8)) -> u8 {",
      "    let (first, _) = pair;",
      "    let total: _ = first;",
      "    let _unused = total;",
      "    match total { 0 => 1, _ => 0 }",
      "}",
    ),
    [],
  );
});

test("a closure: four parameters, with or without their types, after a mark, a comment or a word that a value cannot end with", () => {
  assert.deepEqual(
    formsOf(
      "fn sums() {",
      "    let typed = |a: u32, b: u32, c: u32, d: u32| a + b + c + d;",
      "    let bare = move |a, b, c, d| a + b + c + d;",
      "    let grouped = (|a, b, c, d| a + b + c + d)(1, 2, 3, 4);",
      "    let noted = /* the sum */ |a, b, c, d| a + b + c + d;",
      "}",
      "fn made() -> impl Fn(u8, u8, u8, u8) -> u8 {",
      "    return |a, b, c, d| a + b + c + d;",
      "}",
    ),
    [2, 3, 4, 5, 8].map((line) => `${line} ${CLOSURE}`),
  );
});

test("a closure: four parameters as the first or a later argument of a call of a function, of a method, of a function with its types or of a value that parentheses or an index give, alone, after a comment, after move or behind a reference, are passed", () => {
  assert.deepEqual(
    formsOf(
      "fn hands(window: Window) {",
      "    each(|a, b, c, d| a + b + c + d);",
      "    each(/* the sum */ |a, b, c, d| a + b + c + d);",
      "    each(1, move |a, b, c, d| a + b + c + d);",
      "    window.on_message(move |_, number, first, second| Some(number + first + second));",
      "    walk(&mut |a, b, c, d| a + b + c + d);",
      "    sums::<u8>(|a, b, c, d| a + b + c + d);",
      "    (window.handler)(|a, b, c, d| a + b + c + d);",
      "    handlers[0](|a, b, c, d| a + b + c + d);",
      "}",
    ),
    [],
  );
});

test("a closure: four parameters that the closure of an argument gives back without a block are passed", () => {
  assert.deepEqual(
    formsOf("fn hands() { each(|x| move |a, b, c, d| a + b + c + d + x); }"),
    [],
  );
});

test("a closure: an argument of four parameters after arguments that hold brackets of their own is passed", () => {
  assert.deepEqual(
    formsOf(
      "fn hands() {",
      "    each(first(1), [2, 3], Point { x: 1 }, |a, b, c, d| a + b + c + d);",
      "}",
    ),
    [],
  );
});

test("a closure: four parameters inside parentheses that follow a mark, the mark of a macro or a word that no call follows are reported, at the start of the text too", () => {
  assert.deepEqual(
    [
      formsOf("(|a, b, c, d| a + b + c + d)(1, 2, 3, 4)"),
      formsOf(
        "fn groups() -> u8 {",
        "    if (|a, b, c, d| a + b + c + d)(1, 2, 3, 4) > 0 {}",
        "    while (|a, b, c, d| a + b + c + d)(1, 2, 3, 4) > 0 {}",
        "    match (1, |a, b, c, d| a + b + c + d) { _ => {} }",
        "    for _ in (|a, b, c, d| a + b + c + d)(1, 2, 3, 4)..9 {}",
        "    loop { break (|a, b, c, d| a + b + c + d)(1, 2, 3, 4); }",
        "    dbg!(|a, b, c, d| a + b + c + d);",
        "    let held = &mut (|a, b, c, d| a + b + c + d);",
        "    match 1 { _ => (|a, b, c, d| a + b + c + d)(1, 2, 3, 4) };",
        "    return (|a, b, c, d| a + b + c + d)(1, 2, 3, 4);",
        "}",
      ),
    ],
    [
      [`1 ${CLOSURE}`],
      [2, 3, 4, 5, 6, 7, 8, 9, 10].map((line) => `${line} ${CLOSURE}`),
    ],
  );
});

test("a closure: four parameters inside a tuple, an array or a block that is an argument, or in the body of a closure that is one, are reported", () => {
  assert.deepEqual(
    formsOf(
      "fn hands() {",
      "    each((1, |a, b, c, d| a + b + c + d));",
      "    each([|a, b, c, d| a + b + c + d]);",
      "    each({ |a, b, c, d| a + b + c + d });",
      "    each(|x| { let sum = |a, b, c, d| a + b + c + d; sum(x, x, x, x) });",
      "}",
    ),
    [2, 3, 4, 5].map((line) => `${line} ${CLOSURE}`),
  );
});

test("a closure: four parameters of which the first holds an arrow, angle brackets or a bar inside brackets", () => {
  assert.deepEqual(
    formsOf(
      "fn sums() {",
      "    let checked = |check: fn(u8) -> bool, b, c, d| check(b + c + d);",
      "    let mapped = |pairs: Map<u8, u8>, b, c, d| pairs.len() + b + c + d;",
      "    let either = |(Left(a) | Right(a)), b, c, d| a + b + c + d;",
      "}",
    ),
    [2, 3, 4].map((line) => `${line} ${CLOSURE}`),
  );
});

test("a closure: one at the start of the text, and one on the line after a closing brace", () => {
  assert.deepEqual(
    [
      formsOf("|a, b, c, d| a + b + c + d"),
      formsOf(
        "fn made(ready: bool) -> impl Fn(u8, u8, u8, u8) -> u8 {",
        "    if ready {",
        '        println!("ready");',
        "    }",
        "    |a, b, c, d| a + b + c + d",
        "}",
      ),
    ],
    [[`1 ${CLOSURE}`], [`5 ${CLOSURE}`]],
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

test("a closure: a bar after a value is an operator, and so are the two bars of an or and the bar after an open range", () => {
  assert.deepEqual(
    formsOf(
      "fn flags() {",
      "    call(first(a) | b, c, d, e, f[0] | g, h, i, j, k? | l, m, n, o, Flags {} | p, q, r, s, t | u);",
      "    call(ready || waiting, c, d, e, f | g);",
      "    call(1 | b, c, d, e, 'x' | g, h, i, j, 2);",
      "    if let (10.. | 0, 1, 2, 3, Some(_) | None) = (value, 1, 2, 3, other) {}",
      "}",
    ),
    [],
  );
});

test("a closure: a bar whose list closes a bracket that it did not open, as the arrow of an arm does, opens no parameter list, on the line after a closing brace or as the first bar of a pattern, also when a later mark opens one, and does not hide a closure after it", () => {
  assert.deepEqual(
    formsOf(
      "fn radius_of(shape: Shape) -> u8 {",
      "    match shape {",
      "        Shape::Circle { radius }",
      "        | Shape::Round { radius } => radius,",
      "        Shape::Square => 1,",
      "        Shape::Line => 2,",
      "        Shape::Dot | Shape::Point => 0,",
      "    }",
      "}",
      "fn kind(value: u8) -> u8 {",
      "    match value { | 1 => 1, 2 => 2, 3 => 3, 4 => 4, _ => 0 }",
      "}",
      "fn is_small(value: u8, limit: u8) -> bool {",
      "    match value { | 1 => value < limit, 2 => value < limit, 3 => value < limit, 4 | 5 => true, _ => false }",
      "}",
      "fn sums() { let sum = |a, b, c, d| a + b + c + d; }",
    ),
    [`16 ${CLOSURE}`],
  );
});

test("a closure: a parameter list that the text ends in is no closure", () => {
  assert.deepEqual(formsOf("fn sums() { let sum = |a, b, c, d"), []);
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
      'let seven = "let _ = dropped();";',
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
