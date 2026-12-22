import { spawnSync } from "node:child_process";

import type { Entry } from "code-checks/scripts/room-entries";
import { plain } from "code-checks/values/kind";
import { type ProcessId, processId } from "code-checks/values/processes";

const PID_AND_START_IN_A_LINE = /(\d+) (.*\S)/;

const STATUS_WHEN_NO_PROCESS_IS_LISTED = 1;

function startIn(line: string) {
  const found = PID_AND_START_IN_A_LINE.exec(line);
  if (found === null) {
    return [];
  }
  const [, pid, start] = found;
  return [[processId.of(Number(pid)), start] as const];
}

export function startsOf(pids: ProcessId[]) {
  if (pids.length === 0) {
    return new Map<ProcessId, string>();
  }
  const listed = spawnSync(
    "ps",
    ["-o", "pid=,lstart=", "-p", pids.map(plain).join(",")],
    {
      encoding: "utf8",
      env: { ...process.env, LC_ALL: "C", TZ: "UTC" },
    },
  );
  if (
    listed.status === null ||
    listed.status > STATUS_WHEN_NO_PROCESS_IS_LISTED
  ) {
    throw new Error(
      `ps: it did not list the processes${listed.error === undefined ? "" : `, ${listed.error.message}`}`,
    );
  }
  return new Map(listed.stdout.split("\n").flatMap(startIn));
}

export function startOfThisProcess() {
  const pid = processId.of(process.pid);
  const start = startsOf([pid]).get(pid);
  if (start === undefined) {
    throw new Error("ps: it did not list this process");
  }
  return start;
}

export function runs(entry: Entry, starts: Map<ProcessId, string>) {
  return starts.get(entry.pid) === entry.processStarted.trim();
}
