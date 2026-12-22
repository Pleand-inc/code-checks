import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";

import { httpStatus } from "code-checks/values/http";
import * as z from "zod";

const addressOfAServer = z.object({ port: z.number() });

async function statusFetchedFromAServerOf(status: number) {
  const server = createServer((_, response) => {
    response.writeHead(status).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = addressOfAServer.parse(server.address());
  try {
    return (await fetch(`http://127.0.0.1:${port}`)).status;
  } finally {
    server.close();
  }
}

test("an HTTP status is made from 100, from 200, from 520 and from 599", () => {
  assert.deepEqual(
    [100, 200, 520, 599].map((value) => httpStatus.of(value)),
    [100, 200, 520, 599],
  );
});

test("an HTTP status throws for 0, 99, 600, a fraction and NaN, with its name and the number", () => {
  for (const value of [0, 99, 600, 200.5, Number.NaN])
    assert.throws(
      () => httpStatus.of(value),
      new RangeError(`httpStatus: ${value}`),
    );
});

test("an HTTP status is made from the answer of a server with 401", async () => {
  assert.equal(httpStatus.of(await statusFetchedFromAServerOf(401)), 401);
});

test("the status of the answer of a server with 999 is no HTTP status", async () => {
  const status = await statusFetchedFromAServerOf(999);
  assert.deepEqual([status, httpStatus.is(status)], [999, false]);
});
