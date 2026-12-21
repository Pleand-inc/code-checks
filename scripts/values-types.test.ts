import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";

const folder = join(import.meta.dirname, "..");
const samples = mkdtempSync(join(folder, ".samples-"));

after(() => rmSync(samples, { recursive: true }));

const head = [
  'import { type Kind, kindOf, type Of, plain, quotientIn } from "code-checks/values/kind";',
  'import { type HourOfADay, hoursOfADay, type MinuteOfAnHour, minutesOfAnHour, oneOf } from "code-checks/values/hours";',
  'import { at, days, place } from "code-checks/values/places";',
  'import { anyNumber, count, finite, fromZero, upToOne, whole } from "code-checks/values/sets";',
  'const metres = kindOf(["length", "metres"], finite);',
  'const feet = kindOf(["length", "feet"], finite);',
  'const grams = kindOf(["weight", "grams"], fromZero);',
  'const degrees = kindOf(["temperature", "degrees"], finite);',
  'const apples = kindOf(["count", "apples"], count);',
  'const filled = kindOf(["part", "filled"], upToOne);',
  'const onAnAxis = kindOf(["axis"], anyNumber);',
  'const namedWhole = kindOf(["whole"], finite);',
  "const length = metres.of(11_000);",
  "const other = metres.of(1_000);",
  "const inFeet = feet.of(3);",
  'const anyLength: Of<"length"> = inFeet;',
  "const computed = Math.round(1.5);",
  "function asMetres(value: Kind<typeof metres>) { return plain(value); }",
  'function asLength(value: Of<"length">) { return plain(value); }',
  'function asFromZero(value: Of<never, "fromZero">) { return plain(value); }',
  'function asUpToOne(value: Of<never, "upToOne">) { return plain(value); }',
  'function asWhole(value: Of<never, "whole">) { return plain(value); }',
  'function asWholeFromZero(value: Of<never, "whole" | "fromZero">) { return plain(value); }',
  "function asAPlace(value: Kind<typeof place>) { return plain(value); }",
  "function asDays(value: Kind<typeof days>) { return plain(value); }",
  "function asAnHour(value: HourOfADay) { return value; }",
  "function asAMinute(value: MinuteOfAnHour) { return value; }",
  "function asAnHourOrNone(value: HourOfADay | undefined) { return value; }",
  'function underOf(first: Of<"length">, second: Of<"length">) { return first < second; }',
  "export const used = [quotientIn, hoursOfADay, minutesOfAnHour, oneOf, at, whole, grams, degrees, apples, filled, onAnAxis, namedWhole, length, other, anyLength, computed, asMetres, asLength, asFromZero, asUpToOne, asWhole, asWholeFromZero, asAPlace, asDays, asAnHour, asAMinute, asAnHourOrNone, underOf];",
];

const faults = [
  "export const feetAsMetres = asMetres(inFeet);",
  "export const metresOfFeet = metres.of(inFeet);",
  "export const sumOfTwoKinds = metres.sum([length, inFeet]);",
  "export const metresUnderGrams = length < grams.of(3);",
  "export const metresIsGrams = length === grams.of(3);",
  "export const rounded = Math.round(length);",
  "export const twice = length * 2;",
  "export const more = length + 1;",
  "export const less = length - 1;",
  "export const half = length / 2;",
  "export const added = length + other;",
  'export const atALength = ["a", "b"][length];',
  "export const five = asMetres(5);",
  "export const overZero = length > 0;",
  "export const isZero = length === 0;",
  "export const anyLengthAsMetres = asMetres(anyLength);",
  'export const withoutASet = kindOf(["days"]);',
  "export const withoutNames = kindOf([], whole);",
  "export const degreesFromZero = asFromZero(degrees.of(1));",
  "export const onAnAxisFromZero = asFromZero(onAnAxis.of(1));",
  "export const gramsUpToOne = asUpToOne(grams.of(0.5));",
  "export const gramsAsWhole = asWhole(grams.of(1));",
  "export const degreesAsWhole = asWhole(degrees.of(1));",
  "export const daysAsWholeFromZero = asWholeFromZero(days.of(1));",
  "export const onAnAxisAsWhole = asWhole(onAnAxis.of(1));",
  "export const onAnAxisUpToOne = asUpToOne(onAnAxis.of(1));",
  "export const degreesUpToOne = asUpToOne(degrees.of(1));",
  "export const namedWholeAsWhole = asWhole(namedWhole.of(1));",
  "export const applesUnderAPlace = apples.of(3) < place.of(3);",
  "export const applesIsAPlace = apples.of(3) === place.of(3);",
  "export const gramsUnderZero = grams.of(-1);",
  "export const gramsJustUnderZero = grams.of(-1e-7);",
  "export const applesUnderZero = apples.of(-1);",
  "export const halfAnApple = apples.of(0.5);",
  "export const filledUnderZero = filled.of(-0.1);",
  "export const filledOverOne = filled.of(1.5);",
  "export const filledTwice = filled.of(2);",
  "export const quotientOfANumber = quotientIn(filled, 3, grams.of(4));",
  "export const daysAsAPlace = asAPlace(days.of(1));",
  "export const aPlaceAsDays = asDays(place.of(1));",
  'export const atDays = at(["a", "b"], days.of(1));',
  'export const atANumber = at(["a", "b"], 1);',
  "export const hour24 = asAnHour(24);",
  "export const minute60 = asAMinute(60);",
  "export const aMinuteAsAnHour = asAnHourOrNone(oneOf(minutesOfAnHour)(computed));",
];

const rights = [
  "export const metresAsMetres = asMetres(length);",
  "export const eachAsLength = [asLength(length), asLength(inFeet)];",
  "export const under = length < other;",
  "export const same = length === other;",
  "export const both = metres.sum([length, other]);",
  "export const twoLengths = underOf(length, inFeet);",
  "export const byNumber = Number(length) * 2;",
  "export const byPlus = +length * 2;",
  "export const inAPlaceThatNamesNoSet = [plain(grams.of(1)), plain(degrees.of(1)), asLength(length)];",
  "export const fromZeroInItsPlace = [asFromZero(grams.of(1)), asFromZero(apples.of(1)), asFromZero(filled.of(0.5))];",
  "export const filledUpToOne = asUpToOne(filled.of(0.5));",
  "export const wholeInItsPlace = [asWhole(apples.of(3)), asWhole(days.of(1)), asWholeFromZero(apples.of(3))];",
  "export const writtenInside = [grams.of(0), grams.of(0.5), apples.of(3), filled.of(0), filled.of(0.62), filled.of(1), filled.of(1e-7), degrees.of(-900.5), days.of(-7)];",
  "export const madeFromAComputedNumber = () => grams.of(computed);",
  "export const notRead = () => [degrees.of(Number.NaN), degrees.of(Infinity), apples.of(1e-7)];",
  'export const even = kindOf(["even"], { names: [], holds: (value) => value % 2 === 0 }).of(4);',
  "export const quotientOfTwoKinds = quotientIn(filled, grams.of(3), metres.of(4));",
  "export const hours = [asAnHour(23), asAMinute(59)];",
  "export const found = asAnHourOrNone(oneOf(hoursOfADay)(computed));",
];

const item = [
  'import { at, place } from "code-checks/values/places";',
  'export const item: string = at(["a", "b"], place.of(1));',
];

function settings(files: string[], options: Record<string, boolean>) {
  return JSON.stringify({
    extends: join(folder, "tsconfig.json"),
    compilerOptions: options,
    files,
  });
}

mkdirSync(join(samples, "with-the-check-of-places"));
writeFileSync(
  join(samples, "tsconfig.json"),
  settings(["faults.ts", "rights.ts", "item.ts"], {}),
);
writeFileSync(
  join(samples, "with-the-check-of-places", "tsconfig.json"),
  settings(["../item.ts"], { noUncheckedIndexedAccess: true }),
);
writeFileSync(join(samples, "faults.ts"), [...head, ...faults].join("\n"));
writeFileSync(join(samples, "rights.ts"), [...head, ...rights].join("\n"));
writeFileSync(join(samples, "item.ts"), item.join("\n"));

function checkedIn(project: string) {
  return spawnSync(
    join(folder, "node_modules", ".bin", "tsrs"),
    ["--noEmit", "-p", project],
    { cwd: project, encoding: "utf8" },
  ).stdout;
}

const checked = checkedIn(samples);

function linesReported(output: string, file: string) {
  return [
    ...new Set(
      [...output.matchAll(new RegExp(`${file}[(:](\\d+)[,:]`, "g"))].map(
        ([, line]) => Number(line),
      ),
    ),
  ].toSorted((a, b) => a - b);
}

test("the type check reports each fault of a kind on its line", () => {
  assert.deepEqual(
    linesReported(checked, "faults.ts"),
    faults.map((_, index) => head.length + index + 1),
  );
});

test("the type check reports nothing for one kind, a part of its names, a place that names no set, a written number inside the set and a number that it does not read", () => {
  assert.deepEqual(linesReported(checked, "rights.ts"), []);
});

test("the type of an item read at a place holds undefined only with noUncheckedIndexedAccess", () => {
  assert.deepEqual(
    [
      linesReported(checked, "item.ts"),
      linesReported(
        checkedIn(join(samples, "with-the-check-of-places")),
        "item.ts",
      ),
    ],
    [[], [2]],
  );
});
