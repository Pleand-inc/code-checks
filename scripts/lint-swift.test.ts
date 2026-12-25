import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  optionThatIgnores,
  placeOf,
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
import * as z from "zod";

const script = fileURLToPath(new URL("lint-swift.ts", import.meta.url));

const settings = fileURLToPath(
  new URL("../swift/swift-format.json", import.meta.url),
);

const PLACE_OF_A_FAULT = /^((?:[\w.-]+\/)*[\w.-]+\.swift:\d+)[: ]/gm;

function text(...lines: string[]) {
  return `${lines.join("\n")}\n`;
}

const MAIN_THAT_PRINTS = text("print(doubled(2))");

const LINES_OF_DOUBLED = [
  "func doubled(_ number: Int) -> Int {",
  "  number * 2",
  "}",
];

const DOUBLED = text(...LINES_OF_DOUBLED);

const RULE_OF_THE_FORMATTER = /^main\.swift:(\d+):\d+: \w+: \[(\w+)\]/gm;

function rulesOfTheFormatterIn(output: string) {
  return Array.from(
    output.matchAll(RULE_OF_THE_FORMATTER),
    (fault) => `${fault[1]} ${fault[2]}`,
  ).toSorted();
}

function folderWhoseMainIs(...lines: string[]) {
  return repositoryOfGitWith({ "main.swift": text(...lines) });
}

function lintStartedIn(
  folder: string,
  more: { words?: string[]; variables?: NodeJS.ProcessEnv } = {},
) {
  const run = spawnSync(
    process.execPath,
    [script, ...(more.words ?? ["--sources", "."])],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, ...more.variables },
    },
  );
  const places = Array.from(
    `${run.stdout}${run.stderr}`.matchAll(PLACE_OF_A_FAULT),
    (place) => place[1],
  );
  return {
    status: run.status,
    reported: Array.from(new Set(places)).toSorted(),
    output: `${run.stdout}${run.stderr}`,
  };
}

function faultsOf(folder: string) {
  const { status, reported } = lintStartedIn(folder);
  return { status, reported };
}

function whatStopped(run: ReturnType<typeof lintStartedIn>) {
  return { status: run.status, firstLine: run.output.split("\n")[0] };
}

test("prints nothing and exits with 0 on a folder whose two files, one in a folder below, are one module without a fault", () => {
  const { status, output } = lintStartedIn(
    repositoryOfGitWith({
      "main.swift": MAIN_THAT_PRINTS,
      "parts/doubled.swift": DOUBLED,
    }),
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("lints the folder that --sources names when it is started in the folder above", () => {
  const folder = repositoryOfGitWith({
    "tool/main.swift": text("let price = try? load()"),
  });
  const { status, reported } = lintStartedIn(folder, {
    words: ["--sources", "tool"],
  });
  assert.deepEqual(
    { status, reported: reported.includes("main.swift:1") },
    { status: 1, reported: true },
  );
});

test("prints a fault of the text, a fault of the compiler and a fault of the formatter of one folder in one start, each with its file and its line", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        "main.swift": text("print(doubled(2))", "_ = doubled(3)"),
        "parts/doubled.swift": text(
          "func doubled(_ number: Int) -> Int {",
          "  let unread = number",
          "\treturn number * 2",
          "}",
        ),
      }),
    ),
    {
      status: 1,
      reported: [
        "main.swift:2",
        "parts/doubled.swift:2",
        "parts/doubled.swift:3",
      ],
    },
  );
});

test("prints each fault of the text on a line of its own, with its file, its line and its form, and exits with 1, when the two tools find none", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs(
      ...LINES_OF_DOUBLED,
      "print(doubled(2))",
      "_ = doubled(3)",
      "_ = doubled(4)",
    ),
  );
  assert.deepEqual(
    { status, output },
    {
      status: 1,
      output: text(
        "main.swift:5: a value dropped into an underscore",
        "main.swift:6: a value dropped into an underscore",
      ),
    },
  );
});

test("does not read a Swift file that git ignores, and reads one that git does not track", () => {
  const folder = repositoryOfGitWith({
    ".gitignore": "made\n",
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
    "made/ignored.swift": text("let price = try? load()"),
  });
  gitOfATestIn(folder, ["add", "main.swift", "doubled.swift", ".gitignore"]);
  const tracked = faultsOf(folder);
  writeFilesIn(folder, {
    "new.swift": text("@discardableResult", "func tripled() -> Int { 3 }"),
  });
  assert.deepEqual(
    { tracked, withANewFile: lintStartedIn(folder).output },
    {
      tracked: { status: 0, reported: [] },
      withANewFile: "new.swift:1: @discardableResult\n",
    },
  );
});

test("reads a Swift file that git tracks and that a pattern of .gitignore names too", () => {
  const folder = repositoryOfGitWith({
    ".gitignore": "made\n",
    "made/kept.swift": text("let price = try? load()"),
  });
  gitOfATestIn(folder, ["add", "--force", "made/kept.swift"]);
  const { status, output } = lintStartedIn(folder, {
    words: ["--sources", ".", "--app"],
  });
  assert.deepEqual(
    { status, output },
    { status: 1, output: "made/kept.swift:1: try?\n" },
  );
});

test("does not read a tracked file that is gone from the folder, or a file of another kind", () => {
  const folder = repositoryOfGitWith({
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
    "gone.swift": text("let price = try? load()"),
    "notes.swift.md": text("let price = try? load()"),
  });
  gitOfATestIn(folder, ["add", "-A"]);
  rmSync(join(folder, "gone.swift"));
  assert.deepEqual(faultsOf(folder), { status: 0, reported: [] });
});

const FUNCTION_WHOSE_RESULT_MAY_BE_DROPPED = text(
  "@discardableResult",
  "func tripled() -> Int { 3 }",
);

test("does not read, in a hook of a linked worktree, a file that the .gitignore at its top names", () => {
  const worktree = worktreeOfGitWith({
    ".gitignore": "made\n",
    "sources/main.swift": MAIN_THAT_PRINTS,
    "sources/doubled.swift": DOUBLED,
  });
  writeFilesIn(worktree, {
    "sources/made/list.swift": text("let price = try? load()"),
  });
  assert.deepEqual(
    startedByTheHookOf(worktree, [
      process.execPath,
      script,
      "--sources",
      "sources",
    ]),
    { status: 0, stdout: "", stderr: "" },
  );
});

test("reads the files of the folder when variables of git name another repository, its files or its index, or the three", () => {
  const repository = repositoryOfGitWith({
    "sources/main.swift": FUNCTION_WHOSE_RESULT_MAY_BE_DROPPED,
  });
  gitOfATestIn(repository, ["add", "-A"]);
  writeFilesIn(repository, { "sources/.gitignore": "main.swift\n" });
  const words = ["--sources", "sources"];
  const others = variablesThatNameAnotherRepository();
  assert.deepEqual(
    others.map((variables) => {
      const { status, reported } = lintStartedIn(repository, {
        words,
        variables,
      });
      return { status, reported };
    }),
    others.map(() => ({ status: 1, reported: ["main.swift:1"] })),
  );
});

test("reads a file that a setting of the one commit whose hook starts it ignores", () => {
  const worktree = worktreeOfGitWith({
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
  });
  writeFilesIn(worktree, { "new.swift": FUNCTION_WHOSE_RESULT_MAY_BE_DROPPED });
  const { key, value } = optionThatIgnores("new.swift");
  assert.deepEqual(
    startedByTheHookOf(worktree, [process.execPath, script, "--sources", "."], {
      optionsOfGit: ["-c", `${key}=${value}`],
    }),
    { status: 1, stdout: "new.swift:1: @discardableResult\n", stderr: "" },
  );
});

function whatIsWrittenDownBy(programs: string[]) {
  const { path, writtenDown } = programsThatWriteDownTheirVariables(programs);
  const { status } = lintStartedIn(folderWhoseMainIs("print(1)"), {
    variables: { ...variablesOfACommandOfGit(), PATH: path },
  });
  return { status, writtenDown: writtenDown() };
}

test("gives git none of the variables of a command of git", () => {
  assert.deepEqual(whatIsWrittenDownBy(["git"]), {
    status: 0,
    writtenDown: { git: [] },
  });
});

test("gives swiftc and swift none of the variables of a command of git", () => {
  assert.deepEqual(whatIsWrittenDownBy(["swiftc", "swift"]), {
    status: 0,
    writtenDown: { swiftc: [], swift: [] },
  });
});

test("does not read a file that the settings of git for each command ignore, those of GIT_CONFIG_GLOBAL and those of GIT_CONFIG_COUNT", () => {
  const folder = repositoryOfGitWith({
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
    "new.swift": FUNCTION_WHOSE_RESULT_MAY_BE_DROPPED,
  });
  assert.deepEqual(
    settingsForEachCommandThatIgnore("new.swift").map((variables) => {
      const { status, output } = lintStartedIn(folder, { variables });
      return { status, output };
    }),
    [
      { status: 0, output: "" },
      { status: 0, output: "" },
    ],
  );
});

test("gives a file to each tool once while a merge of it is open", () => {
  const folder = repositoryOfGitWith({
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
  });
  leaveInAnOpenMerge(folder, "main.swift");
  const { status, output } = lintStartedIn(folder);
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

const LONG_NAME = "a".repeat(200);

const LONG_FOLDER = [LONG_NAME, LONG_NAME, LONG_NAME].join("/");

const PATHS_THAT_NO_ONE_COMMAND_TAKES = Array.from(
  { length: 1_400 },
  (_, index) => `${LONG_FOLDER}/${LONG_NAME}-${1_000 + index}.swift` as const,
);

const LAST_WITH_MARKS = String.raw`z 'one' "two" \three.swift`;

const PLACE_OF_AN_ERROR = /^(.+\.swift:\d+):\d+: error: /gm;

test("checks a folder whose paths take more than one command holds as one module, prints each fault of the two tools once and in the order of the files, and leaves no folder of its own in the temporary folder", () => {
  const temporary = mkdtempSync(join(tmpdir(), "code-checks-tmpdir-"));
  const [first] = PATHS_THAT_NO_ONE_COMMAND_TAKES;
  const { status, output } = lintStartedIn(
    repositoryOfGitWith({
      ...Object.fromEntries(
        PATHS_THAT_NO_ONE_COMMAND_TAKES.map((path) => [path, ""]),
      ),
      [first]: text(
        "func one() -> Int {",
        "  let unread = two()",
        "    return two()",
        "}",
      ),
      "main.swift": text("print(one())"),
      [LAST_WITH_MARKS]: text("func two() -> Int {", "    2", "}"),
    }),
    { variables: { TMPDIR: temporary } },
  );
  assert.deepEqual(
    {
      long: PATHS_THAT_NO_ONE_COMMAND_TAKES.join("").length > 1_100_000,
      status,
      places: Array.from(
        output.matchAll(PLACE_OF_AN_ERROR),
        (place) => place[1],
      ),
      left: readdirSync(temporary).filter((name) =>
        name.startsWith("lint-swift-"),
      ),
    },
    {
      long: true,
      status: 1,
      places: [`${first}:2`, `${first}:3`, `${LAST_WITH_MARKS}:2`],
      left: [],
    },
  );
});

test("exits with 1 when the first of two commands of swift format alone finds a fault, and with 0 when none does, with a swiftc that finds none", () => {
  const [first, ...others] = PATHS_THAT_NO_ONE_COMMAND_TAKES.slice(0, 200);
  const swiftc = dirname(programNamed("swiftc", "exit 0"));
  assert.deepEqual(
    [text("print(1)"), text("  print(1)")].map((source) => {
      const { status } = lintStartedIn(
        repositoryOfGitWith({
          ...Object.fromEntries(others.map((path) => [path, ""])),
          [first]: source,
        }),
        { variables: { PATH: [swiftc, process.env.PATH].join(":") } },
      );
      return status;
    }),
    [0, 1],
  );
});

test("reads the one Swift file of a folder whose other files take more than two million bytes of paths", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        ...emptyFilesWithTwoMillionBytesOfPaths(),
        "main.swift": FUNCTION_WHOSE_RESULT_MAY_BE_DROPPED,
      }),
    ),
    { status: 1, reported: ["main.swift:1"] },
  );
});

test("builds no program: the folder holds the files that it held before the start", () => {
  const folder = repositoryOfGitWith({
    "main.swift": MAIN_THAT_PRINTS,
    "doubled.swift": DOUBLED,
  });
  const { status } = lintStartedIn(folder);
  assert.deepEqual(
    { status, files: readdirSync(folder).toSorted() },
    { status: 0, files: [".git", "doubled.swift", "main.swift"] },
  );
});

test("says that the folder of the sources was not given, and exits with 2, when it is started without --sources", () => {
  assert.deepEqual(
    whatStopped(lintStartedIn(folderWhoseMainIs("print(1)"), { words: [] })),
    {
      status: 2,
      firstLine: "the folder of the sources was not given",
    },
  );
});

test("says that the folder of the sources was not found, and exits with 2, when --sources names nothing that is there or names a file", () => {
  const notFound = {
    status: 2,
    firstLine: "the folder of the sources was not found",
  };
  assert.deepEqual(
    ["nowhere", "main.swift"].map((sources) =>
      whatStopped(
        lintStartedIn(folderWhoseMainIs("print(1)"), {
          words: ["--sources", sources],
        }),
      ),
    ),
    [notFound, notFound],
  );
});

test("says that git ls-files failed, and exits with 2, in a folder outside a repository of git", () => {
  const folder = mkdtempSync(join(tmpdir(), "code-checks-sources-"));
  writeFilesIn(folder, { "main.swift": text("print(1)") });
  assert.deepEqual(whatStopped(lintStartedIn(folder)), {
    status: 2,
    firstLine: "git ls-files failed",
  });
});

test("says that the folder holds no Swift file, and exits with 2", () => {
  assert.deepEqual(
    whatStopped(
      lintStartedIn(repositoryOfGitWith({ "notes.md": "# Notes\n" })),
    ),
    {
      status: 2,
      firstLine: "the folder holds no Swift file",
    },
  );
});

const GIT_THAT_LISTS_MAIN = String.raw`printf 'main.swift\0'`;

test("says that swiftc was not found, and exits with 2, when PATH holds no swiftc", () => {
  assert.deepEqual(
    whatStopped(
      lintStartedIn(folderWhoseMainIs("print(1)"), {
        variables: { PATH: dirname(programNamed("git", GIT_THAT_LISTS_MAIN)) },
      }),
    ),
    { status: 2, firstLine: "swiftc was not found" },
  );
});

test("says that swift format was not found, and exits with 2, when PATH holds swiftc and no swift, on a folder without a fault", () => {
  const programs = [
    programNamed("git", GIT_THAT_LISTS_MAIN),
    programNamed("swiftc", "exit 0"),
  ];
  assert.deepEqual(
    whatStopped(
      lintStartedIn(folderWhoseMainIs("print(1)"), {
        variables: {
          PATH: programs.map((program) => dirname(program)).join(":"),
        },
      }),
    ),
    { status: 2, firstLine: "swift format was not found" },
  );
});

test("says that swift format was not found, and exits with 2, when the swift of PATH starts no format", () => {
  const programs = [
    programNamed("git", GIT_THAT_LISTS_MAIN),
    programNamed("swiftc", "exit 0"),
    programNamed("swift", "exit 2"),
  ];
  assert.deepEqual(
    whatStopped(
      lintStartedIn(folderWhoseMainIs("print(1)"), {
        variables: {
          PATH: programs.map((program) => dirname(program)).join(":"),
        },
      }),
    ),
    { status: 2, firstLine: "swift format was not found" },
  );
});

function outputWithThePrograms(scripts: Record<string, string>) {
  const programs = Object.entries({ git: GIT_THAT_LISTS_MAIN, ...scripts });
  const { status, output } = lintStartedIn(
    folderWhoseMainIs("let price = try? load()"),
    {
      variables: {
        PATH: programs
          .map(([name, lines]) => dirname(programNamed(name, lines)))
          .join(":"),
      },
    },
  );
  return { status, output };
}

test("says that swiftc was not found, and exits with 2, when the swiftc of PATH gives no version", () => {
  assert.deepEqual(
    outputWithThePrograms({ swiftc: "exit 1", swift: "exit 0" }),
    {
      status: 2,
      output: "swiftc was not found\n",
    },
  );
});

test("asks for the version of each of the two tools before it lints: without swiftc or without swift it prints no fault of the text and starts no swiftc on the files", () => {
  assert.deepEqual(
    [
      outputWithThePrograms({}),
      outputWithThePrograms({ swiftc: "echo started" }),
    ],
    [
      { status: 2, output: "swiftc was not found\n" },
      { status: 2, output: "swift format was not found\n" },
    ],
  );
});

const ENDS_ITSELF_ON_THE_FILES = text(
  'case " $* " in',
  '  *" --version "*) exit 0 ;;',
  "esac",
  "kill -KILL $$",
);

test("says which tool was ended by which signal, and exits with 2, when a signal ends swiftc or swift format on the files", () => {
  assert.deepEqual(
    [
      { swiftc: ENDS_ITSELF_ON_THE_FILES, swift: "exit 0" },
      { swiftc: "exit 0", swift: ENDS_ITSELF_ON_THE_FILES },
    ].map(outputWithThePrograms),
    [
      { status: 2, output: "swiftc was ended by the signal SIGKILL\n" },
      { status: 2, output: "swift format was ended by the signal SIGKILL\n" },
    ],
  );
});

const REMOVES_ITSELF = '/bin/rm "$0"';

test("says that a tool could not be started, and exits with 2, when swiftc or swift is gone after it gave its version", () => {
  assert.deepEqual(
    [
      { swiftc: REMOVES_ITSELF, swift: "exit 0" },
      { swiftc: "exit 0", swift: REMOVES_ITSELF },
    ].map((scripts) => {
      const programs = [
        programNamed("git", GIT_THAT_LISTS_MAIN),
        programNamed("swiftc", scripts.swiftc),
        programNamed("swift", scripts.swift),
      ];
      return whatStopped(
        lintStartedIn(folderWhoseMainIs("print(1)"), {
          variables: {
            PATH: programs.map((program) => dirname(program)).join(":"),
          },
        }),
      );
    }),
    [
      { status: 2, firstLine: "swiftc could not be started" },
      { status: 2, firstLine: "swift format could not be started" },
    ],
  );
});

const FOR_AN_APP = ["--sources", ".", "--app"];

const ENDS_WITH_64_ON_THE_FILES = text(
  'case " $* " in',
  '  *" --version "*) exit 0 ;;',
  "esac",
  "exit 64",
);

test("exits with 1 when swift format ends with a status of its own and prints nothing, for an app or not", () => {
  const programs = [
    programNamed("swiftc", "exit 0"),
    programNamed("swift", ENDS_WITH_64_ON_THE_FILES),
  ].map((program) => dirname(program));
  assert.deepEqual(
    [["--sources", "."], FOR_AN_APP].map((words) => {
      const { status, output } = lintStartedIn(folderWhoseMainIs("print(1)"), {
        words,
        variables: { PATH: [...programs, process.env.PATH].join(":") },
      });
      return { status, output };
    }),
    [
      { status: 1, output: "" },
      { status: 1, output: "" },
    ],
  );
});

test("an app: two files of two modules, one of which imports a module that is not there, pass on a PATH without swiftc", () => {
  const programs = ["git", "swift"].map((name) =>
    programNamed(name, `exec '${placeOf(name)}' "$@"`),
  );
  const { status, output } = lintStartedIn(
    repositoryOfGitWith({
      "Card.swift": text("struct Card {", "  let name: String", "}"),
      "cards/Cards.swift": text(
        "import ModuleThatNoMachineHas",
        "",
        "func load() async -> Answer {",
        "  await answer()",
        "}",
      ),
    }),
    {
      words: FOR_AN_APP,
      variables: {
        PATH: programs.map((program) => dirname(program)).join(":"),
      },
    },
  );
  assert.deepEqual({ status, output }, { status: 0, output: "" });
});

test("an app: a swiftc that is there is not started, and a constant that is never read is left to the build", () => {
  const record = join(mkdtempSync(join(tmpdir(), "code-checks-")), "started");
  const swiftc = dirname(programNamed("swiftc", `echo started > '${record}'`));
  const { status } = lintStartedIn(
    folderWhoseMainIs(
      "func doubled(_ number: Int) -> Int {",
      "  let unread = number",
      "  return number * 2",
      "}",
    ),
    {
      words: FOR_AN_APP,
      variables: { PATH: [swiftc, process.env.PATH].join(":") },
    },
  );
  assert.deepEqual(
    { status, started: existsSync(record) },
    { status: 0, started: false },
  );
});

test("an app: prints a fault of the text and a fault of the formatter, each with its path from the folder and its line, and exits with 1", () => {
  const folder = repositoryOfGitWith({
    "app/Card.swift": text("let price = try? load()"),
    "app/cards/card.swift": text("struct Card {", "\tlet name: String", "}"),
    "app/keys.swift": text("let first = keys.first!"),
  });
  const { status, reported } = lintStartedIn(folder, {
    words: ["--sources", "app", "--app"],
  });
  assert.deepEqual(
    { status, reported },
    {
      status: 1,
      reported: ["Card.swift:1", "cards/card.swift:2", "keys.swift:1"],
    },
  );
});

test("an app: a value that is forced alone is a fault of the formatter", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs("let first = keys.first!"),
    {
      words: FOR_AN_APP,
    },
  );
  assert.deepEqual(
    { status, rules: rulesOfTheFormatterIn(output) },
    { status: 1, rules: ["1 NeverForceUnwrap"] },
  );
});

test("an app: says that swift format was not found, prints no fault of the text, and exits with 2, when PATH holds no swift", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs("let price = try? load()"),
    {
      words: FOR_AN_APP,
      variables: { PATH: dirname(programNamed("git", GIT_THAT_LISTS_MAIN)) },
    },
  );
  assert.deepEqual(
    { status, output },
    { status: 2, output: "swift format was not found\n" },
  );
});

test("an app: says that --target is for the compiler, prints nothing else, and exits with 2, when both options are given", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs("let price = try? load()"),
    {
      words: [...FOR_AN_APP, "--target", "arm64-apple-macos13.0"],
    },
  );
  assert.deepEqual(
    { status, output },
    {
      status: 2,
      output: "--target is for the compiler, which --app does not start\n",
    },
  );
});

test("the compiler: a variable at the top level of a file that is not main.swift, which a function changes, is a possible data race", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        "main.swift": text("count()", "print(total)"),
        "total.swift": text(
          "var total = 0",
          "",
          "func count() {",
          "  total += 1",
          "}",
        ),
      }),
    ),
    { status: 1, reported: ["total.swift:1"] },
  );
});

test("the compiler: a constant that is never read is a warning, which is an error", () => {
  const { status, reported, output } = lintStartedIn(
    folderWhoseMainIs(
      "func doubled(_ number: Int) -> Int {",
      "  let unread = number",
      "  return number * 2",
      "}",
      "print(doubled(2))",
    ),
  );
  assert.deepEqual(
    { status, reported, isAnError: output.includes("main.swift:2:7: error:") },
    { status: 1, reported: ["main.swift:2"], isAnError: true },
  );
});

test("the compiler: a call of unsafeBitCast is refused by strict memory safety", () => {
  const { status, reported, output } = lintStartedIn(
    folderWhoseMainIs("print(unsafeBitCast(1.5, to: UInt64.self))"),
  );
  assert.deepEqual(
    { status, reported, names: output.includes("StrictMemorySafety") },
    { status: 1, reported: ["main.swift:1"], names: true },
  );
});

const AVAILABLE_FROM_MACOS_14 = [
  "@available(macOS 14, *)",
  "func late() -> Int { 1 }",
  "print(late())",
];

test("the compiler: --target gives the target that a call is checked for", () => {
  const folder = folderWhoseMainIs(...AVAILABLE_FROM_MACOS_14);
  const forMacOS13 = lintStartedIn(folder, {
    words: ["--sources", ".", "--target", "arm64-apple-macos13.0"],
  });
  assert.deepEqual(
    {
      forMacOS13: { status: forMacOS13.status, reported: forMacOS13.reported },
      forThisMac: faultsOf(folder),
    },
    {
      forMacOS13: { status: 1, reported: ["main.swift:3"] },
      forThisMac: { status: 0, reported: [] },
    },
  );
});

test("the formatter: a forced value, a forced try, a forced cast and an implicitly unwrapped optional are refused", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs(
      "enum Failure: Error { case none }",
      "func load() throws(Failure) -> Int? { 1 }",
      "let loaded = try! load()",
      "let price = loaded!",
      "let shown: any CustomStringConvertible = price",
      "let number = shown as! Int",
      "let late: Int! = number",
      "print(late ?? 0)",
    ),
  );
  assert.deepEqual(
    { status, rules: rulesOfTheFormatterIn(output) },
    {
      status: 1,
      rules: [
        "3 NeverUseForceTry",
        "4 NeverForceUnwrap",
        "6 NeverForceUnwrap",
        "7 NeverUseImplicitlyUnwrappedOptionals",
      ],
    },
  );
});

test("the formatter: a line that is indented by four spaces where the default is two is a fault", () => {
  assert.deepEqual(
    faultsOf(
      folderWhoseMainIs(
        "func doubled(_ number: Int) -> Int {",
        "    number * 2",
        "}",
        "print(doubled(2))",
      ),
    ),
    { status: 1, reported: ["main.swift:2"] },
  );
});

test("the formatter: a settings file of the folder that turns the rules off changes nothing", () => {
  const folder = folderWhoseMainIs(
    "enum Failure: Error { case none }",
    "func load() throws(Failure) -> Int { 1 }",
    "print(try! load())",
  );
  writeFilesIn(folder, {
    ".swift-format": JSON.stringify({
      version: 1,
      rules: { NeverUseForceTry: false },
    }),
  });
  assert.deepEqual(faultsOf(folder), {
    status: 1,
    reported: ["main.swift:3"],
  });
});

test("the formatter: a rule of its defaults that the settings do not turn on by themselves, such as the one on a name with an underscore, is kept", () => {
  const { status, output } = lintStartedIn(
    folderWhoseMainIs("let unit_price = 2", "print(unit_price)"),
  );
  assert.deepEqual(
    { status, rules: rulesOfTheFormatterIn(output) },
    { status: 1, rules: ["1 AlwaysUseLowerCamelCase"] },
  );
});

const rulesForm = z.record(z.string(), z.boolean());

test("the settings of the formatter hold their version and each rule of the defaults of swift format, with the three rules turned on, and no other key", () => {
  const defaults = spawnSync("swift", ["format", "dump-configuration"], {
    cwd: tmpdir(),
    encoding: "utf8",
  });
  assert.deepEqual(
    z
      .strictObject({ version: z.literal(1), rules: rulesForm })
      .parse(JSON.parse(readFileSync(settings, "utf8"))),
    {
      version: 1,
      rules: {
        ...z
          .looseObject({ rules: rulesForm })
          .parse(JSON.parse(defaults.stdout)).rules,
        NeverForceUnwrap: true,
        NeverUseForceTry: true,
        NeverUseImplicitlyUnwrappedOptionals: true,
      },
    },
  );
});

test("the text: exit passes in main.swift and is a fault in another file", () => {
  assert.deepEqual(
    faultsOf(
      repositoryOfGitWith({
        "main.swift": text("import Foundation", "", "leave()", "exit(0)"),
        "leave.swift": text(
          "import Foundation",
          "",
          "func leave() {",
          "  exit(1)",
          "}",
        ),
      }),
    ),
    { status: 1, reported: ["leave.swift:4"] },
  );
});
