import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { hash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

import * as z from "zod";

const FILE_OF_THE_TOOLS = "released-tools.json";

const SYSTEMS = [
  "darwin-arm64",
  "darwin-amd64",
  "linux-arm64",
  "linux-amd64",
] as const;

type System = (typeof SYSTEMS)[number];

const SYSTEMS_OF_COMPUTERS = new Map<string, System>([
  ["darwin-arm64", "darwin-arm64"],
  ["darwin-x64", "darwin-amd64"],
  ["linux-arm64", "linux-arm64"],
  ["linux-x64", "linux-amd64"],
]);

const ORIGIN_WHERE_NONE_IS_NAMED = "https://github.com";

const LIMIT_OF_A_DOWNLOAD_IN_SECONDS = "300";

const CHARACTERS_OF_A_CHECKSUM_IN_A_PLACE = 16;

const ARCHIVE_OF_A_TRY = "archive.tar.gz";

const LINE_OF_A_CHECKSUM = /^([0-9a-f]{64}) {2}(.+)$/gm;

export const release = z.strictObject({
  repository: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/, "is not an owner and a name with a slash"),
  version: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, "is not three numbers with dots between them"),
});

type Release = z.infer<typeof release>;

const checksums = z.record(
  z.enum(SYSTEMS),
  z
    .string()
    .regex(/^[0-9a-f]{64}$/, "is not 64 characters of small hexadecimal"),
);

const entry = release.extend({ sha256: checksums });

type Entry = z.infer<typeof entry>;

const releasedTools = z.record(z.string(), entry);

type ReleasedTools = z.infer<typeof releasedTools>;

const cacheFolderNamed = z
  .string()
  .refine(isAbsolute)
  .optional()
  .catch(undefined);

const originNamed = z
  .url()
  .or(z.literal("").transform(() => ORIGIN_WHERE_NONE_IS_NAMED))
  .default(ORIGIN_WHERE_NONE_IS_NAMED);

export class ToolWithoutAnEntry extends Error {}

function refusalOf(error: z.ZodError) {
  return new Error(
    error.issues
      .map(({ path, message }) =>
        [FILE_OF_THE_TOOLS, ...path, message].join(": "),
      )
      .join("\n"),
  );
}

function jsonOf(text: string) {
  try {
    return z.unknown().parse(JSON.parse(text));
  } catch {
    throw new Error(`${FILE_OF_THE_TOOLS}: it is not JSON`);
  }
}

function releasedToolsIn(root: string) {
  const file = join(root, FILE_OF_THE_TOOLS);
  if (!existsSync(file)) {
    throw new Error(`${FILE_OF_THE_TOOLS}: ${root} holds no such file`);
  }
  const read = releasedTools.safeParse(jsonOf(readFileSync(file, "utf8")));
  if (!read.success) {
    throw refusalOf(read.error);
  }
  return read.data;
}

function entryOf(tool: string, tools: ReleasedTools) {
  if (!Object.hasOwn(tools, tool)) {
    throw new ToolWithoutAnEntry(
      `${FILE_OF_THE_TOOLS} names no tool ${tool}; it names: ${Object.keys(tools).join(", ")}`,
    );
  }
  return tools[tool];
}

function systemOfThisComputer() {
  const computer = `${process.platform}-${process.arch}` as const;
  const system = SYSTEMS_OF_COMPUTERS.get(computer);
  if (system === undefined) {
    throw new Error(
      `a release holds no archive for the system ${computer}; it holds one for each of: ${SYSTEMS.join(", ")}`,
    );
  }
  return system;
}

function cacheFolder() {
  const named = cacheFolderNamed.parse(process.env.XDG_CACHE_HOME);
  if (named !== undefined) {
    return named;
  }
  return process.platform === "darwin"
    ? join(homedir(), "Library", "Caches")
    : join(homedir(), ".cache");
}

function originOfTheReleases() {
  const read = originNamed.safeParse(process.env.RELEASED_TOOLS_ORIGIN);
  if (!read.success) {
    throw new Error("RELEASED_TOOLS_ORIGIN names no address");
  }
  return read.data;
}

function addressOf(file: string, { repository, version }: Release) {
  const address = new URL(originOfTheReleases());
  address.pathname = [
    address.pathname.replace(/\/$/, ""),
    repository,
    "releases",
    "download",
    `v${version}`,
    file,
  ].join("/");
  return address.href;
}

function faultOf(run: SpawnSyncReturns<string>) {
  return run.error?.message ?? run.stderr.trim();
}

function downloaded(address: string, words: string[] = []) {
  const run = spawnSync(
    "curl",
    [
      "--fail",
      "--location",
      "--silent",
      "--show-error",
      "--max-time",
      LIMIT_OF_A_DOWNLOAD_IN_SECONDS,
      ...words,
      address,
    ],
    { encoding: "utf8" },
  );
  if (run.status !== 0) {
    throw new Error(`${address}: the download failed: ${faultOf(run)}`);
  }
  return run.stdout;
}

function archiveOf(tool: string, system: System) {
  return `${tool}-${system}.tar.gz` as const;
}

function archiveForThisComputer(tool: string, named: Entry) {
  const system = systemOfThisComputer();
  return {
    tool,
    file: archiveOf(tool, system),
    repository: named.repository,
    version: named.version,
    checksum: named.sha256[system],
  };
}

type Archive = ReturnType<typeof archiveForThisComputer>;

function refuseAnotherChecksum(file: string, archive: Archive) {
  const arrived = hash("sha256", readFileSync(file));
  if (arrived !== archive.checksum) {
    throw new Error(
      `${archive.tool} ${archive.version}: the archive has the checksum ${arrived}, and ${FILE_OF_THE_TOOLS} names ${archive.checksum}`,
    );
  }
}

function programTakenIn(folder: string, archive: Archive) {
  const file = join(folder, ARCHIVE_OF_A_TRY);
  downloaded(addressOf(archive.file, archive), ["--output", file]);
  refuseAnotherChecksum(file, archive);
  const unpacking = spawnSync("tar", ["-xzf", ARCHIVE_OF_A_TRY], {
    cwd: folder,
    encoding: "utf8",
  });
  if (unpacking.status !== 0) {
    throw new Error(
      `${archive.tool} ${archive.version}: tar did not unpack the archive: ${faultOf(unpacking)}`,
    );
  }
  const program = join(folder, archive.tool);
  if (lstatSync(program, { throwIfNoEntry: false })?.isFile() !== true) {
    throw new Error(
      `${archive.tool} ${archive.version}: the archive holds no file ${archive.tool}`,
    );
  }
  return program;
}

function putTheProgramAt(place: string, archive: Archive) {
  const folderOfTheEntry = dirname(place);
  const folderOfTheTool = dirname(folderOfTheEntry);
  mkdirSync(folderOfTheTool, { recursive: true });
  const folderOfTheTry = mkdtempSync(join(folderOfTheTool, "try-"));
  try {
    const program = programTakenIn(folderOfTheTry, archive);
    mkdirSync(folderOfTheEntry, { recursive: true });
    if (!existsSync(place)) {
      renameSync(program, place);
    }
  } finally {
    rmSync(folderOfTheTry, { recursive: true, force: true });
  }
}

export function programOfTheReleasedTool(root: string, tool: string) {
  const archive = archiveForThisComputer(
    tool,
    entryOf(tool, releasedToolsIn(root)),
  );
  const place = join(
    cacheFolder(),
    "released-tools",
    tool,
    `${archive.version}-${archive.checksum.slice(0, CHARACTERS_OF_A_CHECKSUM_IN_A_PLACE)}`,
    tool,
  );
  if (!existsSync(place)) {
    putTheProgramAt(place, archive);
  }
  return place;
}

function checksumsOfTheRelease(tool: string, named: Release) {
  const address = addressOf("SHA256SUMS", named);
  const given = new Map(
    Array.from(
      downloaded(address).matchAll(LINE_OF_A_CHECKSUM),
      ([, checksum, file]) => [file, checksum],
    ),
  );
  const missing = SYSTEMS.map((system) => archiveOf(tool, system)).filter(
    (archive) => !given.has(archive),
  );
  if (missing.length > 0) {
    throw new Error(`${address} holds no checksum of ${missing.join(", ")}`);
  }
  return checksums.parse(
    Object.fromEntries(
      SYSTEMS.map((system) => [system, given.get(archiveOf(tool, system))]),
    ),
  );
}

export function writeTheEntryOf(tool: string, named: Release, root: string) {
  const file = join(root, FILE_OF_THE_TOOLS);
  const tools = existsSync(file) ? releasedToolsIn(root) : {};
  const written = {
    ...tools,
    [tool]: {
      repository: named.repository,
      version: named.version,
      sha256: checksumsOfTheRelease(tool, named),
    },
  } satisfies ReleasedTools;
  writeFileSync(file, `${JSON.stringify(written, undefined, 2)}\n`);
}
