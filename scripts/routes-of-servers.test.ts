import assert from "node:assert/strict";
import { test } from "node:test";

import {
  callsOf,
  methodsIn,
  routeOfTheFile,
} from "code-checks/scripts/routes-of-servers";

function placeOf(file: string) {
  const route = routeOfTheFile(file);
  return route && [route.server, route.path];
}

function callsOfTheFile(file: string, text: string) {
  const route = routeOfTheFile(file);
  assert.ok(route);
  return callsOf({ ...route, methods: methodsIn(text) });
}

test("a route belongs to the folder that holds app or src/app, and its path is its folder below app", () => {
  assert.deepEqual(
    [
      "apps/web/src/app/works/route.ts",
      "servers/central/app/works/route.tsx",
      "src/app/works/route.ts",
      "app/works/route.ts",
      "apps/web/app/route.ts",
    ].map(placeOf),
    [
      ["apps/web", "/works"],
      ["servers/central", "/works"],
      [".", "/works"],
      [".", "/works"],
      ["apps/web", "/"],
    ],
  );
});

test("a path has no group in round brackets and keeps a part that varies as it is written", () => {
  assert.deepEqual(
    placeOf("apps/web/app/(subjects)/works/(one)/[identifier]/route.ts"),
    ["apps/web", "/works/[identifier]"],
  );
});

test("a file of another name, one that is not below app and one below node_modules are no routes", () => {
  assert.deepEqual(
    [
      "apps/web/app/works/page.tsx",
      "apps/web/app/works/route.test.ts",
      "apps/web/app/works/my-route.ts",
      "apps/web/src/works/route.ts",
      "apps/web/myapp/works/route.ts",
      "apps/web/node_modules/next/app/works/route.ts",
    ].map(placeOf),
    [undefined, undefined, undefined, undefined, undefined, undefined],
  );
});

test("a method is read from each of the four ways to export it", () => {
  assert.deepEqual(
    [
      "export const GET = answerToAList;\n",
      "export function PUT(request: Request) {}\n",
      "export async function PATCH() {}\n",
      "export { answer as DELETE };\n",
      "export {\n  answer as GET,\n  answer as HEAD,\n  POST,\n};\n",
    ].map(methodsIn),
    [["GET"], ["PUT"], ["PATCH"], ["DELETE"], ["GET", "POST", "HEAD"]],
  );
});

test("a name that is no method, a method that is not exported and one that is exported under another name are not read", () => {
  assert.deepEqual(
    methodsIn(
      [
        "export const maxDuration = 300;",
        "const GET = answer;",
        "async function POST() {}",
        "export { PUT as answer };",
        "export const PATCHES = [];",
        'import { DELETE } from "x";',
        "",
      ].join("\n"),
    ),
    [],
  );
});

test("the calls of a route are its methods with its path, without HEAD and OPTIONS", () => {
  assert.deepEqual(
    callsOfTheFile(
      "apps/web/app/works/route.ts",
      "export {\n  a as OPTIONS,\n  a as POST,\n  a as HEAD,\n  a as GET,\n};\n",
    ),
    ["GET /works", "POST /works"],
  );
});

test("a route that takes every path has no calls that can be read, in each of its two forms", () => {
  assert.deepEqual(
    ["[...path]", "[[...path]]"].map((part) =>
      callsOfTheFile(
        `apps/web/app/api/${part}/route.ts`,
        "export const GET = answer;\n",
      ),
    ),
    [[], []],
  );
});
