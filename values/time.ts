import { type Kind, kindOf, plain } from "code-checks/values/kind";
import { count, fromZero } from "code-checks/values/sets";

const MILLISECONDS_IN_A_SECOND = 1_000;

const MILLISECONDS_IN_A_MINUTE = 60_000;

export const milliseconds = kindOf(["milliseconds"], count);

export type Milliseconds = Kind<typeof milliseconds>;

export const seconds = kindOf(["seconds"], fromZero);

export type Seconds = Kind<typeof seconds>;

export const minutes = kindOf(["minutes"], fromZero);

export type Minutes = Kind<typeof minutes>;

export function millisecondsOfSeconds(length: Seconds) {
  return milliseconds.of(Math.round(plain(length) * MILLISECONDS_IN_A_SECOND));
}

export function millisecondsOfMinutes(length: Minutes) {
  return milliseconds.of(Math.round(plain(length) * MILLISECONDS_IN_A_MINUTE));
}
