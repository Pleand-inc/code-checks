const ROUTE =
  /^(?:(?<server>.+?)\/)??(?:src\/)?app\/(?:(?<folder>.+)\/)?route\.tsx?$/;

export const SERVER_AT_THE_ROOT = ".";

const FOLDER_OF_PACKAGES = "node_modules";

const GROUP_OF_ROUTES = /^\(.*\)$/;

const PART_THAT_TAKES_EVERY_PATH = /^\[{1,2}\.\.\./;

const DECLARED_METHOD =
  /^export\s+(?:const|(?:async\s+)?function)\s+([A-Z]+)\b/gm;

const EXPORTED_NAMES = /^export\s*\{([^}]*)\}/gm;

const NAME_FOR_THE_OUTSIDE = /^(?:\S+\s+as\s+)?(\S+)$/;

export const METHODS_OF_A_LINE = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
] as const;

const METHODS_OF_A_ROUTE = [...METHODS_OF_A_LINE, "HEAD", "OPTIONS"] as const;

export function routeOfTheFile(file: string) {
  const found = ROUTE.exec(file);
  if (found === null || file.split("/").includes(FOLDER_OF_PACKAGES)) {
    return undefined;
  }
  const { server = SERVER_AT_THE_ROOT, folder = "" } = found.groups ?? {};
  const parts = folder
    .split("/")
    .filter((part) => part !== "" && !GROUP_OF_ROUTES.test(part));
  return {
    file,
    server,
    path: `/${parts.join("/")}` as const,
    takesEveryPath: parts.some((part) => PART_THAT_TAKES_EVERY_PATH.test(part)),
  };
}

function exportedNamesIn(text: string) {
  return [
    ...Array.from(text.matchAll(DECLARED_METHOD), ([, name]) => name),
    ...Array.from(text.matchAll(EXPORTED_NAMES), ([, names = ""]) =>
      names
        .split(",")
        .map((name) => NAME_FOR_THE_OUTSIDE.exec(name.trim())?.[1]),
    ).flat(),
  ];
}

export function methodsIn(text: string) {
  const names = new Set(exportedNamesIn(text));
  return METHODS_OF_A_ROUTE.filter((method) => names.has(method));
}

type Route = NonNullable<ReturnType<typeof routeOfTheFile>>;

export interface RouteWithItsMethods extends Route {
  methods: ReturnType<typeof methodsIn>;
}

export function callsOf({
  path,
  methods,
  takesEveryPath,
}: RouteWithItsMethods) {
  if (takesEveryPath) {
    return [];
  }
  return METHODS_OF_A_LINE.filter((method) => methods.includes(method)).map(
    (method) => `${method} ${path}` as const,
  );
}
