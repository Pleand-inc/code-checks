import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { linesOfTheBranchIn } from "code-checks/scripts/every-test-changes";
import {
  branchThatChanged,
  commitEveryChangeIn,
  recordOfARunNowIn,
} from "code-checks/scripts/every-test-of-a-test";
import {
  changedSince,
  endedWithZero,
  keepRecordIn,
  recordIn,
} from "code-checks/scripts/every-test-record";
import { folderOfATest } from "code-checks/scripts/ledger-of-a-test";
import {
  gitOfATestIn,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import { exitStatus } from "code-checks/values/processes";

const LINES = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);

function textWith(changes: Record<string, string>) {
  return `${LINES.map((text, index) => changes[index + 1] ?? text).join("\n")}\n`;
}

function branchThatChangedLineTenOfAFileOfDevelop() {
  const root = branchThatChanged({ "scripts/a.ts": textWith({}) });
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  writeFilesIn(root, {
    "scripts/a.ts": textWith({ 10: "of the branch" }),
    "scripts/b.ts": "added\n",
  });
  commitEveryChangeIn(root);
  return root;
}

function mergeADevelopThatChanged(root: string, text: string) {
  gitOfATestIn(root, ["checkout", "--quiet", "--detach", "origin/develop"]);
  writeFilesIn(root, { "scripts/a.ts": text, "scripts/c.ts": "of develop\n" });
  commitEveryChangeIn(root);
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", "HEAD"]);
  gitOfATestIn(root, ["checkout", "--quiet", "work"]);
  gitOfATestIn(root, [
    "merge",
    "--quiet",
    "--no-edit",
    "--strategy-option=ours",
    "origin/develop",
  ]);
}

test("a record is read back as it was kept", () => {
  const folder = folderOfATest("record");
  const record = {
    script: "test",
    status: exitStatus.of(3),
    isEachChangeInACommit: false,
    lines: ["+one"],
  };
  assert.equal(recordIn(folder), undefined);
  keepRecordIn(folder, record);
  assert.deepEqual(recordIn(folder), record);
});

test("a record that lacks its lines, its script, its status or whether each change was in a commit is no record", (context) => {
  context.mock.method(console, "error", () => undefined);
  const folder = folderOfATest("record");
  const whole = {
    script: "test",
    status: 0,
    isEachChangeInACommit: true,
    lines: ["+one"],
  };
  for (const lacking of Object.keys(whole)) {
    writeFileSync(
      join(folder, "record.json"),
      JSON.stringify({ ...whole, [lacking]: undefined }),
    );
    assert.equal(recordIn(folder), undefined, lacking);
  }
});

test("a run ended with 0 when its record holds the status 0 and the script of the call", () => {
  const record = recordOfARunNowIn(branchThatChanged({ "scripts/a.ts": "a" }));
  assert.deepEqual(
    [
      endedWithZero(record, "test"),
      endedWithZero(record, "check"),
      endedWithZero({ ...record, status: exitStatus.of(3) }, "test"),
      endedWithZero(undefined, "test"),
    ],
    [true, false, false, false],
  );
});

test("without a record the branch changed since", () => {
  assert.equal(changedSince(undefined, []), true);
});

test("a branch of which no file changed after the run did not change since", () => {
  const root = branchThatChanged({ "scripts/a.ts": "a\n" });
  const record = recordOfARunNowIn(root);
  assert.equal(changedSince(record, linesOfTheBranchIn(root)), false);
});

const CHANGES_AFTER_A_RUN = {
  "a commit that changed a file": (root: string) => {
    writeFilesIn(root, { "scripts/a.ts": "after\n" });
    commitEveryChangeIn(root);
  },
  "a change of a tracked file that is in no commit": (root: string) => {
    writeFilesIn(root, { "README.md": "after\n" });
  },
  "a new file that git neither tracks nor ignores": (root: string) => {
    writeFilesIn(root, { "scripts/b.ts": "" });
  },
};

for (const [what, change] of Object.entries(CHANGES_AFTER_A_RUN)) {
  test(`with ${what} after the run, the branch changed since`, () => {
    const root = branchThatChanged({ "scripts/a.ts": "a\n" });
    const record = recordOfARunNowIn(root);
    change(root);
    assert.equal(changedSince(record, linesOfTheBranchIn(root)), true);
  });
}

test("a branch whose change after the run was taken back by a later commit did not change since", () => {
  const root = branchThatChanged({ "scripts/a.ts": "a\n" });
  const record = recordOfARunNowIn(root);
  for (const text of ["after\n", "a\n"]) {
    writeFilesIn(root, { "scripts/a.ts": text });
    commitEveryChangeIn(root);
  }
  assert.equal(changedSince(record, linesOfTheBranchIn(root)), false);
});

const ENDS_OF_A_CHANGE_IN_NO_COMMIT = {
  committed: commitEveryChangeIn,
  "left as it was": () => undefined,
  "thrown away": (root: string) => {
    gitOfATestIn(root, ["checkout", "--quiet", "--", "."]);
  },
};

for (const [end, finish] of Object.entries(ENDS_OF_A_CHANGE_IN_NO_COMMIT)) {
  test(`a branch with a change that was in no commit when the run started, and that was then ${end}, changed since`, () => {
    const root = branchThatChanged({ "scripts/a.ts": "a\n" });
    writeFilesIn(root, { "scripts/a.ts": "in no commit\n" });
    const record = recordOfARunNowIn(root);
    finish(root);
    assert.equal(changedSince(record, linesOfTheBranchIn(root)), true);
  });
}

test("a branch into which origin/develop was merged without a conflict did not change since, though the merge moved its lines", () => {
  const root = branchThatChangedLineTenOfAFileOfDevelop();
  const record = recordOfARunNowIn(root);
  mergeADevelopThatChanged(
    root,
    textWith({ 2: "of develop\nof develop too", 18: "of develop" }),
  );
  assert.equal(changedSince(record, linesOfTheBranchIn(root)), false);
});

test("a branch into which origin/develop was merged with a conflict that was settled changed since, though the line of the branch was kept", () => {
  const root = branchThatChangedLineTenOfAFileOfDevelop();
  const record = recordOfARunNowIn(root);
  mergeADevelopThatChanged(root, textWith({ 10: "of develop" }));
  assert.equal(changedSince(record, linesOfTheBranchIn(root)), true);
});
