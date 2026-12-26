/** Both protocol eras over stdio and HTTP, plus resources and prompts. */
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { PROMPTS } from "../prompts/index.js";
import { startHttpServer, type HttpServer } from "../server/http-server.js";
import { toResult } from "../tools/define.js";
import { TOOL_GROUPS } from "../tools/toolsets.js";
import { connect, factory, fakeVendor, json } from "./helpers.js";

const realFetch = globalThis.fetch;
let http: HttpServer | undefined;

afterEach(async () => {
  vi.unstubAllGlobals();
  await http?.close();
  http = undefined;
});

async function listen(host = "127.0.0.1"): Promise<string> {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  http = await startHttpServer(factory(), { host, port: 0 });
  const address = http.server.address() as { port: number };
  return `http://127.0.0.1:${String(address.port)}/mcp`;
}

describe.each([
  { era: "2026-07-28", legacy: false },
  { era: "2025", legacy: true },
])("$era client", ({ legacy }) => {
  it("lists tools over stdio", async () => {
    const client = await connect({ legacy });
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(62);
    expect(client.getInstructions()).toContain("real money");
    expect(client.getNegotiatedProtocolVersion() === "2026-07-28").toBe(
      !legacy
    );
    await client.close();
  });

  it("lists tools over HTTP", async () => {
    const url = await listen();
    const client = new Client(
      { name: "test", version: "1.0.0" },
      legacy ? {} : { versionNegotiation: { mode: "auto" } }
    );
    await client.connect(new StreamableHTTPClientTransport(new URL(url)));
    expect((await client.listTools()).tools).toHaveLength(62);
    await client.close();
  });
});

describe("toolsets", () => {
  it("keeps only the named groups and, in read-only mode, only reads", async () => {
    const client = await connect({
      env: { VIBE_TOOLSETS: "billing, strategies", VIBE_READ_ONLY: "true" },
    });
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "vibe.strategies.list",
      "vibe.strategies.get",
      "vibe.strategies.creatives",
      "vibe.billing.balance",
      "vibe.billing.operations",
      "vibe.invoices.list",
      "vibe.invoices.get",
    ]);
  });

  it("rejects unknown groups and names the valid ones", () => {
    expect(() => factory({ VIBE_TOOLSETS: "nope" })).toThrow(
      TOOL_GROUPS.join(", ")
    );
  });
});

describe("tool results", () => {
  it("returns API errors as tool errors with a next step", async () => {
    fakeVendor(() =>
      json({ error: { type: "not_found", message: "No such campaign" } }, 404)
    );
    const client = await connect();
    const result = await client.callTool({
      name: "vibe.campaigns.get",
      arguments: { campaign_id: "3f0c2a6e-1b2d-4c3e-9a4f-5d6e7f8a9b0c" },
    });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("No such campaign");
    expect(JSON.stringify(result.content)).toContain("list tool");
  });

  it("never reports a successful call as an output validation error", async () => {
    fakeVendor(() => json({ id: 7, name: "kept" }));
    const client = await connect();
    await client.listTools();
    const args = {
      name: "Acme",
      url: "https://acme.example",
      industry: "RETAIL",
    };
    const changed = await client.callTool({
      name: "vibe.advertisers.create",
      arguments: args,
    });
    expect(changed.isError).toBeFalsy();
    expect(changed.structuredContent).toEqual({ id: null, name: "kept" });
    expect(JSON.stringify(changed.content)).toContain("7");

    fakeVendor(() => json({ id: "c1", creative_ids: [7] }));
    const listed = await client.callTool({
      name: "vibe.strategies.get",
      arguments: { strategy_id: "3f0c2a6e-1b2d-4c3e-9a4f-5d6e7f8a9b0c" },
    });
    expect(listed.isError).toBeFalsy();

    const hopeless = toResult(z.object({ id: z.string() }), { id: 7 });
    expect(hopeless.isError).toBe(true);
    expect(JSON.stringify(hopeless.content)).toContain("do not repeat");
  });

  it.each([
    ["2026-12-01", "2026-12-01", "after start_date"],
    ["2026-10-01", "2026-12-01", "maximum is 45"],
  ])("refuses the report range %s to %s", async (start, end, message) => {
    const { api } = fakeVendor(() => json({}));
    const client = await connect();
    const result = await client.callTool({
      name: "vibe.purchases.list",
      arguments: {
        advertiser_id: "3f0c2a6e-1b2d-4c3e-9a4f-5d6e7f8a9b0c",
        start_date: start,
        end_date: end,
      },
    });
    expect(JSON.stringify(result.content)).toContain(message);
    expect(api).toHaveLength(0);
  });

  it.each([
    ["vibe.geo.locations", {}],
    ["vibe.geo.locations", { id: ["501"], search: "New York" }],
    [
      "vibe.creatives.create_video",
      { advertiser_id: "3f0c2a6e-1b2d-4c3e-9a4f-5d6e7f8a9b0c", name: "x" },
    ],
  ])("checks cross-field rules of %s", async (name, args) => {
    const { api } = fakeVendor(() => json({}));
    const client = await connect();
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(true);
    expect(api).toHaveLength(0);
  });
});

describe("resources and prompts", () => {
  it("reads lists, objects and narrowed views", async () => {
    const { api } = fakeVendor((sent) =>
      sent.url.pathname.startsWith("/advertisers/")
        ? json({ id: "a1", apps: [{ app_id: "app", os: "IOS" }] })
        : json({ data: [] })
    );
    const client = await connect();
    const { resources } = await client.listResources();
    const { resourceTemplates } = await client.listResourceTemplates();
    expect(resources).toHaveLength(2);
    expect(resourceTemplates).toHaveLength(9);

    const apps = await client.readResource({
      uri: "vibe://advertisers/a1/apps",
    });
    expect(apps.contents[0]).toMatchObject({
      text: expect.stringContaining('"app_id"') as string,
    });
    await client.readResource({ uri: "vibe://advertisers/a1/campaigns" });
    await client.readResource({ uri: "vibe://campaigns" });
    expect(api.map((sent) => sent.url.pathname + sent.url.search)).toEqual([
      "/advertisers/a1",
      "/campaigns?limit=100&advertiser_id=a1",
      "/campaigns?limit=100",
    ]);
  });

  it("answers resource-not-found for a 404 and keeps other errors", async () => {
    let status = 404;
    fakeVendor(() => json({ error: { message: "nope" } }, status));
    const client = await connect();
    await expect(
      client.readResource({ uri: "vibe://reports/r1" })
    ).rejects.toMatchObject({ code: -32602 });
    status = 403;
    await expect(
      client.readResource({ uri: "vibe://reports/r1" })
    ).rejects.toThrow("FORBIDDEN");
  });

  it("completes IDs and returns nothing when the list fails", async () => {
    let status = 200;
    fakeVendor(() => json({ data: [{ id: "abc" }, { id: "xyz" }] }, status));
    const client = await connect();
    const complete = () =>
      client.complete({
        ref: { type: "ref/resource", uri: "vibe://campaigns/{campaign_id}" },
        argument: { name: "campaign_id", value: "a" },
      });
    expect((await complete()).completion.values).toEqual(["abc"]);
    status = 403;
    expect((await complete()).completion.values).toEqual([]);
  });

  it("offers prompts that only name existing tools", async () => {
    const client = await connect();
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toEqual(PROMPTS.map((p) => p.name));
    for (const prompt of PROMPTS) {
      const used = prompt.text.match(/vibe(\.\w+)+/g) ?? [];
      expect(used.length).toBeGreaterThan(0);
      for (const tool of used) expect(names).toContain(tool);
    }
    const filled = await client.getPrompt({
      name: "campaign-report",
      arguments: { advertiser_id: "a1" },
    });
    expect(JSON.stringify(filled.messages)).toContain("advertiser_id: a1");
  });
});

describe("HTTP hardening", () => {
  const post = (url: string, headers: Record<string, string>, body = "{}") =>
    realFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body,
    });

  it("rejects foreign origins and allows loopback ones", async () => {
    const url = await listen();
    const foreign = await post(url, { Origin: "https://evil.example" });
    expect(foreign.status).toBe(403);
    const preflight = await realFetch(url, {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:5173" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:5173"
    );
    const elsewhere = await realFetch(new URL("/other", url), {
      headers: { Origin: "http://localhost:5173" },
    });
    expect(elsewhere.status).toBe(403);
  });

  it("rejects a foreign Host header", async () => {
    const url = await listen();
    const { request } = await import("node:http");
    const status = await new Promise((resolve) => {
      request(url, { headers: { host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).end();
    });
    expect(status).toBe(403);
  });

  it("sends security headers and refuses bad or oversized bodies", async () => {
    const url = await listen();
    const bad = await post(url, {}, "{");
    expect(bad.status).toBe(400);
    expect(bad.headers.get("cache-control")).toContain("no-store");
    expect(bad.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'"
    );
    const big = await post(url, {}, JSON.stringify({ x: "a".repeat(200_000) }));
    expect(big.status).toBe(413);
  });

  it("rate limits, and warns when bound beyond loopback", async () => {
    const url = await listen("0.0.0.0");
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      last = (await realFetch(url, { method: "DELETE" })).status;
    }
    expect(last).toBe(429);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("WARNING")
    );
  });
});
