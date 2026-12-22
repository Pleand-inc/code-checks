declare const kindOfTheText: unique symbol;

export interface TextOf<Name extends string> {
  readonly [kindOfTheText]: { readonly [Each in Name]: true };
}

export interface TextSet {
  holds: (text: string) => boolean;
}

export const anyText = { holds: () => true } satisfies TextSet;

export const filled = { holds: (text) => text !== "" } satisfies TextSet;

export function matching(pattern: RegExp) {
  return {
    holds: (text) => text.search(pattern) !== -1,
  } satisfies TextSet;
}

export function textKindOf<const Named extends string>(
  names: readonly [Named, ...Named[]],
  set: TextSet,
) {
  function is(value: unknown): value is TextOf<Named> {
    return typeof value === "string" && set.holds(value);
  }
  function of(text: string) {
    if (!is(text)) throw new RangeError(`not ${names.join(" ")}`);
    return text;
  }
  return { names, is, of };
}

export type TextKind<Made extends { of: (text: string) => unknown }> =
  ReturnType<Made["of"]>;
