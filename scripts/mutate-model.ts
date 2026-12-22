import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  modulesWithTests,
  mutantOf,
  parsedModelOf,
  placesOf,
  replacedTextOf,
  replacementOf,
} from "code-checks/scripts/model-mutants";
import { plain } from "code-checks/values/kind";

const quint = fileURLToPath(
  new URL("../node_modules/.bin/quint", import.meta.url),
);

const {
  positionals: [modelFile],
} = parseArgs({ allowPositionals: true });

function parsedModelIn(folder: string, file: string) {
  const tree = join(folder, "tree.json");
  const sourceMap = join(folder, "source-map.json");
  const parsing = spawnSync(quint, [
    "parse",
    file,
    "--out",
    tree,
    "--source-map",
    sourceMap,
  ]);
  if (parsing.status !== 0) {
    throw new Error(
      `quint does not parse it\n${String(parsing.stdout)}${String(parsing.stderr)}`,
    );
  }
  return parsedModelOf(
    readFileSync(tree, "utf8"),
    readFileSync(sourceMap, "utf8"),
  );
}

function passesEveryModule(file: string, modules: string[]) {
  return modules.every(
    (module) => spawnSync(quint, ["test", file, "--main", module]).status === 0,
  );
}

function verdictOf(mutantFile: string, modules: string[]) {
  if (spawnSync(quint, ["typecheck", mutantFile]).status !== 0) {
    return "rejected";
  }
  if (passesEveryModule(mutantFile, modules)) {
    return "survived";
  }
  return "killed";
}

type Verdict = ReturnType<typeof verdictOf>;

function countOf(verdicts: Verdict[], counted: Verdict) {
  return verdicts.filter((verdict) => verdict === counted).length;
}

function oneLineOf(text: string) {
  return text.replaceAll(/\s+/g, " ");
}

function reportMutantsOf(file: string, folder: string) {
  const model = parsedModelIn(folder, file);
  const modules = modulesWithTests(model);
  if (modules.length === 0) {
    throw new Error("no module holds a test");
  }
  if (!passesEveryModule(file, modules)) {
    throw new Error("a test fails without a mutant");
  }
  const text = readFileSync(file, "utf8");
  const places = placesOf(model);
  const verdicts = places.map((place, index) => {
    const mutantFile = join(folder, `mutant-${index}.qnt`);
    writeFileSync(mutantFile, mutantOf(text, place));
    return verdictOf(mutantFile, modules);
  });
  for (const [index, place] of places.entries()) {
    if (verdicts[index] === "survived") {
      const replaced = oneLineOf(replacedTextOf(text, place));
      const replacement = oneLineOf(replacementOf(text, place));
      console.log(
        `survived ${file}:${plain(place.line)} ${replaced} -> ${replacement}`,
      );
    }
  }
  console.log(
    `${countOf(verdicts, "killed")} killed, ${countOf(verdicts, "survived")} survived, ${countOf(verdicts, "rejected")} rejected by Quint, of ${places.length} mutants`,
  );
}

if (modelFile === undefined) {
  console.error("usage: pnpm run mutate:models <file of a Quint model>");
  process.exitCode = 2;
} else {
  const folder = mkdtempSync(join(tmpdir(), "code-checks-model-mutants-"));
  try {
    reportMutantsOf(modelFile, folder);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${modelFile}: ${message}`);
    process.exitCode = 2;
  } finally {
    rmSync(folder, { recursive: true });
  }
}
