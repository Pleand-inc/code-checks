import type { SetOf } from "code-checks/values/sets";

declare const kind: unique symbol;

declare const setOfTheKind: unique symbol;

export interface Of<Name extends string, Set extends string = never> {
  readonly [kind]: { readonly [Each in Name]: true };
  readonly [setOfTheKind]: { readonly [Each in Set]: true };
}

function numberOf(read: unknown) {
  if (typeof read !== "number")
    throw new TypeError(`not a number: ${typeof read}`);
  return read;
}

export function plain(value: Of<string>) {
  return numberOf(value);
}

type TextOutside<Set extends string> =
  | ("fromZero" extends Set ? `-${string}` : never)
  | ("whole" extends Set
      ? `${string}.${string}` | `${string}e-${string}`
      : never);

type TextUpToOne = "0" | "1" | `0.${string}` | `${string}e-${string}`;

type WrittenUpToOne<Given extends number> = `${Given}` extends TextUpToOne
  ? Given
  : never;

type WrittenWithin<
  Given extends number,
  Set extends string,
> = "upToOne" extends Set ? WrittenUpToOne<Given> : Given;

type WrittenInside<
  Given extends number,
  Set extends string,
> = Given extends unknown
  ? `${Given}` extends TextOutside<Set>
    ? never
    : WrittenWithin<Given, Set>
  : never;

export type Written<
  Given extends number,
  Set extends string,
> = number extends Given ? Given : WrittenInside<Given, Set>;

export function kindOf<
  const Named extends string,
  const Set extends string = never,
>(names: readonly [Named, ...Named[]], set: SetOf<Set>) {
  function holdsIt(value: unknown): value is Of<Named, Set> {
    return typeof value === "number" && set.holds(value);
  }
  function is(value: unknown) {
    return holdsIt(value);
  }
  function checked(value: unknown) {
    if (!holdsIt(value))
      throw new RangeError(`${names.join(" ")}: ${String(value)}`);
    return value;
  }
  function of<const Given extends number>(value: Written<Given, Set>) {
    return checked(value);
  }
  return {
    names,
    is,
    of,
    sum: (values: readonly Of<Named, Set>[]) =>
      checked(values.reduce((sum, value) => sum + plain(value), 0)),
  };
}

export type Kind<Made extends { of: (value: number) => unknown }> = ReturnType<
  Made["of"]
>;

export interface Maker<Value> {
  names: readonly string[];
  is: (value: unknown) => boolean;
  of: (value: number) => Value;
}

export function quotientIn<Value>(
  maker: Maker<Value>,
  part: Of<string>,
  whole: Of<string>,
) {
  const below = plain(whole);
  return below === 0 ? undefined : maker.of(plain(part) / below);
}
