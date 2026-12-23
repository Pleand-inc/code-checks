import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { trackedFilesIn } from "code-checks/scripts/tracked-files";
import * as z from "zod";

const codeChecks = join(import.meta.dirname, "..");

const firstTwoLinesOfEachLicense = {
  "LICENSE-APACHE": ["Apache License", "Version 2.0, January 2004"],
  "LICENSE-MIT": [
    "MIT License",
    "Copyright (c) 2026 The code-checks contributors",
  ],
} as const;

for (const [file, firstTwoLines] of Object.entries(
  firstTwoLinesOfEachLicense,
)) {
  test(`git tracks the file ${file} at the root of code-checks, and its text begins with the lines "${firstTwoLines.join('" and "')}"`, () => {
    const [firstLine, secondLine] = readFileSync(join(codeChecks, file), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
    assert.deepEqual(
      [
        trackedFilesIn(codeChecks).some(({ path }) => path === file),
        [firstLine, secondLine],
      ],
      [true, firstTwoLines],
    );
  });
}

test("package.json of code-checks names the license as MIT or Apache-2.0", () => {
  const { license } = z
    .object({ license: z.string() })
    .parse(JSON.parse(readFileSync(join(codeChecks, "package.json"), "utf8")));
  assert.equal(license, "(MIT OR Apache-2.0)");
});
