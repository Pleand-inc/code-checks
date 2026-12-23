import * as z from "zod";

const REASON_OF_A_MESSAGE = "compiler-message";
const LINT_OF_PARAMETERS = "clippy::too_many_arguments";
const MACRO_OF_AN_ALLOCATOR = "#[global_allocator]";

const lineOfCargo = z.looseObject({ reason: z.string() });

const lineOfAMessage = z.object({
  message: z.object({
    rendered: z.string(),
    code: z.object({ code: z.string() }).nullable(),
    spans: z.array(
      z.object({
        is_primary: z.boolean(),
        expansion: z.object({ macro_decl_name: z.string() }).nullable(),
      }),
    ),
  }),
});

type Message = z.infer<typeof lineOfAMessage>["message"];

function linesOfCargoIn(line: string) {
  try {
    const read = lineOfCargo.safeParse(JSON.parse(line));
    return read.success ? [read.data] : [];
  } catch {
    return [];
  }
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

export function textsToPrintFrom(output: string) {
  const texts = output
    .split("\n")
    .flatMap(linesOfCargoIn)
    .filter(({ reason }) => reason === REASON_OF_A_MESSAGE)
    .map((line) => lineOfAMessage.parse(line).message)
    .filter((message) => !countsTheParametersOfAnAllocator(message))
    .map(({ rendered }) => rendered);
  return Array.from(new Set(texts));
}
