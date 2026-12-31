import type {
  Calls,
  CallsAtTheBase,
  CallsOfAServer,
} from "code-checks/scripts/file-of-calls";
import { FILE_OF_CALLS, linesOf } from "code-checks/scripts/file-of-calls";
import { faultsOfTheForm } from "code-checks/scripts/form-of-the-guide";
import type { RouteWithItsMethods } from "code-checks/scripts/routes-of-servers";
import {
  callsOf,
  METHODS_OF_A_LINE,
  SERVER_AT_THE_ROOT,
} from "code-checks/scripts/routes-of-servers";

const CALL = new RegExp(`^(?:${METHODS_OF_A_LINE.join("|")}) /\\S*$`);

const ENDING_OF_A_TEST = /\.test\.tsx?$/;

const NAME_OF_A_PART = /\[[^[\]]+\]/g;

function isACall(line: string) {
  return CALL.test(line);
}

export function faultsOfTheRoutes(routes: RouteWithItsMethods[]) {
  return routes
    .filter(({ methods, takesEveryPath }) => {
      return methods.length === 0 && !takesEveryPath;
    })
    .map(
      ({ file, server }) =>
        `${server}: ${file}: no method can be read from its exports: export each as "export const GET", "export function GET", "export async function GET" or "export { answer as GET }"` as const,
    );
}

function faultsOfTheLines(
  lists: CallsOfAServer,
  routes: RouteWithItsMethods[],
) {
  const lines = linesOf(lists);
  const listed = new Set(lines);
  const calls = new Set<string>(routes.flatMap(callsOf));
  const aRouteTakesEveryPath = routes.some((route) => route.takesEveryPath);
  return [
    ...Array.from(calls)
      .filter((call) => !listed.has(call))
      .map(
        (call) =>
          `${call}: no list has this call: write it into "guide", or into "caller" with who sets its form` as const,
      ),
    ...Array.from(listed)
      .filter((line) => !isACall(line))
      .map(
        (line) =>
          `${line}: this line is no call: write ${METHODS_OF_A_LINE.join(", ")} with a space and a path after it` as const,
      ),
    ...Array.from(listed)
      .filter(
        (line) => isACall(line) && !calls.has(line) && !aRouteTakesEveryPath,
      )
      .map(
        (line) => `${line}: no route answers it: take the line out` as const,
      ),
    ...Array.from(listed)
      .filter((line) => lines.indexOf(line) !== lines.lastIndexOf(line))
      .map((line) => `${line}: it stands twice: keep one line` as const),
  ];
}

function faultsOfTheGuide(
  lists: CallsOfAServer,
  routes: RouteWithItsMethods[],
) {
  const answered = new Set<string>([
    ...routes.flatMap(callsOf),
    ...(routes.some((route) => route.takesEveryPath) ? linesOf(lists) : []),
  ]);
  return lists.guide
    .filter(isACall)
    .flatMap((call) =>
      faultsOfTheForm(call, answered).map(
        (fault) => `${call}: ${fault}` as const,
      ),
    );
}

function faultsOfTheReasons({ caller }: CallsOfAServer) {
  return Object.entries(caller)
    .filter(([, reason]) => reason.trim() === "")
    .map(
      ([call]) =>
        `${call}: its reason is empty: write who sets its form and why` as const,
    );
}

function isATestOf(server: string, file: string) {
  return (
    ENDING_OF_A_TEST.test(file) &&
    (server === SERVER_AT_THE_ROOT || file.startsWith(`${server}/`))
  );
}

function faultsOfTheTestThatCompares(
  { comparedBy }: CallsOfAServer,
  routes: RouteWithItsMethods[],
  files: ReadonlySet<string>,
) {
  const takesEveryPath = routes.find((route) => route.takesEveryPath);
  if (comparedBy === undefined) {
    return takesEveryPath === undefined
      ? []
      : [
          `${takesEveryPath.file}: the calls of this route cannot be read: name in "comparedBy" the test that compares them with ${FILE_OF_CALLS}` as const,
        ];
  }
  if (takesEveryPath === undefined) {
    return [
      `comparedBy: the calls of each route of this server are read: take "comparedBy" out`,
    ];
  }
  if (!isATestOf(takesEveryPath.server, comparedBy)) {
    return [
      `comparedBy: ${comparedBy} is no test of this server: name a file below its folder that ends with .test.ts or .test.tsx and compares the calls with ${FILE_OF_CALLS}` as const,
    ];
  }
  return files.has(comparedBy)
    ? []
    : [
        `comparedBy: ${comparedBy} is not there: name the test that compares the calls with ${FILE_OF_CALLS}` as const,
      ];
}

function faultsOfTheServer(
  lists: CallsOfAServer | undefined,
  routes: RouteWithItsMethods[],
  files: ReadonlySet<string>,
) {
  if (lists === undefined) {
    return [
      `${FILE_OF_CALLS} has no key for this server: add it with "guide", "before" and "caller"` as const,
    ];
  }
  if (routes.length === 0) {
    return [
      `no route of this server is there: take its key out of ${FILE_OF_CALLS}` as const,
    ];
  }
  return [
    ...faultsOfTheLines(lists, routes),
    ...faultsOfTheGuide(lists, routes),
    ...faultsOfTheReasons(lists),
    ...faultsOfTheTestThatCompares(lists, routes, files),
  ];
}

export function faultsOfTheCalls(
  calls: Calls,
  routes: RouteWithItsMethods[],
  files: ReadonlySet<string>,
) {
  const servers = new Set([
    ...Object.keys(calls),
    ...routes.map(({ server }) => server),
  ]);
  return Array.from(servers)
    .toSorted()
    .flatMap((server) =>
      faultsOfTheServer(
        calls[server],
        routes.filter((route) => route.server === server),
        files,
      ).map((fault) => `${server}: ${fault}` as const),
    );
}

function withoutTheNamesOfItsParts(call: string) {
  return call.replaceAll(NAME_OF_A_PART, "[]");
}

function linesOfBeforeByTheirCall(calls: CallsAtTheBase) {
  const lines = Object.entries(calls).flatMap(([server, { before }]) =>
    Array.from(new Set(before), (call) => ({ server, call })),
  );
  return Map.groupBy(lines, ({ call }) => withoutTheNamesOfItsParts(call));
}

export function faultsOfTheCallsAddedToBefore(
  calls: Calls,
  callsAtTheBase: CallsAtTheBase,
  base: string,
) {
  const linesAtTheBase = linesOfBeforeByTheirCall(callsAtTheBase);
  return Array.from(linesOfBeforeByTheirCall(calls)).flatMap(
    ([call, lines]) => {
      const earlier = linesAtTheBase.get(call) ?? [];
      if (lines.length <= earlier.length) {
        return [];
      }
      const earlierServers = new Set(earlier.map(({ server }) => server));
      const added = lines.filter(({ server }) => !earlierServers.has(server));
      return (added.length === 0 ? lines : added).map(
        (line) =>
          `${line.server}: ${line.call}: "before" of all servers has this call more often than where this branch left ${base}, and that list only gets shorter: bring the call to the guide` as const,
      );
    },
  );
}
