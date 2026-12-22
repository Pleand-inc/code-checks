import { join } from "node:path";

import { gitIn, mergeBaseIn } from "code-checks/scripts/lines-of-the-branch";

const SUBMODULE = "code-checks";
const FOLDER_OF_THE_KINDS = "values/";

const COMMIT_OF_A_SUBMODULE = /^160000 commit ([\da-f]+)\t/;
const COUNTS_OF_A_FILE = /^(\d+)\t(\d+)\t(.+)$/gm;

const WHAT_A_CHANGE_ASKS_FOR =
  "A kind can now refuse a value that it took: a person makes this move, and its pull request names the product under Blast radius.";

const STATUS_OF_A_CHANGE = 1;
const STATUS_OF_A_MOVE_THAT_WAS_NOT_READ = 2;

const root = process.cwd();
const checkout = join(root, SUBMODULE);

interface Move {
  from: string;
  to: string;
}

function commitRecordedAt(revision: string) {
  const entry = gitIn(root, ["ls-tree", revision, SUBMODULE]);
  const recorded = COMMIT_OF_A_SUBMODULE.exec(entry)?.[1];
  if (recorded === undefined) {
    throw new Error(`${revision} records no submodule ${SUBMODULE}`);
  }
  return recorded;
}

function refuseAnotherCheckoutThan(recorded: string) {
  const standing = gitIn(checkout, ["rev-parse", "HEAD"]).trim();
  if (standing !== recorded) {
    throw new Error(
      `the checkout of ${SUBMODULE} stands at ${standing}, and HEAD records ${recorded}: commit the move, or run git submodule update --init ${SUBMODULE}`,
    );
  }
}

function wordsOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function startOfTheBranch() {
  try {
    return mergeBaseIn(root);
  } catch (error) {
    throw new Error(
      `the commit that the branch started from was not found\n${wordsOf(error)}`,
      { cause: error },
    );
  }
}

function moveOfTheBranch() {
  const from = commitRecordedAt(startOfTheBranch());
  const to = commitRecordedAt("HEAD");
  refuseAnotherCheckoutThan(to);
  return { from, to } satisfies Move;
}

function changedFilesOf({ from, to }: Move) {
  const counts = gitIn(checkout, [
    "diff",
    "--numstat",
    "--no-renames",
    "--diff-filter=a",
    from,
    to,
    "--",
    FOLDER_OF_THE_KINDS,
  ]);
  return Array.from(
    counts.matchAll(COUNTS_OF_A_FILE),
    ([, added, removed, path]) => `${path} +${added} -${removed}` as const,
  );
}

function tellTheMove() {
  const move = moveOfTheBranch();
  if (move.from === move.to) {
    console.log(`the branch does not move ${SUBMODULE}`);
    return;
  }
  const files = changedFilesOf(move);
  const named =
    `the move of ${SUBMODULE} from ${move.from} to ${move.to}` as const;
  if (files.length === 0) {
    console.log(
      `${named} changes no file of ${FOLDER_OF_THE_KINDS} that stood before`,
    );
    return;
  }
  console.log(
    [`${named} changes:`, ...files, WHAT_A_CHANGE_ASKS_FOR].join("\n"),
  );
  process.exitCode = STATUS_OF_A_CHANGE;
}

try {
  tellTheMove();
} catch (error) {
  console.error(wordsOf(error));
  process.exitCode = STATUS_OF_A_MOVE_THAT_WAS_NOT_READ;
}
