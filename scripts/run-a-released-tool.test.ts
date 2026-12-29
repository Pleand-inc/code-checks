import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  accessSync,
  appendFileSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { test } from "node:test";

import { folderOfATest } from "code-checks/scripts/ledger-of-a-test";
import { statusAtTheEndOf } from "code-checks/scripts/process-of-a-test";
import {
  addressIn,
  archiveOfThisMachine,
  computerOf,
  computerWith,
  COUNTER,
  filesUnder,
  MIXER,
  placeIn,
  releaseIn,
  repositoryThatNames,
  runAReleasedTool,
  runOf,
  STARTS_THE_REAL_ONE,
  systemOfThisMachine,
  textOfTheTools,
} from "code-checks/scripts/released-tools-of-a-test";
import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

const RUNS_THE_COUNTER = [runAReleasedTool, COUNTER.tool];

const ENDS_THE_SCRIPT_THAT_STARTED_IT = 'kill -KILL "$PPID"';

const WAITS_UNTIL_TWO_RUNS_DOWNLOAD = [
  "tries=0",
  'while [ "$(wc -l < "$record")" -lt 2 ] && [ "$tries" -lt 400 ]; do',
  "  tries=$((tries + 1))",
  "  sleep 0.05",
  "done",
  STARTS_THE_REAL_ONE,
].join("\n");

function counterThatRuns(program: string) {
  const origin = folderOfATest("origin");
  const entry = releaseIn(origin, COUNTER, { counter: program });
  const computer = computerWith(origin);
  return {
    origin,
    entry,
    computer,
    root: repositoryThatNames({ counter: entry }),
    place: placeIn(computer.cache, COUNTER.tool, entry),
    folderOfTheTool: join(computer.cache, "released-tools", COUNTER.tool),
    address: addressIn(origin, archiveOfThisMachine(COUNTER)),
  };
}

test("a tool that the file names gets the words after its name, the folder and the input of the script, and the script gives its two outputs with nothing of its own and ends with its status", () => {
  const { root, computer } = counterThatRuns('echo "$@"; pwd; cat >&2; exit 3');
  const run = runOf([...RUNS_THE_COUNTER, "check", "--json"], {
    folder: root,
    variables: computer.variables,
    input: "a line\n",
  });
  assert.deepEqual(run, {
    status: 3,
    signal: null,
    stdout: `check --json\n${root}\n`,
    stderr: "a line\n",
  });
});

test("a program that the signal KILL ends makes the script end with 1 and name the signal", () => {
  const { root, computer } = counterThatRuns("kill -KILL $$");
  const run = runOf(RUNS_THE_COUNTER, {
    folder: root,
    variables: computer.variables,
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /SIGKILL/);
});

test("a program that cannot be started makes the script end with 1 and name the program", () => {
  const { root, computer, place } = counterThatRuns("echo ran");
  const words = { folder: root, variables: computer.variables };
  runOf(RUNS_THE_COUNTER, words);
  rmSync(place);
  writeFileSync(place, "");
  const run = runOf(RUNS_THE_COUNTER, words);
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(place), run.stderr);
});

test("a name that the file does not hold, one that every object has among them, ends with 2, names the tools of the file, asks for no address and runs no program, where the cache holds the program of another tool", () => {
  const { entry, computer } = counterThatRuns("echo ran");
  const more = {
    folder: repositoryThatNames({
      counter: entry,
      mixer: { ...entry, repository: MIXER.repository },
    }),
    variables: computer.variables,
  };
  assert.equal(runOf(RUNS_THE_COUNTER, more).stdout, "ran\n");
  const asked = computer.addressesAskedFor();
  for (const name of ["other", "toString"]) {
    const run = runOf([runAReleasedTool, name], more);
    assert.deepEqual(
      { status: run.status, stdout: run.stdout },
      { status: 2, stdout: "" },
    );
    assert.match(run.stderr, /counter, mixer/);
  }
  assert.deepEqual(computer.addressesAskedFor(), asked);
});

test("the script without a word ends with 2, prints how it is called and runs no program", () => {
  const { root, computer } = counterThatRuns("echo ran");
  const run = runOf([runAReleasedTool], {
    folder: root,
    variables: computer.variables,
  });
  assert.deepEqual(
    { status: run.status, stdout: run.stdout },
    { status: 2, stdout: "" },
  );
  assert.match(run.stderr, /^usage: run-a-released-tool\.ts <tool>/);
});

test("the archive of macOS and of Linux, each on arm64 and on x64, is the one that ends with the name of the system", () => {
  const { root, computer } = counterThatRuns('echo "$system"');
  const systems = [
    ["darwin", "arm64", "darwin-arm64"],
    ["darwin", "x64", "darwin-amd64"],
    ["linux", "arm64", "linux-arm64"],
    ["linux", "x64", "linux-amd64"],
  ] as const;
  assert.deepEqual(
    systems.map(([platform, processor]) => {
      const run = runOf(RUNS_THE_COUNTER, {
        folder: root,
        variables: {
          ...computer.variables,
          ...computerOf(platform, processor),
        },
      });
      const address = computer.addressesAskedFor().at(-1);
      return { ran: run.stdout, archive: address?.split("/").at(-1) };
    }),
    systems.map(([, , system]) => ({
      ran: `${system}\n`,
      archive: `counter-${system}.tar.gz`,
    })),
  );
});

test("Windows and a processor that is neither arm64 nor x64 are named by the refusal, which ends with 1 and asks for no address", () => {
  const { root, computer } = counterThatRuns("echo ran");
  for (const [platform, processor] of [
    ["win32", "x64"],
    ["linux", "riscv64"],
  ] as const) {
    const run = runOf(RUNS_THE_COUNTER, {
      folder: root,
      variables: { ...computer.variables, ...computerOf(platform, processor) },
    });
    assert.deepEqual(
      { status: run.status, stdout: run.stdout },
      { status: 1, stdout: "" },
    );
    assert.ok(run.stderr.includes(`${platform}-${processor}`), run.stderr);
  }
  assert.deepEqual(computer.addressesAskedFor(), []);
});

const CHECKSUM = "0123456789abcdef".repeat(4);

const ENTRY_THAT_FITS = {
  repository: COUNTER.repository,
  version: COUNTER.version,
  sha256: {
    "darwin-arm64": CHECKSUM,
    "darwin-amd64": CHECKSUM,
    "linux-arm64": CHECKSUM,
    "linux-amd64": CHECKSUM,
  },
};

const THREE_SYSTEMS = {
  "darwin-arm64": CHECKSUM,
  "darwin-amd64": CHECKSUM,
  "linux-arm64": CHECKSUM,
};

function toolsWith(parts: Record<string, unknown>) {
  return textOfTheTools({ counter: { ...ENTRY_THAT_FITS, ...parts } });
}

function toolsWithTheChecksum(checksum: string) {
  return toolsWith({ sha256: { ...THREE_SYSTEMS, "linux-amd64": checksum } });
}

const TEXTS_THAT_DO_NOT_FIT = [
  { tools: "{", fault: /not JSON/ },
  { tools: "[]", fault: /array/ },
  {
    tools: toolsWith({ sha256: THREE_SYSTEMS }),
    fault: /counter: sha256: linux-amd64: /,
  },
  {
    tools: toolsWith({
      sha256: { ...ENTRY_THAT_FITS.sha256, "windows-amd64": CHECKSUM },
    }),
    fault: /counter: sha256: .*windows-amd64/,
  },
  {
    tools: toolsWith({ version: "1.0" }),
    fault: /counter: version: is not three numbers/,
  },
  {
    tools: toolsWith({ repository: "counter" }),
    fault: /counter: repository: .*slash/,
  },
  ...[CHECKSUM.slice(1), `A${CHECKSUM.slice(1)}`, `g${CHECKSUM.slice(1)}`].map(
    (checksum) => ({
      tools: toolsWithTheChecksum(checksum),
      fault: /counter: sha256: linux-amd64: .*64 characters/,
    }),
  ),
];

test("a file that is missing, is no JSON, is a list, or holds an entry with three systems, five systems, a version of two numbers, a repository without a slash or a checksum of 63 characters, with a capital letter or with the letter g ends the run with 1, is named with its fault, and no address is asked for", () => {
  const computer = computerWith(folderOfATest("origin"));
  for (const { folder, fault } of [
    { folder: repositoryOfGitWith({}), fault: /no such file/ },
    ...TEXTS_THAT_DO_NOT_FIT.map((unfit) => ({
      folder: repositoryOfGitWith({ "released-tools.json": unfit.tools }),
      fault: unfit.fault,
    })),
  ]) {
    const run = runOf(RUNS_THE_COUNTER, {
      folder,
      variables: computer.variables,
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^released-tools\.json: /);
    assert.match(run.stderr, fault);
  }
  assert.deepEqual(computer.addressesAskedFor(), []);
});

test("the first run on a computer asks once for the archive with a limit of 300 seconds, leaves the program at its place where it can be executed, and prints what the program printed alone", () => {
  const { root, computer, place, address } = counterThatRuns("echo ran");
  const run = runOf(RUNS_THE_COUNTER, {
    folder: root,
    variables: computer.variables,
  });
  assert.deepEqual(
    { status: run.status, stdout: run.stdout },
    { status: 0, stdout: "ran\n" },
  );
  assert.deepEqual(computer.addressesAskedFor(), [address]);
  assert.match(computer.startsOf("curl").join("\n"), / --max-time 300 /);
  assert.deepEqual(filesUnder(computer.cache), [
    place.slice(computer.cache.length + 1),
  ]);
  accessSync(place, constants.X_OK);
});

test("a second run, and a run in another repository with the same entry, run the program of the first and ask for no address after the release was taken away", () => {
  const { origin, entry, root, computer, address } =
    counterThatRuns("echo ran");
  const { variables } = computer;
  runOf(RUNS_THE_COUNTER, { folder: root, variables });
  rmSync(origin, { recursive: true });
  for (const folder of [root, repositoryThatNames({ counter: entry })]) {
    assert.equal(
      runOf(RUNS_THE_COUNTER, { folder, variables }).stdout,
      "ran\n",
    );
  }
  assert.deepEqual(computer.addressesAskedFor(), [address]);
});

test("an entry that was raised to a later version, and one whose checksums alone were replaced, are each downloaded and run, and the program of each earlier entry stays at its place", () => {
  const { origin, entry, root, computer } = counterThatRuns("echo first");
  const { variables } = computer;
  const later = releaseIn(
    origin,
    { ...COUNTER, version: "1.1.0" },
    { counter: "echo later" },
  );
  const first = runOf(RUNS_THE_COUNTER, { folder: root, variables });
  const file = join(root, "released-tools.json");
  writeFileSync(file, textOfTheTools({ counter: later }));
  const second = runOf(RUNS_THE_COUNTER, { folder: root, variables });
  const again = releaseIn(origin, COUNTER, { counter: "echo again" });
  writeFileSync(file, textOfTheTools({ counter: again }));
  const third = runOf(RUNS_THE_COUNTER, { folder: root, variables });
  assert.deepEqual(
    [first.stdout, second.stdout, third.stdout],
    ["first\n", "later\n", "again\n"],
  );
  assert.equal(computer.addressesAskedFor().length, 3);
  assert.deepEqual(
    [entry, later, again].map((named) =>
      readFileSync(placeIn(computer.cache, COUNTER.tool, named), "utf8")
        .trim()
        .split("\n")
        .at(-1),
    ),
    ["echo first", "echo later", "echo again"],
  );
});

test("the program is under the folder of an absolute XDG_CACHE_HOME, and under Library/Caches of the home folder on macOS and .cache of it on Linux where the variable is relative or not set", () => {
  const { root, computer } = counterThatRuns("echo ran");
  for (const [platform, folderOfTheHome] of [
    ["darwin", join("Library", "Caches")],
    ["linux", ".cache"],
  ] as const) {
    const named = folderOfATest("named");
    const home = folderOfATest("home");
    for (const { variable, cache } of [
      { variable: named, cache: named },
      { variable: "cache", cache: join(home, folderOfTheHome) },
      { variable: undefined, cache: join(home, folderOfTheHome) },
    ]) {
      const run = runOf(RUNS_THE_COUNTER, {
        folder: root,
        variables: {
          ...computer.variables,
          ...computerOf(platform, "arm64"),
          HOME: home,
          XDG_CACHE_HOME: variable,
        },
      });
      assert.equal(run.stdout, "ran\n");
      assert.deepEqual(
        [named, home]
          .flatMap((folder) =>
            filesUnder(folder).map((file) => join(folder, file)),
          )
          .map((file) => file.split("/released-tools/counter/1.0.0-").at(0)),
        [cache],
      );
      rmSync(cache, { recursive: true });
      mkdirSync(named, { recursive: true });
    }
  }
  assert.equal(existsSync(join(root, "cache")), false);
});

test("the address of the archive begins with what RELEASED_TOOLS_ORIGIN names, with https://github.com where it is not set or empty, and nothing is asked for where it names no address", () => {
  const origin = folderOfATest("origin");
  const computer = computerWith(origin, { curl: "exit 22" });
  const root = repositoryThatNames({ counter: ENTRY_THAT_FITS });
  const onGitHub = `https://github.com/${archiveOfThisMachine(COUNTER)}`;
  for (const [named, address] of [
    ["https://mirror.example/github", "https://mirror.example/github"],
    ["https://mirror.example/", "https://mirror.example"],
  ] as const) {
    const run = runOf(RUNS_THE_COUNTER, {
      folder: root,
      variables: { ...computer.variables, RELEASED_TOOLS_ORIGIN: named },
    });
    assert.ok(
      run.stderr.includes(`${address}/${archiveOfThisMachine(COUNTER)}`),
      run.stderr,
    );
  }
  for (const named of [undefined, ""]) {
    runOf(RUNS_THE_COUNTER, {
      folder: root,
      variables: { ...computer.variables, RELEASED_TOOLS_ORIGIN: named },
    });
    assert.equal(computer.addressesAskedFor().at(-1), onGitHub);
  }
  const asked = computer.addressesAskedFor();
  assert.equal(asked.length, 4);
  const run = runOf(RUNS_THE_COUNTER, {
    folder: root,
    variables: { ...computer.variables, RELEASED_TOOLS_ORIGIN: "mirror" },
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /RELEASED_TOOLS_ORIGIN/);
  assert.deepEqual(computer.addressesAskedFor(), asked);
});

test("an archive with a byte more than the one of the checksum ends the run with 1 and the tool, the version and both checksums, is not unpacked and leaves no file, and the next run downloads the archive that was put right and runs it", () => {
  const { origin, entry, root, computer, folderOfTheTool } =
    counterThatRuns("echo ran");
  const more = { folder: root, variables: computer.variables };
  const archive = join(origin, archiveOfThisMachine(COUNTER));
  const right = readFileSync(archive);
  appendFileSync(archive, "x");
  const run = runOf(RUNS_THE_COUNTER, more);
  assert.deepEqual(
    { status: run.status, stdout: run.stdout },
    { status: 1, stdout: "" },
  );
  assert.match(run.stderr, /^counter 1\.0\.0: /);
  assert.equal(new Set(run.stderr.match(/[0-9a-f]{64}/g)).size, 2);
  assert.ok(
    run.stderr.includes(entry.sha256[systemOfThisMachine] ?? "none"),
    run.stderr,
  );
  assert.deepEqual(computer.startsOf("tar"), []);
  assert.deepEqual(filesUnder(folderOfTheTool), []);
  writeFileSync(archive, right);
  assert.equal(runOf(RUNS_THE_COUNTER, more).stdout, "ran\n");
  assert.equal(computer.addressesAskedFor().length, 2);
});

test("a release without the archive ends the run with 1 and the address, leaves no file, and the next run downloads the archive that was put there and runs it", () => {
  const { origin, root, computer, address, folderOfTheTool } =
    counterThatRuns("echo ran");
  const more = { folder: root, variables: computer.variables };
  const archive = join(origin, archiveOfThisMachine(COUNTER));
  const right = readFileSync(archive);
  rmSync(archive);
  const run = runOf(RUNS_THE_COUNTER, more);
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(address), run.stderr);
  assert.deepEqual(filesUnder(folderOfTheTool), []);
  writeFileSync(archive, right);
  assert.equal(runOf(RUNS_THE_COUNTER, more).stdout, "ran\n");
  assert.deepEqual(computer.addressesAskedFor(), [address, address]);
});

test("an archive with a file of another name alone ends the run with 1, says that it holds no file of the name of the tool and leaves no file, and the next run downloads the archive of a release that holds it and runs it", () => {
  const { origin, root, computer, folderOfTheTool } =
    counterThatRuns("echo ran");
  const more = { folder: root, variables: computer.variables };
  const file = join(root, "released-tools.json");
  const without = releaseIn(origin, COUNTER, { other: "echo other" });
  writeFileSync(file, textOfTheTools({ counter: without }));
  const run = runOf(RUNS_THE_COUNTER, more);
  assert.deepEqual(
    { status: run.status, stdout: run.stdout },
    { status: 1, stdout: "" },
  );
  assert.match(run.stderr, /the archive holds no file counter/);
  assert.deepEqual(filesUnder(folderOfTheTool), []);
  const right = releaseIn(origin, COUNTER, { counter: "echo right" });
  writeFileSync(file, textOfTheTools({ counter: right }));
  assert.equal(runOf(RUNS_THE_COUNTER, more).stdout, "right\n");
  assert.equal(computer.addressesAskedFor().length, 2);
});

test("an archive that tar does not unpack, and a computer without curl, end the run with 1 and what failed, and leave no file", () => {
  const { origin, root, address } = counterThatRuns("echo ran");
  const withoutTar = computerWith(origin, { tar: "echo broken >&2; exit 1" });
  const withoutCurl = computerWith(origin);
  for (const { cache, variables, fault } of [
    {
      cache: withoutTar.cache,
      variables: withoutTar.variables,
      fault: "counter 1.0.0: tar did not unpack the archive: broken",
    },
    {
      cache: withoutCurl.cache,
      variables: { ...withoutCurl.variables, PATH: folderOfATest("empty") },
      fault: `${address}: the download failed: spawnSync curl ENOENT`,
    },
  ]) {
    const run = runOf(RUNS_THE_COUNTER, { folder: root, variables });
    assert.equal(run.status, 1);
    assert.ok(run.stderr.includes(fault), run.stderr);
    assert.deepEqual(filesUnder(cache), []);
  }
});

test("a run that is killed once its archive arrived, or once it was unpacked, leaves no program at the place, and the next run downloads the archive again and runs the program of it", () => {
  const { origin, entry, root } = counterThatRuns("echo ran");
  const doesItsWorkFirst = `"$name" "$@"\n${ENDS_THE_SCRIPT_THAT_STARTED_IT}`;
  for (const standIns of [
    { curl: doesItsWorkFirst },
    { tar: doesItsWorkFirst },
  ]) {
    const killed = computerWith(origin, standIns);
    const place = placeIn(killed.cache, COUNTER.tool, entry);
    const run = runOf(RUNS_THE_COUNTER, {
      folder: root,
      variables: killed.variables,
    });
    assert.deepEqual(
      {
        signal: run.signal,
        placed: existsSync(place),
        left: filesUnder(killed.cache).length > 0,
      },
      { signal: "SIGKILL", placed: false, left: true },
    );
    const next = computerWith(origin);
    const after = runOf(RUNS_THE_COUNTER, {
      folder: root,
      variables: { ...next.variables, XDG_CACHE_HOME: killed.cache },
    });
    assert.equal(after.stdout, "ran\n");
    assert.equal(next.addressesAskedFor().length, 1);
  }
});

test("of two runs that download at once, both run the program and end with its status, and the folder of the tool holds the one program and nothing else", async () => {
  const { origin, entry, root } = counterThatRuns("echo ran; exit 3");
  const computer = computerWith(origin, {
    curl: WAITS_UNTIL_TWO_RUNS_DOWNLOAD,
  });
  const runs = await Promise.all(
    [1, 2].map(async () => {
      const started = spawn(process.execPath, RUNS_THE_COUNTER, {
        cwd: root,
        env: { ...process.env, ...computer.variables },
        stdio: ["ignore", "pipe", "inherit"],
      });
      const [stdout, status] = await Promise.all([
        text(started.stdout),
        statusAtTheEndOf(started),
      ]);
      return { stdout, status };
    }),
  );
  assert.deepEqual(runs, [
    { stdout: "ran\n", status: 3 },
    { stdout: "ran\n", status: 3 },
  ]);
  assert.equal(computer.addressesAskedFor().length, 2);
  assert.deepEqual(filesUnder(computer.cache), [
    placeIn(computer.cache, COUNTER.tool, entry).slice(
      computer.cache.length + 1,
    ),
  ]);
});
