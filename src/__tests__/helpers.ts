/** A fake Vibe API behind global fetch, and a real in-process MCP client. */
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import type { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { vi } from "vitest";
import { createServer } from "../server/mcp.js";
import { loadToolSettings } from "../tools/toolsets.js";
import type { VibeConfig } from "../vibe/auth.js";
import { VibeClient } from "../vibe/client.js";

export const CONFIG: VibeConfig = {
  clientId: "test-client",
  clientSecret: "test-secret",
  scopes: "campaigns:read",
  baseUrl: "https://api.vibe.co",
  revision: "2027-01-01",
};

export interface Sent {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: string | undefined;
}

export type Reply = (sent: Sent) => Response | Promise<Response>;

export const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {}
): Response =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers,
  });

/** Answers the token endpoint itself; `reply` gets every API request. */
export function fakeVendor(reply: Reply): { api: Sent[]; tokens: Sent[] } {
  const api: Sent[] = [];
  const tokens: Sent[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const sent: Sent = {
      method: init.method ?? "GET",
      url: new URL(input),
      headers: init.headers as Record<string, string>,
      body: init.body as string | undefined,
    };
    if (sent.url.pathname === "/oauth2/token") {
      tokens.push(sent);
      return json({
        access_token: `token-${String(tokens.length)}`,
        token_type: "Bearer",
        expires_in: 1800,
      });
    }
    api.push(sent);
    return reply(sent);
  });
  return { api, tokens };
}

export function factory(env: NodeJS.ProcessEnv = {}): () => McpServer {
  const client = new VibeClient(CONFIG);
  const tools = loadToolSettings(env);
  return () =>
    createServer({ version: "0.0.0", getClient: () => client, tools });
}

/** Connects through the real stdio entry, over an in-memory pipe. */
export async function connect(
  options: { env?: NodeJS.ProcessEnv; legacy?: boolean } = {}
): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  serveStdio(factory(options.env), {
    transport: serverSide as unknown as NonNullable<
      NonNullable<Parameters<typeof serveStdio>[1]>["transport"]
    >,
  });
  const client = new Client(
    { name: "test", version: "1.0.0" },
    options.legacy ? {} : { versionNegotiation: { mode: "auto" } }
  );
  await client.connect(clientSide);
  return client;
}
