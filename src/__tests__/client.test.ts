/** Auth, retries and error mapping of the HTTP client. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { getHttpServerConfig } from "../server/config.js";
import { DEFAULT_SCOPES } from "../constants.js";
import { loadVibeConfig, needsMigration } from "../vibe/auth.js";
import { VibeClient, type RequestOptions } from "../vibe/client.js";
import { CONFIG, fakeVendor, json } from "./helpers.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const GET: RequestOptions = {
  method: "GET",
  path: "/advertisers",
  idempotent: true,
};
const POST: RequestOptions = { method: "POST", path: "/campaigns", body: {} };

/** Runs a request to completion while skipping retry delays. */
async function settle(promise: Promise<unknown>): Promise<unknown> {
  const outcome = promise.then(
    (value) => value,
    (error: unknown) => error
  );
  await vi.runAllTimersAsync();
  return outcome;
}

/** Replies with each response in turn, repeating the last. */
function sequence(...replies: (() => Response)[]) {
  let i = 0;
  return fakeVendor(() => (replies[i++] ?? replies.at(-1))?.() as Response);
}

describe("authentication", () => {
  it("uses HTTP Basic with scopes and shares one token", async () => {
    const vendor = fakeVendor(() => json({}));
    const client = new VibeClient(CONFIG);
    await Promise.all([client.request(GET), client.request(GET)]);
    expect(vendor.tokens).toHaveLength(1);
    expect(vendor.tokens[0]?.headers["Authorization"]).toBe(
      `Basic ${Buffer.from("test-client:test-secret").toString("base64")}`
    );
    expect(vendor.tokens[0]?.body).toBe(
      "grant_type=client_credentials&scope=campaigns%3Aread"
    );
  });

  it("refreshes before the token expires", async () => {
    vi.useFakeTimers();
    const vendor = fakeVendor(() => json({}));
    const client = new VibeClient(CONFIG);
    await client.request(GET);
    vi.advanceTimersByTime(29 * 60_000 + 1);
    await client.request(GET);
    expect(vendor.tokens).toHaveLength(2);
  });

  it("refreshes and retries once on 401", async () => {
    const vendor = sequence(
      () => json({}, 401),
      () => json({ ok: true })
    );
    await expect(new VibeClient(CONFIG).request(POST)).resolves.toEqual({
      ok: true,
    });
    expect(vendor.tokens).toHaveLength(2);
    expect(vendor.api[1]?.headers["Authorization"]).toBe("Bearer token-2");
  });

  it("gives up after a second 401", async () => {
    const vendor = fakeVendor(() => json({}, 401));
    await expect(new VibeClient(CONFIG).request(GET)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(vendor.api).toHaveLength(2);
  });

  it("explains a rejected scope and never echoes the secret", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        json({ error: "invalid_scope", error_description: "Bad scope" }, 400)
      )
    );
    const error = await new VibeClient(CONFIG)
      .request(GET)
      .catch((e: unknown) => e as Error);
    expect(String(error)).toContain("Bad scope");
    expect(String(error)).toContain("VIBE_SCOPES");
    expect(String(error)).not.toContain("test-secret");
  });

  it("retries a busy token endpoint", async () => {
    vi.useFakeTimers();
    let calls = 0;
    vi.stubGlobal("fetch", (url: string) => {
      if (!url.endsWith("/oauth2/token"))
        return Promise.resolve(json({ ok: true }));
      return Promise.resolve(
        ++calls === 1
          ? json({}, 503)
          : json({ access_token: "t", expires_in: 1800 })
      );
    });
    await expect(settle(new VibeClient(CONFIG).request(GET))).resolves.toEqual({
      ok: true,
    });
    expect(calls).toBe(2);
  });
});

describe("configuration", () => {
  const env = { VIBE_CLIENT_ID: "id", VIBE_CLIENT_SECRET: "secret" };

  it("has defaults and overrides", () => {
    expect(loadVibeConfig(env)).toMatchObject({
      baseUrl: "https://api.vibe.co",
      revision: "2027-01-01",
      scopes: DEFAULT_SCOPES,
    });
    expect(
      loadVibeConfig({
        ...env,
        VIBE_API_REVISION: "2026-06-01",
        VIBE_SCOPES: "billing:read",
        VIBE_API_BASE_URL: "http://localhost:9/",
      })
    ).toMatchObject({
      baseUrl: "http://localhost:9",
      revision: "2026-06-01",
      scopes: "billing:read",
    });
    expect(getHttpServerConfig({})).toEqual({
      host: "127.0.0.1",
      port: 3000,
    });
  });

  it("tells API key users how to migrate", () => {
    expect(needsMigration({ VIBE_API_KEY: "k" })).toBe(true);
    expect(needsMigration({ VIBE_API_KEY: "k", ...env })).toBe(false);
    expect(() => loadVibeConfig({ VIBE_API_KEY: "k" })).toThrow(
      "Client Credentials"
    );
  });

  it.each([
    [{}, "VIBE_CLIENT_ID"],
    [{ ...env, VIBE_API_BASE_URL: "http://api.example.com" }, "https"],
    [{ ...env, VIBE_API_BASE_URL: "nonsense" }, "https"],
  ])("rejects %o", (bad, message) => {
    expect(() => loadVibeConfig(bad)).toThrow(message);
  });
});

describe("retries", () => {
  it.each([429, 502, 503, 504])("retries a GET after %i", async (status) => {
    vi.useFakeTimers();
    const vendor = sequence(
      () => json({}, status),
      () => json({ ok: true })
    );
    await expect(settle(new VibeClient(CONFIG).request(GET))).resolves.toEqual({
      ok: true,
    });
    expect(vendor.api).toHaveLength(2);
  });

  it("retries a POST only on 429", async () => {
    vi.useFakeTimers();
    const limited = sequence(
      () => json({}, 429, { "Retry-After": "2" }),
      () => json({ ok: true })
    );
    await settle(new VibeClient(CONFIG).request(POST));
    expect(limited.api).toHaveLength(2);

    const down = fakeVendor(() => json({}, 503));
    await settle(new VibeClient(CONFIG).request(POST));
    expect(down.api).toHaveLength(1);
  });

  it("reports a long Retry-After instead of waiting", async () => {
    const vendor = fakeVendor(() => json({}, 429, { "Retry-After": "600" }));
    await expect(new VibeClient(CONFIG).request(GET)).rejects.toThrow(
      "Retry after 600s"
    );
    expect(vendor.api).toHaveLength(1);
  });

  it("retries network errors for idempotent requests only", async () => {
    vi.useFakeTimers();
    const vendor = fakeVendor(() => {
      throw new TypeError("fetch failed");
    });
    const client = new VibeClient(CONFIG);
    await expect(settle(client.request(GET))).resolves.toMatchObject({
      code: "NETWORK_ERROR",
    });
    expect(vendor.api).toHaveLength(3);
    await settle(client.request(POST));
    expect(vendor.api).toHaveLength(4);
  });

  it("maps a timeout and a cancellation", async () => {
    const controller = new AbortController();
    const vendor = fakeVendor(() => {
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    });
    const client = new VibeClient(CONFIG);
    await expect(
      client.request({ ...GET, signal: controller.signal })
    ).rejects.toMatchObject({ code: "CANCELLED" });
    expect(vendor.api).toHaveLength(1);

    vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    await expect(client.request(POST)).rejects.toMatchObject({
      code: "TIMEOUT",
    });
    vi.restoreAllMocks();
  });

  it("stops waiting when cancelled between attempts", async () => {
    const controller = new AbortController();
    fakeVendor(() => {
      setTimeout(() => {
        controller.abort();
      }, 5);
      return json({}, 503);
    });
    await expect(
      new VibeClient(CONFIG).request({ ...GET, signal: controller.signal })
    ).rejects.toMatchObject({ code: "CANCELLED" });
  });
});

describe("responses", () => {
  it("encodes path parameters and repeats array filters", async () => {
    const vendor = fakeVendor(() => json({}));
    await new VibeClient(CONFIG).request({
      method: "GET",
      path: "/channels/{id}",
      pathParams: { id: "a/b?c" },
      query: { status: ["A", "B"], skip: undefined },
    });
    expect(vendor.api[0]?.url.href).toBe(
      "https://api.vibe.co/channels/a%2Fb%3Fc?status=A&status=B"
    );
  });

  it.each(["", ".", ".."])("refuses the path parameter %j", async (value) => {
    const vendor = fakeVendor(() => json({}));
    await expect(
      new VibeClient(CONFIG).request({
        method: "GET",
        path: "/campaigns/{id}",
        pathParams: { id: value },
      })
    ).rejects.toThrow("Invalid id");
    expect(vendor.api).toHaveLength(0);
  });

  it("accepts 204 and empty bodies, rejects non-JSON", async () => {
    sequence(
      () => new Response(null, { status: 204 }),
      () => new Response("", { status: 200 }),
      () => new Response("<html>", { status: 200 })
    );
    const client = new VibeClient(CONFIG);
    await expect(client.request(GET)).resolves.toBeUndefined();
    await expect(client.request(GET)).resolves.toBeUndefined();
    await expect(client.request(GET)).rejects.toThrow("not JSON");
  });

  it("keeps the vendor's message, detail and request ID", async () => {
    fakeVendor(() =>
      json(
        {
          error: {
            type: "conflict",
            message: "Audience in use",
            detail: { blocking_campaigns: ["c1"] },
            request_id: "req_1",
          },
        },
        409
      )
    );
    await expect(new VibeClient(CONFIG).request(GET)).rejects.toMatchObject({
      code: "CONFLICT",
      message:
        'conflict. Audience in use. detail: {"blocking_campaigns":["c1"]}. request_id: req_1',
    });
  });

  it.each([
    [302, "UNKNOWN", "Redirect refused"],
    [410, "GONE", "HTTP 410"],
    [422, "VALIDATION_ERROR", "HTTP 422"],
    [500, "SERVER_ERROR", "HTTP 500"],
  ])("maps %i to %s", async (status, code, message) => {
    const vendor = fakeVendor(() => new Response(null, { status }));
    await expect(new VibeClient(CONFIG).request(POST)).rejects.toMatchObject({
      code,
      message,
    });
    expect(vendor.api).toHaveLength(1);
  });

  it("tracks rate limits per endpoint and pauses on an empty burst", async () => {
    vi.useFakeTimers();
    const headers = {
      "X-RateLimit-Burst-Limit": "10",
      "X-RateLimit-Burst-Remaining": "0",
      "X-RateLimit-Burst-Reset": "1",
      "X-RateLimit-Steady-Limit": "100",
      "X-RateLimit-Steady-Remaining": "50",
      "X-RateLimit-Steady-Reset": "60",
    };
    const vendor = fakeVendor(() => json({}, 200, headers));
    const client = new VibeClient(CONFIG);
    await client.request(GET);
    expect(client.getRateLimit("GET", "/advertisers")).toMatchObject({
      burst: { limit: 10, remaining: 0 },
      steady: { remaining: 50 },
    });
    expect(client.getRateLimit("POST", "/campaigns")).toBeUndefined();

    const second = client.request(GET);
    await vi.advanceTimersByTimeAsync(500);
    expect(vendor.api).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(600);
    await second;
    expect(vendor.api).toHaveLength(2);
  });
});
