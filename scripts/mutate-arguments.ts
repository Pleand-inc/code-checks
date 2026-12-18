import { join } from "node:path";
import { parseArgs } from "node:util";

import * as z from "zod";

export const strykerConfiguration = z.object({
  commandRunner: z.object({ command: z.string() }),
});

const testFilesOfTheConfiguration = /(?: "[^"]*\*[^"]*")+$/;

const rangeOfAFile = /:\d.*/;

const endAfterTheFirstFailure = join(
  import.meta.dirname,
  "end-after-the-first-failure.ts",
);

const optionsOfTheCheck = {
  mutate: { type: "string", short: "m", multiple: true },
  survivors: { type: "boolean" },
} as const;

function parsedArgumentsOf(callerArguments: string[]) {
  return parseArgs({
    args: callerArguments,
    options: optionsOfTheCheck,
    strict: false,
    tokens: true,
  });
}

export function givenNamesOf(callerArguments: string[]) {
  return parsedArgumentsOf(callerArguments)
    .values.mutate?.flatMap((value) =>
      typeof value === "string" ? value.split(",") : [],
    )
    .filter((name) => name !== "");
}

export function fileOfAName(name: string) {
  return name.replace(rangeOfAFile, "");
}

export function survivorsAskedIn(callerArguments: string[]) {
  return parsedArgumentsOf(callerArguments).values.survivors === true;
}

export function argumentsWithTheNames(
  callerArguments: string[],
  names: string[],
) {
  const optionsOfTheFiles = parsedArgumentsOf(callerArguments).tokens.flatMap(
    (token) =>
      token.kind === "option" && token.name in optionsOfTheCheck ? [token] : [],
  );
  const wordsOfTheFiles = new Set(
    optionsOfTheFiles.flatMap((token) =>
      token.inlineValue === false
        ? [token.index, token.index + 1]
        : [token.index],
    ),
  );
  if (wordsOfTheFiles.size === 0) {
    return ["--mutate", names.join(","), ...callerArguments];
  }
  const first = Math.min(...wordsOfTheFiles);
  return callerArguments.flatMap((word, index) => {
    if (index === first) {
      return ["--mutate", names.join(",")];
    }
    return wordsOfTheFiles.has(index) ? [] : [word];
  });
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
  const commandWithoutTests = commandOfTheConfiguration.replace(
    testFilesOfTheConfiguration,
    "",
  );
  const chosenTests = testFiles.map((file) => `"${file}"` as const).join(" ");
  return `${commandWithoutTests} --import "${endAfterTheFirstFailure}" ${chosenTests}` as const;
}
