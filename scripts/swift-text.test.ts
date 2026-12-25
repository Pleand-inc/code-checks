import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commentLinesOfSwift,
  refusedFormsOfAnApp,
  refusedFormsOfSwift,
} from "code-checks/scripts/swift-text";
import { plain } from "code-checks/values/kind";

function text(...lines: string[]) {
  return lines.join("\n");
}

function formsOf(...lines: string[]) {
  return refusedFormsOfSwift(text(...lines), "helper.swift").map(
    ({ line, form }) => `${plain(line)} ${form}`,
  );
}

function formsInAnApp(...lines: string[]) {
  return refusedFormsOfAnApp(text(...lines), "Cards.swift").map(
    ({ line, form }) => `${plain(line)} ${form}`,
  );
}

function everyLineWith(form: string, lines: string[]) {
  return lines.map((_line, index) => `${index + 1} ${form}`);
}

const DROPPED_FAILURE = "try?";
const DROPPED_VALUE = "a value dropped into an underscore";
const END_OF_THE_PROGRAM = "a call that ends the program";
const CHECK_TURNED_OFF = "a mark that turns a check off";
const FAILURE_WITHOUT_KINDS = "a failure without its kinds";
const VALUE_WITHOUT_A_TYPE = "a value without its type";
const CLASS_NOT_FINAL = "a class that is not final";
const BESIDE_ITS_CALLER = "code that runs beside its caller";
const HIDDEN_CODE = "code that its place of use does not show";
const PARAMETERS = "more than three parameters";
const TEST_FRAMEWORK = "the import of a test framework";
const NOT_WAITED_FOR = "code that nobody waits for";
const MISSING_VALUE = "a missing value taken as if it were there";

test("a comment: the line where a line comment, a block comment or a documentation comment starts, once a line", () => {
  assert.deepEqual(
    commentLinesOfSwift(
      text(
        "let one = 1 // one",
        "let two = 2",
        "/* three",
        "   more */ let four = 4",
        "/// five",
        "/** six */ /* and again */",
        "// swift-format-ignore",
        "let eight = 8",
      ),
    ),
    [1, 3, 5, 6, 7],
  );
});

test("a comment: a block comment inside a block comment ends at the outer end, and the text after that end is read", () => {
  const lines = [
    "let product = left /* outer /* inner */ try? hidden() */ * right",
    "// after",
    "let price = try? load()",
  ];
  assert.deepEqual(
    {
      comments: commentLinesOfSwift(text(...lines)),
      forms: formsOf(...lines),
    },
    { comments: [1, 2], forms: [`3 ${DROPPED_FAILURE}`] },
  );
});

test("a comment: a block comment without an end runs to the end of the text", () => {
  const lines = ["/* open", "let price = try? load()", "// inside"];
  assert.deepEqual(
    {
      comments: commentLinesOfSwift(text(...lines)),
      forms: formsOf(...lines),
    },
    { comments: [1], forms: [] },
  );
});

test("a comment: its characters inside a string literal, one of several lines, a raw one or a regular expression literal are no comment", () => {
  assert.deepEqual(
    commentLinesOfSwift(
      text(
        'let address = "https://example.com/*"',
        String.raw`let words = "quote \" // inside"`,
        'let page = """',
        "  first // line",
        '  a "quoted" /* word',
        '  """',
        'let raw = #"a "quoted" // word"#',
        String.raw`let escaped = #"a \#"# // word"#`,
        String.raw`let plain = #"a \" // word"#`,
        'let twice = ##"a "# // word"##',
        'let rawPage = #"""',
        '  a """ // word',
        '  """#',
        String.raw`let pattern = #/https?://\S+/#`,
        "let wide = ##/ a /# // b /##",
        String.raw`let after = "\(names["first"]) // word"`,
        String.raw`let nested = "\((first + second) * 2) // word"`,
      ),
    ),
    [],
  );
});

test("a comment: a string literal of one line ends at the end of its line, and a literal without an end at the end of the text", () => {
  assert.deepEqual(
    [
      commentLinesOfSwift(text('let open = "one', "// two")),
      commentLinesOfSwift('let open = "one // two'),
      commentLinesOfSwift(text("let open = #/ one", "// two")),
      commentLinesOfSwift(text('let page = """', "// two")),
    ],
    [[2], [], [], []],
  );
});

test("a comment: one inside the interpolation of a string literal is a comment, also in a literal of several lines and in a raw one", () => {
  assert.deepEqual(
    commentLinesOfSwift(
      text(
        String.raw`let one = "price: \(price /* in cents */)"`,
        'let page = """',
        String.raw`  price: \(price /* in cents */)`,
        '  """',
        String.raw`let raw = #"price: \#(price /* in cents */) \(price /* no */)"#`,
      ),
    ),
    [1, 3, 5],
  );
});

test("a comment: one after a closing bracket that nothing opened is read", () => {
  assert.deepEqual(commentLinesOfSwift(text(")", "// after")), [2]);
});

test("a comment: one between the two parts of a form is passed over", () => {
  assert.deepEqual(formsOf("_ /* dropped */ = load()"), [`1 ${DROPPED_VALUE}`]);
});

test("a literal: the code after its end is read, at its line", () => {
  assert.deepEqual(
    formsOf(
      "let pattern = #/a+/#",
      "let wide = ##/ a /# b /##",
      'let words = "one"',
      "let price = try? load()",
    ),
    [`4 ${DROPPED_FAILURE}`],
  );
});

test("the end of the text: a word that starts a form and a list that nothing closes are read to that end", () => {
  assert.deepEqual(
    [
      formsOf("class"),
      formsOf("macro"),
      formsOf("func open() throws(any Problem"),
      formsOf("func area(_ a: Int, _ b: Int, _ c: Int, _ d: Int"),
      formsOf(
        "func keep(_ a: Dictionary<String, _ b: Int, _ c: Int, _ d: Int) {}",
      ),
      formsOf("{ func a, b, c, d }"),
    ],
    [[], [], [`1 ${FAILURE_WITHOUT_KINDS}`], [], [], []],
  );
});

test("a dropped failure or value: try?, @discardableResult and an assignment to an underscore, with let or without", () => {
  assert.deepEqual(
    formsOf(
      "let price = try? load()",
      "@discardableResult",
      "_ = load()",
      "let _ = load()",
    ),
    [
      `1 ${DROPPED_FAILURE}`,
      "2 @discardableResult",
      `3 ${DROPPED_VALUE}`,
      `4 ${DROPPED_VALUE}`,
    ],
  );
});

test("a dropped failure or value: not try alone, the name of an attribute without its mark, or an underscore that drops no value", () => {
  assert.deepEqual(
    formsOf(
      "let price = try load()",
      "let discardableResult = price ?? 0",
      "for _ in 0..<3 {}",
      "let (_, second) = pair",
      "let twice = numbers.map { _ in 2 }",
      "if case .loaded(_) = state {}",
      "func take(_ count: Int = 0) {}",
    ),
    [],
  );
});

test("a call that ends the program: each of the six functions, exit in a file that is not main.swift, and a call behind the name of a module", () => {
  const lines = [
    'fatalError("no")',
    'preconditionFailure("no")',
    'assertionFailure("no")',
    "precondition(total > 0)",
    "assert(total > 0)",
    "abort()",
    "exit(1)",
    "Swift.fatalError()",
    "Darwin.exit(1)",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(END_OF_THE_PROGRAM, lines));
});

test("a call that ends the program: exit passes in main.swift, of any folder, and the other calls do not", () => {
  assert.deepEqual(
    [
      refusedFormsOfSwift("exit(1)", "main.swift"),
      refusedFormsOfSwift("exit(1)", "tool/main.swift"),
      refusedFormsOfSwift("exit(1)", "domain.swift"),
      refusedFormsOfSwift("abort()", "main.swift"),
    ],
    [
      [],
      [],
      [{ line: 1, form: END_OF_THE_PROGRAM }],
      [{ line: 1, form: END_OF_THE_PROGRAM }],
    ],
  );
});

test("a call that ends the program: not a member of a value with one of those names, a name that is not called, or a longer name", () => {
  assert.deepEqual(
    formsOf(
      ".abort()",
      "session.exit()",
      "oldSession.exit()",
      "make().exit()",
      "if case .exit(let code) = step {}",
      "func assertion() -> Bool { true }",
      "let abort = true",
    ),
    [],
  );
});

test("a call that ends the program: not the declaration of a case or of a function with one of those names", () => {
  assert.deepEqual(
    formsOf(
      "enum Step { case exit(Int32) }",
      "func assert(_ holds: Bool) -> Bool { holds }",
    ),
    [],
  );
});

test("a mark that turns a check off: the attributes, one whose name starts with an underscore, and the word unsafe", () => {
  const lines = [
    "struct Box: @unchecked Sendable {}",
    "@preconcurrency import Network",
    "@unsafe struct Raw {}",
    "@safe struct Holder {}",
    "@diagnose(StrictMemorySafety, as: ignored)",
    '@_cdecl("made")',
    '@_silgen_name("made")',
    "@_exported import Darwin",
    "let first = unsafe pointer.pointee",
    "nonisolated(unsafe) var total = 0",
    "unowned(unsafe) let owner: Owner",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(CHECK_TURNED_OFF, lines));
});

test("a mark that turns a check off: not nonisolated or unowned alone, the name of an attribute without its mark, or another attribute", () => {
  assert.deepEqual(
    formsOf(
      "nonisolated func read() {}",
      "unowned let owner: Owner",
      "let safe = unchecked && _hidden",
      "@frozen enum Side {}",
    ),
    [],
  );
});

test("a mark that turns a check off: not unsafe as the name of a case, after case or after a dot", () => {
  assert.deepEqual(
    formsOf("enum Safety { case unsafe }", "let mode = Safety.unsafe"),
    [],
  );
});

test("a mark that turns a check off: not unsafe before a call of SecItemCopyMatching, or of canEvaluatePolicy on a value that a name gives, in an app or not", () => {
  const lines = [
    "let status = unsafe SecItemCopyMatching(query, &found)",
    "let other = unsafe SecItemCopyMatching(query(of: service), &found)",
    "if unsafe context.canEvaluatePolicy(policy, error: nil) {",
    "  let isSet = unsafe self.context.canEvaluatePolicy(policy, error: nil)",
    "}",
  ];
  assert.deepEqual(
    { ofAProgram: formsOf(...lines), inAnApp: formsInAnApp(...lines) },
    { ofAProgram: [], inAnApp: [] },
  );
});

test("a mark that turns a check off: unsafe before another call, around one of the two calls, before the name of one alone, or before canEvaluatePolicy on no name", () => {
  const lines = [
    "let status = unsafe SecItemAdd(item, &added)",
    "let bytes = unsafe read(SecItemCopyMatching(query, &found))",
    "let copy = unsafe SecItemCopyMatching",
    "let ask = unsafe context.canEvaluatePolicy",
    "let isSet = unsafe canEvaluatePolicy(policy, error: nil)",
    "let isKept = unsafe made().canEvaluatePolicy(policy, error: nil)",
    "let isRead = unsafe store.SecItemCopyMatching(query, &found)",
    "nonisolated(unsafe) var canEvaluatePolicy = true",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(CHECK_TURNED_OFF, lines));
});

test("a mark that turns a check off: unsafe before one of the two calls when its expression goes on after that call, also on the next line", () => {
  const goingOn = [
    "== errSecSuccess || SecItemAdd(item, &added) == errSecSuccess",
    "!= errSecSuccess",
    "+ read(pointer)",
    "- read(pointer)",
    "* read(pointer)",
    "/ read(pointer)",
    "% read(pointer)",
    "< read(pointer)",
    "> read(pointer)",
    "| read(pointer)",
    "^ read(pointer)",
    "~> read(pointer)",
    "? read(pointer) : 0",
    ".distance(to: read(pointer))",
    "as Int32 == read(pointer)",
    "is Int32 == read(pointer)",
  ].map(
    (rest) => `let one = unsafe SecItemCopyMatching(query, &found) ${rest}`,
  );
  assert.deepEqual(
    formsOf(
      ...goingOn,
      "let isSet = unsafe context.canEvaluatePolicy(policy, error: nil)",
      "  && read(pointer)",
    ),
    [
      ...everyLineWith(CHECK_TURNED_OFF, goingOn),
      `${goingOn.length + 1} ${CHECK_TURNED_OFF}`,
    ],
  );
});

test("a failure without its kinds: throws without a type, rethrows, throws of Error or of a type after any, and such a typealias", () => {
  const lines = [
    "func load() throws -> Int { 1 }",
    "func save() throws {}",
    "func open() throws(any Error) {}",
    "func close() throws(Error) {}",
    "func read() throws(Swift.Error) {}",
    "func write() throws(any Problem) {}",
    "typealias Failure = any Error",
    "typealias Failure = Error",
    "typealias Failure = Swift.Error",
    "typealias Problems = any Problem",
    "func each(_ work: () throws(Failure) -> Void) rethrows {}",
  ];
  assert.deepEqual(
    formsOf(...lines),
    everyLineWith(FAILURE_WITHOUT_KINDS, lines),
  );
});

test("a failure without its kinds: not throws of a type of the program, a case that holds any Error, or a typealias of another type before a line that ends with Error", () => {
  assert.deepEqual(
    formsOf(
      "enum Failure: Error { case unread(any Error) }",
      "func load() throws(Failure) -> Int { 1 }",
      "func save() throws(Store.Failure) {}",
      "do throws(Failure) { try save() } catch {}",
      "typealias Pair<Part> = (Part, Part)",
      "typealias Rows = [Row]",
      "let failure: any Error",
      "let shown = failure as any Error",
    ),
    [],
  );
});

test("a failure without its kinds: not a type of the program whose last name is Error, in throws or in a typealias", () => {
  assert.deepEqual(
    formsOf(
      "func parse() throws(Parser.Error) {}",
      "typealias Problem = Parser.Error",
    ),
    [],
  );
});

test("a failure without its kinds: a typealias whose type starts on the next line is read at that line, and reported at its own", () => {
  assert.deepEqual(
    formsOf("typealias Failure =", "  any Error", "let one = 1"),
    [`1 ${FAILURE_WITHOUT_KINDS}`],
  );
});

test("a failure without its kinds: a typealias that names nothing is passed over", () => {
  assert.deepEqual(
    formsOf("protocol Shape { typealias Row }", "typealias"),
    [],
  );
});

test("a value without its type: Any, AnyObject, AnyHashable and the two readers that return them", () => {
  const lines = [
    "let fields: [String: Any] = [:]",
    "let object = value as AnyObject",
    "protocol Shared: AnyObject {}",
    "let key: AnyHashable = 1",
    "let read = JSONSerialization.jsonObject(with: data)",
    "let list = PropertyListSerialization.propertyList(from: data)",
  ];
  assert.deepEqual(
    formsOf(...lines),
    everyLineWith(VALUE_WITHOUT_A_TYPE, lines),
  );
});

test("a value without its type: not the word any before a protocol, a longer name, or another container", () => {
  assert.deepEqual(
    formsOf(
      "func show(_ failure: any Error) {}",
      "struct Anything {}",
      "let fields: [String: any Sendable] = [:]",
      "let read = NSDictionary(contentsOf: address)",
    ),
    [],
  );
});

test("a class that is not final: a class whose line holds no final before it", () => {
  const lines = [
    "class Counter {}",
    "public class Counter {}",
    "open class Counter { final func count() {} }",
    "class Reader: Base {}",
    "class Box<Part> {}",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(CLASS_NOT_FINAL, lines));
});

test("a class that is not final: a final on the line before it is not its own", () => {
  assert.deepEqual(formsOf("final class One {}", "class Two {}"), [
    `2 ${CLASS_NOT_FINAL}`,
  ]);
});

test("a class that is not final: not a final class, a member of the type, or a protocol held to classes", () => {
  assert.deepEqual(
    formsOf(
      "final class Delegate: NSObject {}",
      "public final class Other {",
      "  class func make() -> Other { Other() }",
      "  class var shared: Other { Other() }",
      "  class subscript(at: Int) -> Int { at }",
      "}",
      "final public class Third {}",
      "protocol Shared: class {}",
    ),
    [],
  );
});

test("a class that is not final: not the word class where no class is declared, before a member with a modifier, before a subscript with a list of types, or after a dot", () => {
  assert.deepEqual(
    formsOf(
      "final class Panel: NSView {",
      '  class override var name: String { "" }',
      "  class subscript<Part>(of part: Part) -> Part { part }",
      "  let kind: Kind = .class",
      "  let next: Kind",
      "}",
    ),
    [],
  );
});

test("code that runs beside its caller: the three words, the five types, a type of Dispatch and a function of pthread", () => {
  const lines = [
    "func load() async {}",
    "let price = await load()",
    "actor Store {}",
    "Task { load() }",
    "Thread.sleep(forTimeInterval: 1)",
    "let queue = OperationQueue()",
    "Timer.scheduledTimer(withTimeInterval: 1, repeats: false, block: work)",
    "RunLoop.main.run()",
    "DispatchQueue.main.sync(execute: work)",
    "let gate = DispatchSemaphore(value: 0)",
    "let group = DispatchGroup()",
    "pthread_create(&thread, nil, work, nil)",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(BESIDE_ITS_CALLER, lines));
});

test("code that runs beside its caller: not a closure that a framework runs, a longer name, or a name that holds Dispatch after its start", () => {
  assert.deepEqual(
    formsOf(
      "context.evaluatePolicy(policy, localizedReason: reason) { success, failure in",
      "  print(success)",
      "}",
      "let tasks = Tasks()",
      "let sender = MyDispatcher()",
      "let `async` = true",
    ),
    [],
  );
});

test("code that its place of use does not show: a macro, the four attributes, callAsFunction, a protocol of literals, an operator and a property observer", () => {
  const lines = [
    "macro stringify(_ value: Int) -> String = #externalMacro(module: Made, type: Stringify)",
    "@propertyWrapper struct Clamped {}",
    "@resultBuilder struct Rows {}",
    "@dynamicMemberLookup struct Fields {}",
    "@dynamicCallable struct Command {}",
    "func callAsFunction() {}",
    "struct Name: ExpressibleByStringLiteral {}",
    "infix operator <>",
    "prefix operator +++",
    "postfix operator +++",
    "macro made<Value>(_ value: Value) -> Value = #externalMacro(module: Made, type: Maker)",
    "var total = 0 { willSet { print(newValue) } }",
    "var count = 0 { didSet { print(oldValue) } }",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(HIDDEN_CODE, lines));
});

test("code that its place of use does not show: not an operator of the standard library that a type gives, or one of those words as a name", () => {
  assert.deepEqual(
    formsOf(
      "struct Size {",
      "  static func == (left: Size, right: Size) -> Bool { true }",
      "  static func + (left: Size, right: Size) -> Size { left }",
      "}",
      "let macro = 1",
      "let operator = 2",
      "let resultBuilder = 3",
    ),
    [],
  );
});

test("code that its place of use does not show: not a case named macro before another case, or a value named macro before a bracket", () => {
  assert.deepEqual(
    formsOf(
      "enum Kind {",
      "  case macro",
      "  case function",
      "}",
      "let sum = macro + (other)",
    ),
    [],
  );
});

test("code that runs beside its caller: one of the words as the name of a property or of a case", () => {
  const lines = ["let lead = movie.actor", "enum Role { case actor }"];
  assert.deepEqual(formsOf(...lines), everyLineWith(BESIDE_ITS_CALLER, lines));
});

test("an app: async, await, and what a running task asks of itself pass, and so does a closure that a framework runs", () => {
  assert.deepEqual(
    formsInAnApp(
      "func load() async {",
      "  async let first = load()",
      "  await load()",
      "  while !Task.isCancelled {",
      "    try await Task.sleep(for: .seconds(5))",
      "    try Task.checkCancellation()",
      "  }",
      "}",
      "URLSession.shared.dataTask(with: request) { data, response, error in show(data) }.resume()",
    ),
    [],
  );
});

test("an app: work that nobody waits for, which is a Task in every other place, an actor, a thread, a queue, a timer and a run loop", () => {
  const lines = [
    "Task { load() }",
    "Task(priority: .high) { load() }",
    "Task.detached { load() }",
    "Task.immediate { load() }",
    "Task.init { load() }",
    "await Task.yield()",
    "let work: Task<Void, Never>",
    "actor Store {}",
    "Thread.sleep(forTimeInterval: 1)",
    "let queue = OperationQueue()",
    "Timer.scheduledTimer(withTimeInterval: 1, repeats: false, block: work)",
    "RunLoop.main.run()",
    "DispatchQueue.main.sync(execute: work)",
    "pthread_create(&thread, nil, work, nil)",
  ];
  assert.deepEqual(
    formsInAnApp(...lines),
    everyLineWith(NOT_WAITED_FOR, lines),
  );
});

test("an app: a form that has nothing to do with waiting is refused as in a program", () => {
  assert.deepEqual(
    formsInAnApp(
      "_ = load()",
      "let price = try? load()",
      "func area(_ a: Int, _ b: Int, _ c: Int, _ d: Int) -> Int { a }",
      "func load() async throws {}",
      "func save() throws(any Error) {}",
    ),
    [
      `1 ${DROPPED_VALUE}`,
      `2 ${DROPPED_FAILURE}`,
      `3 ${PARAMETERS}`,
      `4 ${FAILURE_WITHOUT_KINDS}`,
      `5 ${FAILURE_WITHOUT_KINDS}`,
    ],
  );
});

const IMPORTS_OF_A_TEST = ["import Testing", "import XCTest"];

test("a test of an app: the import, a throws without a type, a value that is required, and a mark that asks for no value pass, with either framework", () => {
  assert.deepEqual(
    IMPORTS_OF_A_TEST.map((framework) =>
      formsInAnApp(
        framework,
        "@testable import VaultCore",
        "final class Approvals: XCTestCase {}",
        "func takesTheFirst() throws {",
        "  let first = try #require(keys.first)",
        "  let card = try XCTUnwrap(cards.first)",
        "  #expect(!keys.isEmpty)",
        "  #expect(first != second)",
        "  #expect(first!=second)",
        '  #expect(show("done!") == "done!")',
        String.raw`  #expect("Hello, \(name)!" == "\(name)!\(name)")`,
        String.raw`  #expect("\(!isOpen)" == shown)`,
        "  #expect(throws: Failure.none) {",
        "    try load()",
        "  }",
        "}",
        "func asks() async throws {}",
      ),
    ),
    [[], []],
  );
});

test("a test of an app: a missing value taken as if it were there, after a name, a closing bracket or a question mark, with either framework", () => {
  const lines = [
    "let first = keys.first!",
    "let loaded = load()!",
    "let row = rows[0]!",
    "let open = rows.first { $0.isOpen }!",
    "let letter = name?.first!",
    String.raw`let shown = "\(keys.first!)"`,
    "let price = try! load()",
    "let text = value as! String",
    "var app: XCUIApplication!",
    "var names: Set<String>!",
    "var count: Int?!",
    "let isOne = keys.first! == one",
    "let named = `default`!",
  ];
  assert.deepEqual(
    IMPORTS_OF_A_TEST.map((framework) => formsInAnApp(...lines, framework)),
    IMPORTS_OF_A_TEST.map(() => everyLineWith(MISSING_VALUE, lines)),
  );
});

test("a test of an app: each other form of a failure without its kinds is refused, with either framework", () => {
  const lines = [
    "func open() throws(any Error) {}",
    "func close() throws(Error) {}",
    "func read() throws(Swift.Error) {}",
    "func write() throws(any Problem) {}",
    "func each(_ work: () throws(Failure) -> Void) rethrows {}",
    "typealias Failure = any Error",
    "typealias Failure = Error",
    "typealias Failure = Swift.Error",
    "typealias Problems = any Problem",
    "typealias Late =",
  ];
  assert.deepEqual(
    IMPORTS_OF_A_TEST.map((framework) =>
      formsInAnApp(...lines, "  any Error", framework),
    ),
    IMPORTS_OF_A_TEST.map(() => everyLineWith(FAILURE_WITHOUT_KINDS, lines)),
  );
});

test("an app: a missing value taken as if it were there is left to the formatter in a file that imports no test framework", () => {
  assert.deepEqual(
    formsInAnApp("import SwiftUI", "let first = keys.first!"),
    [],
  );
});

test("more than three parameters: a function, an initializer, a subscript and a closure, at the line where the list starts", () => {
  const lines = [
    "func area(_ a: Int, _ b: Int, _ c: Int, _ d: Int) -> Int { a }",
    "init(a: Int, b: Int, c: Int, d: Int) {}",
    "subscript(a: Int, b: Int, c: Int, d: Int) -> Int { a }",
    "let sum = { a, b, c, d in a + b + c + d }",
    "let typed = { (a: Int, b: Int, c: Int, d: Int) -> Int in a }",
    "let plain = { (a, b, c, d) in a }",
    "let sent = { @Sendable a, b, c, d in a }",
    "let held = { [weak self] a, b, c, d in a }",
    "let both = { [weak self] (a, b, c, d) in a }",
    "func pick<First, Second>(_ a: First, _ b: Second, _ c: Int, _ d: Int) {}",
    "func choose(_ a: Bool = low < high, _ b: Int, _ c: Int, _ d: Int) {}",
    "init?(a: Int, b: Int, c: Int, d: Int) {}",
    "func keep(_ a: [Int], _ b: Int, _ c: Int, _ d: Int) {}",
    "func call(_ a: () -> Int = { 1 }, _ b: Int, _ c: Int, _ d: Int) {}",
    "func nest(_ a: Dictionary<String, Array<Int>>, _ b: Pair<(Int) -> Int, Int>, _ c: Int, _ d: Int) {}",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(PARAMETERS, lines));
});

test("more than three parameters: a list that starts on one line and goes on is reported at that line", () => {
  assert.deepEqual(
    formsOf(
      "func area(",
      "  _ a: Int, _ b: Int,",
      "  _ c: Int, _ d: Int",
      ") {}",
    ),
    [`1 ${PARAMETERS}`],
  );
});

test("more than three parameters: a closure that names its fourth parameter with a number", () => {
  const lines = [
    "let sum = numbers.reduce { $0 + $1 + $2 + $3 }",
    "let odd = numbers.reduce { $0 + $4 }",
    "let late = rows.map { $10 }",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(PARAMETERS, lines));
});

const LABELS_OF_THE_METHOD_ON_A_REDIRECT =
  "_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest";

test("more than three parameters: not the method that a framework asks about a redirect, in an app or not", () => {
  const declared = `func urlSession(${LABELS_OF_THE_METHOD_ON_A_REDIRECT}) -> URLRequest? { nil }`;
  assert.deepEqual(
    { ofAProgram: formsOf(declared), inAnApp: formsInAnApp(declared) },
    { ofAProgram: [], inAnApp: [] },
  );
});

test("more than three parameters: a function that has the labels, the name or a part of the labels of that method", () => {
  const lines = [
    `func urlSession(${LABELS_OF_THE_METHOD_ON_A_REDIRECT}, completionHandler: Answer) {}`,
    `func follow(${LABELS_OF_THE_METHOD_ON_A_REDIRECT}) {}`,
    "func urlSession(_ session: URLSession, task: URLSessionTask, response: HTTPURLResponse, request: URLRequest) {}",
    "func follow(_ a: Int, b: Int, willPerformHTTPRedirection c: Int, d: Int) {}",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(PARAMETERS, lines));
});

test("more than three parameters: not three of them, a list without one, or a call with four arguments", () => {
  assert.deepEqual(
    formsOf(
      "func area(_ a: Int, _ b: Int, _ c: Int) -> Int { a }",
      "init(a: Int, b: Int, c: Int) {}",
      "init() {}",
      "let sum = { a, b, c in a + b + c }",
      "let typed = { (a: Int, b: Int, c: Int) -> Int in a }",
      "let one = { a in a }",
      "let short = numbers.reduce { $0 + $1 + $2 }",
      "let made = area(1, 2, 3, 4)",
      "let size = Size.init(1, 2, 3, 4)",
      "let cell = table.subscript(1, 2, 3, 4)",
    ),
    [],
  );
});

test("more than three parameters: a comma inside the type or the default of one parameter is not counted", () => {
  assert.deepEqual(
    formsOf(
      "func join(_ a: [String: Int], _ b: Dictionary<String, Int>, _ c: (Int, Int) -> Int = { first, second in first + second }) {}",
      "func nest(_ a: Dictionary<String, Array<Int>>, _ b: Pair<(Int) -> Int, Int>, _ c: Int) {}",
    ),
    [],
  );
});

test("more than three parameters: a type with four parts and a block that is no closure are not counted", () => {
  assert.deepEqual(
    formsOf(
      "struct Box { let a: Int; let b: Int; let c: Int; let d: Int }",
      "enum Shape { case box(Int, Int, Int, Int) }",
      "func read(_ rows: [Row]) {",
      "  for (a, b, c, d) in rows {",
      "    switch (a, b, c, d) {",
      "    case (let a, let b, let c, let d): print(a, b, c, d)",
      "    }",
      "  }",
      "}",
      "func assign() { (a, b, c, d) = quad; for row in rows {} }",
      "func visit() { (a, b, c, d).forEach { part in print(part) } }",
      "let quad = { a, b, c, d }",
      "var quad: Quad { (a, b, c, d) }",
      "for row in rows {}",
    ),
    [],
  );
});

test("the import of a test framework: XCTest and Testing, with an attribute or an access level before import, and of one declaration", () => {
  const lines = [
    "import XCTest",
    "import Testing",
    "@testable import Testing",
    "public import Testing",
    "import struct XCTest.XCTestCase",
  ];
  assert.deepEqual(formsOf(...lines), everyLineWith(TEST_FRAMEWORK, lines));
});

test("the import of a test framework: not the import of another module, or of one declaration of it", () => {
  assert.deepEqual(
    formsOf("import Foundation", "import struct Foundation.URL"),
    [],
  );
});

test("a literal or a comment: the characters of a form inside one are not read", () => {
  assert.deepEqual(
    formsOf(
      'let words = "try? await Task"',
      'let page = """',
      "  fatalError()",
      '  """',
      String.raw`let raw = #"a "quoted" try? and \(Any.self)"#`,
      String.raw`let escaped = #"a \#n try? b"#`,
      'let pattern = #/try?"/#',
      "let one = 1 // didSet",
      "/* outer /* inner */ Any */",
    ),
    [],
  );
});

test("a literal: its text at its start and after an interpolation is not read as a name", () => {
  assert.deepEqual(
    formsOf(
      'let cost = "$30 and $3"',
      String.raw`let shown = "\(count)Dispatched \(price)$30 \(name)ExpressibleByNothing \(thread)pthread_note"`,
    ),
    [],
  );
});

test("an interpolation: a form inside one is read, also inside a string literal of an interpolation, in a literal of several lines and in a raw one", () => {
  const lines = [
    String.raw`let one = "price: \(try? price())"`,
    String.raw`let two = "name: \(names["first"] ?? show("\(try? price())"))"`,
    'let page = """',
    String.raw`  price: \(try? price())`,
    '  """',
    String.raw`let raw = #"price: \#(try? price())"#`,
    String.raw`let sum = "\((first) + (try? second()))"`,
    String.raw`let name = "name: \(names["first"] ?? fatalError())"`,
  ];
  assert.deepEqual(formsOf(...lines), [
    `1 ${DROPPED_FAILURE}`,
    `2 ${DROPPED_FAILURE}`,
    `4 ${DROPPED_FAILURE}`,
    `6 ${DROPPED_FAILURE}`,
    `7 ${DROPPED_FAILURE}`,
    `8 ${END_OF_THE_PROGRAM}`,
  ]);
});

test("an interpolation: a quote inside one does not end the literal, and the line after it is read", () => {
  assert.deepEqual(
    formsOf(
      String.raw`let name = "name: \(names["first"]) try? and"`,
      "let rest = 1",
      "let price = try? load()",
    ),
    [`3 ${DROPPED_FAILURE}`],
  );
});

test("an interpolation: its brackets close the list of parameters that holds it at the right place", () => {
  assert.deepEqual(
    formsOf(
      String.raw`func show(_ a: String = "\(one)", _ b: Int, _ c: Int, _ d: Int) {}`,
    ),
    [`1 ${PARAMETERS}`],
  );
});

test("the forms of a file: in the order of their lines, and a form once a line", () => {
  assert.deepEqual(
    formsOf(
      "_ = (try? load(), try? load())",
      "let price = try? load()",
      "_ = price",
    ),
    [
      `1 ${DROPPED_FAILURE}`,
      `1 ${DROPPED_VALUE}`,
      `2 ${DROPPED_FAILURE}`,
      `3 ${DROPPED_VALUE}`,
    ],
  );
});
