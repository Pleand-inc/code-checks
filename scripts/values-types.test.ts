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
  "export const tinyPartOfAnApple = apples.of(1e-7);",
  "export const tinyPartOfADay = days.of(-1e-7);",
  "export const wholeWithAPoint = apples.of(1.5e21);",
  "export const oneAppleOrATinyPart = apples.of(computed > 1 ? 1 : 1e-7);",
  "export const oneGramOrOneUnderZero = grams.of(computed > 1 ? 1 : -1);",
  "export const halfFilledOrOverOne = filled.of(computed > 1 ? 0.5 : 1.5);",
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
  "export const writtenInside = [grams.of(0), grams.of(0.5), apples.of(3), filled.of(0), filled.of(0.62), filled.of(1), filled.of(1e-7), degrees.of(-900.5), days.of(-7), apples.of(1e21), apples.of(computed > 1 ? 1 : 2)];",
  "export const madeFromAComputedNumber = () => grams.of(computed);",
  "export const notRead = () => [degrees.of(Number.NaN), degrees.of(Infinity)];",
  'export const even = kindOf(["even"], { names: [], holds: (value) => value % 2 === 0 }).of(4);',
  "export const quotientOfTwoKinds = quotientIn(filled, grams.of(3), metres.of(4));",
  "export const hours = [asAnHour(23), asAMinute(59)];",
  "export const found = asAnHourOrNone(oneOf(hoursOfADay)(computed));",
];

const item = [
  'import { at, place } from "code-checks/values/places";',
  'export const item: string = at(["a", "b"], place.of(1));',
  'export const itemOrNone: string | undefined = at(["a", "b"], place.of(1));',
];

const headOfTheTexts = [
  'import { plain } from "code-checks/values/kind";',
  'import { anyText, filled, textKindOf, type TextKind, type TextOf } from "code-checks/values/text";',
  'import * as z from "zod";',
  'const orderId = textKindOf(["order", "id"], filled);',
  'const productId = textKindOf(["product", "id"], filled);',
  'const filledName = textKindOf(["name"], filled);',
  'const anyName = textKindOf(["name"], anyText);',
  "type OrderId = TextKind<typeof orderId>;",
  'const order = orderId.of("o-1");',
  'const product = productId.of("p-1");',
  "const placesOfOrders = new Map([[order, 1]]);",
  "const orders = new Set([order]);",
  "const parsed = z.string().refine(orderId.is).parse(order);",
  "const parsedOrNone = z.string().min(1).refine(orderId.is).optional().parse(order);",
  "function asAnOrder(value: OrderId) { return value; }",
  "function asAnOrderOrNone(value: OrderId | undefined) { return value; }",
  "function asAProduct(value: TextKind<typeof productId>) { return value; }",
  "function asAFilledName(value: TextKind<typeof filledName>) { return value; }",
  "function asAnId(value: TextOf<'id'>) { return value; }",
  "function asACode(value: TextOf<'code'>) { return value; }",
  "function asAText(value: string) { return value; }",
  "export const used = [plain, anyName, product, placesOfOrders, orders, parsed, parsedOrNone, asAnOrder, asAnOrderOrNone, asAProduct, asAFilledName, asAnId, asACode, asAText];",
];

const samplesOfTheTexts = {
  "two-kinds-of-text.ts": [
    "export const productAsAnOrder = asAnOrder(product);",
    'export const textAsAnOrder = asAnOrder("o-1");',
    'export const textAsAnId = asAnId("o-1");',
    "export const orderAsACode = asACode(order);",
    "export const orderIsAProduct = order === product;",
    "export const placeOfAProduct = placesOfOrders.get(product);",
    'export const placeOfAText = placesOfOrders.get("o-1");',
    "export const holdsAProduct = orders.has(product);",
    'export const holdsAText = orders.has("o-1");',
  ],
  "text-in-its-place.ts": [
    "export const orderAsAnOrder = asAnOrder(order);",
    "export const orderAsAText = asAText(order);",
    "export const address = `/orders/${order}`;",
    "export const query = new URLSearchParams({ order });",
    "export const byOrder = { [order]: 1 } satisfies Record<OrderId, number>;",
    "export const placeOfTheOrder = (places: Record<OrderId, number>) => places[order];",
    'export const compared = order.localeCompare(orderId.of("o-2"));',
    "export const long = order.length;",
    'export const isTheText = order === "o-1";',
  ],
  "text-by-a-part-of-its-names.ts": [
    "export const ids = [asAnId(order), asAnId(product)];",
    "export const sameId = asAnId(order) === asAnId(product);",
  ],
  "two-sets-of-one-name.ts": [
    'export const anyNameAsAFilledName = asAFilledName(anyName.of(""));',
  ],
  "text-as-a-number.ts": ["export const orderAsANumber = plain(order);"],
  "text-without-a-part.ts": [
    'export const withoutASet = textKindOf(["order"]);',
    "export const withoutNames = textKindOf([], filled);",
  ],
  "schema-in-its-place.ts": [
    "export const parsedAsAnOrder = asAnOrder(parsed);",
    "export const parsedAsAnOrderOrNone = asAnOrderOrNone(parsedOrNone);",
  ],
  "schema-in-another-place.ts": [
    "export const parsedAsAProduct = asAProduct(parsed);",
  ],
};

const headOfTheKindsAhead = [
  'import { spawnSync } from "node:child_process";',
  'import { type Day, day, dayAfter, daysFrom } from "code-checks/values/day";',
  'import { type Bytes, bytes, bytesOfGibibytes, bytesOfGigabytes, bytesOfMebibytes, bytesOfMegabytes, type Gibibytes, gibibytes, type Gigabytes, gigabytes, type Mebibytes, mebibytes, type Megabytes, megabytes } from "code-checks/values/sizes";',
  'import { dayIn, hourIn, startOfTheDay, timeZone } from "code-checks/values/zones";',
  'import { type Branch, branch, type Commit, commit } from "code-checks/values/git";',
  'import type { HourOfADay } from "code-checks/values/hours";',
  'import { type HttpStatus, httpStatus } from "code-checks/values/http";',
  'import { type Days, days, type Line, line, type Place, place } from "code-checks/values/places";',
  'import { type ExitStatus, exitStatus, type ProcessId, processId } from "code-checks/values/processes";',
  'import { type Milliseconds, milliseconds, millisecondsOfMinutes, millisecondsOfSeconds, type Minutes, minutes, type Seconds, seconds } from "code-checks/values/time";',
  "const inMilliseconds = milliseconds.of(5);",
  "const inSeconds = seconds.of(5);",
  "const inMinutes = minutes.of(5);",
  "const id = processId.of(process.pid);",
  "const ended = exitStatus.of(0);",
  "const where = line.of(1);",
  "const answered = httpStatus.of(200);",
  "const inAList = place.of(1);",
  "const computed = Math.round(1.5);",
  'const run = spawnSync("true");',
  "const text = String(computed);",
  "const head = commit.of(text);",
  "const base = branch.of(text);",
  "const today = day.of(text);",
  "function asMilliseconds(value: Milliseconds) { return value; }",
  "function asSeconds(value: Seconds) { return value; }",
  "function asMinutes(value: Minutes) { return value; }",
  "function asAProcess(value: ProcessId) { return value; }",
  "function asAPlace(value: Place) { return value; }",
  "function asAnExitStatus(value: ExitStatus) { return value; }",
  "function asALine(value: Line) { return value; }",
  "function asAnHttpStatus(value: HttpStatus) { return value; }",
  "function asACommit(value: Commit) { return value; }",
  "function asABranch(value: Branch) { return value; }",
  "function asADay(value: Day) { return value; }",
  'const seoul = timeZone.of("Asia/Seoul");',
  "function asDays(value: Days) { return value; }",
  "function asAnHour(value: HourOfADay) { return value; }",
  "function asBytes(value: Bytes) { return value; }",
  "function asMegabytes(value: Megabytes) { return value; }",
  "function asGigabytes(value: Gigabytes) { return value; }",
  "function asMebibytes(value: Mebibytes) { return value; }",
  "function asGibibytes(value: Gibibytes) { return value; }",
];

const unitsOfASize = [
  "Bytes",
  "Megabytes",
  "Gigabytes",
  "Mebibytes",
  "Gibibytes",
] as const;

const pairsOfUnits = unitsOfASize.flatMap((one) =>
  unitsOfASize
    .filter((other) => other !== one)
    .map((other) => [one, other] as const),
);

const samplesOfTheKindsAhead = {
  "length-of-another-unit.ts": [
    "export const secondsAsMilliseconds = asMilliseconds(inSeconds);",
    "export const minutesAsMilliseconds = asMilliseconds(inMinutes);",
    "export const millisecondsAsSeconds = asSeconds(inMilliseconds);",
    "export const minutesAsSeconds = asSeconds(inMinutes);",
    "export const millisecondsAsMinutes = asMinutes(inMilliseconds);",
    "export const secondsAsMinutes = asMinutes(inSeconds);",
    "export const fiveAsMilliseconds = asMilliseconds(5);",
    "export const fiveAsSeconds = asSeconds(5);",
    "export const fiveAsMinutes = asMinutes(5);",
    "export const secondsUnderMilliseconds = inSeconds < inMilliseconds;",
    "export const secondsIsMilliseconds = inSeconds === inMilliseconds;",
    "export const minutesUnderSeconds = inMinutes < inSeconds;",
    "export const minutesIsSeconds = inMinutes === inSeconds;",
    "export const minutesUnderMilliseconds = inMinutes < inMilliseconds;",
    "export const minutesIsMilliseconds = inMinutes === inMilliseconds;",
  ],
  "length-of-its-unit.ts": [
    "export const each = [asMilliseconds(inMilliseconds), asSeconds(inSeconds), asMinutes(inMinutes)];",
    "export const under = [inMilliseconds < milliseconds.of(6), inSeconds < seconds.of(6), inMinutes < minutes.of(6)];",
  ],
  "length-of-another-unit-to-be-converted.ts": [
    "export const ofMinutesAsSeconds = millisecondsOfSeconds(inMinutes);",
    "export const ofMillisecondsAsSeconds = millisecondsOfSeconds(inMilliseconds);",
    "export const ofSecondsAsMinutes = millisecondsOfMinutes(inSeconds);",
    "export const ofMillisecondsAsMinutes = millisecondsOfMinutes(inMilliseconds);",
  ],
  "length-converted.ts": [
    "export const ofSeconds = asMilliseconds(millisecondsOfSeconds(inSeconds));",
    "export const ofMinutes = asMilliseconds(millisecondsOfMinutes(inMinutes));",
  ],
  "process-and-another-number.ts": [
    "export const processAsAPlace = asAPlace(id);",
    "export const placeAsAProcess = asAProcess(inAList);",
    "export const pidAsAProcess = asAProcess(process.pid);",
    "export const processIsAPid = id === process.pid;",
  ],
  "process-written-outside-its-set.ts": [
    "export const underZero = processId.of(-1);",
    "export const fraction = processId.of(1.5);",
  ],
  "process-as-a-process.ts": [
    "export const processAsAProcess = asAProcess(id);",
    "export const writtenZero = () => processId.of(0);",
  ],
  "status-that-can-be-null.ts": [
    "export const ofARun = exitStatus.of(run.status);",
  ],
  "status-that-is-not-null.ts": [
    "export const ofARun = run.status === null ? undefined : exitStatus.of(run.status);",
  ],
  "another-number-as-one-of-the-three.ts": [
    "export const numberAsAnExitStatus = asAnExitStatus(computed);",
    "export const processAsAnExitStatus = asAnExitStatus(id);",
    "export const lineAsAnExitStatus = asAnExitStatus(where);",
    "export const httpStatusAsAnExitStatus = asAnExitStatus(answered);",
    "export const numberAsALine = asALine(computed);",
    "export const processAsALine = asALine(id);",
    "export const exitStatusAsALine = asALine(ended);",
    "export const httpStatusAsALine = asALine(answered);",
    "export const placeAsALine = asALine(inAList);",
    "export const numberAsAnHttpStatus = asAnHttpStatus(computed);",
    "export const processAsAnHttpStatus = asAnHttpStatus(id);",
    "export const exitStatusAsAnHttpStatus = asAnHttpStatus(ended);",
    "export const lineAsAnHttpStatus = asAnHttpStatus(where);",
  ],
  "one-of-the-three-as-a-number.ts": [
    "export const endOfTheProcess = () => process.exit(ended);",
    'export const itemAtALine = ["a", "b"][where];',
    "export const response = new Response(null, { status: answered });",
  ],
  "one-of-the-three-beside-a-number.ts": [
    "export const exitStatusIsZero = ended === 0;",
    "export const lineIsOne = where === 1;",
    "export const httpStatusIs200 = answered === 200;",
    "export const exitStatusIsComputed = ended === computed;",
    "export const lineIsComputed = where === computed;",
    "export const httpStatusIsComputed = answered === computed;",
    "export const httpStatusFrom400 = answered >= 400;",
  ],
  "one-of-the-three-beside-another-kind.ts": [
    "export const exitStatusIsALine = ended === where;",
    "export const exitStatusIsAnHttpStatus = ended === answered;",
    "export const lineIsAnHttpStatus = where === answered;",
    "export const lineUnderAPlace = where < inAList;",
  ],
  "one-of-the-three-beside-its-kind.ts": [
    "export const each = [asAnExitStatus(ended), asALine(where), asAnHttpStatus(answered)];",
    "export const same = [ended === exitStatus.of(1), where === line.of(2), answered === httpStatus.of(201)];",
    "export const under = where < line.of(2);",
  ],
  "one-of-the-three-written-under-zero-or-with-a-fraction.ts": [
    "export const exitStatusUnderZero = exitStatus.of(-1);",
    "export const fractionOfAnExitStatus = exitStatus.of(1.5);",
    "export const lineUnderZero = line.of(-1);",
    "export const fractionOfALine = line.of(1.5);",
    "export const httpStatusUnderZero = httpStatus.of(-1);",
    "export const fractionOfAnHttpStatus = httpStatus.of(200.5);",
  ],
  "one-of-the-three-from-another-written-number.ts": [
    "export const inItsSet = [exitStatus.of(1), line.of(1), httpStatus.of(200), httpStatus.of(200.0)];",
    "export const outsideItsSet = () => [exitStatus.of(256), line.of(0), httpStatus.of(600)];",
  ],
  "commit-branch-and-day-for-each-other.ts": [
    "export const commitAsABranch = asABranch(head);",
    "export const commitAsADay = asADay(head);",
    "export const branchAsACommit = asACommit(base);",
    "export const branchAsADay = asADay(base);",
    "export const dayAsACommit = asACommit(today);",
    "export const dayAsABranch = asABranch(today);",
    "export const textAsACommit = asACommit(text);",
    "export const textAsABranch = asABranch(text);",
    "export const textAsADay = asADay(text);",
    "export const commitIsABranch = head === base;",
    "export const commitIsADay = head === today;",
    "export const branchIsADay = base === today;",
  ],
  "commit-branch-and-day-each-as-its-kind.ts": [
    "export const each = [asACommit(head), asABranch(base), asADay(today)];",
    "export const same = [head === commit.of(text), base === branch.of(text), today === day.of(text)];",
  ],
  "size-of-another-unit.ts": [
    ...pairsOfUnits.map(
      ([one, other]) =>
        `export const ${one}As${other} = as${other}(${one.toLowerCase()}.of(1));` as const,
    ),
    ...unitsOfASize.map(
      (unit) => `export const fiveAs${unit} = as${unit}(5);` as const,
    ),
  ],
  "two-units-of-a-size-compared.ts": pairsOfUnits.flatMap(
    ([one, other]) =>
      [
        `export const ${one}Under${other} = ${one.toLowerCase()}.of(1) < ${other.toLowerCase()}.of(1);`,
        `export const ${one}Is${other} = ${one.toLowerCase()}.of(1) === ${other.toLowerCase()}.of(1);`,
      ] as const,
  ),
  "size-of-another-unit-to-be-converted.ts": pairsOfUnits
    .filter(([, other]) => other !== "Bytes")
    .map(
      ([one, other]) =>
        `export const of${one}As${other} = bytesOf${other}(${one.toLowerCase()}.of(1));` as const,
    ),
  "size-of-its-unit.ts": [
    "export const each = [asBytes(bytes.of(1)), asMegabytes(megabytes.of(1)), asGigabytes(gigabytes.of(1)), asMebibytes(mebibytes.of(1)), asGibibytes(gibibytes.of(1))];",
    "export const inBytes = [bytesOfMegabytes(megabytes.of(1)), bytesOfGigabytes(gigabytes.of(1)), bytesOfMebibytes(mebibytes.of(1)), bytesOfGibibytes(gibibytes.of(1))].map(asBytes);",
    "export const under = bytesOfGigabytes(gigabytes.of(1)) < bytesOfGibibytes(gibibytes.of(1));",
  ],
  "day-and-what-is-no-day.ts": [
    "export const daysAsADay = asADay(days.of(1));",
    "export const dayAsDays = asDays(today);",
    'export const dayInAText = dayIn("Asia/Seoul", new Date(0));',
    'export const hourInAText = hourIn("Asia/Seoul", new Date(0));',
    'export const startInAText = startOfTheDay("Asia/Seoul", today);',
    "export const startOfAText = startOfTheDay(seoul, text);",
    "export const afterANumber = dayAfter(today, 1);",
  ],
  "day-in-a-zone.ts": [
    "export const ofAMoment = asADay(dayIn(seoul, new Date(0)));",
    "export const after = asADay(dayAfter(today, days.of(1)));",
    "export const between = asDays(daysFrom(today, ofAMoment));",
    "export const hour = asAnHour(hourIn(seoul, new Date(0)));",
  ],
};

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
  settings(
    [
      "faults.ts",
      "rights.ts",
      "item.ts",
      ...Object.keys(samplesOfTheTexts),
      ...Object.keys(samplesOfTheKindsAhead),
    ],
    {},
  ),
);
for (const [file, lines] of Object.entries(samplesOfTheTexts))
  writeFileSync(join(samples, file), [...headOfTheTexts, ...lines].join("\n"));
for (const [file, lines] of Object.entries(samplesOfTheKindsAhead))
  writeFileSync(
    join(samples, file),
    [...headOfTheKindsAhead, ...lines].join("\n"),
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

test("the type of an item read at a place holds undefined with noUncheckedIndexedAccess and without it", () => {
  assert.deepEqual(
    [
      linesReported(checked, "item.ts"),
      linesReported(
        checkedIn(join(samples, "with-the-check-of-places")),
        "item.ts",
      ),
    ],
    [[2], [2]],
  );
});

function reportedOfTheTexts(file: keyof typeof samplesOfTheTexts) {
  return linesReported(checked, file).map(
    (line) => samplesOfTheTexts[file][line - headOfTheTexts.length - 1],
  );
}

test("the type check reports a text of another kind and a bare text in the place of a kind of text, of a part of its names and of a key, and two kinds of text compared, each of the nine on its line", () => {
  assert.deepEqual(
    reportedOfTheTexts("two-kinds-of-text.ts"),
    samplesOfTheTexts["two-kinds-of-text.ts"],
  );
});

test("the type check reports nothing for a text of a kind in the place of its kind and in each place of a text", () => {
  assert.deepEqual(reportedOfTheTexts("text-in-its-place.ts"), []);
});

test("the type check reports nothing for two kinds of text taken by the name that they share, and compared there", () => {
  assert.deepEqual(reportedOfTheTexts("text-by-a-part-of-its-names.ts"), []);
});

test("the type check reports nothing for a text of a kind in the place of a kind with the same name and another set", () => {
  assert.deepEqual(reportedOfTheTexts("two-sets-of-one-name.ts"), []);
});

test("the type check reports a text of a kind in the place of a number of a kind", () => {
  assert.deepEqual(
    reportedOfTheTexts("text-as-a-number.ts"),
    samplesOfTheTexts["text-as-a-number.ts"],
  );
});

test("the type check reports a kind of text without a set and one without names", () => {
  assert.deepEqual(
    reportedOfTheTexts("text-without-a-part.ts"),
    samplesOfTheTexts["text-without-a-part.ts"],
  );
});

test("the type check reports nothing for what a schema with a kind parses in the place of that kind, and for what an optional one parses in the place of that kind or no value", () => {
  assert.deepEqual(reportedOfTheTexts("schema-in-its-place.ts"), []);
});

test("the type check reports what a schema with a kind parses in the place of another kind", () => {
  assert.deepEqual(
    reportedOfTheTexts("schema-in-another-place.ts"),
    samplesOfTheTexts["schema-in-another-place.ts"],
  );
});

function reportedOfTheKindsAhead(file: keyof typeof samplesOfTheKindsAhead) {
  return linesReported(checked, file).map(
    (line) =>
      samplesOfTheKindsAhead[file][line - headOfTheKindsAhead.length - 1],
  );
}

function assertThatEachIsReported(file: keyof typeof samplesOfTheKindsAhead) {
  assert.deepEqual(reportedOfTheKindsAhead(file), samplesOfTheKindsAhead[file]);
}

function assertThatNoneIsReported(file: keyof typeof samplesOfTheKindsAhead) {
  assert.deepEqual(reportedOfTheKindsAhead(file), []);
}

test("the type check reports a size in the place of each other unit, and a number in the place of each unit", () => {
  assertThatEachIsReported("size-of-another-unit.ts");
});

test("the type check reports two sizes of different units compared", () => {
  assertThatEachIsReported("two-units-of-a-size-compared.ts");
});

test("the type check reports a size of another unit given to be turned into bytes", () => {
  assertThatEachIsReported("size-of-another-unit-to-be-converted.ts");
});

test("the type check reports nothing for a size in the place of its unit, for each unit turned into bytes, and for two sizes in bytes compared", () => {
  assertThatNoneIsReported("size-of-its-unit.ts");
});

test("the type check reports a number of days and a day given for each other, and a bare text in the place of a zone and of a day", () => {
  assertThatEachIsReported("day-and-what-is-no-day.ts");
});

test("the type check reports nothing for the day and the hour of a moment in a zone, the day after another and the days between two, each in its place", () => {
  assertThatNoneIsReported("day-in-a-zone.ts");
});

test("the type check reports a length of time in the place of another unit, and two units compared", () => {
  assertThatEachIsReported("length-of-another-unit.ts");
});

test("the type check reports nothing for a length of time in the place of its unit and compared with another of its unit", () => {
  assertThatNoneIsReported("length-of-its-unit.ts");
});

test("the type check reports a length of another unit given to be turned into milliseconds", () => {
  assertThatEachIsReported("length-of-another-unit-to-be-converted.ts");
});

test("the type check reports nothing for seconds and minutes turned into milliseconds where milliseconds belong", () => {
  assertThatNoneIsReported("length-converted.ts");
});

test("the type check reports the number of a process and another number given for each other or compared", () => {
  assertThatEachIsReported("process-and-another-number.ts");
});

test("the type check reports the number of a process made from a written number under 0 and from a written fraction", () => {
  assertThatEachIsReported("process-written-outside-its-set.ts");
});

test("the type check reports nothing for the number of a process in its place and for one made from a written 0", () => {
  assertThatNoneIsReported("process-as-a-process.ts");
});

test("the type check reports an exit status made from the status that spawnSync gives, which can be null", () => {
  assertThatEachIsReported("status-that-can-be-null.ts");
});

test("the type check reports nothing for an exit status made from the status that spawnSync gives where it is not null", () => {
  assertThatNoneIsReported("status-that-is-not-null.ts");
});

test("the type check reports another number in the place of an exit status, a line and an HTTP status", () => {
  assertThatEachIsReported("another-number-as-one-of-the-three.ts");
});

test("the type check reports an exit status, a line and an HTTP status in the place of a number", () => {
  assertThatEachIsReported("one-of-the-three-as-a-number.ts");
});

test("the type check reports an exit status, a line and an HTTP status compared with a number", () => {
  assertThatEachIsReported("one-of-the-three-beside-a-number.ts");
});

test("the type check reports an exit status, a line and an HTTP status compared with a number of another kind", () => {
  assertThatEachIsReported("one-of-the-three-beside-another-kind.ts");
});

test("the type check reports nothing for an exit status, a line and an HTTP status in the place of its kind and compared with another of its kind", () => {
  assertThatNoneIsReported("one-of-the-three-beside-its-kind.ts");
});

test("the type check reports an exit status, a line and an HTTP status made from a written number under 0 and from a written fraction", () => {
  assertThatEachIsReported(
    "one-of-the-three-written-under-zero-or-with-a-fraction.ts",
  );
});

test("the type check reports nothing for an exit status, a line and an HTTP status made from another written number, in the set or outside it", () => {
  assertThatNoneIsReported("one-of-the-three-from-another-written-number.ts");
});

test("the type check reports a commit, a branch, a day and a bare text in the place of another of the three, and two of them compared", () => {
  assertThatEachIsReported("commit-branch-and-day-for-each-other.ts");
});

test("the type check reports nothing for a commit, a branch and a day in the place of its kind and compared with another of its kind", () => {
  assertThatNoneIsReported("commit-branch-and-day-each-as-its-kind.ts");
});
