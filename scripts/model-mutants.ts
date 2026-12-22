import type { NodeId } from "code-checks/scripts/kinds-of-numbers";
import {
  idOfANode,
  placeCountedFromZero,
} from "code-checks/scripts/schemas-of-numbers";
import { plain } from "code-checks/values/kind";
import { line } from "code-checks/values/places";
import { z } from "zod";

const junctionOpcodes = z.enum(["and", "actionAll", "or", "actionAny"]);

type JunctionOpcode = z.infer<typeof junctionOpcodes>;

const KIND_OF_JUNCTION = {
  and: "conjunction",
  actionAll: "conjunction",
  or: "disjunction",
  actionAny: "disjunction",
} as const satisfies Record<JunctionOpcode, string>;

const REPLACEMENT_OF_JUNCT = {
  and: () => "true",
  actionAll: () => "true",
  or: () => "false",
  actionAny: (branch: string) => `all { false, ${branch} }` as const,
} satisfies Record<JunctionOpcode, (junct: string) => string>;

const junction = z.object({
  kind: z.literal("app"),
  opcode: junctionOpcodes,
  args: z.array(z.object({ id: idOfANode, opcode: z.string().optional() })),
});

const runDeclaration = z.object({
  qualifier: z.literal("run"),
  name: z.string(),
});

const position = z.object({
  line: placeCountedFromZero,
  col: placeCountedFromZero,
  index: placeCountedFromZero,
});

const treeOfQuint = z.object({
  modules: z.array(
    z.object({ name: z.string(), declarations: z.array(z.unknown()) }),
  ),
});

const sourceMapOfQuint = z.object({
  sourceIndex: z.record(z.string(), z.string()),
  map: z.record(z.string(), z.tuple([idOfANode, position, position])),
});

export function parsedModelOf(treeText: string, sourceMapText: string) {
  const sourceMap = sourceMapOfQuint.parse(JSON.parse(sourceMapText));
  const sources = Object.values(sourceMap.sourceIndex);
  if (sources.length !== 1) {
    throw new Error(
      `a model of one file is expected, and this one reads ${sources.join(", ")}`,
    );
  }
  return {
    modules: treeOfQuint.parse(JSON.parse(treeText)).modules,
    positions: sourceMap.map,
  };
}

type ParsedModel = ReturnType<typeof parsedModelOf>;

function partsOf(node: unknown) {
  const list = z.array(z.unknown()).safeParse(node);
  if (list.success) {
    return list.data;
  }
  const object = z.record(z.string(), z.unknown()).safeParse(node);
  return object.success ? Object.values(object.data) : [];
}

function nodesIn(root: unknown) {
  const found = [root];
  for (const node of found) {
    found.push(...partsOf(node));
  }
  return found;
}

function namesOfRuns(declarations: unknown[]) {
  return declarations.flatMap((declared) => {
    const run = runDeclaration.safeParse(declared);
    return run.success ? [run.data.name] : [];
  });
}

function kindOf(opcode: unknown) {
  const parsed = junctionOpcodes.safeParse(opcode);
  return parsed.success ? KIND_OF_JUNCTION[parsed.data] : undefined;
}

function junctsOf(node: unknown) {
  const parsed = junction.safeParse(node);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.args
    .filter((junct) => kindOf(junct.opcode) !== kindOf(parsed.data.opcode))
    .map((junct) => ({ id: junct.id, junction: parsed.data.opcode }));
}

function positionOf(model: ParsedModel, id: NodeId) {
  const range = model.positions[String(plain(id))];
  if (range === undefined) {
    throw new Error(
      `the source map gives no position for the node ${plain(id)}`,
    );
  }
  return range;
}

export function placesOf(model: ParsedModel) {
  return model.modules
    .flatMap((module) => module.declarations)
    .filter((declared) => namesOfRuns([declared]).length === 0)
    .flatMap(nodesIn)
    .flatMap(junctsOf)
    .map((junct) => {
      const [, start, end] = positionOf(model, junct.id);
      return {
        start: start.index,
        end: end.index,
        line: line.of(plain(start.line) + 1),
        junction: junct.junction,
      };
    })
    .toSorted((first, second) => plain(first.start) - plain(second.start));
}

export type Place = ReturnType<typeof placesOf>[number];

export function replacedTextOf(text: string, place: Place) {
  return text.slice(plain(place.start), plain(place.end) + 1);
}

export function replacementOf(text: string, place: Place) {
  return REPLACEMENT_OF_JUNCT[place.junction](replacedTextOf(text, place));
}

export function mutantOf(text: string, place: Place) {
  return (
    text.slice(0, plain(place.start)) +
    replacementOf(text, place) +
    text.slice(plain(place.end) + 1)
  );
}

export function modulesWithTests(model: ParsedModel) {
  return model.modules
    .filter((module) =>
      namesOfRuns(module.declarations).some((name) => name.endsWith("Test")),
    )
    .map((module) => module.name);
}
