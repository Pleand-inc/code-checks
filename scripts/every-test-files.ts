import {
  existsSync,
  linkSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import * as z from "zod";

const errorOfAFileThatIsThere = z.object({ code: z.literal("EEXIST") });

export function keptIn<Kept>(file: string, form: z.ZodType<Kept>) {
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    return form.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    console.error(`${file} was not read: ${String(error)}`);
    return undefined;
  }
}

function putAsAWholeFile(
  file: string,
  content: unknown,
  put: (written: string) => void,
) {
  const written = `${file}.${process.pid}.tmp` as const;
  try {
    writeFileSync(written, `${JSON.stringify(content, undefined, 2)}\n`);
    put(written);
  } finally {
    rmSync(written, { force: true });
  }
}

export function keepIn(file: string, content: unknown) {
  putAsAWholeFile(file, content, (written) => {
    renameSync(written, file);
  });
}

export function isKeptWhereNoFileIs(file: string, content: unknown) {
  try {
    putAsAWholeFile(file, content, (written) => {
      linkSync(written, file);
    });
    return true;
  } catch (error) {
    if (errorOfAFileThatIsThere.safeParse(error).success) {
      return false;
    }
    throw error;
  }
}
