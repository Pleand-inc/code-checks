import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { keepIn, keptIn } from "code-checks/scripts/every-test-files";
import { statusOfAnEnd } from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import * as z from "zod";

const recordOfARun = z.object({
  script: z.string(),
  status: statusOfAnEnd,
  isEachChangeInACommit: z.boolean(),
  lines: z.array(z.string()),
});

export type RecordOfARun = z.infer<typeof recordOfARun>;

function fileOfTheRecordIn(folder: string) {
  return join(folder, "record.json");
}

export function recordIn(folder: string) {
  return keptIn(fileOfTheRecordIn(folder), recordOfARun);
}

export function keepRecordIn(folder: string, record: RecordOfARun) {
  keepIn(fileOfTheRecordIn(folder), record);
}

export function endedWithZero(
  record: RecordOfARun | undefined,
  script: string,
) {
  return record?.script === script && plain(record.status) === 0;
}

export function changedSince(
  record: RecordOfARun | undefined,
  lines: RecordOfARun["lines"],
) {
  return (
    record?.isEachChangeInACommit !== true ||
    !isDeepStrictEqual(record.lines, lines)
  );
}
