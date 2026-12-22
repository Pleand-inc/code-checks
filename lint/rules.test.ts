import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  outputOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";
import { plain } from "code-checks/values/kind";

const settingsOfCodeChecks = fileURLToPath(
  new URL("../oxlintrc.json", import.meta.url),
);

const sampleFolder = mkdtempSync(join(tmpdir(), "code-checks-rules-"));

const settingsWithoutTheRulesOfTheNumbers = join(
  sampleFolder,
  "without-the-rules-of-the-numbers.json",
);
writeFileSync(
  settingsWithoutTheRulesOfTheNumbers,
  JSON.stringify({
    extends: [settingsOfCodeChecks],
    rules: {
      "code-checks/no-bare-number": "off",
      "code-checks/no-schema-of-a-bare-number": "off",
    },
  }),
);

const samples = [
  {
    rule: "code-checks(no-comments)",
    file: "comments.ts",
    passes: [
      "#!/usr/bin/env node",
      '"use client";',
      '/// <reference types="node" />',
      "// @ts-check",
      "// @ts-nocheck",
      "// @ts-expect-error",
      "export const first = 1;",
      "// @ts-ignore",
      "export const second = 2;",
      "//@ts-ignore",
      "export const fifth = 5;",
      '///<reference types="node" />',
      "/* oxlint-disable no-console */",
      "/* oxlint-enable no-console */",
      "/*oxlint-disable no-console*/",
      "/*oxlint-enable no-console*/",
      "// oxlint-disable-next-line no-console",
      "export const third = 3; // oxlint-disable-line no-console",
      'export const marker = "// text inside a string is not a comment";',
    ],
    reported: [
      "// an explanation for a person",
      "/* a block explanation */",
      "/** a docblock about what a function does */",
      "export const fourth = 4; // an explanation at the end of a line",
      "// TODO fix this later",
      "// ts-expect-error without the @ sign",
      "// eslint-disable-next-line no-console",
      "/** @type {string} is read by no tool in a TypeScript file */",
      "/** @param {string} name is not the @type an editor reads */",
      '// a line that names /// <reference types="node" /> after its start',
      "// a line that names @ts-ignore after its start",
      "// a line that names oxlint-disable after its start",
    ],
  },
  {
    rule: "code-checks(no-comments)",
    file: "comments.mts",
    passes: [],
    reported: ["/** @type {string} is read by no tool in a module file */"],
  },
  {
    rule: "code-checks(no-comments)",
    file: "comments.cts",
    passes: [],
    reported: ["/** @type {string} is read by no tool in a CommonJS file */"],
  },
  {
    rule: "code-checks(no-comments)",
    file: "comments.ts.js",
    passes: [
      "/** @type {string} */",
      'export const name = "a JavaScript file whose name holds .ts";',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-comments)",
    file: "comments.js",
    passes: [
      '/** @type {import("next").NextConfig} */',
      "export const nextConfig = {};",
      "/**@type {string} */",
      'export const name = "next";',
    ],
    reported: [
      "// an explanation in a JavaScript file",
      "/* a block that names * @type {string} after its start */",
    ],
  },
  {
    rule: "code-checks(no-return-type)",
    file: "return-types.ts",
    passes: [
      "export function add(left: number, right: number) { return left + right; }",
      'export function isText(value: unknown): value is string { return typeof value === "string"; }',
      'export const isCount = (value: unknown): value is number => typeof value === "number";',
      'export function assertText(value: unknown): asserts value is string { if (typeof value !== "string") throw new TypeError("not text"); }',
      "export type Reader = (path: string) => Promise<string>;",
      "export interface Store { read(key: string): string }",
      "export declare function parse(text: string): unknown;",
      "export function pick(value: string): string;",
      "export function pick(value: unknown) { return value; }",
    ],
    reported: [
      "export function double(value: number): number { return value * 2; }",
      "export const triple = (value: number): number => value * 3;",
      "export const half = function (value: number): number { return value / 2; };",
      "export const shape = { area(side: number): number { return side * side; } };",
      "export class Counter { next(current: number): number { return current + 1; } }",
      'export async function load(): Promise<string> { return "x"; }',
    ],
  },
  {
    rule: "code-checks(no-initialized-variable-type)",
    file: "variable-types.ts",
    passes: [
      "let cached: string | undefined;",
      "export declare const version: string;",
      'export const tabs = ["menus", "memo"] as const;',
      "export const limits = { max: 3 } satisfies Record<string, number>;",
      'export function greet(name: string, mark: string = "!") { return name + mark; }',
      "for (const tab of tabs) cached = tab;",
      "export const current = cached;",
    ],
    reported: [
      "export const count: number = 1;",
      'export let label: string = "a";',
      "export const chunks: Buffer[] = [];",
      "export const { max }: { max: number } = limits;",
    ],
  },
  {
    rule: "code-checks(no-intersection-type)",
    file: "intersection-types.ts",
    passes: [
      "export interface Named { name: string }",
      "export interface Aged { age: number }",
      "export interface Person extends Named, Aged {}",
      "export type NamedOrAged = Named | Aged;",
      "export const bits = 1 & 3;",
    ],
    reported: [
      "export type PersonAlias = Named & Aged;",
      "export function nameOf(person: Named & Aged) { return person.name; }",
      'export type RecipeId = string & { brand: "recipe" };',
    ],
  },
  {
    rule: "code-checks(no-environment-of-its-own)",
    file: "starts-a-process.test.ts",
    passes: [
      'import { exec, execFile, execFileSync, execSync, fork, spawn, spawnSync, spawnSync as run } from "node:child_process";',
      'import * as childProcess from "node:child_process";',
      'import { spawnSync as spawnOfAnotherModule } from "a-module-of-processes";',
      'spawnSync(process.execPath, ["a"], { env: { ...process.env, PATH: "x", NODE_TEST_CONTEXT: undefined } });',
      'const options = { env: { PATH: "x" } }; spawnSync(process.execPath, ["a"], options);',
      'JSON.stringify({ env: { PATH: "x" } });',
      'spawnSync(process.execPath, ["a"], { cwd: "x" });',
      'spawnSync(process.execPath, ["a"], { [name]: {} });',
      'spawnOfAnotherModule("a", [], { env: {} });',
      'childProcess.spawnSync("a", [], { cwd: "x", env: process.env });',
      'import { spawn as spawnOfTheOldName } from "child_process";',
      'import { ChildProcess as notAStarter } from "node:child_process";',
      'notAStarter("a", [], { env: {} });',
      'spawnSync("a", [], { [nameOfTheOption]: {} });',
      'spawnSync("a", [], { [env]: {} });',
      'makeAStarter()("a", [], { env: {} });',
      'class Holder { #spawnSync = makeAStarter(); start() { childProcess.#spawnSync("a", [], { env: {} }); } }',
    ],
    reported: [
      'spawnSync(process.execPath, ["a"], { env: { PATH: "x" } });',
      'spawn("a", [], { env: { ...environmentOfTheCase } });',
      'spawn("a", [], { env: { ...{ PATH: process.env.PATH } } });',
      'spawnSync("a", [], { env: { ...process.env, __STRYKER_ACTIVE_MUTANT__: undefined } });',
      'spawnSync("a", [], { env: { ...process.env, "__STRYKER_ACTIVE_MUTANT__": undefined } });',
      'exec("a", { env: {} });',
      'execSync("a", { env: {} });',
      'execFile("a", [], { env: {} });',
      'execFileSync("a", [], { env: {} });',
      'fork("a", [], { env: {} });',
      'run("a", [], { env: {} });',
      'childProcess.spawnSync("a", [], { env: {} });',
      'spawn("a", { env: { PATH: "x" } });',
      'fork("a", { env: {} });',
      'spawnOfTheOldName("a", [], { env: {} });',
      'spawnSync("a", [], { env: { ...environmentOfTheCase.env } });',
      'spawnSync("a", [], { env: { ...process.argv } });',
      'spawnSync("a", [], { ...optionsOfTheCase, env: {} });',
      'spawnSync("a", [], { ["env"]: {} });',
      'spawnSync("a", [], { env: { ...process.env, ["__STRYKER_ACTIVE_MUTANT__"]: undefined } });',
      'spawnSync("a", [], { env: { PATH: "x" } satisfies NodeJS.ProcessEnv });',
      'spawnSync("a", [], { env: { PATH: "x" } as const });',
      'spawnSync("a", [], { env: ({ PATH: "x" } as const) satisfies object });',
      'class Kept { #env = {}; start() { spawnSync("a", [], { env: { ...process.#env } }); } }',
    ],
  },
  {
    rule: "code-checks(no-environment-of-its-own)",
    file: "starts-a-process.test.tsx",
    passes: [
      'import { spawnSync } from "node:child_process";',
      'spawnSync("a", [], { env: {} });',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-environment-of-its-own)",
    file: "starts-a-process.ts",
    passes: [
      'import { spawnSync } from "node:child_process";',
      'spawnSync("a", [], { env: {} });',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-pnpm-in-a-test)",
    file: "starts-pnpm.test.ts",
    passes: [
      'import { exec, execFile, execFileSync, execSync, execSync as runLine, fork, spawn, spawnSync as runSync } from "node:child_process";',
      'import * as childProcess from "node:child_process";',
      'import { spawnSync as spawnOfAnotherModule } from "a-module-of-processes";',
      'runSync("node_modules/.bin/tsrs", ["--version"]);',
      'runSync(process.execPath, ["script.ts"]);',
      'runSync("pnpm-stand-in");',
      'runSync("my-pnpm");',
      "runSync();",
      "execSync();",
      "runSync(5);",
      "runSync(`pnpm${suffixOfTheCase}`);",
      'runSync("sh");',
      'runSync("sh", wordsOfTheCase);',
      'runSync("sh", ["pnpm install"]);',
      'runSync("sh", ["-e", "pnpm install"]);',
      'runSync("sh", ["-c"]);',
      'runSync("fish", ["-c", "pnpm install"]);',
      'runSync("shellcheck", ["-c", "pnpm install"]);',
      'runSync("sh", ["x-c", "pnpm install"]);',
      'runSync("sh", ["-c1", "pnpm install"]);',
      'execSync("pnpm install" - 1);',
      "execSync(`${toolOfTheCase} install`);",
      'execSync("echo " + "pnpm");',
      'runSync("sh", [, "-c"]);',
      'runSync("sh", ["script.sh", "pnpm install"]);',
      'runSync("node", ["-c", "pnpm install"]);',
      'execSync("echo pnpm");',
      'execSync("pnpmx run");',
      'fork("pnpm");',
      'spawnOfAnotherModule("pnpm", ["install"]);',
      'runSync(commandOfTheCase, ["install"]);',
      "execSync(/pnpm /);",
    ],
    reported: [
      'runSync("pnpm", ["exec", "tsrs", "--version"]);',
      'runSync("/opt/homebrew/bin/pnpm", ["install"]);',
      'spawn("pnpm", ["install"]);',
      'execFile("pnpm", ["install"]);',
      'execFileSync("pnpm", ["install"]);',
      'childProcess.spawnSync("pnpm", ["install"]);',
      "runSync(`pnpm`, [`install`]);",
      'execSync("pnpm run typecheck");',
      'execSync("pnpm");',
      'execSync("pnpm&&ls");',
      'execSync("ls & pnpm install");',
      'execSync("ls\\npnpm install");',
      'execSync("CI=1 pnpm install");',
      'execSync("NODE_ENV=test pnpm install");',
      'execSync("CI=1  pnpm install");',
      'runSync("sh", ["-ce", "pnpm install"]);',
      'execSync("pn" + "pm install");',
      'execSync("/opt/homebrew/bin/pnpm install");',
      'runSync("bash", ["-lc", "pnpm install"]);',
      'runSync("/bin/sh", ["-c", "pnpm install"]);',
      "execSync(`pnpm install --dir ${folderOfTheCase}`);",
      'execSync("pnpm install --dir " + folderOfTheCase);',
      'runSync("sh", ["-c", `pnpm install ${folderOfTheCase}`]);',
      'runSync("sh", [...optionsOfTheCase, "-c", "pnpm install"]);',
      'exec("pnpm run typecheck");',
      'runLine("pnpm install");',
      'childProcess.execSync("pnpm install");',
      'execSync("cd fixture && pnpm install");',
      'execSync("true; pnpm install");',
      'execSync("false || pnpm install");',
      'execSync("ls | pnpm exec tsrs");',
      'runSync("sh", ["-c", "pnpm exec tsrs --version"]);',
      'runSync("bash", ["-c", "cd fixture && pnpm install"]);',
      'execFileSync("zsh", ["-c", "pnpm install"]);',
    ],
  },
  {
    rule: "code-checks(no-pnpm-in-a-test)",
    file: "starts-pnpm.ts",
    passes: [
      'import { execSync, spawnSync } from "node:child_process";',
      'spawnSync("pnpm", ["install"]);',
      'execSync("pnpm install");',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "object-types-of-one-text.ts",
    passes: ["export type Counted = { sessions: number };"],
    reported: [
      "export function sessionsOf(totals: { sessions: number }) { return totals.sessions; }",
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "schemas-of-one-text.ts",
    passes: [
      'import * as z from "zod";',
      "export const line = z.looseObject({ type: z.string() });",
      "export const row = z.object({ type: z.string() });",
      "export const entry = z.strictObject({ type: z.string() });",
      "export const empty = z.object({});",
    ],
    reported: [
      "export const part = z.looseObject({ type: z.string() });",
      "export const cell = z.object({ type: z.string() });",
      "export const item = z.strictObject({ type: z.string() });",
      "export const alsoEmpty = z.object({});",
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "bodies-of-interfaces.ts",
    passes: [
      "export interface Counted { sessions: number }",
      "export interface Timed { seconds: number }",
    ],
    reported: [
      "export interface CountedAgain { sessions: number }",
      "export type TimedAgain = { seconds: number };",
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "shapes-of-different-texts.ts",
    passes: [
      'import * as z from "zod";',
      "export type Counted = { sessions: number };",
      "export type Timed = { seconds: number };",
      "export const counted = z.object({ sessions: z.number() });",
      "export const timed = z.object({ seconds: z.number() });",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "an-object-type-in-three-places.ts",
    passes: ["export type First = { sessions: number };"],
    reported: [
      "export type Second = { sessions: number };",
      "export type Third = { sessions: number };",
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "shapes-with-other-white-space.ts",
    passes: [
      'import * as z from "zod";',
      "export type Counted = {",
      "  sessions: number",
      "};",
      "export const counted = z",
      "  .object({",
      "    sessions: z.number()",
      "  });",
    ],
    reported: [
      "export type CountedAgain = { sessions: number };",
      "export const countedAgain = z.object({ sessions: z.number() });",
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "shapes-that-the-formatter-broke.ts",
    passes: [
      'import * as z from "zod";',
      "export interface Counted {",
      "  sessions: number;",
      "  seconds: number;",
      "}",
      "export type Sent = {",
      "  send(",
      "    kind: string,",
      "  ): void;",
      "};",
      "export const kinds = z.object({",
      "  kinds: z.enum([",
      '    "assistant",',
      '    "user",',
      "  ]),",
      "});",
    ],
    reported: [
      "export function totalsOf(totals: { sessions: number; seconds: number }) { return totals; }",
      "export function sendWith(sender: { send(kind: string): void }) { return sender; }",
      'export const kindsAgain = z.object({ kinds: z.enum(["assistant", "user"]) });',
    ],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "a-separator-between-two-members.ts",
    passes: [
      "export type Left = { a: string; b: number };",
      "export type Right = { a: string, b: number };",
      "export type Broken = {",
      "  a: string",
      "  b: number",
      "};",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "white-space-inside-a-string.ts",
    passes: [
      'export type Spaced = { label: "first name" };',
      'export type Joined = { label: "firstname" };',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "another-text-for-one-structure.ts",
    passes: [
      "export type Left = { a: string; b: number };",
      "export type Right = { b: number; a: string };",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "empty-object-types.ts",
    passes: [
      "export type Empty = {};",
      "export type AlsoEmpty = {};",
      "export interface Named { name: string }",
      "export interface Person extends Named {}",
      "export interface Author extends Named {}",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    file: "calls-of-other-functions.ts",
    passes: [
      'import * as z from "zod";',
      'import { object } from "a-module-of-objects";',
      "export const names = z.array(z.string());",
      "export const labels = z.array(z.string());",
      "export const first = object({ a: 1 });",
      "export const second = object({ a: 1 });",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "unions-in-parameters.ts",
    passes: ["export function sendAnything(kind) { return kind; }"],
    reported: [
      'export function send(kind: "assistant" | "user") { return kind; }',
      'export const sent = (kind: "assistant" | "user") => kind;',
      'export const sending = function (kind: "assistant" | "user") { return kind; };',
      'export class Sender { send(kind: "assistant" | "user") { return kind; } }',
      'export declare function receive(kind: "assistant" | "user"): void;',
      'export abstract class Receiver { abstract receive(kind: "assistant" | "user"): void; }',
      'export function sendOrNot(kind: "assistant" | "user" = "user") { return kind; }',
      'export class Kept { constructor(readonly kind: "assistant" | "user") {} }',
    ],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "unions-in-function-types.ts",
    passes: [],
    reported: [
      'export type Send = (kind: "assistant" | "user") => void;',
      'export interface Sender { send(kind: "assistant" | "user"): void }',
      'export type Made = new (kind: "assistant" | "user") => object;',
      'export interface Called { (kind: "assistant" | "user"): void }',
      'export interface Constructed { new (kind: "assistant" | "user"): object }',
    ],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "a-union-with-undefined.ts",
    passes: [],
    reported: [
      'export function send(kind: "assistant" | "user" | undefined) { return kind; }',
    ],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "a-union-that-has-a-name.ts",
    passes: [
      'export type Kind = "assistant" | "user";',
      "export function send(kind: Kind) { return kind; }",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "a-member-of-another-kind.ts",
    passes: [
      'export function resize(size: "small" | "large" | number) { return size; }',
      "export function rename(name: string | undefined) { return name; }",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "one-literal.ts",
    passes: [
      'export function send(kind: "assistant" | undefined) { return kind; }',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "a-union-inside-the-type-of-a-parameter.ts",
    passes: [
      'export function sendEach(kinds: Array<"assistant" | "user">) { return kinds; }',
      'export function sendLine(line: { kind: "assistant" | "user" }) { return line; }',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    file: "a-union-outside-a-parameter.ts",
    passes: [
      'export interface Line { type: string; message: string; kind: "assistant" | "user" }',
      'export type Picked = Pick<Line, "type" | "message">;',
      'export let kind: "assistant" | "user";',
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-that-a-function-returns.ts",
    passes: [],
    reported: [
      "export function declared(name: string) { return `block-${name}`; }",
      "export const expressed = function (name: string) { return `block-${name}`; };",
      "export class Blocks { idOf(name: string) { return `block-${name}`; } }",
      "export const withABody = (name: string) => { return `block-${name}`; };",
      "export const ofEach = (names: string[]) => names.map((name) => { return `block-${name}`; });",
      "export const withoutABody = (name: string) => `block-${name}`;",
    ],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-that-a-variable-is-given.ts",
    passes: ['const name = "audience";'],
    reported: [
      "export const id = `block-${name}`;",
      "export let shown = `block-${name}`;",
    ],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-that-a-property-is-given.ts",
    passes: ["interface Row { id: string }"],
    reported: [
      "export const rowOf = (name: string) => ({ id: `block-${name}` });",
      "export const rowThatFits = (name: string) => ({ id: `block-${name}` }) satisfies Row;",
      "export class Block { name = 1; readonly id = `block-${this.name}`; }",
      "export class Shown { name = 1; shown = `block-${this.name}`; }",
    ],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "both-branches-of-a-conditional.ts",
    passes: ["export const idOf = (name: string, open: boolean) =>", "  open"],
    reported: ["    ? `open-${name}`", "    : `closed-${name}`;"],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-inside-a-logical-expression.ts",
    passes: ['const name = "audience";', "const open = name.length > 1;"],
    reported: [
      "export const whenNone = (given?: string) => given ?? `block-${name}`;",
      "export const whenEmpty = (given: string) => given || `block-${name}`;",
      "export const whenOpen = () => open && `block-${name}`;",
      "export const before = (given: string) => `block-${name}` || given;",
      'export const variable = open ? `open-${name}` : "closed";',
      'export const property = { id: open ? "open" : `closed-${name}` };',
      'export const within = open ? "open" : (name ?? `closed-${name}`);',
    ],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "templates-that-the-object-does-not-keep.ts",
    passes: ["export const blocks = (id: string, open: boolean) => ({"],
    reported: [
      "  make: (name: string) => `block-${name}`,",
      '  state: open ? `open-${id}` : "closed",',
      "  when: open && `block-${id}`, }) as const;",
    ],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-that-keeps-its-type.ts",
    passes: [
      'type Name = "audience" | "value";',
      "export const asConst = (name: Name) => `block-${name}` as const;",
      "export const fits = (name: Name) => `block-${name}` satisfies `block-${Name}`;",
      "export const fitsAsAWhole = (name: Name, open: boolean) => (open ? `open-${name}` : `closed-${name}`) satisfies `open-${Name}` | `closed-${Name}`;",
      "export const inAnObject = (name: Name) => ({ id: `block-${name}` }) as const;",
      "export const inAList = (name: Name) => [{ id: `block-${name}` }] as const;",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-without-a-value.ts",
    passes: ["export function block() { return `block`; }"],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-template-at-another-place.tsx",
    passes: [
      "export const given = (name: string) => [String(`block-${name}`), `block-${name}`];",
      "export const drawn = (name: string) => <p id={`block-${name}`} />;",
      "export const asked = (name: string) => (`block-${name}` ? 1 : 2);",
      "export const tagged = (name: string) => String.raw`block-${name}`;",
      "export const named = (name: string) => ({ [`block-${name}`]: 1 });",
      "export class Named { static [`block-${Math.E}`] = 1; }",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "a-conditional-at-another-place.tsx",
    passes: [
      'export const called = (name: string, open: boolean) => String(open ? `open-${name}` : "closed");',
      "export const calledWithNone = (name: string, given?: string) => String(given ?? `block-${name}`);",
      'export const listed = (name: string, open: boolean) => [open ? `open-${name}` : "closed"];',
      "export const listedWithNone = (name: string, given?: string) => [given ?? `block-${name}`];",
      'export const drawn = (name: string, open: boolean) => <p id={open ? `open-${name}` : "closed"} />;',
      "export const drawnWithNone = (name: string, given?: string) => <p id={given ?? `block-${name}`} />;",
    ],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "ids.test.ts",
    passes: ["export const idOf = (name: string) => `block-${name}`;"],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "ids.test.tsx",
    passes: ["export const idOf = (name: string) => `block-${name}`;"],
    reported: [],
  },
  {
    rule: "code-checks(no-widened-template)",
    file: "ids.test.ts.ts",
    passes: [],
    reported: ["export const idOf = (name: string) => `block-${name}`;"],
  },
];

function reportsOfThePlugin(target: string) {
  return reportsOfTheLint(target, settingsWithoutTheRulesOfTheNumbers).filter(
    ({ code }) => code?.startsWith("code-checks("),
  );
}

after(() => rmSync(sampleFolder, { recursive: true }));

for (const { rule, file, passes, reported } of samples) {
  test(`${rule} reports the breaking lines of ${file} and no other line`, () => {
    const lines = [...passes, ...reported];
    const target = join(sampleFolder, file);
    writeFileSync(target, `${lines.join("\n")}\n`);
    assert.deepEqual(
      reportsOfThePlugin(target).map(({ code, line }) => ({
        code,
        source: lines[plain(line) - 1],
      })),
      reported.map((source) => ({ code: rule, source })),
    );
  });
}

test("code-checks(no-shape-written-twice) reports no shape for the text of a shape of another file", () => {
  const folder = join(sampleFolder, "two-files-of-one-shape");
  mkdirSync(folder);
  for (const file of ["first.ts", "second.ts"])
    writeFileSync(
      join(folder, file),
      "export type Counted = { sessions: number };\n",
    );
  assert.deepEqual(reportsOfThePlugin(folder), []);
});

test("the findings of a file come in the order of its lines when two rules report in turn", () => {
  const target = join(sampleFolder, "two-rules.ts");
  writeFileSync(
    target,
    [
      "export const first: number = 1;",
      "// an explanation for a person",
      "export const second: number = 2;",
      "// another explanation",
      "",
    ].join("\n"),
  );
  assert.deepEqual(reportsOfThePlugin(target), [
    { code: "code-checks(no-initialized-variable-type)", line: 1 },
    { code: "code-checks(no-comments)", line: 2 },
    { code: "code-checks(no-initialized-variable-type)", line: 3 },
    { code: "code-checks(no-comments)", line: 4 },
  ]);
});

const messages = [
  {
    rule: "code-checks(no-comments)",
    lines: ["// an explanation for a person"],
    says: /Do not write comments\. Move the meaning to a name, a type or a test/,
  },
  {
    rule: "code-checks(no-return-type)",
    lines: [
      "export function double(value: number): number { return value * 2; }",
    ],
    says: /Do not write the return type of a function/,
  },
  {
    rule: "code-checks(no-initialized-variable-type)",
    lines: ["export const count: number = 1;"],
    says: /Do not write the type of a variable that has an initial value/,
  },
  {
    rule: "code-checks(no-intersection-type)",
    lines: ["export type Both = { name: string } & { age: number };"],
    says: /Do not use an intersection type/,
  },
  {
    rule: "code-checks(no-shape-written-twice)",
    lines: [
      "export type Counted = { sessions: number };",
      "export type CountedAgain = { sessions: number };",
    ],
    says: /This shape is written earlier in the file\. Declare it once with a name/,
  },
  {
    rule: "code-checks(no-literal-union-in-a-parameter)",
    lines: [
      'export function send(kind: "assistant" | "user") { return kind; }',
    ],
    says: /Do not write a union of literals in the place of a parameter\. Declare the union once with a name/,
  },
  {
    rule: "code-checks(no-widened-template)",
    lines: ["export const idOf = (name: string) => `block-${name}`;"],
    says: /The type of this template literal is widened to string\. Write as const after it/,
  },
];

for (const [index, { rule, lines, says }] of messages.entries()) {
  test(`${rule} says what to write in its place`, () => {
    const target = join(sampleFolder, `message-${index}.ts`);
    writeFileSync(target, `${lines.join("\n")}\n`);
    assert.match(
      outputOfTheLint(["--format", "unix", target], settingsOfCodeChecks),
      says,
    );
  });
}

test("code-checks(no-pnpm-in-a-test) names the file and says to start the command from node_modules/.bin", () => {
  const target = join(sampleFolder, "pnpm-message.test.ts");
  writeFileSync(
    target,
    'import { spawnSync } from "node:child_process";\nspawnSync("pnpm", ["install"]);\n',
  );
  assert.match(
    outputOfTheLint(["--format", "unix", target], settingsOfCodeChecks),
    /pnpm-message\.test\.ts:2:\d+: Start the command from node_modules\/\.bin, not through pnpm/,
  );
});

test("code-checks(no-environment-of-its-own) names the file and says to spread process.env first", () => {
  const target = join(sampleFolder, "message.test.ts");
  writeFileSync(
    target,
    'import { spawnSync } from "node:child_process";\nspawnSync("a", [], { env: {} });\n',
  );
  assert.match(
    outputOfTheLint(["--format", "unix", target], settingsOfCodeChecks),
    /message\.test\.ts:2:\d+: Spread process\.env first in the environment of a process that a test starts, and add to it/,
  );
});

test("code-checks(no-environment-of-its-own) reports the line of the environment, not the line of the call", () => {
  const target = join(sampleFolder, "lines.test.ts");
  writeFileSync(
    target,
    [
      'import { spawnSync } from "node:child_process";',
      "spawnSync(",
      '  "a",',
      "  [],",
      "  {",
      "    env: {",
      '      PATH: "x",',
      "    },",
      "  },",
      ");",
      "",
    ].join("\n"),
  );
  assert.deepEqual(reportsOfThePlugin(target), [
    { code: "code-checks(no-environment-of-its-own)", line: 6 },
  ]);
});
