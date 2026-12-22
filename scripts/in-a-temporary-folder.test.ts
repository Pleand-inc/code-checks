import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import {
  nextLineOf,
  statusAtTheEndOf,
  WAITS_AND_ENDS_BY_ITSELF,
} from "code-checks/scripts/process-of-a-test";
import { plain } from "code-checks/values/kind";
import { type ProcessId, processId } from "code-checks/values/processes";
import * as z from "zod";

const script = join(import.meta.dirname, "in-a-temporary-folder.ts");
const SIGNALS_PASSED_ON = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const workspace = mkdtempSync(
  join(tmpdir(), "code-checks-in-a-temporary-folder-"),
);

after(() => {
  rmSync(workspace, { recursive: true });
});

function systemFolder() {
  return mkdtempSync(join(workspace, "system-"));
}

function environmentWith(folderOfTheSystem: string) {
  return { ...process.env, TMPDIR: folderOfTheSystem };
}

function runThrough(folderOfTheSystem: string, ...words: string[]) {
  const run = spawnSync(process.execPath, [script, ...words], {
    encoding: "utf8",
    env: environmentWith(folderOfTheSystem),
  });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

function runNodeThrough(folderOfTheSystem: string, code: string) {
  return runThrough(folderOfTheSystem, process.execPath, "-e", code);
}

async function startThrough(folderOfTheSystem: string, ...words: string[]) {
  const started = spawn(process.execPath, [script, ...words], {
    stdio: ["ignore", "pipe", "inherit"],
    env: environmentWith(folderOfTheSystem),
  });
  return { started, firstLine: await nextLineOf(started.stdout) };
}

function startNodeThrough(folderOfTheSystem: string, code: string) {
  return startThrough(folderOfTheSystem, process.execPath, "-e", code);
}

function isRunning(pid: ProcessId) {
  try {
    process.kill(plain(pid), 0);
    return true;
  } catch {
    return false;
  }
}

const ENDS_WITHOUT_TMPDIR = `
  if (process.env.TMPDIR === undefined) {
    process.exit(9);
  }
`;
const MAKES_A_FOLDER_AND_A_FILE = `
  ${ENDS_WITHOUT_TMPDIR}
  const { mkdtempSync, writeFileSync } = require("node:fs");
  const { join } = require("node:path");
  mkdtempSync(join(process.env.TMPDIR, "left-"));
  writeFileSync(join(process.env.TMPDIR, "left.txt"), "");
`;
const PRINTS_ITS_PID_AND_WAITS = `
  console.log(process.pid);
  ${WAITS_AND_ENDS_BY_ITSELF}
`;

test("a folder and a file that the command leaves under TMPDIR are removed with the folder of the run", () => {
  const folderOfTheSystem = systemFolder();
  const run = runNodeThrough(folderOfTheSystem, MAKES_A_FOLDER_AND_A_FILE);
  assert.deepEqual(
    { status: run.status, left: readdirSync(folderOfTheSystem) },
    { status: 0, left: [] },
  );
});

test("the command sees as TMPDIR one folder that exists, the one entry that the run added", () => {
  const folderOfTheSystem = systemFolder();
  const run = runNodeThrough(
    folderOfTheSystem,
    `const { existsSync, readdirSync } = require("node:fs");
     const { dirname } = require("node:path");
     const folder = process.env.TMPDIR;
     console.log(JSON.stringify({ folder, exists: existsSync(folder), entries: readdirSync(dirname(folder)) }));`,
  );
  const seen = z
    .object({
      folder: z.string(),
      exists: z.boolean(),
      entries: z.array(z.string()),
    })
    .parse(JSON.parse(run.stdout));
  assert.deepEqual(
    {
      inside: dirname(seen.folder),
      exists: seen.exists,
      entries: seen.entries,
    },
    {
      inside: folderOfTheSystem,
      exists: true,
      entries: [basename(seen.folder)],
    },
  );
});

test("the command gets its words as they were given, without a shell", () => {
  const words = ["a b", "scripts/**/*.test.ts", "$HOME"];
  const run = runThrough(
    systemFolder(),
    process.execPath,
    "-e",
    "console.log(JSON.stringify(process.argv.slice(1)))",
    ...words,
  );
  assert.deepEqual(JSON.parse(run.stdout), words);
});

test("what an inner run leaves when it is killed with its command is removed by the outer run", async () => {
  const folderOfTheSystem = systemFolder();
  const outer = await startThrough(
    folderOfTheSystem,
    process.execPath,
    script,
    process.execPath,
    "-e",
    `${ENDS_WITHOUT_TMPDIR}
     const { mkdtempSync } = require("node:fs");
     const { join } = require("node:path");
     mkdtempSync(join(process.env.TMPDIR, "left-"));
     console.log(process.pid + " " + process.ppid);
     ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const [command, innerRun] = outer.firstLine.split(" ").map(Number);
  process.kill(innerRun, "SIGKILL");
  process.kill(command, "SIGKILL");
  await statusAtTheEndOf(outer.started);
  assert.deepEqual(readdirSync(folderOfTheSystem), []);
});

test("without a command the script says how it is used and makes no folder", () => {
  const folderOfTheSystem = systemFolder();
  const run = runThrough(folderOfTheSystem);
  assert.deepEqual(
    {
      status: run.status,
      saysHow: run.stderr.includes("usage:"),
      left: readdirSync(folderOfTheSystem),
    },
    { status: 1, saysHow: true, left: [] },
  );
});

test("the script ends with the status of a command that fails, and removes its folder", () => {
  const folderOfTheSystem = systemFolder();
  const run = runNodeThrough(folderOfTheSystem, "process.exit(3)");
  assert.deepEqual(
    { status: run.status, left: readdirSync(folderOfTheSystem) },
    { status: 3, left: [] },
  );
});

test("a command that removes its own folder still gives its status to the script", () => {
  const folderOfTheSystem = systemFolder();
  const run = runNodeThrough(
    folderOfTheSystem,
    'require("node:fs").rmSync(process.env.TMPDIR, { recursive: true }); process.exit(4)',
  );
  assert.deepEqual(
    {
      status: run.status,
      stderr: run.stderr,
      left: readdirSync(folderOfTheSystem),
    },
    { status: 4, stderr: "", left: [] },
  );
});

test("a command that cannot be started is named, and the script removes its folder", () => {
  const folderOfTheSystem = systemFolder();
  const run = runThrough(folderOfTheSystem, "no-such-command-of-code-checks");
  assert.deepEqual(
    {
      status: run.status,
      names:
        run.stderr.startsWith("no-such-command-of-code-checks: ") &&
        run.stderr.includes("ENOENT"),
      left: readdirSync(folderOfTheSystem),
    },
    { status: 1, names: true, left: [] },
  );
});

test("a name of a command that node refuses before it starts anything is named, and the script removes its folder", () => {
  const folderOfTheSystem = systemFolder();
  const run = runThrough(folderOfTheSystem, "");
  assert.deepEqual(
    {
      status: run.status,
      saysWhy:
        run.stderr.startsWith(": ") && run.stderr.includes("cannot be empty"),
      left: readdirSync(folderOfTheSystem),
    },
    { status: 1, saysWhy: true, left: [] },
  );
});

test("when a signal ends the command the script ends with 1 and removes its folder", async () => {
  const folderOfTheSystem = systemFolder();
  const run = await startNodeThrough(
    folderOfTheSystem,
    PRINTS_ITS_PID_AND_WAITS,
  );
  process.kill(Number(run.firstLine), "SIGKILL");
  const status = await statusAtTheEndOf(run.started);
  assert.deepEqual(
    { status, left: readdirSync(folderOfTheSystem) },
    { status: 1, left: [] },
  );
});

test("a process that the killed command left running gets no signal from the script", async () => {
  const folderOfTheSystem = systemFolder();
  const run = await startNodeThrough(
    folderOfTheSystem,
    `const left = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(WAITS_AND_ENDS_BY_ITSELF)}], { detached: true, stdio: "ignore" });
     left.unref();
     console.log(process.pid + " " + left.pid);
     ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  const [command, leftRunning] = run.firstLine.split(" ").map(Number);
  process.kill(command, "SIGKILL");
  await statusAtTheEndOf(run.started);
  const stillRunning = isRunning(processId.of(leftRunning));
  process.kill(leftRunning, "SIGKILL");
  assert.deepEqual(
    { stillRunning, left: readdirSync(folderOfTheSystem) },
    { stillRunning: true, left: [] },
  );
});

for (const signal of SIGNALS_PASSED_ON) {
  test(`${signal} to the script ends its command, and the script ends with 1 and removes its folder`, async () => {
    const folderOfTheSystem = systemFolder();
    const run = await startNodeThrough(
      folderOfTheSystem,
      PRINTS_ITS_PID_AND_WAITS,
    );
    run.started.kill(signal);
    const status = await statusAtTheEndOf(run.started);
    assert.deepEqual(
      {
        status,
        commandIsRunning: isRunning(processId.of(Number(run.firstLine))),
        left: readdirSync(folderOfTheSystem),
      },
      { status: 1, commandIsRunning: false, left: [] },
    );
  });
}

test("a command that works on after the signal still finds the folder, which is removed after it ended", async () => {
  const folderOfTheSystem = systemFolder();
  const run = await startNodeThrough(
    folderOfTheSystem,
    `process.on("SIGTERM", () => {
       console.log(require("node:fs").existsSync(process.env.TMPDIR));
       process.exit(0);
     });
     console.log("ready");
     ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  run.started.kill("SIGTERM");
  const [folderExisted, status] = await Promise.all([
    nextLineOf(run.started.stdout),
    statusAtTheEndOf(run.started),
  ]);
  assert.deepEqual(
    {
      folderExisted,
      status,
      left: readdirSync(folderOfTheSystem),
    },
    { folderExisted: "true", status: 0, left: [] },
  );
});

test("while a command that caught the signal waits on, the script runs and keeps its folder", async () => {
  const folderOfTheSystem = systemFolder();
  const run = await startNodeThrough(
    folderOfTheSystem,
    `process.on("SIGTERM", () => {
       console.log("caught");
     });
     console.log(process.pid);
     ${WAITS_AND_ENDS_BY_ITSELF}`,
  );
  run.started.kill("SIGTERM");
  await nextLineOf(run.started.stdout);
  await wait(300);
  const whileTheCommandWaits = {
    status: run.started.exitCode,
    folders: readdirSync(folderOfTheSystem).length,
  };
  process.kill(Number(run.firstLine), "SIGKILL");
  await statusAtTheEndOf(run.started);
  assert.deepEqual(whileTheCommandWaits, { status: null, folders: 1 });
});
