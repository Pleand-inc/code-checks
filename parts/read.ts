import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { entryForm, kindForm } from "code-checks/parts/forms";
import type { Entry, Kind } from "code-checks/parts/forms";
import { kinds } from "code-checks/parts/kinds";
import * as z from "zod";

export const ENTRIES_FILE = "parts/entries/all.ts";

export const KINDS_FILE = "code-checks/parts/kinds.ts";

const NUMBER_OF_A_PRINCIPLE = /^-\s+([A-Za-z0-9]+-\d+)\s/gm;

const entriesModule = z.object({ entries: z.array(z.unknown()) });

export async function entryRowsIn(root: string) {
  const file = pathToFileURL(join(root, ENTRIES_FILE)).href;
  return entriesModule.parse(await import(file)).entries;
}

function rowsOfForm<Row>(file: string, rows: unknown[], form: z.ZodType<Row>) {
  const parsed = z.array(form).safeParse(rows);
  if (!parsed.success) {
    throw new Error(`${file}: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

async function listedRowsIn(root: string) {
  if (!existsSync(join(root, ENTRIES_FILE))) {
    return [];
  }
  return entryRowsIn(root);
}

export async function listIn(root: string, kindRows: unknown[] = kinds) {
  return {
    entries: rowsOfForm(ENTRIES_FILE, await listedRowsIn(root), entryForm),
    kinds: rowsOfForm(KINDS_FILE, kindRows, kindForm),
  };
}

export function entryOf(path: string, list: Entry[]) {
  return list.find((entry) => entry.path === path);
}

export function ownersOf(path: string, list: Entry[]) {
  return entryOf(path, list)?.owns;
}

export function staysOf(path: string, list: Entry[]) {
  return entryOf(path, list)?.stays;
}

export function kindOf(number: string, list: Kind[]) {
  return list.find((kind) => kind.number === number);
}

export function principlesIn(root: string) {
  const file = join(root, "docs", "principles.md");
  if (!existsSync(file)) {
    return [];
  }
  return Array.from(
    readFileSync(file, "utf8").matchAll(NUMBER_OF_A_PRINCIPLE),
  ).flatMap((match) => match.slice(1));
}
