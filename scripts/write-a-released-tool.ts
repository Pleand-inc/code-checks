import { parseArgs } from "node:util";

import { release, writeTheEntryOf } from "code-checks/scripts/released-tool";
import * as z from "zod";

const USAGE =
  "usage: write-a-released-tool.ts <tool> --repository <owner>/<name> --version <version>\nThe version is three numbers with dots between them.";

const STATUS_OF_A_FAILURE = 1;

const STATUS_OF_WORDS_THAT_NAME_NO_RELEASE = 2;

const wordsOfTheScript = z.object({
  positionals: z.tuple([z.string().min(1)]),
  values: release,
});

function releaseNamed() {
  try {
    return wordsOfTheScript.parse(
      parseArgs({
        allowPositionals: true,
        options: {
          repository: { type: "string" },
          version: { type: "string" },
        },
      }),
    );
  } catch {
    return undefined;
  }
}

function statusOfTheWriting() {
  const named = releaseNamed();
  if (named === undefined) {
    console.error(USAGE);
    return STATUS_OF_WORDS_THAT_NAME_NO_RELEASE;
  }
  const [tool] = named.positionals;
  try {
    writeTheEntryOf(tool, named.values, process.cwd());
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return STATUS_OF_A_FAILURE;
  }
}

process.exitCode = statusOfTheWriting();
