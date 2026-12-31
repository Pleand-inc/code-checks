import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

import {
  branchOfGitWith,
  gitOfATestIn,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const check = join(import.meta.dirname, "check-calls.ts");

const ROUTE_OF_THE_WORKS = "apps/web/src/app/works/route.ts";

const ANSWERS_GET = "export const GET = answer;\n";

const COUNTS_OF_ONE_CALL_OF_GUIDE =
  'calls.json: 1 calls of "guide", 0 of "before" and 0 of "caller" were read\n';

function fileOfCallsWith(lists: object) {
  return JSON.stringify({
    "apps/web": { guide: [], before: [], caller: {}, ...lists },
  });
}

const GUIDE = fileOfCallsWith({ guide: ["GET /works"] });

const BEFORE = fileOfCallsWith({ before: ["GET /works"] });

function checkIn(root: string, words: string[] = []) {
  const run = spawnSync(process.execPath, [check, ...words], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(run.stderr, "");
  return { status: run.status, printed: run.stdout };
}

test("a repository whose calls stand in its file ends with 0 and one line that counts each list", () => {
  const root = branchOfGitWith({
    [ROUTE_OF_THE_WORKS]: "export {\n  a as GET,\n  a as POST,\n};\n",
    "apps/web/src/app/hooks/route.tsx": "export async function POST() {}\n",
    "calls.json": fileOfCallsWith({
      guide: ["GET /works"],
      before: ["POST /works"],
      caller: { "POST /hooks": "GitHub sets the form of its deliveries" },
    }),
  });
  assert.deepEqual(checkIn(root), {
    status: 0,
    printed:
      'calls.json: 1 calls of "guide", 1 of "before" and 1 of "caller" were read\n',
  });
});

test("a repository without a route and without the file ends with 0, also when no base is there", () => {
  assert.deepEqual(checkIn(repositoryOfGitWith({ "README.md": "text\n" })), {
    status: 0,
    printed:
      'calls.json: 0 calls of "guide", 0 of "before" and 0 of "caller" were read\n',
  });
});

test("a route without the file ends with 1 and names the file", () => {
  assert.deepEqual(
    checkIn(repositoryOfGitWith({ [ROUTE_OF_THE_WORKS]: ANSWERS_GET })),
    {
      status: 1,
      printed:
        "calls.json: it is missing, and 1 files of routes are there: write it at the root with a key for each server\n",
    },
  );
});

test("a file of another form ends with 1 and names its fault, beside a route whose methods cannot be read", () => {
  const { status, printed } = checkIn(
    repositoryOfGitWith({
      [ROUTE_OF_THE_WORKS]: "export default answer;\n",
      "calls.json": fileOfCallsWith({ later: [] }),
    }),
  );
  assert.equal(status, 1);
  assert.match(
    printed,
    /^apps\/web: apps\/web\/src\/app\/works\/route\.ts: no method can be read .*\ncalls\.json: apps\/web: Unrecognized key: "later"\n$/,
  );
});

test("every fault is printed, a name that stands twice and a line added to before among them", () => {
  const root = branchOfGitWith({
    [ROUTE_OF_THE_WORKS]: ANSWERS_GET,
    "calls.json": GUIDE,
  });
  writeFilesIn(root, {
    "apps/web/src/app/note/route.ts": ANSWERS_GET,
    "calls.json":
      '{"apps/web": {"guide": [], "guide": [], "before": ["GET /works"], "caller": {}}}',
  });
  const { status, printed } = checkIn(root);
  assert.equal(status, 1);
  assert.deepEqual(
    printed.split("\n").map((line) => line.split(": ").slice(0, 3).join(": ")),
    [
      "apps/web: guide: this name stands twice",
      "apps/web: GET /note: no list has this call",
      'apps/web: GET /works: "before" of all servers has this call more often than where this branch left origin/develop, and that list only gets shorter',
      "",
    ],
  );
});

test("a base that has no file lets each line of before pass", () => {
  const root = branchOfGitWith({ [ROUTE_OF_THE_WORKS]: ANSWERS_GET });
  writeFilesIn(root, { "calls.json": BEFORE });
  assert.equal(checkIn(root).status, 0);
});

function moveTheBase(root: string, commit: string) {
  gitOfATestIn(root, ["update-ref", "refs/remotes/origin/develop", commit]);
}

test("a branch that is behind keeps a line of before that the base took out after the branch left it", () => {
  const root = branchOfGitWith({
    [ROUTE_OF_THE_WORKS]: ANSWERS_GET,
    "calls.json": BEFORE,
  });
  writeFilesIn(root, { "calls.json": GUIDE });
  gitOfATestIn(root, ["commit", "--quiet", "--all", "--message", "later"]);
  moveTheBase(root, "HEAD");
  gitOfATestIn(root, ["reset", "--quiet", "--hard", "HEAD~1"]);
  assert.equal(checkIn(root).status, 0);
});

test("a base that is not there and one that shares no commit with the branch end with 1 and say to fetch the history, also when before is empty", () => {
  const files = { [ROUTE_OF_THE_WORKS]: ANSWERS_GET, "calls.json": GUIDE };
  const apart = branchOfGitWith(files);
  moveTheBase(
    apart,
    gitOfATestIn(apart, ["commit-tree", "HEAD^{tree}", "-m", "apart"]).trim(),
  );
  for (const root of [repositoryOfGitWith(files), apart]) {
    assert.deepEqual(checkIn(root), {
      status: 1,
      printed:
        'calls.json: the commit where this branch left origin/develop cannot be read, whose "before" the check compares: fetch origin/develop with its history, or name another base with --base\n',
    });
  }
});

test("a file at the base that is not of the form ends with 1 and names the base", () => {
  const root = branchOfGitWith({
    [ROUTE_OF_THE_WORKS]: ANSWERS_GET,
    "calls.json": "{",
  });
  writeFilesIn(root, { "calls.json": GUIDE });
  assert.deepEqual(checkIn(root), {
    status: 1,
    printed:
      "calls.json: the file where this branch left origin/develop has not the form of the check: name another base with --base\n",
  });
});

test("--base names another branch in the place of origin/develop", () => {
  const root = branchOfGitWith({
    [ROUTE_OF_THE_WORKS]: ANSWERS_GET,
    "calls.json": GUIDE,
  });
  writeFilesIn(root, { "calls.json": BEFORE });
  gitOfATestIn(root, ["add", "--all"]);
  gitOfATestIn(root, ["commit", "--quiet", "--message", "before"]);
  gitOfATestIn(root, ["branch", "release"]);
  assert.deepEqual(
    [checkIn(root).status, checkIn(root, ["--base", "release"]).status],
    [1, 0],
  );
});

test("a route of a submodule and one that git ignores are not read, and one that is in no commit is", () => {
  const root = branchOfGitWith({ ".gitignore": "built\n" });
  writeFilesIn(root, {
    "code-checks/app/theirs/route.ts": ANSWERS_GET,
    "built/app/copies/route.ts": ANSWERS_GET,
  });
  const submodule = join(root, "code-checks");
  gitOfATestIn(submodule, ["init", "--quiet"]);
  gitOfATestIn(submodule, ["add", "--all"]);
  gitOfATestIn(submodule, ["commit", "--quiet", "--message", "theirs"]);
  gitOfATestIn(root, ["add", "--all"]);
  writeFilesIn(root, {
    [ROUTE_OF_THE_WORKS]: ANSWERS_GET,
    "calls.json": GUIDE,
  });
  assert.deepEqual(checkIn(root), {
    status: 0,
    printed: COUNTS_OF_ONE_CALL_OF_GUIDE,
  });
});
