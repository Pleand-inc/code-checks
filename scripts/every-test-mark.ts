import { rmSync } from "node:fs";
import { join } from "node:path";

import {
  isKeptWhereNoFileIs,
  keepIn,
  keptIn,
} from "code-checks/scripts/every-test-files";
import { underTheLockOf } from "code-checks/scripts/room-lock";
import { numberOfAProcess } from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import type { ProcessId } from "code-checks/values/processes";
import * as z from "zod";

const markOfARun = z.object({
  command: numberOfAProcess,
  run: numberOfAProcess.optional(),
});

type MarkOfARun = z.infer<typeof markOfARun>;

const errorOfAProcessThatIsGone = z.object({ code: z.literal("ESRCH") });

function fileOfTheMarkIn(folder: string) {
  return join(folder, "mark.json");
}

function lives(process_: ProcessId) {
  try {
    process.kill(plain(process_), 0);
    return true;
  } catch (error) {
    return !errorOfAProcessThatIsGone.safeParse(error).success;
  }
}

export function goesOnIn(folder: string) {
  const mark = keptIn(fileOfTheMarkIn(folder), markOfARun);
  return [mark?.command, mark?.run].some(
    (named) => named !== undefined && lives(named),
  );
}

export function removeTheMarkIn(folder: string) {
  rmSync(fileOfTheMarkIn(folder), { force: true });
}

export function isTheMarkMadeIn(folder: string, command: ProcessId) {
  return underTheLockOf(folder, () => {
    if (!goesOnIn(folder)) {
      removeTheMarkIn(folder);
    }
    return isKeptWhereNoFileIs(fileOfTheMarkIn(folder), {
      command,
    } satisfies MarkOfARun);
  });
}

export function markTheRunIn(folder: string, mark: Required<MarkOfARun>) {
  keepIn(fileOfTheMarkIn(folder), mark);
}
