import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  outputOfTheLint,
  reportsOfTheLint,
} from "code-checks/scripts/lint-of-a-test";

const code = "code-checks(no-time-without-a-zone)";

const settingsOfCodeChecks = fileURLToPath(
  new URL("../oxlintrc.json", import.meta.url),
);

const sampleFolder = mkdtempSync(join(tmpdir(), "code-checks-zones-"));

after(() => rmSync(sampleFolder, { recursive: true }));

function written(file: string, text: string) {
  const target = join(sampleFolder, file);
  writeFileSync(target, text);
  return target;
}

const settingsWithTheRule = written(
  "with-the-rule.json",
  JSON.stringify({
    extends: [settingsOfCodeChecks],
    rules: { "code-checks/no-time-without-a-zone": "error" },
  }),
);

function reportsOf(name: string, expressions: string[], settings: string) {
  const lines = expressions.map(
    (expression, index) =>
      `export const time${index} = (moment: Date, options: Intl.DateTimeFormatOptions) => [${expression}, options];\n`,
  );
  return reportsOfTheLint(written(name, lines.join("")), settings).filter(
    (report) => report.code === code,
  );
}

function eachLineOf(expressions: string[]) {
  return expressions.map((_, index) => ({ code, line: index + 1 }));
}

const inTheZoneOfTheComputer = [
  "moment.getFullYear()",
  "moment.getMonth()",
  "moment.getDate()",
  "moment.getDay()",
  "moment.getHours()",
  "moment.getMinutes()",
  "moment.getTimezoneOffset()",
  "new Date(2026, 11)",
  "new Date(2026, 11, 22)",
  "moment.setFullYear(2026)",
  "moment.setMonth(1)",
  "moment.setDate(1)",
  "moment.setHours(1)",
  "moment.setMinutes(1)",
  "moment.toDateString()",
  "moment.toTimeString()",
];

const writtenWithoutAZone = [
  "moment.toLocaleDateString()",
  'moment.toLocaleDateString("sv-SE")',
  'moment.toLocaleDateString("ko-KR", { month: "long" })',
  "moment.toLocaleTimeString()",
  'moment.toLocaleTimeString("ko-KR")',
  'moment.toLocaleTimeString("ko-KR", { hour: "numeric" })',
  "new Date(0).toLocaleString()",
  'new Date(0).toLocaleString("ko-KR")',
  'new Date(0).toLocaleString("ko-KR", { hour: "numeric" })',
  "new Intl.DateTimeFormat()",
  'new Intl.DateTimeFormat("ko-KR")',
  'new Intl.DateTimeFormat("ko-KR", { month: "long" })',
  'Intl.DateTimeFormat("ko-KR").format(moment)',
];

const cutOutOfAnInstant = [
  "moment.toISOString().slice(0, 10)",
  "moment.toISOString().substring(0, 10)",
  'moment.toISOString().split("T")',
];

const withAZone = [
  'moment.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })',
  'moment.toLocaleTimeString("sv-SE", { timeZone: "Asia/Seoul" })',
  'moment.toLocaleDateString("sv-SE", options)',
  'moment.toLocaleTimeString("sv-SE", { ...options })',
  'Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul" }).format(moment)',
  'new Date(0).toLocaleString("ko-KR", { timeZone: "UTC" })',
  'new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long" })',
  'new Intl.DateTimeFormat("ko-KR", { ...options, month: "long" })',
  'new Intl.DateTimeFormat("ko-KR", options)',
  "Intl.DateTimeFormat().resolvedOptions().timeZone",
  "new Intl.DateTimeFormat().resolvedOptions().timeZone",
  "moment.getUTCHours()",
  "moment.setUTCHours(1)",
  "moment.toUTCString()",
  "moment.getTime()",
  "new Date()",
  "new Date(0)",
  "new Date(Date.UTC(2026, 11, 22))",
  "moment.toISOString()",
  '(12_000).toLocaleString("ko-KR")',
  '"2026-12-22T00:00:00Z".slice(0, 10)',
  '"2026-12-22".substring(0, 4)',
  '"2026-12-22".split("-")',
];

const notSeen = [
  'moment.toLocaleString("ko-KR")',
  "String(moment)",
  "((instant: string) => instant.slice(0, 10))(moment.toISOString())",
  "new Date(moment.getTime() + 9 * 3_600_000).getUTCHours()",
];

test("a moment made, read or set by its parts in the zone of the computer is reported at its line", () => {
  assert.deepEqual(
    reportsOf("read.ts", inTheZoneOfTheComputer, settingsWithTheRule),
    eachLineOf(inTheZoneOfTheComputer),
  );
});

test("a time written for a person without a zone is reported at its line", () => {
  assert.deepEqual(
    reportsOf("written.ts", writtenWithoutAZone, settingsWithTheRule),
    eachLineOf(writtenWithoutAZone),
  );
});

test("a part cut out of the text of an instant is reported at its line", () => {
  assert.deepEqual(
    reportsOf("cut.ts", cutOutOfAnInstant, settingsWithTheRule),
    eachLineOf(cutOutOfAnInstant),
  );
});

test("a time with a zone, with options that can hold one, or in UTC by its name, the question for the zone of the computer, a whole instant and a number are not reported", () => {
  assert.deepEqual(
    reportsOf("with-a-zone.ts", withAZone, settingsWithTheRule),
    [],
  );
});

test("a moment in a name written by toLocaleString or as a text, an instant cut in a function and hours added by hand are not reported", () => {
  assert.deepEqual(reportsOf("not-seen.ts", notSeen, settingsWithTheRule), []);
});

test("the message names the file of the zones and the option timeZone for a time read, written and cut", () => {
  const output = outputOfTheLint(
    [
      written(
        "message.ts",
        "export const times = (moment: Date) => [moment.getFullYear(), moment.toLocaleDateString(), moment.toISOString().slice(0, 10)];\n",
      ),
    ],
    settingsWithTheRule,
  );
  assert.equal(
    output.split(
      "Take it with code-checks/values/zones, or name the zone as timeZone.",
    ).length,
    4,
  );
});

test("the base settings leave the rule off", () => {
  assert.deepEqual(
    reportsOf("base.ts", cutOutOfAnInstant, settingsOfCodeChecks),
    [],
  );
});
