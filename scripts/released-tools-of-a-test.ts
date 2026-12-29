import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

import {
  folderOfATest,
  programNamed,
} from "code-checks/scripts/ledger-of-a-test";
import { repositoryOfGitWith } from "code-checks/scripts/repository-of-a-test";

export const runAReleasedTool = join(
  import.meta.dirname,
  "run-a-released-tool.ts",
);

export const writeAReleasedTool = join(
  import.meta.dirname,
  "write-a-released-tool.ts",
);

export const SYSTEMS_OF_A_RELEASE = [
  "darwin-arm64",
  "darwin-amd64",
  "linux-arm64",
  "linux-amd64",
];

export const systemOfThisMachine =
  `${process.platform}-${process.arch === "x64" ? "amd64" : process.arch}` as const;

interface ReleaseOfATest {
  tool: string;
  repository: string;
  version: string;
}

export const COUNTER = {
  tool: "counter",
  repository: "example/counter",
  version: "1.0.0",
} satisfies ReleaseOfATest;

export const MIXER = {
  tool: "mixer",
  repository: "example/mixer",
  version: "2.10.3",
} satisfies ReleaseOfATest;

export function pathInTheOrigin(named: ReleaseOfATest, file: string) {
  return `${named.repository}/releases/download/v${named.version}/${file}` as const;
}

export function archiveOfThisMachine(named: ReleaseOfATest) {
  return pathInTheOrigin(
    named,
    `${named.tool}-${systemOfThisMachine}.tar.gz` as const,
  );
}

function packed(
  archive: string,
  system: string,
  files: Record<string, string>,
) {
  const folder = folderOfATest("packed");
  for (const [name, text] of Object.entries(files)) {
    const program = join(folder, name);
    writeFileSync(program, `#!/bin/sh\nsystem=${system}\n${text}\n`);
    chmodSync(program, 0o755);
  }
  const packing = spawnSync(
    "tar",
    ["-czf", archive, "-C", folder, ...Object.keys(files)],
    { encoding: "utf8" },
  );
  if (packing.status !== 0) {
    throw new Error(packing.stderr);
  }
  return hash("sha256", readFileSync(archive));
}

export function sumsOf(checksums: Record<string, string>, tool: string) {
  return Object.entries(checksums)
    .map(
      ([system, checksum]) =>
        `${checksum}  ${tool}-${system}.tar.gz\n` as const,
    )
    .join("");
}

export function releaseIn(
  origin: string,
  named: ReleaseOfATest,
  files: Record<string, string>,
) {
  const folder = dirname(join(origin, pathInTheOrigin(named, "SHA256SUMS")));
  mkdirSync(folder, { recursive: true });
  const sha256 = Object.fromEntries(
    SYSTEMS_OF_A_RELEASE.map((system) => [
      system,
      packed(join(folder, `${named.tool}-${system}.tar.gz`), system, files),
    ]),
  );
  writeFileSync(join(folder, "SHA256SUMS"), sumsOf(sha256, named.tool));
  return { repository: named.repository, version: named.version, sha256 };
}

type EntryOfATest = ReturnType<typeof releaseIn>;

export function placeIn(cache: string, tool: string, entry: EntryOfATest) {
  const checksum = entry.sha256[systemOfThisMachine].slice(0, 16);
  return join(
    cache,
    "released-tools",
    tool,
    `${entry.version}-${checksum}`,
    tool,
  );
}

export function textOfTheTools(tools: Record<string, unknown>) {
  return `${JSON.stringify(tools, undefined, 2)}\n` as const;
}

export function repositoryThatNames(tools: Record<string, unknown>) {
  return repositoryOfGitWith({ "released-tools.json": textOfTheTools(tools) });
}

export const STARTS_THE_REAL_ONE = 'exec "$name" "$@"';

export function computerWith(
  origin: string,
  standIns: { curl?: string; tar?: string } = {},
) {
  const records = folderOfATest("starts");
  const cache = folderOfATest("cache");
  function standInFor(name: string, script = STARTS_THE_REAL_ONE) {
    return dirname(
      programNamed(
        name,
        [
          `name=${name}`,
          `record='${join(records, name)}'`,
          String.raw`printf '%s\n' "$*" >> "$record"`,
          `PATH='${process.env.PATH}'`,
          script,
        ].join("\n"),
      ),
    );
  }
  function startsOf(name: string) {
    const record = join(records, name);
    return existsSync(record)
      ? readFileSync(record, "utf8").split("\n").slice(0, -1)
      : [];
  }
  return {
    cache,
    variables: {
      PATH: [
        standInFor("curl", standIns.curl),
        standInFor("tar", standIns.tar),
        process.env.PATH,
      ].join(delimiter),
      HOME: folderOfATest("home"),
      XDG_CACHE_HOME: cache,
      RELEASED_TOOLS_ORIGIN: pathToFileURL(origin).href,
    },
    startsOf,
    addressesAskedFor: () =>
      startsOf("curl").flatMap((words) =>
        words.split(" ").filter((word) => word.includes("://")),
      ),
  };
}

export function addressIn(origin: string, path: string) {
  return pathToFileURL(join(origin, path)).href;
}

export function computerOf(platform: string, processor: string) {
  const code = Object.entries({ platform, arch: processor })
    .map(
      ([name, value]) =>
        `Object.defineProperty(process, "${name}", { value: "${value}" });` as const,
    )
    .join("");
  return {
    NODE_OPTIONS:
      `--import=data:text/javascript,${encodeURIComponent(code)}` as const,
  };
}

export function runOf(
  words: string[],
  more: { folder: string; variables: NodeJS.ProcessEnv; input?: string },
) {
  const run = spawnSync(process.execPath, words, {
    cwd: more.folder,
    encoding: "utf8",
    env: { ...process.env, ...more.variables },
    input: more.input ?? "",
  });
  return {
    status: run.status,
    signal: run.signal,
    stdout: run.stdout,
    stderr: run.stderr,
  };
}

export function filesUnder(folder: string) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((found) => !found.isDirectory())
    .map((found) => relative(folder, join(found.parentPath, found.name)))
    .toSorted();
}
