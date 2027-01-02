import { type Kind, kindOf, plain } from "code-checks/values/kind";
import { count, fromZero } from "code-checks/values/sets";

const BYTES_IN_A_MEGABYTE = 1_000_000;

const BYTES_IN_A_GIGABYTE = 1_000_000_000;

const BYTES_IN_A_MEBIBYTE = 1_048_576;

const BYTES_IN_A_GIBIBYTE = 1_073_741_824;

export const bytes = kindOf(["bytes"], count);

export type Bytes = Kind<typeof bytes>;

export const megabytes = kindOf(["megabytes"], fromZero);

export type Megabytes = Kind<typeof megabytes>;

export const gigabytes = kindOf(["gigabytes"], fromZero);

export type Gigabytes = Kind<typeof gigabytes>;

export const mebibytes = kindOf(["mebibytes"], fromZero);

export type Mebibytes = Kind<typeof mebibytes>;

export const gibibytes = kindOf(["gibibytes"], fromZero);

export type Gibibytes = Kind<typeof gibibytes>;

export function bytesOfMegabytes(size: Megabytes) {
  return bytes.of(Math.round(plain(size) * BYTES_IN_A_MEGABYTE));
}

export function bytesOfGigabytes(size: Gigabytes) {
  return bytes.of(Math.round(plain(size) * BYTES_IN_A_GIGABYTE));
}

export function bytesOfMebibytes(size: Mebibytes) {
  return bytes.of(Math.round(plain(size) * BYTES_IN_A_MEBIBYTE));
}

export function bytesOfGibibytes(size: Gibibytes) {
  return bytes.of(Math.round(plain(size) * BYTES_IN_A_GIBIBYTE));
}
