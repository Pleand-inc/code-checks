import {
  column,
  countOfProcesses,
  nodeId,
  percent,
} from "code-checks/scripts/kinds-of-numbers";
import type { Maker } from "code-checks/values/kind";
import { line, place } from "code-checks/values/places";
import { exitStatus, processId } from "code-checks/values/processes";
import { seconds } from "code-checks/values/time";
import * as z from "zod";

function schemaOf<Value>(maker: Maker<Value>) {
  return z.number().refine(maker.is).transform(maker.of);
}

export const countOfProcessesFromOne = z
  .int()
  .positive()
  .transform(countOfProcesses.of);

export const numberOfAProcess = z.int().positive().transform(processId.of);

export const percentUpTo100 = z.number().min(0).max(100).transform(percent.of);

export const secondsOverZero = z.number().positive().transform(seconds.of);

export const numberOfALine = schemaOf(line);

export const numberOfAColumn = schemaOf(column);

export const placeCountedFromZero = schemaOf(place);

export const idOfANode = schemaOf(nodeId);

export const statusOfAnEnd = schemaOf(exitStatus);
