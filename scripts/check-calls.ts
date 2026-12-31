import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import {
  faultsOfTheCalls,
  faultsOfTheCallsAddedToBefore,
  faultsOfTheRoutes,
} from "code-checks/scripts/faults-of-calls";
import type { Calls } from "code-checks/scripts/file-of-calls";
import {
  callsAtTheBaseIn,
  FILE_OF_CALLS,
  readingOfTheCalls,
} from "code-checks/scripts/file-of-calls";
import { filesNotIgnoredIn } from "code-checks/scripts/files-not-ignored";
import { gitIn } from "code-checks/scripts/lines-of-the-branch";
import type { RouteWithItsMethods } from "code-checks/scripts/routes-of-servers";
import {
  methodsIn,
  routeOfTheFile,
} from "code-checks/scripts/routes-of-servers";

const { base } = parseArgs({
  options: { base: { type: "string", default: "origin/develop" } },
}).values;

const root = process.cwd();

function routesAmong(files: string[]) {
  return files.flatMap((file) => {
    const route = routeOfTheFile(file);
    return route === undefined
      ? []
      : [{ ...route, methods: methodsIn(readFileSync(file, "utf8")) }];
  });
}

function commitWhereTheBranchLeftTheBase() {
  try {
    return gitIn(root, ["merge-base", "HEAD", base]).trim();
  } catch {
    return undefined;
  }
}

function faultsAgainstTheBase(calls: Calls) {
  const commit = commitWhereTheBranchLeftTheBase();
  if (commit === undefined) {
    return [
      `${FILE_OF_CALLS}: the commit where this branch left ${base} cannot be read, whose "before" the check compares: fetch ${base} with its history, or name another base with --base` as const,
    ];
  }
  if (gitIn(root, ["ls-tree", "--name-only", commit, FILE_OF_CALLS]) === "") {
    return [];
  }
  const callsAtTheBase = callsAtTheBaseIn(
    gitIn(root, ["show", `${commit}:./${FILE_OF_CALLS}`]),
  );
  return callsAtTheBase === undefined
    ? [
        `${FILE_OF_CALLS}: the file where this branch left ${base} has not the form of the check: name another base with --base` as const,
      ]
    : faultsOfTheCallsAddedToBefore(calls, callsAtTheBase, base);
}

function readingOfTheRepository(
  routes: RouteWithItsMethods[],
  files: ReadonlySet<string>,
) {
  if (!existsSync(FILE_OF_CALLS)) {
    return {
      calls: {},
      faults:
        routes.length === 0
          ? []
          : [
              `${FILE_OF_CALLS}: it is missing, and ${routes.length} files of routes are there: write it at the root with a key for each server` as const,
            ],
    };
  }
  const { calls, faults } = readingOfTheCalls(
    readFileSync(FILE_OF_CALLS, "utf8"),
  );
  if (calls === undefined) {
    return { calls: {}, faults };
  }
  return {
    calls,
    faults: [
      ...faults,
      ...faultsOfTheCalls(calls, routes, files),
      ...faultsAgainstTheBase(calls),
    ],
  };
}

function lineOfTheCounts(calls: Calls) {
  const lists = Object.values(calls);
  const guide = lists.flatMap((list) => list.guide);
  const before = lists.flatMap((list) => list.before);
  const caller = lists.flatMap((list) => Object.keys(list.caller));
  return `${FILE_OF_CALLS}: ${guide.length} calls of "guide", ${before.length} of "before" and ${caller.length} of "caller" were read` as const;
}

const files = filesNotIgnoredIn(root);
const routes = routesAmong(files);
const { calls, faults } = readingOfTheRepository(routes, new Set(files));
const everyFault = [...faultsOfTheRoutes(routes), ...faults];
if (everyFault.length > 0) {
  console.log(everyFault.join("\n"));
  process.exitCode = 1;
} else {
  console.log(lineOfTheCounts(calls));
}
