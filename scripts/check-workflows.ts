import { existsSync, readdirSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { faultsOfTheWorkflow } from "code-checks/scripts/workflow-faults";

const FOLDER_OF_WORKFLOWS = ".github/workflows";

const ENDINGS_OF_A_WORKFLOW = [".yml", ".yaml"];

const USAGE =
  "usage: check-workflows.ts --runner <label> [--runner <label>]...\nA label is a runner that the repository allows a job of a workflow to run on.";

const STATUS_OF_A_FAULT = 1;

const STATUS_OF_A_COMMAND_LINE_WITHOUT_A_RUNNER = 2;

function runnersAllowed() {
  return parseArgs({
    options: { runner: { type: "string", multiple: true, default: [] } },
  }).values.runner;
}

function workflows() {
  if (!existsSync(FOLDER_OF_WORKFLOWS)) {
    return [];
  }
  return readdirSync(FOLDER_OF_WORKFLOWS, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        ENDINGS_OF_A_WORKFLOW.some((ending) => entry.name.endsWith(ending)),
    )
    .map((entry) => `${FOLDER_OF_WORKFLOWS}/${entry.name}` as const)
    .toSorted();
}

function faultsOf(workflow: string, allowed: string[]) {
  return faultsOfTheWorkflow(readFileSync(workflow, "utf8"), allowed).map(
    (fault) => `${workflow}: ${fault}` as const,
  );
}

function statusOfTheCheck() {
  const allowed = runnersAllowed();
  if (allowed.length === 0) {
    console.error(USAGE);
    return STATUS_OF_A_COMMAND_LINE_WITHOUT_A_RUNNER;
  }
  const faults = workflows().flatMap((workflow) => faultsOf(workflow, allowed));
  if (faults.length === 0) {
    return 0;
  }
  console.log(faults.join("\n"));
  return STATUS_OF_A_FAULT;
}

process.exitCode = statusOfTheCheck();
