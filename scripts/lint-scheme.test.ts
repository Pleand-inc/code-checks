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
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  gitOfATestIn,
  repositoryOfGitWith,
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
