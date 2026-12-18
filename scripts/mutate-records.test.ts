import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  checkIn,
  CODE_CHECKS,
  COMMAND,
  committedIn,
  FILES_THAT_STRYKER_WRITES,
  filesOfTheList,
  MANIFEST,
  mutatedNamesOf,
  PACKAGE_OF_STRYKER,
  PART_A,
  PART_B,
  placeIn,
  recordedRunIn,
  recordIn,
  repositoryOfTheCheck,
  reportWith,
} from "code-checks/scripts/mutation-check-of-a-test";
import {
  commitIn,
  standingOf,
  versionsIn,
  watchedFilesOf,
} from "code-checks/scripts/mutation-records";
import { PATH_OF_THE_REPORT } from "code-checks/scripts/mutation-survivors";
import {
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";

const WATCHED_FILES = {
  "scripts/a.ts":
    'import { y } from "a-repository/scripts/c";\nexport const x = 1;\n',
  "scripts/c.ts": "export const y = 1;\n",
  "scripts/a.test.ts": 'import { x } from "a-repository/scripts/a";\n',
  "stryker.config.json": JSON.stringify({
    commandRunner: { command: COMMAND },
  }),
  "package.json": MANIFEST,
};

function repositoryWithARecord() {
  const root = repositoryOfTheCheck(WATCHED_FILES);
  recordedRunIn(root, "scripts/a.ts");
  return root;
}

function headIn(root: string) {
  return spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).stdout.trim();
}

function hashOf(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function changed(text: string) {
  return text.replace("1", "2");
}

test("a run that StrykerJS ended with 0 keeps a record of its part with the commit, the versions of Node.js and StrykerJS, and a hash of each file that the part watches", () => {
  const root = repositoryWithARecord();
  assert.deepEqual(recordIn(root, "scripts/a.ts"), {
    path: "scripts/a.ts",
    commit: headIn(root),
    node: process.version,
    stryker: "10.1.1",
    hashes: Object.fromEntries(
      Object.entries(WATCHED_FILES)
        .toSorted(([one], [other]) => one.localeCompare(other))
        .map(([file, text]) => [file, hashOf(text)]),
    ),
    stays: [],
  });
});

const ENCODING = { code: '"a-repository/scripts/c"', kind: "S-1" };

const NARROWING = { code: "x = 1", kind: "S-2" };

const RECORD_OF_A = "reports/mutation/runs/scripts/a.ts.json";

type Stays = (typeof ENCODING)[];

function listWith(stays: Stays, summary = PART_A.summary) {
  return filesOfTheList([{ ...PART_A, summary, stays }, PART_B]);
}

function repositoryWithARecordUnder(stays: Stays) {
  const root = repositoryOfTheCheck({ ...WATCHED_FILES, ...listWith(stays) });
  recordedRunIn(root, "scripts/a.ts");
  return root;
}

function checkOfARangeAfter(root: string, files: Record<string, string>) {
  writeFilesIn(root, files);
  return checkIn(root, ["--mutate", "scripts/a.ts:2-2"]);
}

test("the record of a part whose entry names two mutants that stay holds the two with their code and their kind in the order of the entry", () => {
  const root = repositoryWithARecordUnder([NARROWING, ENCODING]);
  assert.deepEqual(recordIn(root, "scripts/a.ts")?.stays, [
    NARROWING,
    ENCODING,
  ]);
});

test("the record of a part whose entry names no mutant that stays holds an empty list, and the next check keeps the part out by M-4", () => {
  const root = repositoryWithARecord();
  assert.deepEqual(recordIn(root, "scripts/a.ts")?.stays, []);
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.match(check.stdout, /^kept out by M-4, /);
  assert.equal(check.started(), false);
});

test("a mutant that stays written into the entry while StrykerJS runs is not in the record of that run, and the next check runs the part", () => {
  const root = repositoryOfTheCheck({
    ...WATCHED_FILES,
    [FILES_THAT_STRYKER_WRITES]: JSON.stringify(listWith([ENCODING])),
  });
  recordedRunIn(root, "scripts/a.ts");
  assert.deepEqual(recordIn(root, "scripts/a.ts")?.stays, []);
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

for (const [what, now] of [
  ["names a mutant that stays more", [ENCODING, NARROWING]],
  ["names a mutant that stays fewer", []],
  ["gives another kind for the code of one", [{ ...ENCODING, kind: "S-2" }]],
] as const) {
  test(`a part whose entry ${what} than its record is not kept out, and a range that names it gives StrykerJS its whole file`, () => {
    const root = repositoryWithARecordUnder([ENCODING]);
    const check = checkOfARangeAfter(root, listWith([...now]));
    assert.equal(check.status, 0, check.stderr);
    assert.doesNotMatch(check.stdout, /kept out/);
    assert.equal(mutatedNamesOf(check), "scripts/a.ts");
  });
}

test("a part whose entry names the mutants that stay of its record in another order runs on its whole file", () => {
  const root = repositoryWithARecordUnder([ENCODING, NARROWING]);
  assert.equal(
    mutatedNamesOf(checkOfARangeAfter(root, listWith([NARROWING, ENCODING]))),
    "scripts/a.ts",
  );
});

test("a file of a record that holds no list of mutants that stay is no record, and the part runs on its whole file", () => {
  const root = repositoryWithARecord();
  const withoutTheList = JSON.stringify({
    ...recordIn(root, "scripts/a.ts"),
    stays: undefined,
  });
  assert.equal(
    mutatedNamesOf(checkOfARangeAfter(root, { [RECORD_OF_A]: withoutTheList })),
    "scripts/a.ts",
  );
});

test("a part whose entry was reworded in its summary and names the mutants that stay of its record is named with the commit of the record and M-4, and is not run", () => {
  const root = repositoryWithARecordUnder([ENCODING]);
  const check = checkOfARangeAfter(
    root,
    listWith([ENCODING], "A part, in other words."),
  );
  assert.equal(
    check.stdout,
    `kept out by M-4, nothing that it watches changed since ${headIn(root)}: scripts/a.ts\nno part is left to run\n`,
  );
  assert.equal(check.started(), false);
});

test("a part with a record of which no watched file and no version changed stands as one record, unchanged and the same versions", () => {
  const root = repositoryWithARecord();
  assert.deepEqual(
    standingOf(
      root,
      { ...PART_A, layer: "L" },
      versionsIn(join(root, CODE_CHECKS)),
    ).part,
    {
      path: "scripts/a.ts",
      owns: ["scripts/a.test.ts"],
      record: "one",
      watched: "unchanged",
      versions: "same",
    },
  );
});

test("a file that a part would watch and that is not there, such as an owner that is gone, is not watched", () => {
  const root = repositoryOfTheCheck(WATCHED_FILES);
  assert.deepEqual(
    watchedFilesOf(root, {
      ...PART_A,
      layer: "L",
      owns: ["scripts/a.test.ts", "scripts/gone.test.ts"],
    }),
    [
      "package.json",
      "scripts/a.test.ts",
      "scripts/a.ts",
      "scripts/c.ts",
      "stryker.config.json",
    ],
  );
});

test("a folder without the package of StrykerJS gives no versions, and names the file that it looked for", () => {
  assert.throws(
    () => versionsIn(repositoryOfGitWith({})),
    /^Error: no version of StrykerJS in node_modules\/@stryker-mutator\/core\/package\.json$/,
  );
});

test("a repository without a commit gives no commit, and names the command with the message of git", () => {
  assert.throws(
    () => commitIn(repositoryOfGitWith({})),
    /^Error: git rev-parse HEAD: fatal: .*\S$/s,
  );
});

test("a run that StrykerJS ended with another status than 0 keeps no record, and the next check runs the part", () => {
  const root = repositoryOfTheCheck(WATCHED_FILES);
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"], "3").status, 3);
  assert.equal(recordIn(root, "scripts/a.ts"), undefined);
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

const OWNER_WITH_ANOTHER_TEST = `${WATCHED_FILES["scripts/a.test.ts"]}x;\n`;

function repositoryWithARecordAndASurvivor() {
  const root = repositoryWithARecord();
  writeFilesIn(root, {
    [PATH_OF_THE_REPORT]: reportWith({
      "scripts/a.ts": {
        source: WATCHED_FILES["scripts/a.ts"],
        mutants: [
          {
            id: "1",
            mutatorName: "StringLiteral",
            status: "Survived",
            location: placeIn(
              WATCHED_FILES["scripts/a.ts"],
              '"a-repository/scripts/c"',
            ),
          },
        ],
      },
    }),
  });
  return root;
}

for (const [what, words] of [
  ["--survivors on a file that did not change since the report", "--survivors"],
  ["a range that the caller gave", "--mutate scripts/a.ts:2-2"],
] as const) {
  test(`a run of ${what} leaves the record of the part as it was, and the next check on the file runs the part`, () => {
    const root = repositoryWithARecordAndASurvivor();
    const recordFromBefore = recordIn(root, "scripts/a.ts");
    writeFilesIn(root, { "scripts/a.test.ts": OWNER_WITH_ANOTHER_TEST });
    const check = checkIn(root, words.split(" "));
    assert.equal(check.status, 0, check.stderr);
    assert.match(mutatedNamesOf(check) ?? "", /^scripts\/a\.ts:\d/);
    assert.deepEqual(recordIn(root, "scripts/a.ts"), recordFromBefore);
    const next = checkIn(root, ["--mutate", "scripts/a.ts"]);
    assert.equal(mutatedNamesOf(next), "scripts/a.ts");
  });
}

for (const [what, words] of [
  ["--survivors on a file that changed since the report", "--survivors"],
  ["the lines that the branch changed in a file", "--mutate scripts/a.ts"],
  [
    "a range and the lines that the branch changed in the file of the range",
    "--mutate scripts/a.ts:1-1,scripts/a.ts",
  ],
] as const) {
  test(`a run of ${what} keeps a record with the file as it is now, and the next check keeps the part out by M-4`, () => {
    const root = repositoryWithARecordAndASurvivor();
    const now = changed(WATCHED_FILES["scripts/a.ts"]);
    writeFilesIn(root, { "scripts/a.ts": now });
    const check = checkIn(root, words.split(" "));
    assert.equal(check.status, 0, check.stderr);
    assert.equal(
      recordIn(root, "scripts/a.ts")?.hashes["scripts/a.ts"],
      hashOf(now),
    );
    const next = checkIn(root, ["--mutate", "scripts/a.ts"]);
    assert.match(next.stdout, /^kept out by M-4, /);
  });
}

test("a run of a range of a part without a record, which gives StrykerJS the whole file, keeps a record", () => {
  const root = repositoryOfTheCheck(WATCHED_FILES);
  const check = checkIn(root, ["--mutate", "scripts/a.ts:2-2"]);
  assert.equal(mutatedNamesOf(check), "scripts/a.ts");
  assert.notEqual(recordIn(root, "scripts/a.ts"), undefined);
});

test("a watched file that changes while StrykerJS runs is in the record with its content from before the run, and the next check runs the part", () => {
  const root = repositoryOfTheCheck({
    ...WATCHED_FILES,
    [FILES_THAT_STRYKER_WRITES]: JSON.stringify({
      "scripts/a.test.ts": OWNER_WITH_ANOTHER_TEST,
    }),
  });
  recordedRunIn(root, "scripts/a.ts");
  assert.equal(
    recordIn(root, "scripts/a.ts")?.hashes["scripts/a.test.ts"],
    hashOf(WATCHED_FILES["scripts/a.test.ts"]),
  );
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

test("a part with a record of which only files that it does not watch changed, in a commit, is named with the commit of the record and M-4, and is not run", () => {
  const root = repositoryWithARecord();
  const commitOfTheRecord = headIn(root);
  committedIn(root, { "scripts/b.ts": "export const z = 3;\n" });
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(
    check.stdout,
    `kept out by M-4, nothing that it watches changed since ${commitOfTheRecord}: scripts/a.ts\nno part is left to run\n`,
  );
  assert.equal(check.started(), false);
});

for (const [file, what] of [
  ["scripts/a.ts", "its file"],
  ["scripts/a.test.ts", "a test that owns it"],
  ["scripts/c.ts", "a file that its file reaches"],
  ["stryker.config.json", "stryker.config.json"],
  ["package.json", "package.json"],
] as const) {
  test(`a part with a record runs again when ${what} changed without a commit`, () => {
    const root = repositoryWithARecord();
    writeFileSync(join(root, file), `${WATCHED_FILES[file]} `);
    assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
  });
}

test("a part with a record runs again when a file that it watches changed in a commit", () => {
  const root = repositoryWithARecord();
  committedIn(root, { "scripts/c.ts": changed(WATCHED_FILES["scripts/c.ts"]) });
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

test("a part with a record does not run again when a file that it watches changed and changed back", () => {
  const root = repositoryWithARecord();
  const owner = join(root, "scripts/a.test.ts");
  writeFileSync(owner, changed(WATCHED_FILES["scripts/a.test.ts"]));
  writeFileSync(owner, WATCHED_FILES["scripts/a.test.ts"]);
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.match(check.stdout, /^kept out by M-4, /);
  assert.equal(check.started(), false);
});

test("a part with a record runs again when the record names another version of Node.js", () => {
  const root = repositoryWithARecord();
  const file = join(root, "reports/mutation/runs/scripts/a.ts.json");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace(process.version, "v0.0.0"),
  );
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

test("a part with a record runs again when another version of StrykerJS runs the check", () => {
  const root = repositoryWithARecord();
  writeFilesIn(root, {
    [PACKAGE_OF_STRYKER]: '{ "version": "10.2.0" }\n',
  });
  assert.equal(checkIn(root, ["--mutate", "scripts/a.ts"]).started(), true);
});

test("a record that does not parse is taken as no record, and the part runs on its whole file", () => {
  const root = repositoryWithARecord();
  writeFileSync(join(root, "reports/mutation/runs/scripts/a.ts.json"), "{");
  writeFileSync(join(root, "scripts/a.ts"), "changed\n");
  const check = checkIn(root, ["--mutate", "scripts/a.ts"]);
  assert.equal(mutatedNamesOf(check), "scripts/a.ts");
});

const FILE_OF_FORTY_LINES = Array.from(
  { length: 40 },
  (_, index) => `export const line${index + 1} = ${index + 1};\n`,
).join("");

function withLinesThreeAndFourChanged(root: string) {
  writeFileSync(
    join(root, "scripts/a.ts"),
    FILE_OF_FORTY_LINES.replace("= 3;", "= 30;").replace("= 4;", "= 40;"),
  );
}

test("a part without a record whose file the branch changed on lines 3 to 4 gives StrykerJS the whole file", () => {
  const root = repositoryOfTheCheck({ "scripts/a.ts": FILE_OF_FORTY_LINES });
  withLinesThreeAndFourChanged(root);
  assert.equal(
    mutatedNamesOf(checkIn(root, ["--mutate", "scripts/a.ts"])),
    "scripts/a.ts",
  );
});

test("a part with a record whose file the branch changed on lines 3 to 4 gives StrykerJS the range of those lines", () => {
  const root = repositoryOfTheCheck({ "scripts/a.ts": FILE_OF_FORTY_LINES });
  recordedRunIn(root, "scripts/a.ts");
  withLinesThreeAndFourChanged(root);
  assert.equal(
    mutatedNamesOf(checkIn(root, ["--mutate", "scripts/a.ts"])),
    "scripts/a.ts:3-4",
  );
});
