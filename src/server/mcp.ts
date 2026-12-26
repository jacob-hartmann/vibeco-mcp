/** Builds one MCP server instance. The SDK calls this per request or stream. */
import { McpServer } from "@modelcontextprotocol/server";
import { registerPrompts } from "../prompts/index.js";
import { registerResources } from "../resources/index.js";
import { registerTools } from "../tools/index.js";
import type { ToolSettings } from "../tools/toolsets.js";
import type { VibeClient } from "../vibe/client.js";

export interface ServerOptions {
  version: string;
  /** Returns the shared client, so one token cache serves every instance. */
  getClient: () => VibeClient;
  tools: ToolSettings;
}

const INSTRUCTIONS =
  "Manage and report on Vibe (CTV/streaming advertising): advertisers, campaigns, " +
  "strategies, creatives, audiences, reports and billing. Start with " +
  "vibe.advertisers.list. A campaign holds strategies (budget, dates, targeting, " +
  "creatives). Publishing or activating a campaign or strategy and raising budgets " +
  "spends real money, so confirm with the user first. Reports are asynchronous.";

/** Lists never change while the process runs; account data is always private. */
const LIST_CACHE = { ttlMs: 3_600_000, cacheScope: "public" } as const;

export function createServer(options: ServerOptions): McpServer {
  const server = new McpServer(
    { name: "vibeco-mcp", version: options.version },
    {
      instructions: INSTRUCTIONS,
      cacheHints: {
        "server/discover": LIST_CACHE,
        "tools/list": LIST_CACHE,
        "prompts/list": LIST_CACHE,
        "resources/list": LIST_CACHE,
        "resources/templates/list": LIST_CACHE,
        "resources/read": { ttlMs: 0, cacheScope: "private" },
      },
    }
  );
  registerTools(server, options.getClient, options.tools);
  registerResources(server, options.getClient);
  registerPrompts(server);
  return server;
}
