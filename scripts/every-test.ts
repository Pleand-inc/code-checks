import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import {
  changedFilesIn,
  isEachChangeInACommitIn,
  linesOfTheBranchIn,
} from "code-checks/scripts/every-test-changes";
import {
  goesOnIn,
  isTheMarkMadeIn,
  markTheRunIn,
  removeTheMarkIn,
} from "code-checks/scripts/every-test-mark";
import {
  changedSince,
  endedWithZero,
  keepRecordIn,
  recordIn,
} from "code-checks/scripts/every-test-record";
import {
  type Answer,
  answerTo,
  type Facts,
} from "code-checks/scripts/every-test-rule";
import { holdsCode } from "code-checks/scripts/every-test-texts";
import { gitIn } from "code-checks/scripts/lines-of-the-branch";
import { variablesWithoutThoseOfACommandOfGit } from "code-checks/scripts/variables-of-git";
import { plain } from "code-checks/values/kind";
import { exitStatus, processId } from "code-checks/values/processes";

const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const STATUS_OF_A_RUN_THAT_STANDS = exitStatus.of(0);
const STATUS_WITHOUT_A_RUN_THAT_STANDS = exitStatus.of(1);
const STATUS_OF_A_FAILURE = exitStatus.of(2);

const USAGE =
  'usage: node scripts/every-test.ts --script <script of package.json> [--texts "<pattern>"]... goes-on|finished';

function callIn(words: string[]) {
  const state = words.at(-1);
  if (state !== "goes-on" && state !== "finished") {
    throw new Error("the last word is neither goes-on nor finished");
  }
  const { script, texts } = parseArgs({
    args: words.slice(0, -1),
    options: {
      script: { type: "string", default: "" },
      texts: { type: "string", multiple: true, default: [] },
    },
  }).values;
  if (script === "") {
    throw new Error("--script names no script");
  }
  return { script, texts, finished: state === "finished" };
}

type Call = ReturnType<typeof callIn>;

function wordsOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function checkoutOfThisFolder() {
  const [root = "", folderOfGit = ""] = gitIn(process.cwd(), [
    "rev-parse",
    "--show-toplevel",
    "--absolute-git-dir",
  ]).split("\n");
  const folder = join(folderOfGit, "every-test");
  mkdirSync(folder, { recursive: true });
  return { root, folder };
}

type Checkout = ReturnType<typeof checkoutOfThisFolder>;

function factsOf(call: Call, { root, folder }: Checkout, files: string[]) {
  const goesOn = goesOnIn(folder);
  const record = recordIn(folder);
  return {
    branch: {
      finished: call.finished,
      changedCode: holdsCode(files, call.texts),
    },
    run: {
      endedWithZero: endedWithZero(record, call.script),
      changedSince: changedSince(record, linesOfTheBranchIn(root)),
      goesOn,
    },
  } satisfies Facts;
}

function tellTheChangedFiles(files: string[]) {
  if (files.length === 0) {
    console.log("Every test is not due: the branch changed no file.");
    return;
  }
  console.log(
    [
      "Every test is not due. Run the tests of the files that the branch changed:",
      ...files,
    ].join("\n"),
  );
}

async function endOfTheScript(script: string, { root, folder }: Checkout) {
  for (const signal of SIGNALS_PASSED_ON) {
    process.on(signal, () => {
      run.kill(signal);
    });
  }
  const run = spawn("pnpm", ["run", script], {
    cwd: root,
    stdio: "inherit",
    env: variablesWithoutThoseOfACommandOfGit(),
  });
  if (run.pid !== undefined) {
    markTheRunIn(folder, {
      command: processId.of(process.pid),
      run: processId.of(run.pid),
    });
  }
  await once(run, "exit");
  return run;
}

async function statusOfARunOf(script: string, checkout: Checkout) {
  const { root, folder } = checkout;
  const isEachChangeInACommit = isEachChangeInACommitIn(root);
  const lines = linesOfTheBranchIn(root);
  const { exitCode, signalCode } = await endOfTheScript(script, checkout);
  if (exitCode === null) {
    console.error(
      `The signal ${signalCode} ended the run, and it is not kept.`,
    );
    return STATUS_WITHOUT_A_RUN_THAT_STANDS;
  }
  const status = exitStatus.of(exitCode);
  keepRecordIn(folder, { script, status, isEachChangeInACommit, lines });
  return status;
}

async function statusOfTheOnlyRunOf(script: string, checkout: Checkout) {
  const { folder } = checkout;
  if (!(await isTheMarkMadeIn(folder, processId.of(process.pid)))) {
    return undefined;
  }
  try {
    return await statusOfARunOf(script, checkout);
  } finally {
    removeTheMarkIn(folder);
  }
}

function statusWithoutARun(
  answer: Exclude<Answer, "starts">,
  script: string,
  files: string[],
) {
  if (answer === "rests") {
    console.log(
      `The branch is pushed on the run of the script ${script} that ended with 0: the lines of the branch are the same since.`,
    );
    return STATUS_OF_A_RUN_THAT_STANDS;
  }
  if (answer === "waits") {
    console.log(
      "A run of every test goes on in this worktree. Wait for its end, then call this command again.",
    );
  } else {
    tellTheChangedFiles(files);
  }
  return STATUS_WITHOUT_A_RUN_THAT_STANDS;
}

async function statusOfTheCall(call: Call) {
  const checkout = checkoutOfThisFolder();
  for (;;) {
    const files = changedFilesIn(checkout.root);
    const answer = answerTo(factsOf(call, checkout, files));
    if (answer !== "starts") {
      return statusWithoutARun(answer, call.script, files);
    }
    const status = await statusOfTheOnlyRunOf(call.script, checkout);
    if (status !== undefined) {
      return status;
    }
  }
}

function callOfThisCommand() {
  try {
    return callIn(process.argv.slice(2));
  } catch (error) {
    console.error(`${wordsOf(error)}\n${USAGE}`);
    return undefined;
  }
}

async function statusOfThisCommand() {
  const call = callOfThisCommand();
  if (call === undefined) {
    return STATUS_OF_A_FAILURE;
  }
  try {
    return await statusOfTheCall(call);
  } catch (error) {
    console.error(wordsOf(error));
    return STATUS_OF_A_FAILURE;
  }
}

process.exitCode = plain(await statusOfThisCommand());
