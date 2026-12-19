import { SERVER_URL, SHARED_HEADERS } from "./api.ts";

// Connecting through the dashboard, like a TV app's pairing code (ptn-rails ConnectController):
// 1. startConnect asks for a code and the dashboard URL that approves it.
// 2. The user approves the code on the dashboard, signing up there if they are new.
// 3. pollForKey asks every `interval` seconds until the server hands over the ptn key, once.

type FetchFn = typeof fetch;
type SleepFn = (ms: number, signal?: AbortSignal) => Promise<void>;

export type ConnectStart = {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
};

export type PollResult =
  | { status: "approved"; ptnKey: string }
  | { status: "expired" }
  | { status: "cancelled" };

const post = (fetchFn: FetchFn, path: string, body: object, signal?: AbortSignal) =>
  fetchFn(`${SERVER_URL}${path}`, {
    method: "POST",
    mode: "cors",
    headers: SHARED_HEADERS,
    body: JSON.stringify(body),
    signal,
  });

// Throws if the server can't be reached or doesn't hand out a code.
export const startConnect = async (fetchFn: FetchFn = fetch): Promise<ConnectStart> => {
  const response = await post(fetchFn, "/connect/requests", { client: "roam" });
  if (response.status !== 201) throw new Error(`connect request failed with ${response.status}`);

  const data = await response.json();
  const { device_code, user_code, verification_url, expires_in, interval } = data ?? {};
  if (typeof device_code !== "string" || typeof user_code !== "string" || typeof verification_url !== "string") {
    throw new Error("connect request returned an unexpected body");
  }

  return {
    deviceCode: device_code,
    userCode: user_code,
    verificationUrl: verification_url,
    expiresIn: typeof expires_in === "number" ? expires_in : 600,
    interval: typeof interval === "number" && interval > 0 ? interval : 2,
  };
};

const defaultSleep: SleepFn = (ms, signal) =>
  new Promise((resolve) => {
    const timeout = setTimeout(done, ms);
    function done() {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done);
  });

// 202 means not approved yet. 200 carries the key, and only once: every later poll, like an
// unknown or expired code, gets 410. Anything else (a network error, 429, 5xx) is retried on
// the next poll. Gives up as expired once expiresIn seconds of polling have passed.
export const pollForKey = async (
  deviceCode: string,
  {
    interval,
    expiresIn,
    fetchFn = fetch,
    sleep = defaultSleep,
    signal,
  }: {
    interval: number;
    expiresIn: number;
    fetchFn?: FetchFn;
    sleep?: SleepFn;
    signal?: AbortSignal;
  }
): Promise<PollResult> => {
  for (let waited = 0; waited < expiresIn; ) {
    await sleep(interval * 1000, signal);
    waited += interval;
    if (signal?.aborted) return { status: "cancelled" };

    let response: Response;
    try {
      response = await post(fetchFn, "/connect/token", { device_code: deviceCode }, signal);
    } catch {
      if (signal?.aborted) return { status: "cancelled" };
      continue;
    }

    if (response.status === 410) return { status: "expired" };
    if (response.status === 200) {
      const data = await response.json().catch(() => undefined);
      // The key is handed out once, so a 200 without one can't be retried.
      return typeof data?.ptnKey === "string" ? { status: "approved", ptnKey: data.ptnKey } : { status: "expired" };
    }
  }

  return { status: "expired" };
};
