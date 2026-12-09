import { parseArgs } from "node:util";

import * as z from "zod";

export const strykerConfiguration = z.object({
  commandRunner: z.object({ command: z.string() }),
});

const testFilesOfTheConfiguration = /(?: "[^"]*\*[^"]*")+$/;

const rangeOfAFile = /:\d.*/;

export function mutatedFilesOf(callerArguments: string[]) {
  return parseArgs({
    args: callerArguments,
    options: { mutate: { type: "string", short: "m", multiple: true } },
    strict: false,
  })
    .values.mutate?.flatMap((value) =>
      typeof value === "string" ? value.split(",") : [],
    )
    .map((file) => file.replace(rangeOfAFile, ""))
    .filter((file) => file !== "");
}

export function commandOf(
  commandOfTheConfiguration: string,
  testFiles: string[],
) {
  if (!testFilesOfTheConfiguration.test(commandOfTheConfiguration)) {
    throw new Error(
      `${commandOfTheConfiguration}: the command of stryker.config.json does not end with the patterns of the test files`,
    );
  }
  return `${commandOfTheConfiguration.replace(testFilesOfTheConfiguration, "")} ${testFiles.map((file) => `"${file}"`).join(" ")}`;
}
