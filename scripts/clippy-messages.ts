import {
  numberOfAColumn,
  numberOfALine,
} from "code-checks/scripts/schemas-of-numbers";
import * as z from "zod";

const REASON_OF_A_MESSAGE = "compiler-message";
const LINT_OF_PARAMETERS = "clippy::too_many_arguments";
const MACRO_OF_AN_ALLOCATOR = "#[global_allocator]";

const lineOfCargo = z.looseObject({ reason: z.string() });

const lineOfAMessage = z.object({
  message: z.object({
    rendered: z.string(),
    message: z.string(),
    code: z.object({ code: z.string() }).nullable(),
    spans: z.array(
      z.object({
        is_primary: z.boolean(),
        file_name: z.string(),
        line_start: numberOfALine,
        column_start: numberOfAColumn,
        expansion: z.object({ macro_decl_name: z.string() }).nullable(),
      }),
    ),
  }),
});

type Message = z.infer<typeof lineOfAMessage>["message"];

function isAnObjectOfJson(line: string) {
  return line.startsWith("{");
}

function countsTheParametersOfAnAllocator({ code, spans }: Message) {
  return (
    code?.code === LINT_OF_PARAMETERS &&
    spans.some(
      ({ is_primary, expansion }) =>
        is_primary && expansion?.macro_decl_name === MACRO_OF_AN_ALLOCATOR,
    )
  );
}

function whatItSaysAndWhere({ code, message, spans }: Message) {
  return JSON.stringify([
    code?.code,
    message,
    spans
      .filter(({ is_primary }) => is_primary)
      .map(({ file_name, line_start, column_start }) => [
        file_name,
        line_start,
        column_start,
      ]),
  ]);
}

function firstOfEachPlaceAmong(messages: Message[]) {
  const first = new Map<string, Message>();
  for (const message of messages) {
    const said = whatItSaysAndWhere(message);
    if (!first.has(said)) {
      first.set(said, message);
    }
  }
  return Array.from(first.values());
}

export function textsToPrintFrom(output: string) {
  const messages = output
    .split("\n")
    .filter(isAnObjectOfJson)
    .map((line) => lineOfCargo.parse(JSON.parse(line)))
    .filter(({ reason }) => reason === REASON_OF_A_MESSAGE)
    .map((line) => lineOfAMessage.parse(line).message)
    .filter((message) => !countsTheParametersOfAnAllocator(message));
  return firstOfEachPlaceAmong(messages).map(({ rendered }) => rendered);
}
