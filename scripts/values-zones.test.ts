import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

import { day } from "code-checks/values/day";
import {
  dayIn,
  hourIn,
  startOfTheDay,
  timeZone,
} from "code-checks/values/zones";

const seoul = timeZone.of("Asia/Seoul");
const utc = timeZone.of("UTC");
const newYork = timeZone.of("America/New_York");

test("one moment is of two days and of two hours in two zones, and midnight is the hour 0 of the day that begins", () => {
  const moment = new Date("2026-12-31T15:00:00Z");
  assert.deepEqual(
    [seoul, utc].map((zone) => [dayIn(zone, moment), hourIn(zone, moment)]),
    [
      ["2027-01-01", 0],
      ["2026-12-31", 15],
    ],
  );
});

test("the last millisecond before midnight is of the day that ends", () => {
  const moment = new Date("2026-12-31T14:59:59.999Z");
  assert.deepEqual(
    [dayIn(seoul, moment), hourIn(seoul, moment)],
    ["2026-12-31", 23],
  );
});

test("the day and the hour of a zone behind UTC follow its clock in summer and in winter", () => {
  assert.deepEqual(
    ["2026-07-01T03:30:00Z", "2026-01-01T04:30:00Z"].map((text) => [
      dayIn(newYork, new Date(text)),
      hourIn(newYork, new Date(text)),
    ]),
    [
      ["2026-06-30", 23],
      ["2025-12-31", 23],
    ],
  );
});

test("a day begins at the midnight of its zone", () => {
  const asked = day.of("2027-01-01");
  assert.deepEqual(
    [seoul, utc, newYork].map((zone) =>
      startOfTheDay(zone, asked).toISOString(),
    ),
    [
      "2026-12-31T15:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
      "2027-01-01T05:00:00.000Z",
    ],
  );
});

for (const { what, zone, asked, start } of [
  {
    what: "on which the clock goes forward later is its midnight",
    zone: "America/New_York",
    asked: "2026-03-08",
    start: "2026-03-08T05:00:00.000Z",
  },
  {
    what: "on which the clock goes back later is its midnight",
    zone: "America/New_York",
    asked: "2026-11-01",
    start: "2026-11-01T04:00:00.000Z",
  },
  {
    what: "without a midnight is its first moment",
    zone: "America/Sao_Paulo",
    asked: "2018-11-04",
    start: "2018-11-04T03:00:00.000Z",
  },
  {
    what: "whose midnight comes twice is the first of the two",
    zone: "America/Havana",
    asked: "2025-11-02",
    start: "2025-11-02T04:00:00.000Z",
  },
])
  test(`the start of a day ${what}`, () => {
    assert.equal(
      startOfTheDay(timeZone.of(zone), day.of(asked)).toISOString(),
      start,
    );
  });

test("a day that a zone left out has no start", () => {
  assert.throws(
    () => startOfTheDay(timeZone.of("Pacific/Apia"), day.of("2011-12-30")),
    new RangeError("Pacific/Apia has no 2011-12-30"),
  );
});

test("a name that is no zone, one with a space after it and the empty text throw", () => {
  for (const name of ["Seoul", "Asia/Seoul ", ""])
    assert.throws(() => timeZone.of(name), new RangeError("not timeZone"));
});

test("an offset from UTC and a name in small letters are zones, as Intl takes them", () => {
  const moment = new Date("2026-12-31T15:00:00Z");
  assert.deepEqual(
    ["+09:00", "asia/seoul"].map((name) => dayIn(timeZone.of(name), moment)),
    ["2027-01-01", "2027-01-01"],
  );
});

function askedInAProcessOf(zone: string) {
  return spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      'import { zoneOfThisComputer } from "code-checks/values/zones"; console.log(zoneOfThisComputer());',
    ],
    {
      cwd: join(import.meta.dirname, ".."),
      encoding: "utf8",
      env: { ...process.env, TZ: zone },
    },
  );
}

test("the zone of this computer is the one that the process has", () => {
  assert.equal(
    askedInAProcessOf("America/New_York").stdout,
    "America/New_York\n",
  );
});

test("the zone of a computer whose zone has no name throws", () => {
  const { stdout, stderr } = askedInAProcessOf("KST-9");
  assert.deepEqual(
    [stdout, stderr.includes("RangeError: not timeZone")],
    ["", true],
  );
});
