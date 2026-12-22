import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { numberOfALine } from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import * as z from "zod";

const repository = process.cwd();
const oxlint = join(repository, "node_modules", "oxlint", "bin", "oxlint");

const reportOfTheLint = z.object({
  diagnostics: z.array(
    z.object({
      message: z.string(),
      code: z.string().optional(),
      labels: z.array(z.object({ span: z.object({ line: numberOfALine }) })),
    }),
  ),
});

function outputOfOxlintIn(folder: string, settings: string, words: string[]) {
  return spawnSync(process.execPath, [oxlint, "--config", settings, ...words], {
    cwd: folder,
    encoding: "utf8",
  }).stdout;
}

export function outputOfTheLint(words: string[], settings: string) {
  return outputOfOxlintIn(repository, settings, words);
}

export function listingOfTheLint(words: string[], settings: string) {
  return outputOfOxlintIn(tmpdir(), settings, words);
}

export function reportsOfTheLint(target: string, settings: string) {
  const { diagnostics } = reportOfTheLint.parse(
    JSON.parse(outputOfTheLint(["--format", "json", target], settings)),
  );
  const withoutALine = diagnostics.find(({ labels }) => labels.length === 0);
  if (withoutALine !== undefined) {
    throw new Error(withoutALine.message);
  }
  return diagnostics
    .flatMap(({ code, labels }) =>
      labels.slice(0, 1).map(({ span }) => ({ code, line: span.line })),
    )
    .toSorted((left, right) => plain(left.line) - plain(right.line));
}
