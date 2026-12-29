import { spawnSync } from "node:child_process";

import {
  programOfTheReleasedTool,
  ToolWithoutAnEntry,
} from "code-checks/scripts/released-tool";

const USAGE =
  "usage: run-a-released-tool.ts <tool> [<argument>...]\nA tool is one that released-tools.json of the folder names.";

const STATUS_OF_A_FAILURE = 1;

const STATUS_WITHOUT_A_TOOL_THAT_THE_FILE_NAMES = 2;

function statusOfTheProgram(program: string, words: string[]) {
  const run = spawnSync(program, words, { stdio: "inherit" });
  if (run.error !== undefined) {
    throw run.error;
  }
  if (run.signal !== null) {
    throw new Error(`the signal ${run.signal} ended ${program}`);
  }
  return run.status;
}

function statusOfTheRun() {
  const [tool, ...words] = process.argv.slice(2);
  if (tool === undefined) {
    console.error(USAGE);
    return STATUS_WITHOUT_A_TOOL_THAT_THE_FILE_NAMES;
  }
  try {
    return statusOfTheProgram(
      programOfTheReleasedTool(process.cwd(), tool),
      words,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return error instanceof ToolWithoutAnEntry
      ? STATUS_WITHOUT_A_TOOL_THAT_THE_FILE_NAMES
      : STATUS_OF_A_FAILURE;
  }
}

process.exitCode = statusOfTheRun();
