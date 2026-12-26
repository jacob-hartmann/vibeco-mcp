/** Every vendor operation in the manifest, called through a real MCP client. */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OPERATIONS, type Operation } from "../api-coverage.js";
import { connect, fakeVendor, json, type Sent } from "./helpers.js";
import fixtures from "./vendor-fixtures.json" with { type: "json" };

interface Fixture {
  args: Record<string, unknown>;
  status: number;
  response: unknown;
}

const FIXTURES = fixtures as unknown as Record<string, Fixture>;
const covered = OPERATIONS.filter((op) => op.tool);
const key = (op: Operation): string => `${op.method} ${op.path}`;

let client: Client;
let tools: Awaited<ReturnType<Client["listTools"]>>["tools"];
let current: Fixture;
let api: Sent[];

beforeAll(async () => {
  ({ api } = fakeVendor(() =>
    json(current.status === 204 ? undefined : current.response, current.status)
  ));
  client = await connect();
  ({ tools } = await client.listTools());
});

afterAll(async () => {
  await client.close();
  vi.unstubAllGlobals();
});

describe("API coverage", () => {
  it("has exactly one tool per operation and one operation per tool", () => {
    const names = covered.map((op) => op.tool).sort();
    expect(tools.map((tool) => tool.name).sort()).toEqual(names);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(OPERATIONS.map(key)).size).toBe(OPERATIONS.length);
    for (const op of OPERATIONS) {
      expect(Boolean(op.tool) !== Boolean(op.excluded)).toBe(true);
    }
  });

  it("describes and annotates every tool and input", () => {
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-zA-Z0-9_.-]{1,64}$/);
      expect(tool.title).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.outputSchema).toBeTruthy();
      expect(Object.keys(tool.annotations ?? {}).sort()).toEqual([
        "destructiveHint",
        "idempotentHint",
        "openWorldHint",
        "readOnlyHint",
      ]);
      for (const [name, input] of Object.entries(
        tool.inputSchema.properties ?? {}
      )) {
        expect(input, `${tool.name}.${name}`).toHaveProperty("description");
      }
    }
  });

  it.each(covered)("$tool", async (op) => {
    const fixture = FIXTURES[key(op)] as Fixture;
    current = fixture;
    api.length = 0;
    const tool = tools.find((t) => t.name === op.tool);
    expect([...(tool?.inputSchema.required ?? [])].sort()).toEqual(op.required);

    const result = await client.callTool({
      name: op.tool as string,
      arguments: fixture.args,
    });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();

    const sent = api[0] as Sent;
    expect(api).toHaveLength(1);
    expect(sent.method).toBe(op.method);
    expect(sent.headers["Authorization"]).toMatch(/^Bearer token-/);
    expect(sent.headers["X-Vibe-Revision"]).toBe("2027-01-01");

    const rest = new Map(Object.entries(fixture.args));
    const path = op.path.replace(/\{(\w+)\}/g, (_m, name: string) => {
      const value = encodeURIComponent(String(rest.get(name)));
      rest.delete(name);
      return value;
    });
    expect(sent.url.pathname).toBe(path);

    const query: [string, string][] = [];
    for (const name of op.query) {
      for (const value of [rest.get(name)].flat()) {
        query.push([name, String(value)]);
      }
      rest.delete(name);
    }
    expect([...sent.url.searchParams].sort()).toEqual(query.sort());
    expect(sent.body ? JSON.parse(sent.body) : {}).toEqual(
      Object.fromEntries(rest)
    );

    const expected = Array.isArray(fixture.response)
      ? { items: fixture.response }
      : (fixture.response ?? { success: true });
    expect(result.structuredContent).toEqual(expected);
  });
});
