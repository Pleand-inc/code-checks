const HEADING_OF_THE_PARTS = /^The parts of this check, (\d+):$/;

export function linesOfTheParts(paths: string[]) {
  return [`The parts of this check, ${paths.length}:`, ...paths].join("\n");
}

export function partsInTheLines(lines: string[]) {
  for (const [heading, line] of lines.entries()) {
    const count = HEADING_OF_THE_PARTS.exec(line)?.[1];
    if (count !== undefined) {
      return lines.slice(heading + 1, heading + 1 + Number(count));
    }
  }
  return [];
}
