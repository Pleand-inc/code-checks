import assert from "node:assert/strict";
import { dirname } from "node:path";
import { test } from "node:test";

import {
  entryOfThisProcessWith,
  folderOfATest,
  pidOfAProcessThatEnded,
  programNamed,
  withVariables,
} from "code-checks/scripts/ledger-of-a-test";
import {
  runs,
  startOfThisProcess,
  startsOf,
} from "code-checks/scripts/room-processes";
import { processId } from "code-checks/values/processes";

const START_AS_PS_PRINTS_IT = /^\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}$/;

const THIS_PROCESS = processId.of(process.pid);

const MILLISECONDS_THAT_PS_MAY_DIFFER_BY = 2000;

test("no process is listed for no number, without ps", () => {
  withVariables({ PATH: folderOfATest("path") }, () => {
    assert.deepEqual(startsOf([]), new Map());
  });
});

test("the start of a process that runs is given as ps prints it, and a process that ended has none", () => {
  const ended = pidOfAProcessThatEnded();
  const starts = startsOf([ended, THIS_PROCESS]);
  assert.deepEqual(
    {
      listed: [...starts.keys()],
      ofThisProcess: START_AS_PS_PRINTS_IT.test(starts.get(THIS_PROCESS) ?? ""),
    },
    { listed: [process.pid], ofThisProcess: true },
  );
});

test("the start is the time in UTC, whatever the time zone of the caller", () => {
  withVariables({ TZ: "Pacific/Kiritimati" }, () => {
    const startedByPs = Date.parse(`${startOfThisProcess()} UTC`);
    const startedByNode = Date.now() - process.uptime() * 1000;
    assert.ok(
      Math.abs(startedByPs - startedByNode) <
        MILLISECONDS_THAT_PS_MAY_DIFFER_BY,
    );
  });
});

test("the start is written as ps writes it in the C locale, whatever the language of the caller", () => {
  const korean = "ko_KR.UTF-8";
  withVariables({ LC_ALL: korean, LC_TIME: korean, LANG: korean }, () => {
    assert.match(startOfThisProcess(), START_AS_PS_PRINTS_IT);
  });
});

test("the start of this process is the one that the list of processes gives", () => {
  assert.equal(
    startOfThisProcess(),
    startsOf([THIS_PROCESS]).get(THIS_PROCESS),
  );
});

test("a list that ps cannot give is an error that names ps, not a list without processes", () => {
  withVariables({ PATH: folderOfATest("path") }, () => {
    assert.throws(() => startsOf([THIS_PROCESS]), {
      message: /^ps: it did not list the processes, .*ENOENT/,
    });
  });
});

test("a ps that ends with a status over 1 is an error that names ps", () => {
  withVariables({ PATH: dirname(programNamed("ps", "exit 2")) }, () => {
    assert.throws(() => startsOf([THIS_PROCESS]), {
      message: "ps: it did not list the processes",
    });
  });
});

test("a ps that does not list this process is an error that says so", () => {
  withVariables({ PATH: dirname(programNamed("ps", "exit 0")) }, () => {
    assert.throws(() => startOfThisProcess(), {
      message: "ps: it did not list this process",
    });
  });
});

const ENTRY = entryOfThisProcessWith({});
const STARTS = new Map([[ENTRY.pid, ENTRY.processStarted]]);

test("the process of an entry runs when its number is listed with the start of the entry", () => {
  assert.equal(runs(ENTRY, STARTS), true);
});

test("spaces around the start of an entry do not count", () => {
  assert.equal(
    runs({ ...ENTRY, processStarted: ` ${ENTRY.processStarted}  ` }, STARTS),
    true,
  );
});

test("the process of an entry is gone when its number is listed with another start", () => {
  assert.equal(
    runs({ ...ENTRY, processStarted: "Mon Dec  7 09:00:00 2026" }, STARTS),
    false,
  );
});

test("the process of an entry is gone when its number is not listed", () => {
  const pid = processId.of(process.pid + 1);
  assert.equal(runs({ ...ENTRY, pid }, STARTS), false);
});
