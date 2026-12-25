import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  folderOfATest,
  ledgerWith,
  programNamed,
  SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
} from "code-checks/scripts/ledger-of-a-test";
import {
  environmentOf,
  isRunning,
  pathBefore,
  shell,
} from "code-checks/scripts/room-script-of-a-test";
import { plain } from "code-checks/values/kind";
import { processId } from "code-checks/values/processes";

export const PLACER = "place-it";

export const GIVEN = shell("echo given");

export const OTHER = shell("echo other");

const LOOKS_AROUND_FOR_A_WHILE =
  "looks=0; while [ $looks -lt 400 ]; do looks=$((looks + 1)); sleep 0.05; done";

export function roomWithAPlacer(program: string, settings: object = {}) {
  const ledger = ledgerWith({
    ...SETTINGS_THAT_THE_MACHINE_DOES_NOT_REACH,
    placer: [PLACER],
    ...settings,
  });
  return {
    ledger,
    environment: environmentOf(ledger, {
      PATH: pathBefore(programNamed(PLACER, program)),
    }),
  };
}

export function fileOfAPlacer() {
  return join(folderOfATest("placer"), "file");
}

export function linesOf(file: string) {
  return existsSync(file)
    ? readFileSync(file, "utf8").split("\n").slice(0, -1)
    : [];
}

export function prints(output: string) {
  return `cat <<'THE_END'\n${output}\nTHE_END` as const;
}

export const ANSWERS_HERE = prints('{"place":"here"}');

export function answersElsewhere(command: string[]) {
  return prints(JSON.stringify({ place: "elsewhere", command }));
}

export function waitsAfterItWroteItsPid(file: string) {
  return `echo $$ > "${file}"\nexec sleep 60` as const;
}

export function catches(
  signal: NodeJS.Signals,
  commands: string,
  ready: string,
) {
  return [
    `after_the_signal() {\n${commands}\n}`,
    `trap after_the_signal ${signal.slice("SIG".length)}`,
    `echo $$ > "${ready}"`,
    LOOKS_AROUND_FOR_A_WHILE,
  ].join("\n");
}

export function leavesAProgramThatKeepsItsOutputOpen(file: string) {
  return `sleep 60 2> /dev/null &\necho $! > "${file}"` as const;
}

function runningPidsIn(file: string) {
  return linesOf(file)
    .map((pid) => processId.of(Number(pid)))
    .filter((pid) => isRunning(pid));
}

export function programOfTheFileRuns(file: string) {
  return runningPidsIn(file).length > 0;
}

export function endTheProgramOf(file: string) {
  for (const pid of runningPidsIn(file)) {
    process.kill(plain(pid), "SIGKILL");
  }
}
