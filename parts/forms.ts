import * as z from "zod";

export const layers = ["L", "E", "R", "H", "Q"] as const;

export const mutators = [
  "ArithmeticOperator",
  "ArrayDeclaration",
  "ArrowFunction",
  "AssignmentOperator",
  "BlockStatement",
  "BooleanLiteral",
  "CallExpression",
  "ConditionalExpression",
  "EqualityOperator",
  "LogicalOperator",
  "MethodExpression",
  "ObjectLiteral",
  "OptionalChaining",
  "Regex",
  "StringLiteral",
  "UnaryOperator",
  "UpdateOperator",
] as const;

const words = z.string().trim().min(1);

const principles = z
  .array(words)
  .describe(
    "The numbers of the sentences of docs/principles.md that this stands on",
  );

const numberOfAKind = z.string().regex(/^S-[1-9]\d*$/, {
  error: (issue) =>
    `${String(issue.input)} is not of the form S-<count>` as const,
});

const waitForm = z.strictObject({
  on: words.describe("What the code waits on"),
  bound: words.describe(
    "What ends the wait when what it waits on does not come, such as a time or a signal",
  ),
});

const stayForm = z.strictObject({
  code: words.describe(
    "The code where the mutant stands, written long enough to stand once in the file of the part",
  ),
  kind: numberOfAKind.describe(
    "The number of the kind of mutant that stays, which says why the mutant changes nothing that a test can see",
  ),
});

export const entryForm = z.strictObject({
  path: words.describe(
    "The path of the file of the part, from the root of the repository",
  ),
  layer: z
    .enum(layers, {
      error: (issue) =>
        `${String(issue.input)} is not one of the layers ${layers.join(", ")}` as const,
    })
    .describe(
      "The layer of the part: L logic, E program entry, R lint rule, H test helper, Q model",
    ),
  summary: words.describe("What the part does, in one sentence"),
  owns: z
    .array(words)
    .describe(
      "The test files that were written to judge the part, and that alone judge its mutants",
    ),
  waits: z
    .array(waitForm)
    .describe("What the code of the part waits on, each with its bound"),
  stays: z
    .array(stayForm)
    .describe(
      "The mutants of the part that stay, each at its code with its kind",
    ),
  from: principles,
});

export const kindForm = z.strictObject({
  number: numberOfAKind.describe(
    "The number of the kind, which entries point at and which is not changed",
  ),
  name: words.describe("The name of the kind"),
  sentence: words.describe(
    "Why a mutant of the kind changes nothing that a test can see",
  ),
  mutators: z
    .array(z.enum(mutators))
    .min(1)
    .describe("The names of the mutators of StrykerJS that make the kind"),
  from: principles,
});

export type Entry = z.infer<typeof entryForm>;

export type Kind = z.infer<typeof kindForm>;
