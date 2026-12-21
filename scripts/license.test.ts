import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { trackedFilesIn } from "code-checks/scripts/tracked-files";
import * as z from "zod";

const codeChecks = join(import.meta.dirname, "..");

test("git tracks the file LICENSE at the root of code-checks, and its text begins with the title of the Apache License and the line of version 2.0", () => {
  const firstLines = readFileSync(join(codeChecks, "LICENSE"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, 2);
  assert.deepEqual(
    [
      trackedFilesIn(codeChecks).some(({ path }) => path === "LICENSE"),
      firstLines,
    ],
    [true, ["Apache License", "Version 2.0, January 2004"]],
  );
});

test("package.json of code-checks names the license Apache-2.0", () => {
  const { license } = z
    .object({ license: z.string() })
    .parse(JSON.parse(readFileSync(join(codeChecks, "package.json"), "utf8")));
  assert.equal(license, "Apache-2.0");
});
