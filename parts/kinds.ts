import type { Kind } from "code-checks/parts/forms";

export const kinds = [
  {
    number: "S-1",
    name: "An encoding that only gives a type",
    sentence:
      "Without the encoding, readFileSync gives a Buffer, which JSON.parse, includes and a pattern read as the same UTF-8 text; the name of the encoding is there for the type of the text.",
    mutators: ["StringLiteral"],
    from: [],
  },
  {
    number: "S-2",
    name: "A check that only narrows a type",
    sentence:
      "Without the check, the value that it guards reads as undefined, which the code after it already treats as the case that the check returns for; TypeScript reads the value only after the check.",
    mutators: ["ConditionalExpression"],
    from: [],
  },
  {
    number: "S-3",
    name: "A fallback that a fault made unreachable",
    sentence:
      "The value takes the place of a result that another check refuses as a fault, and after that fault no code reads it.",
    mutators: ["ArrayDeclaration"],
    from: [],
  },
  {
    number: "S-4",
    name: "A bound of one millisecond",
    sentence:
      "The comparison and its mutant differ only when the clock reads the bound to the millisecond, which no test can time.",
    mutators: ["EqualityOperator"],
    from: [],
  },
  {
    number: "S-5",
    name: "A value that every reader of it passes over",
    sentence:
      "Each reader of the value, such as a filter of the rows that fit, a lookup of a file that is not there or a count of letters, gives the same result for the mutant's value as for the value.",
    mutators: ["ArrayDeclaration", "StringLiteral"],
    from: [],
  },
  {
    number: "S-6",
    name: "A block that gives what its absence gives",
    sentence:
      "The block only returns undefined, which the function returns as well when the block is empty.",
    mutators: ["BlockStatement"],
    from: [],
  },
  {
    number: "S-7",
    name: "A test of every item of a list held to one item",
    sentence:
      "A check before the call holds the list to exactly one item, and on one item every and some give the same result.",
    mutators: ["MethodExpression"],
    from: [],
  },
  {
    number: "S-8",
    name: "A case that the code before it never lets arise",
    sentence:
      "The code before it keeps the case from arising on every input, and the mutant changes only what is done in that case.",
    mutators: [
      "BlockStatement",
      "ConditionalExpression",
      "OptionalChaining",
      "StringLiteral",
    ],
    from: [],
  },
  {
    number: "S-9",
    name: "An anchor of a pattern over lines that the check writes",
    sentence:
      "The pattern reads lines that the check itself writes, in which its text never stands inside a longer line, so the pattern finds the same line with or without the anchor.",
    mutators: ["Regex"],
    from: [],
  },
] satisfies Kind[];
