import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";

const WAITS_FOR_THE_END_OF_ITS_INPUT = "echo held; read _";

const holdersThatWait = new Set<ReturnType<typeof spawn>>();

let waitsAreStopped = false;

export function stopWaitingForTheLock() {
  if (holdersThatWait.size === 0) {
    return;
  }
  waitsAreStopped = true;
  for (const holder of holdersThatWait) {
    holder.kill("SIGKILL");
  }
}

function refuseAStoppedWait() {
  if (waitsAreStopped) {
    throw new Error("lockf: the wait for the lock of the ledger was stopped");
  }
}

async function endOf(holder: ReturnType<typeof spawn>) {
  await once(holder, "exit");
  throw new Error("lockf: it ended without the lock of the ledger");
}

export async function underTheLockOf<Result>(
  ledger: string,
  work: () => Result,
) {
  refuseAStoppedWait();
  const holder = spawn(
    "lockf",
    [
      "-k",
      join(ledger, "lock"),
      "/bin/sh",
      "-c",
      WAITS_FOR_THE_END_OF_ITS_INPUT,
    ],
    { stdio: ["pipe", "pipe", "inherit"], detached: true },
  );
  const ended = once(holder, "exit");
  holdersThatWait.add(holder);
  try {
    await Promise.race([once(holder.stdout, "data"), endOf(holder)]).finally(
      () => holdersThatWait.delete(holder),
    );
    refuseAStoppedWait();
    return work();
  } finally {
    holder.stdin.end();
    await ended.catch(() => undefined);
  }
}
