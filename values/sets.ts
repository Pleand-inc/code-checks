export interface SetOf<Name extends string> {
  names: readonly Name[];
  holds: (value: number) => boolean;
}

function isWhole(value: number) {
  return Number.isInteger(value);
}

function isFromZero(value: number) {
  return Number.isFinite(value) && value >= 0;
}

export const anyNumber = {
  names: [],
  holds: (value) => typeof value === "number",
} satisfies SetOf<never>;

export const finite = {
  names: [],
  holds: (value) => Number.isFinite(value),
} satisfies SetOf<never>;

export const whole = {
  names: ["whole"],
  holds: isWhole,
} satisfies SetOf<"whole">;

export const fromZero = {
  names: ["fromZero"],
  holds: isFromZero,
} satisfies SetOf<"fromZero">;

export const count = {
  names: ["whole", "fromZero"],
  holds: (value) => isWhole(value) && value >= 0,
} satisfies SetOf<"whole" | "fromZero">;

export const upToOne = {
  names: ["fromZero", "upToOne"],
  holds: (value) => isFromZero(value) && value <= 1,
} satisfies SetOf<"fromZero" | "upToOne">;
