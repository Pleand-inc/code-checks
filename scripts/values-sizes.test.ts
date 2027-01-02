import assert from "node:assert/strict";
import { test } from "node:test";

import { quotientIn } from "code-checks/values/kind";
import {
  bytes,
  bytesOfGibibytes,
  bytesOfGigabytes,
  bytesOfMebibytes,
  bytesOfMegabytes,
  gibibytes,
  gigabytes,
  mebibytes,
  megabytes,
} from "code-checks/values/sizes";

test("a megabyte is 1,000,000 bytes, a gigabyte 1,000,000,000, a mebibyte 1,048,576 and a gibibyte 1,073,741,824", () => {
  assert.deepEqual(
    [
      bytesOfMegabytes(megabytes.of(1)),
      bytesOfGigabytes(gigabytes.of(1)),
      bytesOfMebibytes(mebibytes.of(1)),
      bytesOfGibibytes(gibibytes.of(1)),
    ],
    [1_000_000, 1_000_000_000, 1_048_576, 1_073_741_824],
  );
});

test("a size between two bytes is given as the nearest whole count of bytes", () => {
  assert.deepEqual(
    [
      bytesOfMegabytes(megabytes.of(0.0000014)),
      bytesOfMegabytes(megabytes.of(0.0000016)),
      bytesOfGigabytes(gigabytes.of(0.0000000014)),
      bytesOfGigabytes(gigabytes.of(0.0000000016)),
      bytesOfMebibytes(mebibytes.of(1 / 3)),
      bytesOfMebibytes(mebibytes.of(2 / 3)),
      bytesOfGibibytes(gibibytes.of(1 / 3)),
      bytesOfGibibytes(gibibytes.of(2 / 3)),
    ],
    [1, 2, 1, 2, 349_525, 699_051, 357_913_941, 715_827_883],
  );
});

test("2,147,483,648 bytes are 2 gibibytes", () => {
  assert.equal(
    quotientIn(
      gibibytes,
      bytes.of(2_147_483_648),
      bytesOfGibibytes(gibibytes.of(1)),
    ),
    2,
  );
});

test("a size is made from 0 and from 1,500 in each unit, and from 1.5 in each unit but bytes", () => {
  const largerUnits = [megabytes, gigabytes, mebibytes, gibibytes];
  assert.deepEqual(
    [
      [bytes, ...largerUnits].map((unit) => [unit.of(0), unit.of(1500)]),
      largerUnits.map((unit) => unit.of(1.5)),
    ],
    [Array.from({ length: 5 }, () => [0, 1500]), [1.5, 1.5, 1.5, 1.5]],
  );
});

test("a size under 0 throws in each unit with its name and the number, and half a byte throws", () => {
  for (const unit of [bytes, megabytes, gigabytes, mebibytes, gibibytes])
    for (const value of [-1])
      assert.throws(
        () => unit.of(value),
        new RangeError(`${unit.names.join(" ")}: ${value}`),
      );
  for (const value of [0.5])
    assert.throws(() => bytes.of(value), new RangeError(`bytes: ${value}`));
});
