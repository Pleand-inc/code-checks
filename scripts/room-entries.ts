import {
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import * as z from "zod";

const NAME_OF_AN_ENTRY = /^[1-9]\d*$/;

const timeInIso8601 = z.iso.datetime({ offset: true });

const entryOfALedger = z.object({
  version: z.literal(1),
  pid: z.int().positive(),
  processStarted: z.string(),
  processes: z.int().positive(),
  folder: z.string(),
  command: z.array(z.string()),
  asked: timeInIso8601,
  started: timeInIso8601.optional(),
});

export type Entry = z.infer<typeof entryOfALedger>;

export interface NumberedEntry {
  number: number;
  entry: Entry;
}

export function namesIn(folder: string) {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

const errorOfAFileThatIsGone = z.object({ code: z.literal("ENOENT") });

function fileIn(ledger: string, number: number) {
  const file = join(ledger, String(number));
  try {
    const text = readFileSync(file, "utf8");
    return [
      { number, file, entry: entryOfALedger.safeParse(JSON.parse(text)).data },
    ];
  } catch (error) {
    if (errorOfAFileThatIsGone.safeParse(error).success) {
      return [];
    }
    return [{ number, file, entry: undefined }];
  }
}

export function filesIn(ledger: string) {
  return namesIn(ledger)
    .filter((name) => NAME_OF_AN_ENTRY.test(name))
    .map(Number)
    .toSorted((first, second) => first - second)
    .flatMap((number) => fileIn(ledger, number));
}

export type FileOfALedger = ReturnType<typeof filesIn>[number];

export function entriesOf(files: FileOfALedger[]) {
  return files.flatMap(({ number, entry }) => {
    if (entry === undefined) {
      return [];
    }
    return [{ number, entry } satisfies NumberedEntry];
  });
}

export function numberOver(files: FileOfALedger[]) {
  return Math.max(0, ...files.map((file) => file.number)) + 1;
}

export function writeEntryIn(ledger: string, numbered: NumberedEntry) {
  const { entry } = numbered;
  const written = join(ledger, `entry-of-${entry.pid}.tmp`);
  writeFileSync(
    written,
    `${JSON.stringify(
      {
        version: entry.version,
        pid: entry.pid,
        processStarted: entry.processStarted,
        processes: entry.processes,
        folder: entry.folder,
        command: entry.command,
        asked: entry.asked,
        started: entry.started,
      } satisfies Entry,
      undefined,
      2,
    )}\n`,
  );
  try {
    renameSync(written, join(ledger, String(numbered.number)));
  } catch (error) {
    rmSync(written);
    throw error;
  }
}

export function removeEntryIn(ledger: string, number: number) {
  rmSync(join(ledger, String(number)), { force: true });
}
