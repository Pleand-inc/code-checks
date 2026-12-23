import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  optionThatIgnores,
  programsThatWriteDownTheirVariables,
  settingsForEachCommandThatIgnore,
  variablesOfACommandOfGit,
  variablesThatNameAnotherRepository,
} from "code-checks/scripts/git-variables-of-a-test";
import { startedByTheHookOf } from "code-checks/scripts/hook-of-a-test";
import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  gitOfATestIn,
  leaveInAnOpenMerge,
  repositoryOfGitWith,
  worktreeOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const script = fileURLToPath(new URL("lint-scheme.ts", import.meta.url));

function text(...lines: string[]) {
  return `${lines.join("\n")}\n`;
}

const FOUR_PARAMETERS = "(define (area a b c d) a)";

const WITHOUT_A_FAULT = text("(define (area a b) (* a b))");

function lintStartedIn(
  folder: string,
  more: { words?: string[]; variables?: NodeJS.ProcessEnv } = {},
) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script, ...(more.words ?? ["--sources", "."])],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, ...more.variables },
    },
  );
  return { status, stdout, stderr };
}

function whatStopped(run: ReturnType<typeof lintStartedIn>) {
  return { status: run.status, firstLine: run.stderr.split("\n")[0] };
}

const NO_FAULT = { status: 0, stdout: "", stderr: "" };

test("prints nothing and exits with 0 on a folder whose files hold no fault, a call at the top among them", () => {
  assert.deepEqual(
    lintStartedIn(
      repositoryOfGitWith({
        "init.scm": WITHOUT_A_FAULT,
        "parts/stop.scm": text('(error "stop")'),
      }),
    ),
    NO_FAULT,
  );
});

test("prints each fault on a line of its own, with the path from the folder that --sources names, the line and the fault, and exits with 1", () => {
  const repository = repositoryOfGitWith({
    "config/init.scm": text(
      "(list 1)",
      "",
      FOUR_PARAMETERS,
      "",
      "",
      "",
      "",
      "",
      FOUR_PARAMETERS,
    ),
    "config/parts/list.scm": text("(list 1)", FOUR_PARAMETERS),
    "outside.scm": text(FOUR_PARAMETERS),
  });
  assert.deepEqual(
    lintStartedIn(repository, { words: ["--sources", "config"] }),
    {
      status: 1,
      stdout: text(
        "init.scm:3: more than three parameters",
        "init.scm:9: more than three parameters",
        "parts/list.scm:2: more than three parameters",
      ),
      stderr: "",
    },
  );
});

test("prints one line for a file that it cannot read to the end, and reads the file after it", () => {
  assert.deepEqual(
    lintStartedIn(
      repositoryOfGitWith({
        "broken.scm": text("(list 1)", "(list 1", FOUR_PARAMETERS),
        "init.scm": text(FOUR_PARAMETERS),
      }),
    ),
    {
      status: 1,
      stdout: text(
        "broken.scm:2: a form that does not end",
        "init.scm:1: more than three parameters",
      ),
      stderr: "",
    },
  );
});

test("does not read a file that git ignores, and reads one that git does not track", () => {
  const folder = repositoryOfGitWith({
    ".gitignore": "made\n",
    "init.scm": WITHOUT_A_FAULT,
    "made/ignored.scm": text(FOUR_PARAMETERS),
  });
  gitOfATestIn(folder, ["add", "-A"]);
  const tracked = lintStartedIn(folder);
  writeFilesIn(folder, { "new.scm": text(FOUR_PARAMETERS) });
  assert.deepEqual(
    { tracked, withANewFile: lintStartedIn(folder) },
    {
      tracked: NO_FAULT,
      withANewFile: {
        status: 1,
        stdout: "new.scm:1: more than three parameters\n",
        stderr: "",
      },
    },
  );
});

test("does not read a tracked file that is gone from the folder, or a file of another kind", () => {
  const folder = repositoryOfGitWith({
    "init.scm": WITHOUT_A_FAULT,
    "gone.scm": text(FOUR_PARAMETERS),
    "notes.scm.md": text(FOUR_PARAMETERS),
  });
  gitOfATestIn(folder, ["add", "-A"]);
  rmSync(join(folder, "gone.scm"));
  assert.deepEqual(lintStartedIn(folder), NO_FAULT);
});

function faultsOnTheFirstLineOf(...files: string[]) {
  return {
    status: 1,
    stdout: text(
      ...files.map((file) => `${file}:1: more than three parameters` as const),
    ),
    stderr: "",
  };
}

test("does not read, in a hook of a linked worktree, a file that the .gitignore at its top names", () => {
  const worktree = worktreeOfGitWith({
    ".gitignore": "made\n",
    "config/init.scm": WITHOUT_A_FAULT,
  });
  writeFilesIn(worktree, { "config/made/list.scm": text(FOUR_PARAMETERS) });
  assert.deepEqual(
    startedByTheHookOf(worktree, [
      process.execPath,
      script,
      "--sources",
      "config",
    ]),
    NO_FAULT,
  );
});

test("reads the files of the folder when variables of git name another repository, its files or its index, or the three", () => {
  const repository = repositoryOfGitWith({
    "config/init.scm": text(FOUR_PARAMETERS),
  });
  gitOfATestIn(repository, ["add", "-A"]);
  writeFilesIn(repository, { "config/.gitignore": "init.scm\n" });
  const words = ["--sources", "config"];
  const others = variablesThatNameAnotherRepository();
  assert.deepEqual(
    others.map((variables) => lintStartedIn(repository, { words, variables })),
    others.map(() => faultsOnTheFirstLineOf("init.scm")),
  );
});

test("reads a file that a setting of the one commit whose hook starts it ignores", () => {
  const worktree = worktreeOfGitWith({ "init.scm": WITHOUT_A_FAULT });
  writeFilesIn(worktree, { "new.scm": text(FOUR_PARAMETERS) });
  const { key, value } = optionThatIgnores("new.scm");
  assert.deepEqual(
    startedByTheHookOf(worktree, [process.execPath, script, "--sources", "."], {
      optionsOfGit: ["-c", `${key}=${value}`],
    }),
    faultsOnTheFirstLineOf("new.scm"),
  );
});

test("gives git none of the variables of a command of git", () => {
  const { path, writtenDown } = programsThatWriteDownTheirVariables(["git"]);
  const { status } = lintStartedIn(
    repositoryOfGitWith({ "init.scm": WITHOUT_A_FAULT }),
    { variables: { ...variablesOfACommandOfGit(), PATH: path } },
  );
  assert.deepEqual(
    { status, writtenDown: writtenDown() },
    { status: 0, writtenDown: { git: [] } },
  );
});

test("does not read a file that the settings of git for each command ignore, those of GIT_CONFIG_GLOBAL and those of GIT_CONFIG_COUNT", () => {
  const folder = repositoryOfGitWith({
    "init.scm": WITHOUT_A_FAULT,
    "new.scm": text(FOUR_PARAMETERS),
  });
  assert.deepEqual(
    settingsForEachCommandThatIgnore("new.scm").map((variables) =>
      lintStartedIn(folder, { variables }),
    ),
    [NO_FAULT, NO_FAULT],
  );
});

const LONG_NAME = "a".repeat(200);

const LONG_FOLDER = [LONG_NAME, LONG_NAME, LONG_NAME].join("/");

test("reads a folder whose paths take more than two million bytes", () => {
  const paths = Array.from(
    { length: 2_600 },
    (_, index) => `${LONG_FOLDER}/${LONG_NAME}-${index}.md` as const,
  );
  const folder = repositoryOfGitWith({
    ...Object.fromEntries(paths.map((path) => [path, ""])),
    "init.scm": text(FOUR_PARAMETERS),
  });
  assert.deepEqual(
    { long: paths.join("").length > 2_000_000, run: lintStartedIn(folder) },
    { long: true, run: faultsOnTheFirstLineOf("init.scm") },
  );
});

test("prints a line once while a merge of its file is open", () => {
  const folder = repositoryOfGitWith({ "init.scm": text(FOUR_PARAMETERS) });
  leaveInAnOpenMerge(folder, "init.scm");
  assert.deepEqual(lintStartedIn(folder), faultsOnTheFirstLineOf("init.scm"));
});

test("prints a line once on which two refused functions start", () => {
  assert.deepEqual(
    lintStartedIn(
      repositoryOfGitWith({
        "init.scm": text(`${FOUR_PARAMETERS} ${FOUR_PARAMETERS}`),
      }),
    ),
    faultsOnTheFirstLineOf("init.scm"),
  );
});

test("prints the files in the order of their paths, those that git tracks and one that it does not track", () => {
  const folder = repositoryOfGitWith({
    "a.scm": text(FOUR_PARAMETERS),
    "c.scm": text(FOUR_PARAMETERS),
  });
  gitOfATestIn(folder, ["add", "-A"]);
  writeFilesIn(folder, { "b.scm": text(FOUR_PARAMETERS) });
  assert.deepEqual(
    lintStartedIn(folder),
    faultsOnTheFirstLineOf("a.scm", "b.scm", "c.scm"),
  );
});

test("prints a path that starts with a capital before one that starts with a small letter", () => {
  assert.deepEqual(
    lintStartedIn(
      repositoryOfGitWith({
        "a.scm": text(FOUR_PARAMETERS),
        "B.scm": text(FOUR_PARAMETERS),
      }),
    ),
    faultsOnTheFirstLineOf("B.scm", "a.scm"),
  );
});

const PROGRAMS_OF_SCHEME = ["scheme", "guile", "chibi-scheme", "hanji"];

function namesOfTheProgramsOnThePath() {
  const folders = (process.env.PATH ?? "").split(delimiter);
  return new Set([
    ...PROGRAMS_OF_SCHEME,
    ...folders
      .filter((folder) => existsSync(folder))
      .flatMap((folder) => readdirSync(folder)),
  ]);
}

function pathOfGit() {
  return spawnSync("/bin/sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim();
}

test("starts no program but git: on a PATH where every other program records its start, no start is recorded", () => {
  const record = join(folderOfATest("record"), "starts");
  const recorder = programNamed("recorder", `echo "$0" >> '${record}'`);
  const programs = dirname(recorder);
  for (const name of namesOfTheProgramsOnThePath()) {
    if (name !== "git" && name !== "recorder") {
      symlinkSync(recorder, join(programs, name));
    }
  }
  symlinkSync(pathOfGit(), join(programs, "git"));
  const variables = { PATH: programs };
  const run = lintStartedIn(
    repositoryOfGitWith({ "init.scm": text(FOUR_PARAMETERS) }),
    { variables },
  );
  const startsOfTheLint = existsSync(record);
  spawnSync("guile", { env: variables });
  assert.deepEqual(
    { status: run.status, startsOfTheLint, recorderWorks: existsSync(record) },
    { status: 1, startsOfTheLint: false, recorderWorks: true },
  );
});

test("says that the folder of the sources was not given, and exits with 2, when it is started without --sources", () => {
  assert.deepEqual(
    whatStopped(
      lintStartedIn(repositoryOfGitWith({ "init.scm": WITHOUT_A_FAULT }), {
        words: [],
      }),
    ),
    { status: 2, firstLine: "the folder of the sources was not given" },
  );
});

test("exits with 2, and not with the status of a fault, when it is started with a word that it does not take", () => {
  assert.equal(
    lintStartedIn(repositoryOfGitWith({ "init.scm": WITHOUT_A_FAULT }), {
      words: ["--folder", "."],
    }).status,
    2,
  );
});

test("says that the folder of the sources was not found, and exits with 2, when --sources names nothing that is there or names a file", () => {
  const folder = repositoryOfGitWith({ "init.scm": WITHOUT_A_FAULT });
  const notFound = {
    status: 2,
    firstLine: "the folder of the sources was not found",
  };
  assert.deepEqual(
    ["nowhere", "init.scm"].map((sources) =>
      whatStopped(lintStartedIn(folder, { words: ["--sources", sources] })),
    ),
    [notFound, notFound],
  );
});

test("says that git ls-files failed, and exits with 2, in a folder outside a repository of git", () => {
  const folder = mkdtempSync(join(tmpdir(), "code-checks-sources-"));
  writeFilesIn(folder, { "init.scm": WITHOUT_A_FAULT });
  assert.deepEqual(whatStopped(lintStartedIn(folder)), {
    status: 2,
    firstLine: "git ls-files failed",
  });
});

test("says that the folder holds no Scheme file, and exits with 2, when it holds none or only one that git ignores", () => {
  const folders = [
    repositoryOfGitWith({ "notes.md": "# Notes\n" }),
    repositoryOfGitWith({
      ".gitignore": "*.scm\n",
      "init.scm": text(FOUR_PARAMETERS),
    }),
  ];
  const noFile = { status: 2, firstLine: "the folder holds no Scheme file" };
  assert.deepEqual(
    folders.map((folder) => whatStopped(lintStartedIn(folder))),
    [noFile, noFile],
  );
});
