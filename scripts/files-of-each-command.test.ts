import assert from "node:assert/strict";
import { test } from "node:test";

import { filesOfEachCommand } from "code-checks/scripts/files-of-each-command";

const OF_999_BYTES = "a".repeat(999);

const HANGUL_OF_999_BYTES = "가".repeat(333);

function hundredsOf(file: string, more: string[]) {
  return [...Array.from({ length: 100 }, () => file), ...more];
}

test("no files need no command", () => {
  assert.deepEqual(filesOfEachCommand([]), []);
});

test("files that take 100,000 bytes, each with the byte that ends it, go into one command, and the file after them starts the next one", () => {
  assert.deepEqual(
    [OF_999_BYTES, HANGUL_OF_999_BYTES].map((file) =>
      filesOfEachCommand(hundredsOf(file, ["b", "c"])),
    ),
    [OF_999_BYTES, HANGUL_OF_999_BYTES].map((file) => [
      hundredsOf(file, []),
      ["b", "c"],
    ]),
  );
});

test("each command after the first holds as many bytes as the first", () => {
  assert.deepEqual(
    filesOfEachCommand([
      ...hundredsOf(OF_999_BYTES, []),
      ...hundredsOf(OF_999_BYTES, ["b"]),
    ]),
    [hundredsOf(OF_999_BYTES, []), hundredsOf(OF_999_BYTES, []), ["b"]],
  );
});

test("a file that is longer than a command holds has a command of its own", () => {
  const long = "a".repeat(100_000);
  assert.deepEqual(filesOfEachCommand(["b", long, "c"]), [
    ["b"],
    [long],
    ["c"],
  ]);
});
