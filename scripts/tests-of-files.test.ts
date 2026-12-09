import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";
import {
  filesOfPatterns,
  filesReachedBy,
  testFilesIn,
  testFilesOf,
} from "code-checks/scripts/tests-of-files";

function importOf(name: string) {
  return `import { x } from "home/scripts/${name}";\n`;
}

const REPOSITORY = {
  "package.json": JSON.stringify({ name: "home" }),
  "scripts/helped.test.ts":
    'import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";\n',
  "scripts/repository-of-a-test.ts": "",
  "scripts/a.ts": importOf("b"),
  "scripts/b.ts": importOf("c"),
  "scripts/c.ts": importOf("a"),
  "scripts/measure.ts": `${importOf("measure-arguments")}const build = new URL("build-indexes.ts", import.meta.url);\n`,
  "scripts/measure-arguments.ts": "",
  "scripts/build-indexes.ts": "",
  "scripts/untested.ts": "",
  "scripts/case-rules.ts": "",
  "hooks/rules-of-the-case.ts": importOf("case-rules"),
  "lint/rules.ts": "",
  "oxlintrc.json": '{ "jsPlugins": ["./lint/rules.ts"] }\n',
  "measurements/shell.measure.ts":
    'const script = join(import.meta.dirname, "..", "scripts", "measure.ts");\n',
  "scripts/a.test.ts": importOf("a"),
  "scripts/measure.test.ts":
    'const measure = fileURLToPath(new URL("measure.ts", import.meta.url));\n',
  "scripts/case-rules.test.ts":
    'const hook = new URL("../hooks/rules-of-the-case.ts", import.meta.url);\n',
  "scripts/named.test.ts":
    'throw new Error("scripts/c.ts was not run"); const other = new URL("absent.ts", import.meta.url);\n',
  "scripts/hooks.test.ts":
    'const hook = "pre-commit"; spawnSync("sh", [join(import.meta.dirname, "..", ".husky", hook)]);\n',
  "scripts/spaced.ts": "",
  "scripts/joined.ts": "",
  "scripts/listed.ts": "",
  "lint/list.json": '{ "files": ["../scripts/listed.ts"] }\n',
  "scripts/formatted.test.ts": [
    "const spaced = new URL(",
    '  "spaced.ts" ,',
    "  import.meta.url ,",
    ");",
    "const joined = join(",
    "  import.meta.dirname ,",
    '  "joined.ts" ,',
    ");",
    'const list = new URL("../lint/list.json", import.meta.url);',
    "",
  ].join("\n"),
  ".husky/pre-commit": "exit 0\n",
  "scripts/precommit.test.ts":
    'const hook = join(import.meta.dirname, "..", ".husky", "pre-commit");\n',
  "scripts/outside.test.ts":
    'const outside = new URL("../../outside.ts", import.meta.url);\n',
  "lint/rules.test.ts":
    'const config = fileURLToPath(new URL("../oxlintrc.json", import.meta.url));\n',
};

const root = repositoryOfGitWith(REPOSITORY);
writeFileSync(join(root, "..", "outside.ts"), "");

function reached(testFile: string) {
  return [...filesReachedBy(root, testFile)].toSorted();
}

test("a test reaches what it imports and what that imports, at any depth", () => {
  assert.deepEqual(reached("scripts/a.test.ts"), [
    "scripts/a.ts",
    "scripts/b.ts",
    "scripts/c.ts",
  ]);
});

test("a test reaches a script that it starts by its address, what that imports and what that starts", () => {
  assert.deepEqual(reached("scripts/measure.test.ts"), [
    "scripts/build-indexes.ts",
    "scripts/measure-arguments.ts",
    "scripts/measure.ts",
  ]);
});

test("a file reaches a script that it starts by a path joined to its folder", () => {
  assert.deepEqual(reached("measurements/shell.measure.ts"), [
    "scripts/build-indexes.ts",
    "scripts/measure-arguments.ts",
    "scripts/measure.ts",
  ]);
});

test("a test reaches a file outside the folders of scripts, and what it imports", () => {
  assert.deepEqual(reached("scripts/case-rules.test.ts"), [
    "hooks/rules-of-the-case.ts",
    "scripts/case-rules.ts",
  ]);
});

test("a test reaches a configuration that it reads and the script whose relative path the configuration holds", () => {
  assert.deepEqual(reached("lint/rules.test.ts"), [
    "lint/rules.ts",
    "oxlintrc.json",
  ]);
});

test("a test reaches a start written over several lines with a comma after its last part, and a script whose path a list names from another folder", () => {
  assert.deepEqual(reached("scripts/formatted.test.ts"), [
    "lint/list.json",
    "scripts/joined.ts",
    "scripts/listed.ts",
    "scripts/spaced.ts",
  ]);
});

test("an import of a helper of another package reaches no file, though the repository holds a file of that name", () => {
  assert.deepEqual(reached("scripts/helped.test.ts"), []);
});

test("in code-checks, a test reaches a script that it imports through the name of the package of code-checks", () => {
  const codeChecks = repositoryOfGitWith({
    "package.json": JSON.stringify({ name: "code-checks" }),
    "scripts/a.ts": "",
    "scripts/a.test.ts": 'import { x } from "code-checks/scripts/a";\n',
  });
  assert.deepEqual(
    [...filesReachedBy(codeChecks, "scripts/a.test.ts")],
    ["scripts/a.ts"],
  );
});

test("a test reaches no file outside the repository, though the file is there", () => {
  assert.deepEqual(reached("scripts/outside.test.ts"), []);
});

test("a path inside a text, a path of no file and a path held in a variable reach nothing", () => {
  assert.deepEqual(reached("scripts/named.test.ts"), []);
  assert.deepEqual(reached("scripts/hooks.test.ts"), []);
});

test("a test reaches a hook that it names by a joined path, and the hook names no script", () => {
  assert.deepEqual(reached("scripts/precommit.test.ts"), [".husky/pre-commit"]);
});

test("the test files are those of lint/ and scripts/, in the order of their paths", () => {
  assert.deepEqual(testFilesIn(root), [
    "lint/rules.test.ts",
    "scripts/a.test.ts",
    "scripts/case-rules.test.ts",
    "scripts/formatted.test.ts",
    "scripts/helped.test.ts",
    "scripts/hooks.test.ts",
    "scripts/measure.test.ts",
    "scripts/named.test.ts",
    "scripts/outside.test.ts",
    "scripts/precommit.test.ts",
  ]);
});

const REACHING_NOTHING = [
  "scripts/helped.test.ts",
  "scripts/hooks.test.ts",
  "scripts/named.test.ts",
  "scripts/outside.test.ts",
  "scripts/precommit.test.ts",
];

test("a mutated file chooses the tests that reach it and the tests that reach no TypeScript file, and no other", () => {
  assert.deepEqual(testFilesOf(root, ["scripts/c.ts"]), [
    "scripts/a.test.ts",
    ...REACHING_NOTHING,
  ]);
  assert.deepEqual(testFilesOf(root, ["lint/rules.ts"]), [
    "lint/rules.test.ts",
    ...REACHING_NOTHING,
  ]);
});

test("two mutated files choose the tests of both", () => {
  assert.deepEqual(
    testFilesOf(root, ["scripts/build-indexes.ts", "scripts/case-rules.ts"]),
    [
      "scripts/case-rules.test.ts",
      "scripts/helped.test.ts",
      "scripts/hooks.test.ts",
      "scripts/measure.test.ts",
      "scripts/named.test.ts",
      "scripts/outside.test.ts",
      "scripts/precommit.test.ts",
    ],
  );
});

test("a mutated file that no test reaches, and no mutated file, choose every test", () => {
  assert.deepEqual(
    testFilesOf(root, ["scripts/untested.ts"]),
    testFilesIn(root),
  );
  assert.deepEqual(testFilesOf(root, []), testFilesIn(root));
});

test("a named file that no test reaches runs every test, though another named file is reached", () => {
  assert.deepEqual(
    testFilesOf(root, ["scripts/c.ts", "scripts/untested.ts"]),
    testFilesIn(root),
  );
});

test("a pattern and a path that starts with ./ name the files that they match, an excluded pattern names none, and a named test file is no mutated file", () => {
  assert.deepEqual(filesOfPatterns(root, ["./scripts/c.ts"]), ["scripts/c.ts"]);
  assert.deepEqual(
    filesOfPatterns(root, ["scripts/measure*.ts", "!scripts/measure.ts"]),
    [
      "scripts/measure-arguments.ts",
      "scripts/measure.test.ts",
      "scripts/measure.ts",
    ],
  );
  assert.deepEqual(testFilesOf(root, ["./scripts/c.ts"]), [
    "scripts/a.test.ts",
    ...REACHING_NOTHING,
  ]);
  assert.deepEqual(
    testFilesOf(root, ["scripts/measure-arguments.ts", "scripts/a.test.ts"]),
    ["scripts/measure.test.ts", ...REACHING_NOTHING].toSorted(),
  );
});

test("the test files of code-checks that reach no TypeScript file are the one that runs commitlint and the one that runs the hook before a commit", () => {
  const codeChecks = join(import.meta.dirname, "..");
  assert.deepEqual(
    testFilesIn(codeChecks).filter(
      (testFile) =>
        ![...filesReachedBy(codeChecks, testFile)].some((file) =>
          file.endsWith(".ts"),
        ),
    ),
    ["lint/commitlint-config.test.ts", "scripts/pre-commit-hook.test.ts"],
  );
});
