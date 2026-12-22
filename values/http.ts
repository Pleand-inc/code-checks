import { type Kind, kindOf } from "code-checks/values/kind";
import { count } from "code-checks/values/sets";

const FIRST_STATUS = 100;

const LAST_STATUS = 599;

export const httpStatus = kindOf(["httpStatus"], {
  names: count.names,
  holds: (value) =>
    count.holds(value) && value >= FIRST_STATUS && value <= LAST_STATUS,
});

export type HttpStatus = Kind<typeof httpStatus>;
