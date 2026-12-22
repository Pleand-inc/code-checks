import { type Kind, kindOf } from "code-checks/values/kind";
import { count } from "code-checks/values/sets";

const LAST_EXIT_STATUS = 255;

export const processId = kindOf(["processId"], {
  names: count.names,
  holds: (value) => count.holds(value) && value > 0,
});

export type ProcessId = Kind<typeof processId>;

export const exitStatus = kindOf(["exitStatus"], {
  names: count.names,
  holds: (value) => count.holds(value) && value <= LAST_EXIT_STATUS,
});

export type ExitStatus = Kind<typeof exitStatus>;
