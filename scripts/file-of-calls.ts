import { isPair, isScalar, parseDocument, visit } from "yaml";
import * as z from "zod";

export const FILE_OF_CALLS = "calls.json";

const callsForm = z.record(
  z.string(),
  z.strictObject({
    guide: z.array(z.string()),
    before: z.array(z.string()),
    caller: z.record(z.string(), z.string()),
    comparedBy: z.string().optional(),
  }),
);

const callsAtTheBaseForm = z.record(
  z.string(),
  z.looseObject({ before: z.array(z.string()).default([]) }),
);

export type Calls = z.infer<typeof callsForm>;

export type CallsOfAServer = Calls[string];

export type CallsAtTheBase = z.infer<typeof callsAtTheBaseForm>;

function nameOf(node: unknown) {
  return isPair(node) && isScalar(node.key) ? String(node.key.value) : "";
}

function namesThatStandTwiceIn(text: string) {
  const found = new Array<string>();
  visit(parseDocument(text, { uniqueKeys: false }), {
    Map(_, map, ancestors) {
      const names = map.items.map(nameOf);
      const place = ancestors.filter(isPair).map(nameOf);
      for (const name of new Set(
        names.filter((each, index) => names.indexOf(each) !== index),
      )) {
        found.push([...place, name].join(": "));
      }
    },
  });
  return found;
}

function inOneLine(text: string) {
  return text.replaceAll(/\s+/g, " ");
}

function faultOfTheIssue({ path, message }: z.core.$ZodIssue) {
  return [FILE_OF_CALLS, ...path.map(String), inOneLine(message)].join(": ");
}

function jsonIn(text: string) {
  try {
    return { json: z.json().parse(JSON.parse(text)), faults: [] };
  } catch (error) {
    return {
      json: undefined,
      faults: [
        `${FILE_OF_CALLS}: it is no JSON: ${inOneLine(String(error))}` as const,
      ],
    };
  }
}

export function readingOfTheCalls(text: string) {
  const { json, faults } = jsonIn(text);
  if (json === undefined) {
    return { calls: undefined, faults };
  }
  const read = callsForm.safeParse(json);
  return {
    calls: read.data,
    faults: [
      ...(read.error?.issues.map(faultOfTheIssue) ?? []),
      ...namesThatStandTwiceIn(text).map(
        (name) =>
          `${name}: this name stands twice: keep one of the two` as const,
      ),
    ],
  };
}

export function callsAtTheBaseIn(text: string) {
  return callsAtTheBaseForm.safeParse(jsonIn(text).json).data;
}

export function linesOf({ guide, before, caller }: CallsOfAServer) {
  return [...guide, ...before, ...Object.keys(caller)];
}
