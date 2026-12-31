import assert from "node:assert/strict";
import { test } from "node:test";

import {
  faultsOfTheCalls,
  faultsOfTheCallsAddedToBefore,
  faultsOfTheRoutes,
} from "code-checks/scripts/faults-of-calls";
import type { CallsOfAServer } from "code-checks/scripts/file-of-calls";
import {
  methodsIn,
  routeOfTheFile,
} from "code-checks/scripts/routes-of-servers";

const TEST_THAT_COMPARES = "apps/web/calls.test.ts";

const NO_LISTS = { guide: [], before: [], caller: {} };

function routeWith(file: string, exported: string) {
  const route = routeOfTheFile(file);
  assert.ok(route);
  return { ...route, methods: methodsIn(`export { ${exported} };\n`) };
}

const WORKS = routeWith("apps/web/app/works/route.ts", "a as GET, a as POST");

const NOTE = routeWith("apps/web/app/note/route.ts", "a as PUT");

const EVERY_PATH = routeWith("apps/web/app/api/[...path]/route.ts", "a as GET");

function faultsOf(lists: Partial<CallsOfAServer>, routes = [WORKS]) {
  return faultsOfTheCalls(
    { "apps/web": { ...NO_LISTS, ...lists } },
    routes,
    new Set([TEST_THAT_COMPARES]),
  );
}

test("calls that stand in one list each, whichever of the three, have no fault", () => {
  assert.deepEqual(
    [
      faultsOf({ guide: ["GET /works"], before: ["POST /works"] }),
      faultsOf({ guide: ["GET /works"], caller: { "POST /works": "GitHub" } }),
    ],
    [[], []],
  );
});

test("a call of a route that no list has is named", () => {
  assert.deepEqual(faultsOf({ guide: ["GET /works"] }), [
    'apps/web: POST /works: no list has this call: write it into "guide", or into "caller" with who sets its form',
  ]);
});

test("a line of each list that no route answers is named", () => {
  assert.deepEqual(
    faultsOf({
      guide: ["GET /works", "GET /a"],
      before: ["POST /works", "GET /b"],
      caller: { "GET /c": "GitHub" },
    }),
    ["/a", "/b", "/c"].map(
      (path) =>
        `apps/web: GET ${path}: no route answers it: take the line out` as const,
    ),
  );
});

test("a line that stands twice in one list or in guide and in caller is named once", () => {
  assert.deepEqual(
    faultsOf({
      guide: ["GET /works", "GET /works", "POST /works"],
      caller: { "POST /works": "GitHub" },
    }),
    [
      "apps/web: GET /works: it stands twice: keep one line",
      "apps/web: POST /works: it stands twice: keep one line",
    ],
  );
});

test("a line that is no call is named as such, also in a server with a route that takes every path", () => {
  const lines = ["HEAD /works", "GET works", "/works", "GET /works "];
  assert.deepEqual(
    faultsOf({ guide: lines, comparedBy: TEST_THAT_COMPARES }, [EVERY_PATH]),
    lines.map(
      (line) =>
        `apps/web: ${line}: this line is no call: write GET, POST, PUT, PATCH, DELETE with a space and a path after it` as const,
    ),
  );
});

test("a server without a key and a key without a server are named, in the order of their names", () => {
  assert.deepEqual(
    faultsOfTheCalls({ "apps/old": NO_LISTS }, [WORKS], new Set()),
    [
      "apps/old: no route of this server is there: take its key out of calls.json",
      'apps/web: calls.json has no key for this server: add it with "guide", "before" and "caller"',
    ],
  );
});

test("a line of guide that breaks the form is named with its fault, and a line of another list is not read for it", () => {
  const faults = [
    faultsOf({ guide: ["PUT /note"] }, [NOTE]),
    faultsOf({ before: ["PUT /note"] }, [NOTE]),
    faultsOf({ caller: { "PUT /note": "GitHub" } }, [NOTE]),
  ];
  assert.match(
    faults[0]?.join("\n") ?? "",
    /^apps\/web: PUT \/note: PUT changes one thing.*$/,
  );
  assert.deepEqual(faults.slice(1), [[], []]);
});

test("a PUT of guide at a fixed part is one of one thing when a GET of another list or of a route that takes every path answers it", () => {
  const calls = { guide: ["PUT /note"], before: ["GET /note"] };
  assert.deepEqual(
    [
      faultsOf(calls, [
        routeWith("apps/web/app/note/route.ts", "a as PUT, a as GET"),
      ]),
      faultsOf({ ...calls, comparedBy: TEST_THAT_COMPARES }, [EVERY_PATH]),
    ],
    [[], []],
  );
});

test("a GET of another server does not make a fixed part one thing of this server", () => {
  const faults = faultsOfTheCalls(
    {
      "apps/web": { ...NO_LISTS, guide: ["PUT /note"] },
      "servers/notes": { ...NO_LISTS, guide: ["GET /note"] },
    },
    [NOTE, routeWith("servers/notes/app/note/route.ts", "a as GET")],
    new Set(),
  );
  assert.equal(faults.length, 1);
  assert.match(
    faults[0] ?? "",
    /^apps\/web: PUT \/note: PUT changes one thing, and no GET of this server/,
  );
});

test("a reason of caller that is empty or white space is named", () => {
  for (const reason of ["", " \n"]) {
    assert.deepEqual(
      faultsOf({ guide: ["GET /works"], caller: { "POST /works": reason } }),
      [
        "apps/web: POST /works: its reason is empty: write who sets its form and why",
      ],
    );
  }
});

test("a server with a route that takes every path needs comparedBy with a file that is there, and another server has none", () => {
  assert.deepEqual(
    [
      faultsOf({ comparedBy: TEST_THAT_COMPARES }, [EVERY_PATH]),
      faultsOf({}, [EVERY_PATH]),
      faultsOf({ comparedBy: "apps/web/gone.test.ts" }, [EVERY_PATH]),
      faultsOf(
        {
          guide: ["GET /works", "POST /works"],
          comparedBy: TEST_THAT_COMPARES,
        },
        [WORKS],
      ),
    ],
    [
      [],
      [
        'apps/web: apps/web/app/api/[...path]/route.ts: the calls of this route cannot be read: name in "comparedBy" the test that compares them with calls.json',
      ],
      [
        "apps/web: comparedBy: apps/web/gone.test.ts is not there: name the test that compares the calls with calls.json",
      ],
      [
        'apps/web: comparedBy: the calls of each route of this server are read: take "comparedBy" out',
      ],
    ],
  );
});

test("beside a route that takes every path a line of each list without a route is no fault, and a call of another route without a line is one", () => {
  assert.deepEqual(
    faultsOf(
      {
        guide: ["GET /works", "GET /api/notes"],
        before: ["PUT /api/start"],
        caller: { "POST /api/hooks": "GitHub" },
        comparedBy: TEST_THAT_COMPARES,
      },
      [WORKS, EVERY_PATH],
    ),
    [
      'apps/web: POST /works: no list has this call: write it into "guide", or into "caller" with who sets its form',
    ],
  );
});

test("a route from which no method can be read is named with its file, and one that takes every path is not", () => {
  assert.deepEqual(
    faultsOfTheRoutes([
      { ...WORKS, methods: [] },
      { ...EVERY_PATH, methods: [] },
      routeWith("apps/web/app/note/route.ts", "a as OPTIONS"),
    ]),
    [
      'apps/web: apps/web/app/works/route.ts: no method can be read from its exports: export each as "export const GET", "export function GET", "export async function GET" or "export { answer as GET }"',
    ],
  );
});

const START = "POST /works/[identifier]/start";

const START_OF_A_WORK = "POST /works/[work]/start";

function faultsOfTheBefore(beforeByServer: Record<string, string[]>) {
  return faultsOfTheCallsAddedToBefore(
    Object.fromEntries(
      Object.entries(beforeByServer).map(([server, before]) => [
        server,
        { ...NO_LISTS, before },
      ]),
    ),
    { "apps/web": { before: [START, "GET /gone"] } },
    "origin/develop",
  );
}

function standsTooOften(server: string, call: string) {
  return `${server}: ${call}: "before" of all servers has this call more often than where this branch left origin/develop, and that list only gets shorter: bring the call to the guide` as const;
}

test("a line of before that no server had in before at the base is named: another path, another method and a fixed part in the place of one that varies", () => {
  const added = [
    "POST /works/[identifier]/stop",
    "PUT /works/[identifier]/start",
    "POST /works/one/start",
  ];
  assert.deepEqual(
    faultsOfTheBefore({ "apps/web": [START, ...added] }),
    added.map((call) => standsTooOften("apps/web", call)),
  );
});

test("a line of before is no new one after it moved to another server or a part that varies in it got another name", () => {
  assert.deepEqual(
    [
      faultsOfTheBefore({ "apps/web": [], "apps/renamed": [START] }),
      faultsOfTheBefore({ "apps/web": [START_OF_A_WORK] }),
    ],
    [[], []],
  );
});

test("a copy of a line of before is named at each server that did not have it at the base, while the first server still has it", () => {
  assert.deepEqual(
    faultsOfTheBefore({
      "apps/copy": [START_OF_A_WORK],
      "apps/web": [START],
      "servers/copy": [START],
    }),
    [
      standsTooOften("apps/copy", START_OF_A_WORK),
      standsTooOften("servers/copy", START),
    ],
  );
});

test("a copy of a line of before in the server that had it at the base is named with the line that it copies", () => {
  assert.deepEqual(
    faultsOfTheBefore({ "apps/web": [START, START_OF_A_WORK] }),
    [
      standsTooOften("apps/web", START),
      standsTooOften("apps/web", START_OF_A_WORK),
    ],
  );
});

test("comparedBy names a test below the folder of its server, and another file that is there is named", () => {
  const tests = ["apps/web/a.test.ts", "apps/web/src/b.test.tsx"];
  const others = [
    "apps/web/package.json",
    "apps/web/test.ts",
    "apps/website/a.test.ts",
    "a.test.ts",
  ];
  assert.deepEqual(
    [...tests, ...others].flatMap((comparedBy) =>
      faultsOfTheCalls(
        { "apps/web": { ...NO_LISTS, comparedBy } },
        [EVERY_PATH],
        new Set([...tests, ...others]),
      ),
    ),
    others.map(
      (file) =>
        `apps/web: comparedBy: ${file} is no test of this server: name a file below its folder that ends with .test.ts or .test.tsx and compares the calls with calls.json` as const,
    ),
  );
});

test("comparedBy of a server at the root names a test of any folder", () => {
  assert.deepEqual(
    faultsOfTheCalls(
      { ".": { ...NO_LISTS, comparedBy: "src/a.test.ts" } },
      [routeWith("src/app/[...path]/route.ts", "a as GET")],
      new Set(["src/a.test.ts"]),
    ),
    [],
  );
});
