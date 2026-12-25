import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";

import {
  ANSWERS_BY_WHETHER_A_RUN_GOES_ON,
  branchThatChanged,
  calledIn,
  commitEveryChangeIn,
  folderOfTheRunsIn,
  keepARunNowIn,
  markWrittenIn,
  recordOfARunNowIn,
  shellThatWaitsUntil,
  standInsWith,
  startedIn,
  writeAMarkIn,
} from "code-checks/scripts/every-test-of-a-test";
import { keepRecordIn, recordIn } from "code-checks/scripts/every-test-record";
import {
  folderOfATest,
  pidOfAProcessThatEnded,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import {
  nextLineOf,
  statusAtTheEndOf,
} from "code-checks/scripts/process-of-a-test";
import {
  gitOfATestIn,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { exitStatus } from "code-checks/values/processes";

const FINISHED = ["--script", "test", "finished"];

const GOES_ON = ["--script", "test", "goes-on"];

const USAGE =
  'usage: node scripts/every-test.ts --script <script of package.json> [--texts "<pattern>"]... goes-on|finished\n';

const HEADING_OF_THE_CHANGED_FILES =
  "Every test is not due. Run the tests of the files that the branch changed:";

const SAYS_THAT_A_RUN_GOES_ON =
  "A run of every test goes on in this worktree. Wait for its end, then call this command again.\n";

const SAYS_THAT_THE_BRANCH_IS_PUSHED_ON_THE_RUN =
  "The branch is pushed on the run of the script test that ended with 0: the lines of the branch are the same since.\n";

const PRINTS_ITS_PROCESS = "echo $$";

const releases = new Set<string>();

function fileThatEndsAWait() {
  const file = join(folderOfATest("release"), "file");
  releases.add(file);
  return file;
}

afterEach(() => {
  for (const file of releases) {
    writeFileSync(file, "");
  }
  releases.clear();
});

function branchThatChangedCode() {
  return branchThatChanged({ "scripts/a.ts": "a\n" });
}

const SAYS_THAT_NO_SCRIPT_IS_NAMED = "--script names no script\n";

const SAYS_THAT_THE_LAST_WORD_IS_NO_STATE =
  "the last word is neither goes-on nor finished\n";

const CALLS_THAT_ARE_REFUSED = {
  "without --script": {
    words: ["finished"],
    said: SAYS_THAT_NO_SCRIPT_IS_NAMED,
  },
  "with --script and no name after it": {
    words: ["--script", "finished"],
    said: "Option '--script <value>' argument missing\n",
  },
  "with an empty name after --script": {
    words: ["--script", "", "finished"],
    said: SAYS_THAT_NO_SCRIPT_IS_NAMED,
  },
  "without a last word": {
    words: ["--script", "test"],
    said: SAYS_THAT_THE_LAST_WORD_IS_NO_STATE,
  },
  "without a word": { words: [], said: SAYS_THAT_THE_LAST_WORD_IS_NO_STATE },
  "with the last word done": {
    words: ["--script", "test", "done"],
    said: SAYS_THAT_THE_LAST_WORD_IS_NO_STATE,
  },
  "with the state before another word": {
    words: ["finished", "--script", "test"],
    said: SAYS_THAT_THE_LAST_WORD_IS_NO_STATE,
  },
  "with an option that it does not know": {
    words: ["--text", "a", ...FINISHED],
    said: "Unknown option '--text'",
  },
};

for (const [what, { words, said }] of Object.entries(CALLS_THAT_ARE_REFUSED)) {
  test(`a call ${what} starts nothing, says what the call lacks and how the command is called, and ends with 2`, () => {
    const standIns = standInsWith({ cargo: "echo starts" });
    const call = calledIn(branchThatChangedCode(), words, standIns.path);
    assert.deepEqual(
      {
        status: call.status,
        stdout: call.stdout,
        saysWhatTheCallLacks: call.stderr.startsWith(said),
        saysHowItIsCalled: call.stderr.endsWith(`\n${USAGE}`),
        asked: standIns.wordsOfCargo(),
        run: standIns.folderAndWordsOfTheRun(),
      },
      {
        status: 2,
        stdout: "",
        saysWhatTheCallLacks: true,
        saysHowItIsCalled: true,
        asked: undefined,
        run: undefined,
      },
    );
  });
}

for (const words of [GOES_ON, FINISHED]) {
  test(`a call with a script and the last word ${words.at(-1)} reads the changed files, and prints them when the program answers changed-files`, () => {
    const standIns = standInsWith({ cargo: "echo changed-files" });
    const root = branchThatChanged({ "rules/a.md": "a\n", "scripts/a.ts": "" });
    assert.deepEqual(calledIn(root, words, standIns.path), {
      status: 1,
      stdout: `${HEADING_OF_THE_CHANGED_FILES}\nrules/a.md\nscripts/a.ts\n`,
      stderr: "",
    });
    assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
  });
}

test("a branch without a changed file is told that it changed no file when the program answers changed-files", () => {
  const standIns = standInsWith({ cargo: "echo changed-files" });
  const root = branchThatChangedCode();
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  assert.deepEqual(calledIn(root, FINISHED, standIns.path), {
    status: 1,
    stdout: "Every test is not due: the branch changed no file.\n",
    stderr: "",
  });
});

test("when the program answers rests, the command starts no run, says that the branch is pushed on the run before and ends with 0", () => {
  const standIns = standInsWith({ cargo: "echo rests" });
  assert.deepEqual(calledIn(branchThatChangedCode(), FINISHED, standIns.path), {
    status: 0,
    stdout: SAYS_THAT_THE_BRANCH_IS_PUSHED_ON_THE_RUN,
    stderr: "",
  });
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

test("when the program answers waits, the command starts no run, says that a run goes on and ends with 1", () => {
  const standIns = standInsWith({ cargo: "echo waits" });
  assert.deepEqual(calledIn(branchThatChangedCode(), FINISHED, standIns.path), {
    status: 1,
    stdout: SAYS_THAT_A_RUN_GOES_ON,
    stderr: "",
  });
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

test("a checkout without origin/develop starts no run, prints what git said and ends with 2", () => {
  const standIns = standInsWith({ cargo: "echo starts" });
  const root = repositoryOfGitWith({ "scripts/a.ts": "a\n" });
  commitEveryChangeIn(root);
  const call = calledIn(root, FINISHED, standIns.path);
  assert.equal(call.status, 2);
  assert.match(
    call.stderr,
    /^git merge-base HEAD origin\/develop: fatal: .*origin\/develop/,
  );
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

const FACTS_OF_A_RUN_THAT_STANDS = {
  branch: { finished: true, changedCode: true },
  run: { endedWithZero: true, changedSince: false, goesOn: false },
};

const CALLS_AFTER_A_RUN_THAT_STANDS = {
  "with nothing else": {
    prepare: () => undefined,
    words: FINISHED,
    facts: FACTS_OF_A_RUN_THAT_STANDS,
  },
  "whose work goes on": {
    prepare: () => undefined,
    words: GOES_ON,
    facts: {
      ...FACTS_OF_A_RUN_THAT_STANDS,
      branch: { finished: false, changedCode: true },
    },
  },
  "whose changed files each match one of two patterns": {
    prepare: () => undefined,
    words: ["--texts", "**/*.ts", "--texts", "docs/**", ...FINISHED],
    facts: {
      ...FACTS_OF_A_RUN_THAT_STANDS,
      branch: { finished: true, changedCode: false },
    },
  },
  "whose record is of another script": {
    prepare: () => undefined,
    words: ["--script", "check", "finished"],
    facts: {
      ...FACTS_OF_A_RUN_THAT_STANDS,
      run: { endedWithZero: false, changedSince: false, goesOn: false },
    },
  },
  "with a change after the run": {
    prepare: (root: string) => {
      writeFilesIn(root, { "docs/b": "b\n" });
    },
    words: FINISHED,
    facts: {
      ...FACTS_OF_A_RUN_THAT_STANDS,
      run: { endedWithZero: true, changedSince: true, goesOn: false },
    },
  },
  "with the mark of a process that lives": {
    prepare: (root: string) => {
      writeAMarkIn(root, { command: process.pid, run: process.pid });
    },
    words: FINISHED,
    facts: {
      ...FACTS_OF_A_RUN_THAT_STANDS,
      run: { endedWithZero: true, changedSince: false, goesOn: true },
    },
  },
};

for (const [what, { prepare, words, facts }] of Object.entries(
  CALLS_AFTER_A_RUN_THAT_STANDS,
)) {
  test(`the program is given the five facts of a branch ${what} after a run that stands`, () => {
    const standIns = standInsWith({ cargo: "echo changed-files" });
    const root = branchThatChanged({ "scripts/a.ts": "a\n", "docs/a": "a\n" });
    keepARunNowIn(root);
    prepare(root);
    calledIn(root, words, standIns.path);
    assert.deepEqual(standIns.facts(), facts);
  });
}

test("the program is asked through cargo, from the source that code-checks holds", () => {
  const standIns = standInsWith({ cargo: "echo changed-files" });
  calledIn(branchThatChangedCode(), GOES_ON, standIns.path);
  assert.deepEqual(standIns.wordsOfCargo(), [
    "run",
    "--release",
    "--quiet",
    "--locked",
    "--manifest-path",
    join(import.meta.dirname, "..", "every-test", "decides", "Cargo.toml"),
  ]);
});

test("a program that ends with another status than 0 starts no run, and what it said and its status are printed", () => {
  const standIns = standInsWith({
    cargo: "echo starts; echo 'what it said' >&2; exit 101",
  });
  const call = calledIn(branchThatChangedCode(), FINISHED, standIns.path);
  assert.equal(call.status, 2);
  assert.match(
    call.stderr,
    /^what it said\ncargo run of .*Cargo\.toml failed: 101\n$/,
  );
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

test("a program that a signal ended starts no run, and the signal is printed", () => {
  const standIns = standInsWith({ cargo: "echo starts; kill -KILL $$" });
  const call = calledIn(branchThatChangedCode(), FINISHED, standIns.path);
  assert.equal(call.status, 2);
  assert.match(call.stderr, /failed: SIGKILL\n$/);
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

test("without cargo no run is started, and the command says that cargo was not found", () => {
  const git = spawnSync("/bin/sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim();
  const call = calledIn(
    branchThatChangedCode(),
    FINISHED,
    dirname(programNamed("git", `exec '${git}' "$@"`)),
  );
  assert.equal(call.status, 2);
  assert.match(call.stderr, /failed: Error: spawnSync cargo ENOENT\n$/);
});

test("an answer that the command does not know starts no run, and is printed", () => {
  const standIns = standInsWith({ cargo: "echo maybe" });
  const call = calledIn(branchThatChangedCode(), FINISHED, standIns.path);
  assert.equal(call.status, 2);
  assert.match(
    call.stderr,
    /answered "maybe", which is none of changed-files, rests, waits, starts\n$/,
  );
  assert.equal(standIns.folderAndWordsOfTheRun(), undefined);
});

for (const status of [0, 3]) {
  test(`a run that ends with ${status} is printed as it prints, gives its status to the command, is kept in the place of the record before and leaves no mark`, () => {
    const standIns = standInsWith({
      cargo: "echo starts",
      pnpm: `echo 'of the run'; echo 'an error of the run' >&2; exit ${status}`,
    });
    const root = branchThatChangedCode();
    const now = recordOfARunNowIn(root);
    keepRecordIn(folderOfTheRunsIn(root), {
      ...now,
      script: "check",
      lines: ["+before"],
    });
    assert.deepEqual(calledIn(root, FINISHED, standIns.path), {
      status,
      stdout: "of the run\n",
      stderr: "an error of the run\n",
    });
    assert.deepEqual(recordIn(folderOfTheRunsIn(root)), { ...now, status });
    assert.equal(markWrittenIn(root), undefined);
    assert.equal(gitOfATestIn(root, ["status", "--porcelain"]), "");
  });
}

test("the run and its record are of the worktree from which the command is called, and not of the checkout beside it", () => {
  const root = branchThatChangedCode();
  const worktree = join(folderOfATest("worktree"), "work");
  gitOfATestIn(root, ["worktree", "add", "-q", "-b", "beside", worktree]);
  const standIns = standInsWith({ cargo: "echo starts" });
  calledIn(worktree, FINISHED, standIns.path);
  assert.equal(recordIn(folderOfTheRunsIn(root)), undefined);
  assert.equal(recordIn(folderOfTheRunsIn(worktree))?.script, "test");
});

test("a run is kept with the lines from which it started, and not with those that it left", () => {
  const standIns = standInsWith({
    cargo: "echo starts",
    pnpm: "echo written > written-by-the-run",
  });
  const root = branchThatChangedCode();
  const atTheStart = recordOfARunNowIn(root);
  calledIn(root, FINISHED, standIns.path);
  assert.equal(existsSync(join(root, "written-by-the-run")), true);
  assert.deepEqual(recordIn(folderOfTheRunsIn(root)), atTheStart);
});

for (const file of ["scripts/a.ts", "scripts/b.ts"]) {
  test(`a run that starts while ${file} has a change in no commit is kept with that change, and as one with a change in no commit`, () => {
    const standIns = standInsWith({ cargo: "echo starts" });
    const root = branchThatChangedCode();
    writeFilesIn(root, { [file]: "in no commit\n" });
    calledIn(root, FINISHED, standIns.path);
    const record = recordIn(folderOfTheRunsIn(root));
    assert.deepEqual(
      {
        isEachChangeInACommit: record?.isEachChangeInACommit,
        holdsTheChange: record?.lines.includes("+in no commit"),
      },
      { isEachChangeInACommit: false, holdsTheChange: true },
    );
  });
}

test("a run that a signal ended leaves the record before and no mark, and the command says so and ends with 1", () => {
  const standIns = standInsWith({
    cargo: "echo starts",
    pnpm: "kill -KILL $$",
  });
  const root = branchThatChangedCode();
  keepARunNowIn(root);
  const before = recordIn(folderOfTheRunsIn(root));
  writeFilesIn(root, { "scripts/a.ts": "after\n" });
  assert.deepEqual(calledIn(root, FINISHED, standIns.path), {
    status: 1,
    stdout: "",
    stderr: "The signal SIGKILL ended the run, and it is not kept.\n",
  });
  assert.deepEqual(recordIn(folderOfTheRunsIn(root)), before);
  assert.equal(markWrittenIn(root), undefined);
});

test("a run that cannot be started is said, is not kept and leaves no mark", () => {
  const cargo = standInsWith({ cargo: "echo starts" }).path.split(":")[0];
  const root = branchThatChangedCode();
  const programs = folderOfATest("programs");
  for (const name of ["git", "lockf", "flock"]) {
    const place = spawnSync("/bin/sh", ["-c", `command -v ${name}`], {
      encoding: "utf8",
    }).stdout.trim();
    writeFileSync(join(programs, name), `#!/bin/sh\nexec '${place}' "$@"\n`, {
      mode: 0o755,
    });
  }
  const cat = programNamed("cat", 'exec /bin/cat "$@"');
  const call = calledIn(
    root,
    FINISHED,
    [cargo, programs, dirname(cat)].join(":"),
  );
  assert.equal(call.status, 2);
  assert.match(call.stderr, /spawn pnpm ENOENT\n$/);
  assert.equal(recordIn(folderOfTheRunsIn(root)), undefined);
  assert.equal(markWrittenIn(root), undefined);
});

test("the script is run in the root of the checkout, from a folder that holds a package.json of its own", () => {
  const manifest = '{"scripts":{"test":"exit 3"}}\n';
  const root = branchThatChanged({
    "package.json": '{"scripts":{"test":"exit 0"}}\n',
    "apps/web/package.json": manifest,
  });
  const standIns = standInsWith({ cargo: "echo starts" });
  calledIn(join(root, "apps", "web"), FINISHED, standIns.path);
  assert.deepEqual(standIns.folderAndWordsOfTheRun(), [root, "run", "test"]);
});

test("the variables that a command of git gives to a hook reach neither git, cargo nor the run", () => {
  const standIns = standInsWith({
    cargo: 'if [ -z "$GIT_DIR" ]; then echo starts; fi',
    pnpm: 'echo "GIT_DIR of the run: $GIT_DIR"',
  });
  const root = branchThatChangedCode();
  const hook = programNamed(
    "hook",
    `GIT_DIR=/no/repository exec '${process.execPath}' '${join(import.meta.dirname, "every-test.ts")}' ${FINISHED.join(" ")}`,
  );
  const run = spawnSync(hook, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, PATH: standIns.path },
  });
  assert.deepEqual([run.status, run.stdout], [0, "GIT_DIR of the run: \n"]);
});

for (const text of [
  "{",
  '{"script":"test","status":0,"isEachChangeInACommit":true}',
]) {
  test(`the record ${text} is said not to be read, and counts as none`, () => {
    const standIns = standInsWith({ cargo: "echo starts" });
    const root = branchThatChangedCode();
    const file = join(folderOfTheRunsIn(root), "record.json");
    writeFileSync(file, text);
    const call = calledIn(root, FINISHED, standIns.path);
    assert.ok(call.stderr.startsWith(`${file} was not read: `), call.stderr);
    assert.deepEqual(standIns.facts(), {
      branch: { finished: true, changedCode: true },
      run: { endedWithZero: false, changedSince: true, goesOn: false },
    });
    assert.deepEqual(standIns.folderAndWordsOfTheRun(), [root, "run", "test"]);
  });
}

test("while a run goes on, the mark holds the process of the command and that of the run, in the place of a mark of which neither process lives", async () => {
  const release = fileThatEndsAWait();
  const standIns = standInsWith({
    cargo: ANSWERS_BY_WHETHER_A_RUN_GOES_ON,
    pnpm: `${PRINTS_ITS_PROCESS}; ${shellThatWaitsUntil(`[ -e '${release}' ]`)}`,
  });
  const root = branchThatChangedCode();
  const gone = pidOfAProcessThatEnded();
  writeAMarkIn(root, { command: gone, run: gone });
  const command = startedIn(root, FINISHED, standIns.path);
  const run = Number(await nextLineOf(command.stdout));
  assert.deepEqual(markWrittenIn(root), { command: command.pid, run });
  writeFileSync(release, "");
  assert.equal(await statusAtTheEndOf(command), exitStatus.of(0));
  assert.equal(markWrittenIn(root), undefined);
});

test("after the command was ended and while its run lives, a second call starts no run and says that a run goes on", async () => {
  const release = fileThatEndsAWait();
  const standIns = standInsWith({
    cargo: ANSWERS_BY_WHETHER_A_RUN_GOES_ON,
    pnpm: `${PRINTS_ITS_PROCESS}; ${shellThatWaitsUntil(`[ -e '${release}' ]`)}`,
  });
  const root = branchThatChangedCode();
  const command = startedIn(root, FINISHED, standIns.path);
  await nextLineOf(command.stdout);
  command.kill("SIGKILL");
  await statusAtTheEndOf(command);
  const second = calledIn(root, FINISHED, standIns.path);
  assert.deepEqual(second, {
    status: 1,
    stdout: SAYS_THAT_A_RUN_GOES_ON,
    stderr: "",
  });
});

test("of two calls that find no mark at the same time, one starts a run and the other says that a run goes on", async () => {
  const release = fileThatEndsAWait();
  const asked = folderOfATest("asked");
  mkdirSync(asked, { recursive: true });
  const standIns = standInsWith({
    cargo: [
      `echo > '${asked}'/$$`,
      shellThatWaitsUntil(`[ "$(ls '${asked}' | wc -l)" -ge 2 ]`),
      ANSWERS_BY_WHETHER_A_RUN_GOES_ON,
    ].join("\n"),
    pnpm: `echo 'the run'; ${shellThatWaitsUntil(`[ -e '${release}' ]`)}`,
  });
  const root = branchThatChangedCode();
  const calls = [0, 1].map(() => startedIn(root, FINISHED, standIns.path));
  const said = await Promise.all(
    calls.map(async (call) => {
      const line = await nextLineOf(call.stdout);
      if (line !== "the run") {
        writeFileSync(release, "");
      }
      return { line, status: await statusAtTheEndOf(call) };
    }),
  );
  assert.deepEqual(
    said.toSorted((first, second) => (first.line < second.line ? -1 : 1)),
    [
      { line: SAYS_THAT_A_RUN_GOES_ON.trimEnd(), status: exitStatus.of(1) },
      { line: "the run", status: exitStatus.of(0) },
    ],
  );
});

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  test(`${signal} to the command is passed on to the run, which is not kept`, async () => {
    const standIns = standInsWith({
      cargo: "echo starts",
      pnpm: `${PRINTS_ITS_PROCESS}; exec sleep 20`,
    });
    const root = branchThatChangedCode();
    const command = startedIn(root, FINISHED, standIns.path);
    await nextLineOf(command.stdout);
    command.kill(signal);
    assert.equal(await statusAtTheEndOf(command), exitStatus.of(1));
    assert.equal(recordIn(folderOfTheRunsIn(root)), undefined);
    assert.equal(markWrittenIn(root), undefined);
  });
}
