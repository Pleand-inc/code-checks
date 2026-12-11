import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { faultsOfParts } from "code-checks/parts/check";
import { entryForm, kindForm } from "code-checks/parts/forms";
import type { Entry, Kind } from "code-checks/parts/forms";
import {
  entryOf,
  kindOf,
  listIn,
  ownersOf,
  principlesIn,
  staysOf,
} from "code-checks/parts/read";
import { principlesOf } from "code-checks/scripts/document-of-principles";
import {
  branchOfGitWith,
  gitOfATestIn,
  repositoryOfGitWith,
  writeFilesIn,
} from "code-checks/scripts/repository-of-a-test";
import type * as z from "zod";

const ENTRIES = "parts/entries/all.ts";
const KINDS = "code-checks/parts/kinds.ts";

const ENTRY_OF_A = {
  path: "scripts/a.ts",
  layer: "L",
  summary: "A part.",
  owns: ["scripts/a.test.ts"],
  waits: [],
  stays: [],
  from: [],
} satisfies Entry;

const KIND = {
  number: "S-1",
  name: "A kind",
  sentence: "Why a mutant of the kind changes nothing.",
  mutators: ["StringLiteral"],
  from: [],
} satisfies Kind;

const MANIFEST = { name: "a-repository", type: "module" };

const FILES_OF_A = {
  "package.json": JSON.stringify(MANIFEST),
  "scripts/a.ts": 'export const encoding = "utf8";\n',
  "scripts/a.test.ts": 'import { encoding } from "a-repository/scripts/a";\n',
};

function importOf(name: string) {
  return `import { x } from "a-repository/scripts/${name}";\n`;
}

function pathInTheList(name: string, ...names: string[]) {
  return [name, "parts", ...names].join("/");
}

function settingThatStarts(path: string) {
  return {
    hooks: {
      Stop: [
        {
          hooks: [
            { type: "prompt", prompt: "Is the reply in Korean?" },
            { type: "command", command: `node "${path}"` },
          ],
        },
      ],
    },
  };
}

function programEntryOf(path: string) {
  return { ...ENTRY_OF_A, path, layer: "E", owns: [] };
}

function fileOfTheList(entries: unknown[]) {
  return {
    [ENTRIES]: `export const entries = ${JSON.stringify(entries)};\n`,
  };
}

function branchWith(entries: unknown[], files: Record<string, string> = {}) {
  return branchOfGitWith({
    ...FILES_OF_A,
    ...fileOfTheList(entries),
    ...files,
  });
}

function faultsOf(
  entries: unknown[],
  kinds: unknown[],
  files: Record<string, string> = {},
) {
  return faultsOfParts(branchWith(entries, files), kinds);
}

function headsOf(faults: string[]) {
  return faults.map((fault) => fault.split(": ").slice(0, 4).join(": "));
}

function fieldsNamedIn(faults: string[]) {
  return faults.map((fault) => fault.split(": ").slice(0, 3).join(": "));
}

function fieldsWithoutMeaning(form: z.ZodObject<Record<string, z.ZodType>>) {
  return Object.entries(form.shape)
    .filter(([, field]) => (field.description ?? "").trim() === "")
    .map(([name]) => name);
}

function withoutFace(face: string, path: string) {
  return Object.fromEntries(
    Object.entries({ ...ENTRY_OF_A, path }).filter(([key]) => key !== face),
  );
}

test("an entry that lacks its path, layer, summary, owners, waits, mutants that stay or principles is named with the face", async () => {
  const faces = ["path", "layer", "summary", "owns", "waits", "stays", "from"];
  const faults = await faultsOf(
    faces.map((face) => withoutFace(face, `scripts/without-${face}.ts`)),
    [KIND],
  );
  assert.deepEqual(fieldsNamedIn(faults), [
    `${ENTRIES}: entry 1: path`,
    ...faces
      .slice(1)
      .map((face) => `${ENTRIES}: scripts/without-${face}.ts: ${face}`),
  ]);
});

test("a face of words that holds only spaces is named with the entry and the face", async () => {
  assert.deepEqual(
    fieldsNamedIn(await faultsOf([{ ...ENTRY_OF_A, summary: "  " }], [KIND])),
    [`${ENTRIES}: scripts/a.ts: summary`],
  );
});

test("each field of an entry, of a wait, of a mutant that stays and of a kind carries its meaning", () => {
  assert.deepEqual(
    [
      entryForm,
      entryForm.shape.waits.element,
      entryForm.shape.stays.element,
      kindForm,
    ].map(fieldsWithoutMeaning),
    [[], [], [], []],
  );
});

test("a wait without its bound and a mutant that stays without its kind are named with the field", async () => {
  const faults = await faultsOf(
    [
      {
        ...ENTRY_OF_A,
        waits: [{ on: "the end of a command" }],
        stays: [{ code: '"utf8"' }],
      },
    ],
    [KIND],
  );
  assert.deepEqual(headsOf(faults), [
    `${ENTRIES}: scripts/a.ts: waits: 0`,
    `${ENTRIES}: scripts/a.ts: stays: 0`,
  ]);
  assert.match(faults[0] ?? "", /: bound: /);
  assert.match(faults[1] ?? "", /: kind: /);
});

test("an entry whose faces of waits, mutants that stay and principles are empty lists, owned by a test of scripts/ and one of lint/, has no fault", async () => {
  assert.deepEqual(
    await faultsOf(
      [{ ...ENTRY_OF_A, owns: ["scripts/a.test.ts", "lint/a.test.ts"] }],
      [KIND],
      { "lint/a.test.ts": importOf("a") },
    ),
    [],
  );
});

test("a layer that is not one of the five is named with the entry", async () => {
  assert.deepEqual(await faultsOf([{ ...ENTRY_OF_A, layer: "X" }], [KIND]), [
    `${ENTRIES}: scripts/a.ts: layer: X is not one of the layers L, E, R, H, Q`,
  ]);
});

test("an entry of a file that is gone is named with its path, and its mutants that stay are not read", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        ENTRY_OF_A,
        {
          ...ENTRY_OF_A,
          path: "scripts/old.ts",
          owns: [],
          stays: [{ code: '"utf8"', kind: "S-1" }],
        },
      ],
      [KIND],
    ),
    [`${ENTRIES}: scripts/old.ts: no such file`],
  );
});

test("an entry whose path is a folder is named as not a file, and its mutants that stay are not read", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        ENTRY_OF_A,
        {
          ...ENTRY_OF_A,
          path: "scripts/folder",
          owns: [],
          stays: [{ code: '"utf8"', kind: "S-1" }],
        },
      ],
      [KIND],
      { "scripts/folder/notes.md": "" },
    ),
    [`${ENTRIES}: scripts/folder: not a file`],
  );
});

test("two entries of one path are named once with the path and their count", async () => {
  assert.deepEqual(await faultsOf([ENTRY_OF_A, ENTRY_OF_A], [KIND]), [
    `${ENTRIES}: scripts/a.ts: 2 entries name this path`,
  ]);
});

test("a kind that lacks its number, name, sentence, mutators or principles is named with the field", async () => {
  const fields = ["number", "name", "sentence", "mutators", "from"];
  const faults = await faultsOf(
    [ENTRY_OF_A],
    fields.map((field, index) =>
      Object.fromEntries(
        Object.entries({ ...KIND, number: `S-${index + 1}` }).filter(
          ([key]) => key !== field,
        ),
      ),
    ),
  );
  assert.deepEqual(fieldsNamedIn(faults), [
    `${KINDS}: kind 1: number`,
    ...fields
      .slice(1)
      .map((field, index) => `${KINDS}: kind S-${index + 2}: ${field}`),
  ]);
});

test("a kind whose number is not of the form S-<count> is named with the number", async () => {
  assert.deepEqual(await faultsOf([ENTRY_OF_A], [{ ...KIND, number: "K-1" }]), [
    `${KINDS}: kind K-1: number: K-1 is not of the form S-<count>`,
  ]);
});

test("a number of a kind of two digits is of the form S-<count>, and a number with a space before or after it is not", async () => {
  assert.deepEqual(
    fieldsNamedIn(
      await faultsOf(
        [ENTRY_OF_A],
        [
          { ...KIND, number: "S-10" },
          { ...KIND, number: " S-1" },
          { ...KIND, number: "S-1 " },
        ],
      ),
    ),
    [`${KINDS}: kind  S-1: number`, `${KINDS}: kind S-1 : number`],
  );
});

test("two kinds of one number are named once with the number", async () => {
  assert.deepEqual(
    await faultsOf(
      [ENTRY_OF_A],
      [KIND, { ...KIND, number: "S-2" }, { ...KIND, number: "S-2" }],
    ),
    [`${KINDS}: S-2: 2 kinds have this number`],
  );
});

test("a kind whose mutators hold a name that StrykerJS does not have is named with the kind and the field", async () => {
  assert.deepEqual(
    fieldsNamedIn(
      await faultsOf(
        [ENTRY_OF_A],
        [{ ...KIND, mutators: ["StringLiteral", "NoSuchMutator"] }],
      ),
    ),
    [`${KINDS}: kind S-1: mutators`],
  );
});

test("in a repository that holds a parts/kinds.ts of its own with a kind S-10, an entry that names S-10 is named with the kind, since the kinds are those of code-checks", async () => {
  const root = branchWith(
    [{ ...ENTRY_OF_A, stays: [{ code: '"utf8"', kind: "S-10" }] }],
    {
      "parts/kinds.ts": `export const kinds = ${JSON.stringify([{ ...KIND, number: "S-10" }])};\n`,
    },
  );
  assert.deepEqual(await faultsOfParts(root), [
    `${ENTRIES}: scripts/a.ts: stays: S-10 is not a kind of ${KINDS}`,
  ]);
});

test("a mutant that stays and names a kind that does not exist is named with the entry and the kind", async () => {
  assert.deepEqual(
    await faultsOf(
      [{ ...ENTRY_OF_A, stays: [{ code: '"utf8"', kind: "S-9" }] }],
      [KIND],
    ),
    [`${ENTRIES}: scripts/a.ts: stays: S-9 is not a kind of ${KINDS}`],
  );
});

const STAY = { code: '"utf8"', kind: "S-1" };

const LIST = [
  { ...ENTRY_OF_A, path: "scripts/b.ts" },
  { ...ENTRY_OF_A, stays: [STAY] },
];

test("the entry, the owners and the mutants that stay of a path of a list come from the entry of that path, and a kind from its number", () => {
  assert.equal(entryOf("scripts/a.ts", LIST), LIST[1]);
  assert.deepEqual(ownersOf("scripts/a.ts", LIST), ["scripts/a.test.ts"]);
  assert.deepEqual(staysOf("scripts/a.ts", LIST), [STAY]);
  assert.equal(kindOf("S-1", [{ ...KIND, number: "S-2" }, KIND]), KIND);
});

test("the entries of the list of a repository and the kinds given are read in their forms", async () => {
  assert.deepEqual(await listIn(branchWith([ENTRY_OF_A]), [KIND]), {
    entries: [ENTRY_OF_A],
    kinds: [KIND],
  });
});

test("a list whose entry is out of its form is refused with the file and the face", async () => {
  await assert.rejects(
    listIn(branchWith([{ ...ENTRY_OF_A, layer: "X" }]), [KIND]),
    {
      message: /^parts\/entries\/all\.ts: [\s\S]*layer/,
    },
  );
});

test("a repository without parts/entries/all.ts lists no entry", async () => {
  assert.deepEqual(await listIn(repositoryOfGitWith({}), [KIND]), {
    entries: [],
    kinds: [KIND],
  });
});

test("kinds out of their form are refused with the file of the kinds of code-checks and the field", async () => {
  await assert.rejects(
    listIn(branchWith([ENTRY_OF_A]), [{ ...KIND, mutators: [] }]),
    { message: /^code-checks\/parts\/kinds\.ts: [\s\S]*mutators/ },
  );
});

test("the numbers of the principles are those that the reader of the document gives, also for a number that holds a dot and for items that are not written as a sentence is", () => {
  const document = [
    "# Principles",
    "",
    "M-9 is named here only in a sentence.",
    "",
    "## Words",
    "",
    "- Step-2 is the second step.",
    "",
    "## M. Mutation",
    "",
    "- M-1 A mutant asks whether the test that owns the code notices it.",
    "  - M-8 is named in a list under a sentence.",
    "* M-7 is an item under a star.",
    "-  M-2 Only an outcome that a test decides is counted.",
    "- M-12 A part is run again only when what it watches changed.",
    "- M-13",
    "",
    "## 12. Records",
    "",
    "- 12-1 A record names the run that wrote it.",
    "- 2.1-1 A number may hold a dot.",
    "",
  ].join("\n");
  const numbers = principlesIn(
    repositoryOfGitWith({ "docs/principles.md": document }),
  );
  assert.deepEqual(
    numbers,
    principlesOf(document).sentences.map((sentence) => sentence.number),
  );
  assert.deepEqual(numbers, [
    "Step-2",
    "M-1",
    "M-2",
    "M-12",
    "M-13",
    "12-1",
    "2.1-1",
  ]);
});

test("without docs/principles.md there are no principles", () => {
  assert.deepEqual(principlesIn(repositoryOfGitWith({})), []);
});

test("the entry, the owners and the mutants that stay of a path that no entry names are missing, not empty", () => {
  const path = "scripts/no-such-part.ts";
  assert.equal(entryOf(path, LIST), undefined);
  assert.equal(ownersOf(path, LIST), undefined);
  assert.equal(staysOf(path, LIST), undefined);
  assert.equal(kindOf("S-99", [KIND]), undefined);
});

test("a script outside parts/ that imports a file of parts/entries/ or parts/kinds of any package is named, and a module of parts/, of node_modules/, of a copy of StrykerJS or of a submodule, or a string that names the file after other words, is not", async () => {
  const entries = pathInTheList("a-repository", "entries", "all");
  const kinds = pathInTheList("code-checks", "kinds");
  assert.deepEqual(
    await faultsOf([ENTRY_OF_A], [KIND], {
      "scripts/reads-entries.ts": `import { entries } from "${entries}";\n`,
      "lint/reads-kinds.ts": `import { kinds } from "${kinds}";\n`,
      "scripts/names-the-kinds.ts": `export const note = "the kinds stand in ${kinds}";\n`,
      "parts/read.ts": `import { entries } from "${entries}";\n`,
      "node_modules/a-package/index.ts": `import { entries } from "${entries}";\n`,
      ".stryker-tmp/sandbox/scripts/reads-entries.ts": `import { entries } from "${entries}";\n`,
      ".gitmodules":
        '[submodule "checks"]\n\tpath = checks\n\turl = ../checks.git\n',
      "checks/scripts/reads-entries.ts": `import { entries } from "${entries}";\n`,
    }),
    [
      "lint/reads-kinds.ts: imports a file of parts/ by its path; read the list through code-checks/parts/read",
      "scripts/reads-entries.ts: imports a file of parts/ by its path; read the list through code-checks/parts/read",
    ],
  );
});

test("each path of .gitmodules is a submodule, with or without spaces around its words and with a space inside it, and a path= at the end of another value is not", async () => {
  const readsTheList = `import { entries } from "${pathInTheList("a-repository", "entries", "all")}";\n`;
  assert.deepEqual(
    await faultsOf([ENTRY_OF_A], [KIND], {
      ".gitmodules": [
        '[submodule "checks"]',
        "\tpath = checks",
        "\turl = https://example.invalid/checks.git?path=elsewhere",
        '[submodule "tight"]',
        "  path=tight ",
        '[submodule "with a space"]',
        "path = with a space",
        "",
      ].join("\n"),
      "checks/reads.ts": readsTheList,
      "tight/reads.ts": readsTheList,
      "with a space/reads.ts": readsTheList,
      "elsewhere/reads.ts": readsTheList,
    }),
    [
      "elsewhere/reads.ts: imports a file of parts/ by its path; read the list through code-checks/parts/read",
    ],
  );
});

test("a code file of scripts/, lint/, hooks/ or parts/ that the branch changed in a commit, as a new file or without a commit, and that no entry names, is named, also in a folder parts/entries/ below them", async () => {
  const belowTheList = pathInTheList("lint", "entries", "foo.ts");
  const root = branchWith([ENTRY_OF_A], { "hooks/foo.ts": "" });
  writeFilesIn(root, { "scripts/foo.ts": "" });
  gitOfATestIn(root, ["add", "scripts/foo.ts"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "a change"]);
  writeFilesIn(root, {
    "lint/foo.ts": "",
    [belowTheList]: "",
    "hooks/foo.ts": "export {};\n",
    "parts/foo.ts": "",
  });
  assert.deepEqual(await faultsOfParts(root, [KIND]), [
    "hooks/foo.ts: the branch changed it, and no entry names it",
    "lint/foo.ts: the branch changed it, and no entry names it",
    `${belowTheList}: the branch changed it, and no entry names it`,
    "parts/foo.ts: the branch changed it, and no entry names it",
    "scripts/foo.ts: the branch changed it, and no entry names it",
  ]);
});

test("a code file that the branch did not change, or that it deleted, needs no entry", async () => {
  const root = branchWith([ENTRY_OF_A], {
    "scripts/bar.ts": "",
    "scripts/gone.ts": "",
  });
  rmSync(join(root, "scripts/gone.ts"));
  assert.deepEqual(await faultsOfParts(root, [KIND]), []);
});

test("a code file that the branch changed and that an entry names has no fault", async () => {
  const root = branchWith([ENTRY_OF_A]);
  writeFilesIn(root, { "scripts/a.ts": 'export const encoding = "utf-8";\n' });
  assert.deepEqual(await faultsOfParts(root, [KIND]), []);
});

test("a test file, the snapshot of a test, the list of parts/entries/, and a file outside scripts/, lint/, hooks/ and parts/ such as a script of a skill, that the branch changed need no entry", async () => {
  const root = branchWith([ENTRY_OF_A]);
  writeFilesIn(root, {
    [ENTRIES]: `export const entries = ${JSON.stringify([ENTRY_OF_A], null, 2)};\n`,
    "scripts/foo.test.ts": "",
    "scripts/foo.test.ts.snapshot": "",
    "skills/a-skill/scripts/run.ts": "",
    "measurements/foo.ts": "",
    "scripts/notes.md": "",
  });
  assert.deepEqual(await faultsOfParts(root, [KIND]), []);
});

test("without a merge base of HEAD and origin/develop the check fails with the message of git", async () => {
  const root = repositoryOfGitWith({
    ...FILES_OF_A,
    ...fileOfTheList([ENTRY_OF_A]),
  });
  gitOfATestIn(root, ["add", "-A"]);
  gitOfATestIn(root, ["commit", "-q", "-m", "the base"]);
  const faults = await faultsOfParts(root, [KIND]);
  assert.equal(faults.length, 1);
  assert.match(
    faults[0] ?? "",
    /^git merge-base HEAD origin\/develop: fatal: .*origin\/develop/,
  );
});

test("an owner that neither imports nor starts its part is named with the part", async () => {
  assert.deepEqual(
    await faultsOf([{ ...ENTRY_OF_A, owns: ["scripts/b.test.ts"] }], [KIND], {
      "scripts/b.test.ts": importOf("b"),
      "scripts/b.ts": "",
    }),
    [`${ENTRIES}: scripts/a.ts: owner scripts/b.test.ts does not reach it`],
  );
});

test("an owner that does not exist is named with the part", async () => {
  assert.deepEqual(
    await faultsOf([{ ...ENTRY_OF_A, owns: ["scripts/gone.test.ts"] }], [KIND]),
    [`${ENTRIES}: scripts/a.ts: owner scripts/gone.test.ts does not exist`],
  );
});

test("an owner that is not a test file of lint/ or scripts/ is named with the part, though it imports the part", async () => {
  assert.deepEqual(
    await faultsOf(
      [{ ...ENTRY_OF_A, owns: ["scripts/c.ts", "hooks/a.test.ts"] }],
      [KIND],
      { "scripts/c.ts": importOf("a"), "hooks/a.test.ts": importOf("a") },
    ),
    [
      `${ENTRIES}: scripts/a.ts: owner scripts/c.ts is not a test file under lint/ or scripts/`,
      `${ENTRIES}: scripts/a.ts: owner hooks/a.test.ts is not a test file under lint/ or scripts/`,
    ],
  );
});

test("a test helper without an owner has no fault", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        ENTRY_OF_A,
        { ...ENTRY_OF_A, path: "scripts/helper.ts", layer: "H", owns: [] },
      ],
      [KIND],
      { "scripts/helper.ts": "" },
    ),
    [],
  );
});

const FILES_OF_A_HOOK = {
  "hooks/reply.ts": "",
  "scripts/reply.test.ts":
    'const hook = new URL("../hooks/reply.ts", import.meta.url);\n',
};

const ENTRY_OF_A_HOOK = {
  ...ENTRY_OF_A,
  path: "hooks/reply.ts",
  layer: "E",
  owns: ["scripts/reply.test.ts"],
};

test("a file that a test starts by its path, written as logic, is named with the layer E of its file", async () => {
  assert.deepEqual(
    await faultsOf(
      [{ ...ENTRY_OF_A_HOOK, layer: "L" }],
      [KIND],
      FILES_OF_A_HOOK,
    ),
    [
      `${ENTRIES}: hooks/reply.ts: layer L, and its file is of the layer E: a test or a setting starts it by its path`,
    ],
  );
});

test("a file that a script of package.json, a command of .claude/settings.json or one of hooks/hooks.json starts is of the layer E, though no owner starts it and a hook beside the command has none", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        programEntryOf("hooks/start.ts"),
        programEntryOf("hooks/stop.ts"),
        programEntryOf("scripts/run.ts"),
      ],
      [KIND],
      {
        "package.json": JSON.stringify({
          ...MANIFEST,
          scripts: { run: "node scripts/run.ts --quiet" },
        }),
        ".claude/settings.json": JSON.stringify(
          settingThatStarts("$CLAUDE_PROJECT_DIR/hooks/stop.ts"),
        ),
        "hooks/hooks.json": JSON.stringify(
          settingThatStarts(
            ["$", "{CLAUDE_PLUGIN_ROOT}/hooks/start.ts"].join(""),
          ),
        ),
        "scripts/run.ts": "",
        "hooks/stop.ts": "",
        "hooks/start.ts": "",
      },
    ),
    ["hooks/start.ts", "hooks/stop.ts", "scripts/run.ts"].map(
      (path) =>
        `${ENTRIES}: ${path}: a program entry, and no owner starts it by its path`,
    ),
  );
});

test("a command that puts more than one space between node and the path starts the file", async () => {
  assert.deepEqual(
    await faultsOf([programEntryOf("scripts/run.ts")], [KIND], {
      "package.json": JSON.stringify({
        ...MANIFEST,
        scripts: { run: "node  scripts/run.ts" },
      }),
      "scripts/run.ts": "",
    }),
    [
      `${ENTRIES}: scripts/run.ts: a program entry, and no owner starts it by its path`,
    ],
  );
});

test("a file that no test and no setting starts, written as a program entry, is named with its layer", async () => {
  assert.deepEqual(await faultsOf([{ ...ENTRY_OF_A, layer: "E" }], [KIND]), [
    `${ENTRIES}: scripts/a.ts: layer E, and no test or setting starts its file by its path`,
    `${ENTRIES}: scripts/a.ts: a program entry, and no owner starts it by its path`,
  ]);
});

test("a program entry whose only owner imports a module that the program imports is named", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        ENTRY_OF_A,
        {
          ...ENTRY_OF_A,
          path: "scripts/run.ts",
          layer: "E",
          owns: ["scripts/a.test.ts"],
        },
      ],
      [KIND],
      {
        "package.json": JSON.stringify({
          ...MANIFEST,
          scripts: { run: "node scripts/run.ts" },
        }),
        "scripts/run.ts": importOf("a"),
      },
    ),
    [
      `${ENTRIES}: scripts/run.ts: owner scripts/a.test.ts does not reach it`,
      `${ENTRIES}: scripts/run.ts: a program entry, and no owner starts it by its path`,
    ],
  );
});

test("a program entry that its owner starts by its path has no fault", async () => {
  assert.deepEqual(
    await faultsOf([ENTRY_OF_A_HOOK], [KIND], FILES_OF_A_HOOK),
    [],
  );
});

test("a mutant that stays without its code is named with the entry", async () => {
  const faults = await faultsOf(
    [{ ...ENTRY_OF_A, stays: [{ kind: "S-1" }] }],
    [KIND],
  );
  assert.deepEqual(headsOf(faults), [`${ENTRIES}: scripts/a.ts: stays: 0`]);
  assert.match(faults[0] ?? "", /: code: /);
});

test("a mutant that stays at code that the file no longer holds is named with the entry and the code", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        {
          ...ENTRY_OF_A,
          stays: [{ code: "rowsOf(root, capability) ?? []", kind: "S-1" }],
        },
      ],
      [KIND],
    ),
    [
      `${ENTRIES}: scripts/a.ts: stays at "rowsOf(root, capability) ?? []": the file does not hold it`,
    ],
  );
});

test("a mutant that stays at code that stands at three places is named with the entry, the code and the count of its places, and code that stands once is not", async () => {
  assert.deepEqual(
    await faultsOf(
      [
        {
          ...ENTRY_OF_A,
          stays: [
            { code: '"utf8"', kind: "S-1" },
            { code: 'readFileSync(file, "utf8")', kind: "S-1" },
          ],
        },
      ],
      [KIND],
      {
        "scripts/a.ts": [
          'export const encoding = "utf8";',
          'readFileSync(file, "utf8");',
          'readFileSync(other, "utf8");',
          "",
        ].join("\n"),
      },
    ),
    [
      `${ENTRIES}: scripts/a.ts: stays at "\\"utf8\\"": the file holds it at 3 places`,
    ],
  );
});

test("a number of a principle that docs/principles.md does not give is named with the entry or the kind", async () => {
  assert.deepEqual(
    await faultsOf(
      [{ ...ENTRY_OF_A, from: ["M-1", "M-9"] }],
      [{ ...KIND, from: ["M-2", "M-9"] }],
      {
        "docs/principles.md": [
          "# Principles",
          "",
          "M-9 is named here only in a sentence.",
          "",
          "## M. Mutation",
          "",
          "- M-1 A mutant asks whether the test that owns the code notices it.",
          "- M-2 Only an outcome that a test decides is counted.",
          "",
        ].join("\n"),
      },
    ),
    [
      `${ENTRIES}: scripts/a.ts: M-9 is not a principle of docs/principles.md`,
      `${KINDS}: kind S-1: M-9 is not a principle of docs/principles.md`,
    ],
  );
});

test("without docs/principles.md every number of a principle is named", async () => {
  assert.deepEqual(await faultsOf([{ ...ENTRY_OF_A, from: ["M-1"] }], [KIND]), [
    `${ENTRIES}: scripts/a.ts: M-1 is not a principle of docs/principles.md`,
  ]);
});

function faultsOfAListOf(paths: string[]) {
  return faultsOf(
    paths.map((path) => ({ ...ENTRY_OF_A, path, owns: [] })),
    [KIND],
    Object.fromEntries(paths.map((path) => [path, ""])),
  );
}

function pathsNamedIn(faults: string[]) {
  return faults.map((fault) => fault.split(": ")[1]);
}

function goesRightAfter(path: string, above: string) {
  return `${ENTRIES}: ${path}: out of the order of the paths; it goes right after ${above}`;
}

function goesFirst(path: string, below: string) {
  return `${ENTRIES}: ${path}: out of the order of the paths; it goes first, before ${below}`;
}

test("an entry above an entry of a smaller path is out of the order of the paths", async () => {
  assert.deepEqual(await faultsOfAListOf(["scripts/b.ts", "scripts/a.ts"]), [
    goesFirst("scripts/a.ts", "scripts/b.ts"),
  ]);
});

test("paths that differ in the case of a letter, in a separator or in the digits of a number, in the order of their code units, have no fault of the order", async () => {
  assert.deepEqual(
    await faultsOfAListOf([
      "lint/Z.ts",
      "lint/a-b.ts",
      "lint/a.ts",
      "lint/a/b.ts",
      "lint/a10.ts",
      "lint/a2.ts",
    ]),
    [],
  );
});

test("two entries of one path next to each other have no fault of the order", async () => {
  const faults = await faultsOfAListOf(["scripts/a.ts", "scripts/a.ts"]);
  assert.deepEqual(
    faults.filter((fault) => fault.includes("out of the order of the paths")),
    [],
  );
});

test("of an entry at the top of a list in order, that entry alone is named as out of the order", async () => {
  assert.deepEqual(
    pathsNamedIn(
      await faultsOfAListOf([
        "scripts/d.ts",
        "scripts/a.ts",
        "scripts/b.ts",
        "scripts/c.ts",
      ]),
    ),
    ["scripts/d.ts"],
  );
});

test("of the two smallest paths at the bottom of the list, the smaller one last, both are named, the smaller first", async () => {
  assert.deepEqual(
    pathsNamedIn(
      await faultsOfAListOf([
        "scripts/c.ts",
        "scripts/d.ts",
        "scripts/e.ts",
        "scripts/b.ts",
        "scripts/a.ts",
      ]),
    ),
    ["scripts/a.ts", "scripts/b.ts"],
  );
});

test("of two entries added at the end, where two entries above them could move in their place, the two added alone are named", async () => {
  assert.deepEqual(
    pathsNamedIn(
      await faultsOfAListOf([
        "scripts/a.ts",
        "scripts/d.ts",
        "scripts/e.ts",
        "scripts/b.ts",
        "scripts/c.ts",
      ]),
    ),
    ["scripts/b.ts", "scripts/c.ts"],
  );
});

test("an entry added below its place goes right after the entry of the greatest path that comes before its own", async () => {
  assert.deepEqual(
    await faultsOfAListOf([
      "scripts/a.ts",
      "scripts/c.ts",
      "scripts/d.ts",
      "scripts/b.ts",
    ]),
    [goesRightAfter("scripts/b.ts", "scripts/a.ts")],
  );
});

test("an entry goes right after the entry of the greatest path that comes before its own, though that entry moves", async () => {
  assert.deepEqual(
    await faultsOfAListOf([
      "scripts/z.ts",
      "scripts/y.ts",
      "scripts/a.ts",
      "scripts/b.ts",
    ]),
    [
      goesRightAfter("scripts/y.ts", "scripts/b.ts"),
      goesRightAfter("scripts/z.ts", "scripts/y.ts"),
    ],
  );
});

test("an entry whose path comes first goes first, before the entry of the smallest other path", async () => {
  assert.deepEqual(
    await faultsOfAListOf(["scripts/b.ts", "scripts/c.ts", "scripts/a.ts"]),
    [goesFirst("scripts/a.ts", "scripts/b.ts")],
  );
});

test("an entry that goes first goes before the entry of the smallest other path, though that entry moves", async () => {
  assert.deepEqual(
    await faultsOfAListOf([
      "scripts/c.ts",
      "scripts/d.ts",
      "scripts/e.ts",
      "scripts/b.ts",
      "scripts/a.ts",
    ]),
    [
      goesFirst("scripts/a.ts", "scripts/b.ts"),
      goesRightAfter("scripts/b.ts", "scripts/a.ts"),
    ],
  );
});
