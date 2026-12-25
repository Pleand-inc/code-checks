import { spawn } from "node:child_process";

import { wordsOfACommand } from "code-checks/scripts/room-settings";
import type { WordsOfACommand } from "code-checks/scripts/room-settings";
import { plain } from "code-checks/values/kind";
import type { Milliseconds } from "code-checks/values/time";
import * as z from "zod";

const MILLISECONDS_THAT_A_TIMER_HOLDS = 2_147_483_647;

const answerOfAPlacer = z.discriminatedUnion("place", [
  z.object({ place: z.literal("here") }),
  z.object({ place: z.literal("elsewhere"), command: wordsOfACommand }),
]);

function startedPlacer([program, ...words]: WordsOfACommand, about: string[]) {
  return spawn(program, [...words, ...about], {
    stdio: ["ignore", "pipe", "inherit"],
  });
}

type StartedPlacer = ReturnType<typeof startedPlacer>;

let endTheAsk: ((signal: NodeJS.Signals) => void) | undefined;

export function endTheAskWith(signal: NodeJS.Signals) {
  endTheAsk?.(signal);
}

function afterTheTime(time: Milliseconds, act: () => void) {
  const end = Date.now() + plain(time);
  let timer: NodeJS.Timeout | undefined;
  function waitForTheRest() {
    const left = end - Date.now();
    timer =
      left > MILLISECONDS_THAT_A_TIMER_HOLDS
        ? setTimeout(waitForTheRest, MILLISECONDS_THAT_A_TIMER_HOLDS)
        : setTimeout(act, left);
  }
  waitForTheRest();
  return () => {
    clearTimeout(timer);
  };
}

function faultOrEndOf(placer: StartedPlacer, ended: AbortSignal) {
  return new Promise<Error | undefined>((resolve) => {
    placer.on("error", resolve);
    placer.on("close", () => {
      resolve(undefined);
    });
    placer.on("exit", (status) => {
      if (ended.aborted || status !== 0) {
        resolve(undefined);
      }
    });
    ended.addEventListener("abort", () => {
      if (placer.exitCode === 0) {
        resolve(undefined);
      }
    });
  });
}

function notStarted(error: unknown) {
  return {
    place: "not said",
    why: `it could not be started: ${String(error)}`,
  } as const;
}

function answerIn(printed: string) {
  try {
    return answerOfAPlacer.parse(JSON.parse(printed));
  } catch {
    return { place: "not said", why: "its output is not an answer" } as const;
  }
}

function saidBy({ exitCode, signalCode }: StartedPlacer, printed: Buffer[]) {
  if (signalCode !== null) {
    return { place: "not said", why: `${signalCode} ended it` } as const;
  }
  if (exitCode !== 0) {
    return {
      place: "not said",
      why: `it ended with the status ${exitCode}`,
    } as const;
  }
  return answerIn(Buffer.concat(printed).toString());
}

async function answerWithin(time: Milliseconds, placer: StartedPlacer) {
  const printed = new Array<Buffer>();
  placer.stdout.on("data", (part: Buffer) => {
    printed.push(part);
  });
  const ended = new AbortController();
  function endWith(signal: NodeJS.Signals) {
    ended.abort();
    placer.kill(signal);
  }
  endTheAsk = endWith;
  const stopTheTime = afterTheTime(time, () => {
    endWith("SIGTERM");
  });
  try {
    const fault = await faultOrEndOf(placer, ended.signal);
    if (ended.signal.aborted) {
      return { place: "not waited for" } as const;
    }
    return fault === undefined ? saidBy(placer, printed) : notStarted(fault);
  } finally {
    stopTheTime();
    placer.stdout.destroy();
  }
}

export async function placeOf(
  placer: WordsOfACommand,
  about: string[],
  time: Milliseconds,
) {
  try {
    return await answerWithin(time, startedPlacer(placer, about));
  } catch (error) {
    return notStarted(error);
  }
}
