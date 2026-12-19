import { test } from "node:test";
import assert from "node:assert/strict";

// esbuild defines PTN_API_URL at build time; set it before connect.ts reads it.
(globalThis as { PTN_API_URL?: string }).PTN_API_URL = "https://api.test";
const { startConnect, pollForKey } = await import("./connect.ts");

type Reply = { status: number; body?: unknown } | Error;

// A fetch that answers with `replies` in order and records each call.
const fakeFetch = (replies: Reply[]) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const reply = replies.shift();
    if (!reply) throw new Error("no reply left");
    if (reply instanceof Error) throw reply;
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
};

const noSleep = async () => {};

test("startConnect asks for a roam code and returns it as sent", async () => {
  const { fetchFn, calls } = fakeFetch([
    {
      status: 201,
      body: {
        device_code: "device-1",
        user_code: "ABCD-2345",
        verification_url: "https://dashboard.phonetonote.com/connect?code=ABCD-2345",
        expires_in: 600,
        interval: 2,
      },
    },
  ]);

  assert.deepEqual(await startConnect(fetchFn), {
    deviceCode: "device-1",
    userCode: "ABCD-2345",
    verificationUrl: "https://dashboard.phonetonote.com/connect?code=ABCD-2345",
    expiresIn: 600,
    interval: 2,
  });
  assert.equal(calls[0].url, "https://api.test/connect/requests");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { client: "roam" });
});

test("startConnect throws when the server refuses", async () => {
  const { fetchFn } = fakeFetch([{ status: 429, body: { error: "rate_limited" } }]);
  await assert.rejects(startConnect(fetchFn));
});

test("pending, then approved: returns the key", async () => {
  const { fetchFn, calls } = fakeFetch([
    { status: 202, body: { status: "pending" } },
    { status: 202, body: { status: "pending" } },
    { status: 200, body: { ptnKey: "key-123" } },
  ]);
  const sleeps: number[] = [];
  const sleep = async (ms: number) => {
    sleeps.push(ms);
  };

  const result = await pollForKey("device-1", { interval: 2, expiresIn: 600, fetchFn, sleep });

  assert.deepEqual(result, { status: "approved", ptnKey: "key-123" });
  assert.deepEqual(sleeps, [2000, 2000, 2000]);
  assert.equal(calls[0].url, "https://api.test/connect/token");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { device_code: "device-1" });
});

test("410 means expired", async () => {
  const { fetchFn } = fakeFetch([{ status: 202 }, { status: 410, body: { error: "expired" } }]);
  const result = await pollForKey("device-1", { interval: 2, expiresIn: 600, fetchFn, sleep: noSleep });
  assert.deepEqual(result, { status: "expired" });
});

test("gives up as expired after expiresIn seconds", async () => {
  const { fetchFn, calls } = fakeFetch(Array.from({ length: 10 }, () => ({ status: 202 })));
  const result = await pollForKey("device-1", { interval: 2, expiresIn: 6, fetchFn, sleep: noSleep });
  assert.deepEqual(result, { status: "expired" });
  assert.equal(calls.length, 3);
});

test("cancelling stops polling", async () => {
  const controller = new AbortController();
  const { fetchFn, calls } = fakeFetch([{ status: 202 }, { status: 202 }]);
  const sleep = async () => {
    if (calls.length === 1) controller.abort();
  };

  const result = await pollForKey("device-1", {
    interval: 2,
    expiresIn: 600,
    fetchFn,
    sleep,
    signal: controller.signal,
  });

  assert.deepEqual(result, { status: "cancelled" });
  assert.equal(calls.length, 1);
});

test("cancelling wakes the default sleep right away", async () => {
  const controller = new AbortController();
  const { fetchFn, calls } = fakeFetch([]);
  setTimeout(() => controller.abort(), 10);

  const started = Date.now();
  const result = await pollForKey("device-1", { interval: 60, expiresIn: 600, fetchFn, signal: controller.signal });

  assert.deepEqual(result, { status: "cancelled" });
  assert.ok(Date.now() - started < 1000);
  assert.equal(calls.length, 0);
});

test("a network error or 5xx is retried on the next poll", async () => {
  const { fetchFn, calls } = fakeFetch([
    new TypeError("Failed to fetch"),
    { status: 503 },
    { status: 200, body: { ptnKey: "key-123" } },
  ]);

  const result = await pollForKey("device-1", { interval: 2, expiresIn: 600, fetchFn, sleep: noSleep });

  assert.deepEqual(result, { status: "approved", ptnKey: "key-123" });
  assert.equal(calls.length, 3);
});
