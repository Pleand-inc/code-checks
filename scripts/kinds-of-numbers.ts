import { type Kind, kindOf } from "code-checks/values/kind";
import { count, finite, fromZero, type SetOf } from "code-checks/values/sets";

const countFromOne = {
  names: count.names,
  holds: (value) => count.holds(value) && value > 0,
} satisfies SetOf<"whole" | "fromZero">;

export const countOfProcesses = kindOf(["count", "processes"], count);

export type CountOfProcesses = Kind<typeof countOfProcesses>;

export const cores = kindOf(["cores"], finite);

export type Cores = Kind<typeof cores>;

export const percent = kindOf(["percent"], fromZero);

export const entryNumber = kindOf(["entryNumber"], countFromOne);

export type EntryNumber = Kind<typeof entryNumber>;

export const column = kindOf(["column"], countFromOne);

export type Column = Kind<typeof column>;

export const nodeId = kindOf(["nodeId"], count);

export type NodeId = Kind<typeof nodeId>;

export const countOfPaths = kindOf(["count", "paths"], count);

export type CountOfPaths = Kind<typeof countOfPaths>;

export const depth = kindOf(["depth"], count);

export type Depth = Kind<typeof depth>;
