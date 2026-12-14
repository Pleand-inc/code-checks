import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("find-comments.ts", import.meta.url));

type TextByPath = Record<string, string>;

function folderWith(files: TextByPath) {
  const root = mkdtempSync(join(tmpdir(), "code-checks-comments-"));
  writeFiles(root, files);
  return root;
}

function writeFiles(root: string, files: TextByPath) {
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
}

function trackedRepository(files: TextByPath) {
  const root = folderWith(files);
  spawnSync("git", ["init", "--quiet"], { cwd: root });
  spawnSync("git", ["add", "--all"], { cwd: root });
  return root;
}

function findCommentsStartedIn(folder: string, words: string[]) {
  const result = spawnSync(process.execPath, [script, ...words], {
    cwd: folder,
    encoding: "utf8",
  });
  return {
    status: result.status,
    reported: result.stdout.split("\n").filter((line) => line !== ""),
    firstLineOfError: result.stderr.split("\n")[0],
  };
}

function findComments(root: string) {
  return findCommentsStartedIn(tmpdir(), ["--root", root]);
}

test("reads the folder it is started in when no root is given", () => {
  assert.deepEqual(
    findCommentsStartedIn(trackedRepository({ "agent.toml": "# one\n" }), []),
    { status: 1, reported: ["agent.toml:1"], firstLineOfError: "" },
  );
});

test("exits with 0 and prints nothing when no file holds a comment", () => {
  assert.deepEqual(
    findComments(trackedRepository({ "agent.toml": 'name = "x"\n' })),
    { status: 0, reported: [], firstLineOfError: "" },
  );
});

test("prints file and line of each comment in a file that git does not ignore, of a kind it reads, that is on disk and written in the repository, and exits with 1", () => {
  const root = trackedRepository({
    ".gitignore": "ignored.toml\n",
    "agent.toml": 'name = "x"\n# one\n# two\n',
    "nested/agent.toml": "# three\n",
    "nested/pnpm-lock.yaml": "# written by the package manager\n",
    "scripts/a.ts": "# a kind that the lint reads\n",
    "removed.toml": "# tracked and no longer on disk\n",
  });
  rmSync(join(root, "removed.toml"));
  writeFiles(root, {
    "untracked.toml": "# not tracked yet\n",
    "ignored.toml": "# ignored\n",
  });

  assert.deepEqual(findComments(root), {
    status: 1,
    reported: [
      "agent.toml:2",
      "agent.toml:3",
      "nested/agent.toml:1",
      "untracked.toml:1",
    ],
    firstLineOfError: "",
  });
});

test("exits with 2 and says that git failed when git cannot list the files of the folder", () => {
  assert.deepEqual(
    findComments(
      folderWith({ "agent.toml": "# one\n", ".git": "not a repository\n" }),
    ),
    {
      status: 2,
      reported: [],
      firstLineOfError: "git ls-files failed",
    },
  );
});

test("prints file and line of a documentation comment in a Rust file, and exits with 1", () => {
  assert.deepEqual(
    findComments(
      trackedRepository({
        "src/main.rs":
          '/// Starts the program.\nfn main() {\n    println!("//");\n}\n',
      }),
    ),
    { status: 1, reported: ["src/main.rs:1"], firstLineOfError: "" },
  );
});

test("prints file and line of a directive of the formatter in a Swift file, and exits with 1", () => {
  assert.deepEqual(
    findComments(
      trackedRepository({
        "tool/main.swift":
          'print("//")\n// swift-format-ignore\nlet late: Int! = 1\n',
      }),
    ),
    { status: 1, reported: ["tool/main.swift:2"], firstLineOfError: "" },
  );
});
