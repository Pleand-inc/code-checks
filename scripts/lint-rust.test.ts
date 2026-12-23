import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  namesOfTheVariablesOfACommandOfGit,
  optionThatIgnores,
  programsThatWriteDownTheirVariables,
  settingsForEachCommandThatIgnore,
  variablesOfACommandOfGit,
  variablesThatNameAnotherRepository,
} from "code-checks/scripts/git-variables-of-a-test";
import { startedByTheHookOf } from "code-checks/scripts/hook-of-a-test";
import { programNamed } from "code-checks/scripts/ledger-of-a-test";
import {
  emptyFilesWithTwoMillionBytesOfPaths,
  gitOfATestIn,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  worktreeOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { plain } from "code-checks/values/kind";
import { type Line, line } from "code-checks/values/places";

const script = fileURLToPath(new URL("lint-rust.ts", import.meta.url));

const PLACE_OF_A_FAULT =
  /^(?: *--> )?((?:[\w.-]+\/)*[\w.-]+\.(?:rs|toml)(?::\d+)?)[: ]/gm;

function text(...lines: string[]) {
  return `${lines.join("\n")}\n`;
}

function manifestOf(name: string) {
  return text(
    "[package]",
    `name = "${name}"`,
    'version = "0.0.0"',
    'edition = "2024"',
  );
}

const FAILURE = [
  "#[derive(Debug)]",
  "enum Failure {",
  "    Empty,",
  "    Short,",
  "    Long,",
  "}",
  "",
  "fn fallible(text: &str) -> Result<usize, Failure> {",
  "    match text.len() {",
  "        0 => Err(Failure::Empty),",
  "        1 => Err(Failure::Short),",
  "        9.. => Err(Failure::Long),",
  "        length => Ok(length),",
  "    }",
  "}",
  "",
];

const MAIN_THAT_PRINTS = [
  "fn main() {",
  '    println!("{:?}", fallible("text"));',
  "}",
];

const UNWRAP = [
  "fn main() {",
  '    println!("{}", "1".parse::<u8>().unwrap());',
  "}",
];

function crateWith(files: Record<string, string>) {
  return repositoryOfGitWith({
    "Cargo.toml": manifestOf("crate-of-a-test"),
    ".gitignore": "target\n",
    ...files,
  });
}

function crateWhoseMainIs(...lines: string[]) {
  return crateWith({ "src/main.rs": text(...lines) });
}

function lintStartedIn(
  folder: string,
  more: { words?: string[]; variables?: NodeJS.ProcessEnv } = {},
) {
  const run = spawnSync(process.execPath, [script, ...(more.words ?? [])], {
    cwd: folder,
    encoding: "utf8",
    env: { ...process.env, ...more.variables },
  });
  const places = Array.from(
    `${run.stdout}${run.stderr}`.matchAll(PLACE_OF_A_FAULT),
    (place) => place[1],
  );
  return {
    status: run.status,
    places,
    reported: Array.from(new Set(places)).toSorted(),
    output: `${run.stdout}${run.stderr}`,
  };
}

function faultsOf(folder: string) {
  const { status, reported } = lintStartedIn(folder);
  return { status, reported };
}

function linesOf(file: string, lines: Line[]) {
  return lines.map((reported) => `${file}:${plain(reported)}`).toSorted();
}

test("prints nothing and exits with 0 on a crate without a fault, which has no dependency, no table of lints and no settings file", () => {
  const { status, output } = lintStartedIn(
    crateWhoseMainIs(...FAILURE, ...MAIN_THAT_PRINTS),
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("prints the file and the line of an unwrap in a crate that sets no level, and exits with 1", () => {
  assert.deepEqual(faultsOf(crateWhoseMainIs(...UNWRAP)), {
    status: 1,
    reported: ["src/main.rs:2"],
  });
});

test("lets main end the program with process::exit", () => {
  const { status, output } = lintStartedIn(
    crateWhoseMainIs(
      "fn main() {",
      "    std::process::exit(i32::from(std::env::args().count() > 1));",
      "}",
    ),
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("prints the faults of two files of one crate", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/main.rs": text(
          "mod other;",
          "",
          "fn main() {",
          '    println!("{}", other::widened("1".parse::<usize>().unwrap()));',
          "}",
        ),
        "src/other.rs": text(
          "pub fn widened(value: usize) -> u64 {",
          "    value as u64",
          "}",
        ),
      }),
    ).reported,
    ["src/main.rs:4", "src/other.rs:2"],
  );
});

test("prints a fault of a target of tests", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/main.rs": text("fn main() {}"),
        "tests/widening.rs": text(
          "#[test]",
          "fn widens() {",
          "    assert_eq!(1_usize as u64, 1);",
          "}",
        ),
      }),
    ).reported,
    ["tests/widening.rs:3"],
  );
});

test("prints the faults of each member of a workspace that it is started in, those of Clippy and those of the text", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        "Cargo.toml": text(
          "[workspace]",
          'members = ["one", "other"]',
          'resolver = "3"',
        ),
        ".gitignore": "target\n",
        "one/Cargo.toml": manifestOf("one"),
        "one/src/main.rs": text(...UNWRAP),
        "other/Cargo.toml": manifestOf("other"),
        "other/src/main.rs": text(
          "macro_rules! twice {",
          "    ($value:expr) => {",
          "        $value * 2",
          "    };",
          "}",
          "",
          "fn main() {",
          '    println!("{}", twice!(1));',
          "}",
        ),
      }),
    ).reported,
    ["one/src/main.rs:2", "other/src/main.rs:1"],
  );
});

test("prints a warning of the compiler as a fault, and exits with 1", () => {
  assert.deepEqual(
    faultsOf(crateWhoseMainIs("fn main() {", "    let never_read = 1;", "}")),
    { status: 1, reported: ["src/main.rs:2"] },
  );
});

test("lints the crate of the manifest that --manifest-path names, its text included, when it is started in another folder", () => {
  const crate = crateWith({
    "src/main.rs": text("async fn later() {}", "", ...UNWRAP),
  });
  const { status, reported } = lintStartedIn(repositoryOfGitWith({}), {
    words: ["--manifest-path", join(crate, "Cargo.toml")],
  });
  assert.deepEqual(
    { status, reported },
    { status: 1, reported: ["src/main.rs:1", "src/main.rs:4"] },
  );
});

test("lints the crate that holds the folder it is started in, the manifest of that crate included", () => {
  const crate = crateWith({
    "Cargo.toml": text(
      manifestOf("crate-of-a-test"),
      "[lints.rust]",
      'unused_variables = "allow"',
    ),
    "src/main.rs": text("fn main() {", "    let never_read = 1;", "}"),
  });
  assert.deepEqual(faultsOf(join(crate, "src")), {
    status: 1,
    reported: ["Cargo.toml:6", "Cargo.toml:7"],
  });
});

test("says that git ls-files failed, and exits with 2, in a crate outside a repository of git", () => {
  const crate = mkdtempSync(join(tmpdir(), "code-checks-crate-"));
  writeFilesIn(crate, {
    "Cargo.toml": manifestOf("crate-of-a-test"),
    "src/main.rs": text("fn main() {}"),
  });
  const { status, output } = lintStartedIn(crate);
  assert.deepEqual(
    { status, firstLine: output.split("\n")[0] },
    { status: 2, firstLine: "git ls-files failed" },
  );
});

test("says that cargo was not found, and exits with 2, when PATH holds no cargo", () => {
  const { status, output } = lintStartedIn(
    crateWhoseMainIs(...FAILURE, ...MAIN_THAT_PRINTS),
    { variables: { PATH: dirname(programNamed("git", "exit 0")) } },
  );
  assert.deepEqual(
    { status, firstLine: output.split("\n")[0] },
    { status: 2, firstLine: "cargo was not found" },
  );
});

test("prints the message of cargo once, and exits with 1, when the manifest that is named is not there", () => {
  const { status, output } = lintStartedIn(repositoryOfGitWith({}), {
    words: ["--manifest-path", "Cargo.toml"],
  });
  assert.deepEqual(
    { status, output },
    {
      status: 1,
      output: "error: manifest path `Cargo.toml` does not exist\n",
    },
  );
});

test("prints the message of cargo, and exits with 1, when Cargo.toml is not a manifest", () => {
  const { status, output } = lintStartedIn(
    repositoryOfGitWith({ "Cargo.toml": "not a manifest\n" }),
  );
  assert.deepEqual(
    { status, namesTheManifest: output.includes("Cargo.toml") },
    { status: 1, namesTheManifest: true },
  );
});

test("prints a fault of the text and a fault of Clippy of one crate in one start", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/main.rs": text("mod borrowed;", "", ...UNWRAP),
        "src/borrowed.rs": text(
          "pub struct Borrowed<'a> {",
          "    pub text: &'a str,",
          "}",
        ),
      }),
    ).reported,
    ["src/borrowed.rs:1", "src/main.rs:4"],
  );
});

test("prints a fault of the text with its file, line and form, and exits with 1, when Clippy finds none", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      "src/main.rs": text(
        "mod borrowed;",
        "",
        "fn main() {",
        '    println!("{}", borrowed::Borrowed { text: "a" }.text);',
        "}",
      ),
      "src/borrowed.rs": text(
        "pub struct Borrowed<'a> {",
        "    pub text: &'a str,",
        "}",
      ),
    }),
  );
  assert.deepEqual(
    { status, output },
    { status: 1, output: "src/borrowed.rs:1: a lifetime with a name\n" },
  );
});

const FORMS_THAT_END_THE_PROGRAM_OR_DROP_A_RESULT = {
  unwrapped: 'println!("{}", fallible(text).unwrap());',
  expected: 'println!("{}", fallible(text).expect("a length"));',
  panics: 'panic!("{text}");',
  later: 'todo!("{text}");',
  never_written: 'unimplemented!("{text}");',
  never_reached: 'unreachable!("{text}");',
  printed: "dbg!(text);",
  indexed: 'println!("{}", text.as_bytes()[0]);',
  indexed_by_a_range: 'println!("{:?}", &text.as_bytes()[0..1]);',
  sliced: 'println!("{}", &text[0..1]);',
  widened: 'println!("{}", text.len() as u64);',
  read_raw: 'println!("{}", unsafe { *text.as_ptr() });',
  exits: "std::process::exit(i32::from(text.is_empty()));",
  aborts: "if text.is_empty() { std::process::abort(); }",
  forgets: "std::mem::forget(text.to_owned());",
  named:
    'if let Err(failure) = fallible(text) { println!("{}", match failure { Failure::Empty => "empty", _ => "another" }); }',
  dropped_by_a_name: "let _ = fallible(text);",
  dropped_by_a_name_and_ok: "let _ = fallible(text).ok();",
  dropped_without_a_name: "_ = fallible(text);",
  dropped_by_ok: "fallible(text).ok();",
  dropped_by_a_statement: "fallible(text);",
  dropped_by_a_closure:
    'if let Err(failure) = fallible(text).map_err(|_| Failure::Long) { println!("{failure:?}"); }',
};

const NAMES_OF_THE_FORMS = Object.keys(
  FORMS_THAT_END_THE_PROGRAM_OR_DROP_A_RESULT,
);

function crateWithAFormOnEachLine() {
  return crateWhoseMainIs(
    ...Object.entries(FORMS_THAT_END_THE_PROGRAM_OR_DROP_A_RESULT).map(
      ([name, body]) => `fn ${name}(text: &str) { ${body} }`,
    ),
    ...FAILURE,
    "fn main() {",
    `    let forms: [fn(&str); ${NAMES_OF_THE_FORMS.length}] = [${NAMES_OF_THE_FORMS.join(", ")}];`,
    "    for form in forms {",
    '        form("text");',
    "    }",
    "}",
  );
}

function linesOfTheForms(isReported: (name: string) => boolean) {
  return linesOf(
    "src/main.rs",
    NAMES_OF_THE_FORMS.flatMap((name, index) =>
      isReported(name) ? [line.of(index + 1)] : [],
    ),
  );
}

test("prints the line of each form that ends the program or drops a result, outside test code", () => {
  assert.deepEqual(
    faultsOf(crateWithAFormOnEachLine()).reported,
    linesOfTheForms(() => true),
  );
});

test("lets an index and a slice by a range pass with --allow-index, and prints the line of each other form", () => {
  const { reported } = lintStartedIn(crateWithAFormOnEachLine(), {
    words: ["--allow-index"],
  });
  assert.deepEqual(
    reported,
    linesOfTheForms(
      (name) => !["indexed", "indexed_by_a_range"].includes(name),
    ),
  );
});

test("does not report an index of an array that the compiler checks", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        "fn main() {",
        "    let values = [1, 2, 3];",
        '    println!("{}", values[0]);',
        "}",
      ),
    ),
    { status: 0, reported: [] },
  );
});

test("lets unwrap, expect, an index and panic! pass in a test and in another function of a module of tests", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        ...FAILURE,
        ...MAIN_THAT_PRINTS,
        "",
        "#[test]",
        "fn a_test_outside_a_module() {",
        '    assert_eq!(fallible("text").unwrap(), 4);',
        '    assert_eq!(fallible("text").expect("a length"), 4);',
        '    assert_eq!("text".as_bytes()[0], 116);',
        '    match fallible("") {',
        '        Ok(length) => panic!("{length}"),',
        '        Err(failure) => println!("{failure:?}"),',
        "    }",
        "}",
        "",
        "#[cfg(test)]",
        "mod tests {",
        "    use super::fallible;",
        "",
        "    fn length_of(text: &str) -> usize {",
        "        match text.as_bytes()[0] {",
        '            0 => panic!("starts with zero"),',
        '            _ => fallible(text).unwrap() + fallible(text).expect("a length"),',
        "        }",
        "    }",
        "",
        "    #[test]",
        "    fn doubles() {",
        '        assert_eq!(length_of("text"), 8);',
        "    }",
        "}",
      ),
    ),
    { status: 0, reported: [] },
  );
});

test("reports dbg!, todo!, as and a dropped result in a test", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        ...FAILURE,
        ...MAIN_THAT_PRINTS,
        "",
        "#[test]",
        "fn a_test() {",
        '    dbg!("text");',
        '    assert_eq!("text".len() as u64, 4);',
        '    let _ = fallible("text");',
        "    todo!();",
        "}",
      ),
    ).reported,
    linesOf("src/main.rs", [23, 24, 25, 26].map(line.of)),
  );
});

test("reports an allow attribute of a crate, which keeps Clippy from reporting the warning that it names", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        "#![allow(unused_variables)]",
        "",
        "fn main() {",
        "    let never_read = 1;",
        "}",
      ),
    ),
    { status: 1, reported: ["src/main.rs:1"] },
  );
});

test("reports a function of four parameters and a method of a receiver and three more, and not a method of a receiver and two more", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        "struct Sum(u8);",
        "",
        "impl Sum {",
        "    fn of_three(&self, one: u8, two: u8) -> u8 {",
        "        self.0 + one + two",
        "    }",
        "",
        "    fn of_four(&self, one: u8, two: u8, three: u8) -> u8 {",
        "        self.of_three(one, two) + three",
        "    }",
        "}",
        "",
        "fn sum_of(one: u8, two: u8, three: u8, four: u8) -> u8 {",
        "    Sum(one).of_four(two, three, four)",
        "}",
        "",
        "fn main() {",
        '    println!("{}", sum_of(1, 2, 3, 4));',
        "}",
      ),
    ).reported,
    linesOf("src/main.rs", [8, 13].map(line.of)),
  );
});

const ALLOCATOR = [
  "#[global_allocator]",
  "static SYSTEM: std::alloc::System = std::alloc::System;",
];

test("prints nothing and exits with 0 on a crate whose tests set an allocator, for which the compiler writes a function of four parameters", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      "src/lib.rs": "",
      "tests/memory.rs": text(...ALLOCATOR),
    }),
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("goes on to the tests of a crate whose library sets an allocator, and prints their fault alone", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/lib.rs": text(...ALLOCATOR),
        "tests/widening.rs": text(
          "#[test]",
          "fn widens() {",
          "    assert_eq!(1_usize as u64, 1);",
          "}",
        ),
      }),
    ),
    { status: 1, reported: ["tests/widening.rs:3"] },
  );
});

test("reports a function of four parameters inside the value of an allocator and one after it, and not the allocator", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/lib.rs": text(
          "#[global_allocator]",
          "static SYSTEM: std::alloc::System = {",
          "    const fn chosen(_: u8, _: u8, _: u8, _: u8) -> std::alloc::System {",
          "        std::alloc::System",
          "    }",
          "    chosen(1, 2, 3, 4)",
          "};",
          "",
          "pub fn printed(one: u8, two: u8, three: u8, four: u8) {",
          '    println!("{one}{two}{three}{four}");',
          "}",
        ),
      }),
    ),
    { status: 1, reported: linesOf("src/lib.rs", [3, 9].map(line.of)) },
  );
});

test("reports a function of four parameters that a macro of the crate writes, at its line in the macro, beside the macro that the text reports", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/lib.rs": text(
          "macro_rules! printing {",
          "    ($name:ident) => {",
          "        pub fn $name(one: u8, two: u8, three: u8, four: u8) {",
          '            println!("{one}{two}{three}{four}");',
          "        }",
          "    };",
          "}",
          "",
          "printing!(printed);",
        ),
      }),
    ),
    { status: 1, reported: linesOf("src/lib.rs", [1, 3].map(line.of)) },
  );
});

const MACRO_THAT_PRINTS = [
  "macro_rules! printing {",
  "    ($name:ident) => {",
  "        #[allow(clippy::too_many_arguments)]",
  "        pub fn $name(one: u8, two: u8, three: u8, four: u8) {",
  '            println!("{one}{two}{three}{four}");',
  "        }",
  "    };",
  "}",
];

test("reports a function of four parameters that a macro of a crate outside the folder writes under an allow, at the line that uses the macro", () => {
  const repository = repositoryOfGitWith({
    ".gitignore": "target\n",
    "user/Cargo.toml": text(
      manifestOf("user"),
      "[dependencies]",
      'writer = { path = "../writer" }',
    ),
    "user/src/lib.rs": text("writer::printing!(printed);"),
    "writer/Cargo.toml": manifestOf("writer"),
    "writer/src/lib.rs": text("#[macro_export]", ...MACRO_THAT_PRINTS),
  });
  assert.deepEqual(faultsOf(join(repository, "user")), {
    status: 1,
    reported: ["src/lib.rs:1"],
  });
});

test("prints the fault of a macro for each of the two lines that use it, whose messages differ in that line alone", () => {
  const { places, output } = lintStartedIn(
    crateWith({
      "src/lib.rs": text(
        ...MACRO_THAT_PRINTS.toSpliced(2, 1),
        "",
        "printing!(first);",
        "printing!(second);",
      ),
    }),
  );
  assert.deepEqual(
    {
      ofTheFunction: places.filter((place) => place === "src/lib.rs:3"),
      first: output.includes("printing!(first);"),
      second: output.includes("printing!(second);"),
    },
    {
      ofTheFunction: ["src/lib.rs:3", "src/lib.rs:3"],
      first: true,
      second: true,
    },
  );
});

test("prints a fault of a library once that cargo gives twice, for the library and for the build of its tests", () => {
  const { status, places } = lintStartedIn(
    crateWith({
      "src/lib.rs": text(
        "pub fn printed(one: u8, two: u8, three: u8, four: u8) {",
        '    println!("{one}{two}{three}{four}");',
        "}",
        "",
        "#[cfg(test)]",
        "mod tests {",
        "    #[test]",
        "    fn prints() {",
        "        super::printed(1, 2, 3, 4);",
        "    }",
        "}",
      ),
    }),
  );
  assert.deepEqual({ status, places }, { status: 1, places: ["src/lib.rs:1"] });
});

test("prints a warning of the compiler in a library once that cargo gives twice, for the library and for the build of its tests", () => {
  const { status, places } = lintStartedIn(
    crateWith({
      "src/lib.rs": text(
        "pub fn printed() {",
        "    let never_read = 1;",
        "}",
        "",
        "#[cfg(test)]",
        "mod tests {",
        "    #[test]",
        "    fn prints() {",
        "        super::printed();",
        "    }",
        "}",
      ),
    }),
  );
  assert.deepEqual({ status, places }, { status: 1, places: ["src/lib.rs:2"] });
});

test("prints the file and the line of a warning of the compiler in a dependency that stands outside the workspace, and exits with 1", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        "Cargo.toml": text(
          manifestOf("crate-of-a-test"),
          "[dependencies]",
          'beside = { path = "beside" }',
        ),
        "src/lib.rs": text("pub use beside::called;"),
        "beside/Cargo.toml": manifestOf("beside"),
        "beside/src/lib.rs": text(
          "pub fn called() {}",
          "",
          "fn never_called() {}",
        ),
      }),
    ),
    { status: 1, reported: ["beside/src/lib.rs:3"] },
  );
});

const PROGRAM_THAT_WIDENS = [
  "fn main() {",
  '    println!("{}", 1_usize as u64);',
  "}",
];

const TEST_THAT_WIDENS = [
  "#[test]",
  "fn widens() {",
  "    assert_eq!(1_usize as u64, 1);",
  "}",
];

test("prints the file and the line of a fault in an example, in a bench and in a program, each the only fault of its crate", () => {
  for (const [file, lines, reported] of [
    ["examples/widening.rs", PROGRAM_THAT_WIDENS, "examples/widening.rs:2"],
    ["benches/widening.rs", TEST_THAT_WIDENS, "benches/widening.rs:3"],
    ["src/main.rs", PROGRAM_THAT_WIDENS, "src/main.rs:2"],
  ] as const) {
    assert.deepEqual(
      faultsOf(crateWith({ "src/lib.rs": "", [file]: text(...lines) })),
      { status: 1, reported: [reported] },
    );
  }
});

test("prints every fault of a crate whose messages take more than the megabyte that Node keeps of the output of a program by itself", () => {
  const lines = Array.from({ length: 700 }, (_, index) => line.of(index + 1));
  assert.deepEqual(
    faultsOf(
      crateWith({
        "src/lib.rs": text(
          ...lines.map(
            (each) =>
              `pub fn printed_${plain(each)}(_: u8, _: u8, _: u8, _: u8) {}`,
          ),
        ),
      }),
    ),
    { status: 1, reported: linesOf("src/lib.rs", lines) },
  );
});

test("prints the message of cargo, and exits with 1, when Clippy cannot start because the manifest names a dependency that is not there", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      "Cargo.toml": text(
        manifestOf("crate-of-a-test"),
        "[dependencies]",
        'gone = { path = "gone" }',
      ),
      "src/lib.rs": "",
    }),
  );
  assert.deepEqual(
    { status, namesTheDependency: output.includes("`gone`") },
    { status: 1, namesTheDependency: true },
  );
});

const ATOMIC_TYPES = [
  "AtomicBool",
  "AtomicI8",
  "AtomicI16",
  "AtomicI32",
  "AtomicI64",
  "AtomicIsize",
  "AtomicU8",
  "AtomicU16",
  "AtomicU32",
  "AtomicU64",
  "AtomicPtr<u8>",
];

const USES_OF_A_REFUSED_TYPE = [
  "use std::rc::Rc;",
  "pub fn owner_of_one_thread(_value: &Rc<u8>) {}",
  "pub fn owner_of_threads(_value: &std::sync::Arc<u8>) {}",
  "pub struct Changed { pub value: std::cell::RefCell<u8> }",
  'pub fn copied() { println!("{}", std::cell::Cell::new(1).get()); }',
  "pub fn written_once(_value: &std::cell::OnceCell<u8>) {}",
  "pub fn made_late(_value: &std::cell::LazyCell<u8>) {}",
  "pub fn locked(_value: &std::sync::Mutex<u8>) {}",
  "pub fn locked_for_writing(_value: &std::sync::RwLock<u8>) {}",
  "pub fn written_once_by_threads(_value: &std::sync::OnceLock<u8>) {}",
  "pub fn made_late_by_threads(_value: &std::sync::LazyLock<u8>) {}",
  "pub static COUNT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);",
  ...ATOMIC_TYPES.map(
    (type, index) =>
      `pub fn atomic_${index}(_value: &std::sync::atomic::${type}) {}`,
  ),
  "pub fn any_failure(_value: &dyn std::error::Error) {}",
  "pub fn any_value(_value: &serde_json::Value) {}",
];

test("reports each use of a shared owner, of a failure without its kinds and of a value without its type, in a use line, a signature, a field, a static and an expression", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        "Cargo.toml": text(
          manifestOf("crate-of-a-test"),
          "[dependencies]",
          'serde_json = { path = "serde_json" }',
        ),
        ".gitignore": "target\n",
        "src/lib.rs": text(...USES_OF_A_REFUSED_TYPE),
        "serde_json/Cargo.toml": manifestOf("serde_json"),
        "serde_json/src/lib.rs": text("pub enum Value {", "    Null,", "}"),
      }),
    ).reported,
    linesOf(
      "src/lib.rs",
      USES_OF_A_REFUSED_TYPE.map((_use, index) => line.of(index + 1)),
    ),
  );
});

test("reports a fault of the group pedantic: a condition that is negated before an else, and a String taken by value and only read", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        "fn length_of(text: String) -> usize {",
        "    text.len()",
        "}",
        "",
        "fn main() {",
        "    if !std::env::args().any(|word| word.is_empty()) {",
        '        println!("{}", length_of(String::new()));',
        "    } else {",
        '        println!("empty");',
        "    }",
        "}",
      ),
    ).reported,
    linesOf("src/main.rs", [1, 6].map(line.of)),
  );
});

test("does not report a public function for a missing section of a documentation comment, whether it returns a Result or holds an assertion, which the text reports", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      "src/lib.rs": text(
        "pub fn parsed(text: &str) -> Result<u8, std::num::ParseIntError> {",
        "    text.parse()",
        "}",
        "",
        "pub fn checked(value: u8) {",
        '    assert!(value < 9, "too large");',
        "}",
      ),
    }),
  );
  assert.deepEqual(
    { status, output },
    { status: 1, output: "src/lib.rs:6: an assertion outside test code\n" },
  );
});

test("reports a local variable whose type is written again beside the call that names it", () => {
  assert.deepEqual(
    faultsOf(
      crateWhoseMainIs(
        "fn main() {",
        "    let text: String = String::new();",
        '    println!("{text}");',
        "}",
      ),
    ).reported,
    ["src/main.rs:2"],
  );
});

test("does not read a Rust file that git ignores", () => {
  assert.deepEqual(
    faultsOf(
      crateWith({
        ".gitignore": "target\nkept-out\n",
        "src/main.rs": text("fn main() {}"),
        "kept-out/later.rs": text("async fn later() {}"),
      }),
    ),
    { status: 0, reported: [] },
  );
});

const FILES_WITHOUT_A_FAULT = {
  "Cargo.toml": manifestOf("crate-of-a-test"),
  "src/main.rs": text("fn main() {}"),
};

const MACRO = text("macro_rules! one {", "    () => {};", "}");

function crateIn(folder: string, files: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(files).map(([path, content]) => [
      `${folder}/${path}`,
      content,
    ]),
  );
}

test("does not read, in a hook of a linked worktree, a file that the .gitignore at its top names", () => {
  const worktree = worktreeOfGitWith({
    ".gitignore": "target\nmade\n",
    ...crateIn("tools", FILES_WITHOUT_A_FAULT),
  });
  writeFilesIn(worktree, { "tools/made/list.rs": MACRO });
  assert.deepEqual(
    startedByTheHookOf(worktree, [
      process.execPath,
      script,
      "--manifest-path",
      "tools/Cargo.toml",
    ]),
    { status: 0, stdout: "", stderr: "" },
  );
});

function whatAHookPrintsOfTheSettingsAbove(optionsOfGit: string[]) {
  const settings = text("[build]", "rustflags = []");
  const worktree = worktreeOfGitWith({
    ".gitignore": "target\n",
    ".cargo/config.toml": settings,
    "tools/.cargo/config.toml": settings,
    ...crateIn("tools/list", FILES_WITHOUT_A_FAULT),
  });
  return startedByTheHookOf(
    worktree,
    [process.execPath, script, "--manifest-path", "tools/list/Cargo.toml"],
    { optionsOfGit },
  );
}

const FLAGS_OF_BOTH_FOLDERS_ABOVE = {
  status: 1,
  stdout: text(
    "../../.cargo/config.toml:2: flags of the compiler of its own",
    "../.cargo/config.toml:2: flags of the compiler of its own",
  ),
  stderr: "",
};

test("reports, in a hook of a linked worktree, flags of the compiler in the settings of cargo of each of the two folders above the crate", () => {
  assert.deepEqual(
    whatAHookPrintsOfTheSettingsAbove([]),
    FLAGS_OF_BOTH_FOLDERS_ABOVE,
  );
});

test("reports the settings of cargo of the folders above the crate in the hook of a commit that takes patterns literally", () => {
  assert.deepEqual(
    whatAHookPrintsOfTheSettingsAbove(["--literal-pathspecs"]),
    FLAGS_OF_BOTH_FOLDERS_ABOVE,
  );
});

test("reads the files of the crate when variables of git name another repository, its files or its index, or the three", () => {
  const repository = repositoryOfGitWith(
    crateIn("tools", { ...FILES_WITHOUT_A_FAULT, "src/list.rs": MACRO }),
  );
  gitOfATestIn(repository, ["add", "-A"]);
  writeFilesIn(repository, { "tools/.gitignore": "target\nlist.rs\n" });
  const words = ["--manifest-path", "tools/Cargo.toml"];
  const others = variablesThatNameAnotherRepository();
  assert.deepEqual(
    others.map((variables) => {
      const { status, places } = lintStartedIn(repository, {
        words,
        variables,
      });
      return { status, places };
    }),
    others.map(() => ({ status: 1, places: ["src/list.rs:1"] })),
  );
});

test("reads a file that a setting of the one commit whose hook starts it ignores", () => {
  const worktree = worktreeOfGitWith({
    ".gitignore": "target\n",
    ...FILES_WITHOUT_A_FAULT,
  });
  writeFilesIn(worktree, { "src/new.rs": MACRO });
  const { key, value } = optionThatIgnores("new.rs");
  assert.deepEqual(
    startedByTheHookOf(worktree, [process.execPath, script], {
      optionsOfGit: ["-c", `${key}=${value}`],
    }),
    { status: 1, stdout: "src/new.rs:1: macro_rules!\n", stderr: "" },
  );
});

test("gives git and cargo none of the variables of a command of git", () => {
  const { path, writtenDown } = programsThatWriteDownTheirVariables([
    "git",
    "cargo",
  ]);
  const { status } = lintStartedIn(crateWith(FILES_WITHOUT_A_FAULT), {
    variables: { ...variablesOfACommandOfGit(), PATH: path },
  });
  assert.deepEqual(
    { status, writtenDown: writtenDown() },
    { status: 0, writtenDown: { git: [], cargo: [] } },
  );
});

test("passes a crate whose build script fails when it gets a variable of a command of git", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      ...FILES_WITHOUT_A_FAULT,
      "build.rs": text(
        "#[derive(Debug)]",
        "struct GotAVariable;",
        "",
        "fn main() -> Result<(), GotAVariable> {",
        `    let names = ${JSON.stringify(namesOfTheVariablesOfACommandOfGit())};`,
        "    if names.iter().any(|name| std::env::var_os(name).is_some()) {",
        "        return Err(GotAVariable);",
        "    }",
        "    Ok(())",
        "}",
      ),
    }),
    { variables: variablesOfACommandOfGit() },
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("does not read a file that the settings of git for each command ignore, those of GIT_CONFIG_GLOBAL and those of GIT_CONFIG_COUNT", () => {
  const crate = crateWith({ ...FILES_WITHOUT_A_FAULT, "src/new.rs": MACRO });
  assert.deepEqual(
    settingsForEachCommandThatIgnore("new.rs").map((variables) => {
      const { status, output } = lintStartedIn(crate, { variables });
      return { status, output };
    }),
    [
      { status: 0, output: "" },
      { status: 0, output: "" },
    ],
  );
});

test("prints a fault of the text once while a merge of its file is open", () => {
  const crate = crateWith({ ...FILES_WITHOUT_A_FAULT, "src/list.rs": MACRO });
  leaveInAnOpenMerge(crate, "src/list.rs");
  const { status, places } = lintStartedIn(crate);
  assert.deepEqual(
    { status, places },
    { status: 1, places: ["src/list.rs:1"] },
  );
});

test("reads the text of a crate whose folder holds more than two million bytes of paths", () => {
  const { status, places } = lintStartedIn(
    crateWith({
      ...emptyFilesWithTwoMillionBytesOfPaths(),
      ...FILES_WITHOUT_A_FAULT,
      "src/list.rs": MACRO,
    }),
  );
  assert.deepEqual(
    { status, places },
    { status: 1, places: ["src/list.rs:1"] },
  );
});

test("reads the files in the order of their paths, tracked or not, and not a tracked file that is gone from the folder", () => {
  const crate = crateWith({
    "src/main.rs": text(
      "mod borrowed;",
      "",
      "fn main() {",
      '    assert_eq!(borrowed::Borrowed { text: "a" }.text.len(), 1);',
      "}",
    ),
    "src/borrowed.rs": text(
      "pub struct Borrowed<'a> {",
      "    pub text: &'a str,",
      "}",
    ),
    "src/gone.rs": text("async fn later() {}"),
  });
  gitOfATestIn(crate, ["add", "src/borrowed.rs", "src/gone.rs"]);
  rmSync(join(crate, "src", "gone.rs"));
  const { status, output } = lintStartedIn(crate);
  assert.deepEqual(
    { status, output },
    {
      status: 1,
      output: text(
        "src/borrowed.rs:1: a lifetime with a name",
        "src/main.rs:4: an assertion outside test code",
      ),
    },
  );
});

test("reports the settings that a crate holds of its own: a table of lints, a settings file and flags of the compiler, also in a settings file of cargo without an ending", () => {
  const { status, output } = lintStartedIn(
    crateWith({
      "Cargo.toml": text(manifestOf("crate-of-a-test"), "[lints.clippy]"),
      "clippy.toml": "",
      ".cargo/config.toml": text("[build]", "rustflags = []"),
      "member/.cargo/config": text("build.rustflags = []"),
      "src/main.rs": text("fn main() {}"),
    }),
  );
  assert.deepEqual(
    { status, output },
    {
      status: 1,
      output: text(
        ".cargo/config.toml:2: flags of the compiler of its own",
        "Cargo.toml:6: a table of lints of its own",
        "clippy.toml: a settings file of its own",
        "member/.cargo/config:1: flags of the compiler of its own",
      ),
    },
  );
});

test("reports flags of the compiler in the settings of cargo of a folder above the crate, and not in those of a folder beside it", () => {
  const repository = repositoryOfGitWith({
    ".gitignore": "target\n",
    ".cargo/config.toml": text("[build]", "rustflags = []"),
    "beside/.cargo/config.toml": text("[build]", "rustflags = []"),
    "crate/Cargo.toml": manifestOf("crate-of-a-test"),
    "crate/src/main.rs": text("fn main() {}"),
  });
  assert.deepEqual(faultsOf(join(repository, "crate")), {
    status: 1,
    reported: ["../.cargo/config.toml:2"],
  });
});
