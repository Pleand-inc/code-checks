import { matchesGlob } from "node:path";

const ANY_FOLDERS = "**";

function withoutADotAtTheStartOfAName(path: string) {
  return path
    .split("/")
    .map((name) => (name === ANY_FOLDERS ? name : (`_${name}` as const)))
    .join("/");
}

export function isAText(path: string, patterns: string[]) {
  return patterns.some((pattern) =>
    matchesGlob(
      withoutADotAtTheStartOfAName(path),
      withoutADotAtTheStartOfAName(pattern),
    ),
  );
}

export function holdsCode(files: string[], patterns: string[]) {
  return files.some((file) => !isAText(file, patterns));
}
