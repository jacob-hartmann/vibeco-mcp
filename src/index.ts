#!/usr/bin/env node
/**
 * Vibe MCP server. Transport is stdio by default, or HTTP with
 * MCP_TRANSPORT=http. All logging goes to stderr.
 */
import { createRequire } from "node:module";
import type { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { getHttpServerConfig } from "./server/config.js";
import { startHttpServer } from "./server/http-server.js";
import { createServer } from "./server/mcp.js";
import { loadToolSettings } from "./tools/toolsets.js";
import {
  loadVibeConfig,
  MIGRATION_MESSAGE,
  needsMigration,
} from "./vibe/auth.js";
import { VibeClient } from "./vibe/client.js";

const require = createRequire(import.meta.url);
const { version } = require("../package.json") as { version: string };

async function main(): Promise<void> {
  if (needsMigration()) throw new Error(MIGRATION_MESSAGE);

  const tools = loadToolSettings();
  let client: VibeClient | undefined;
  // Created on first use, so tools can be listed before credentials are set.
  const getClient = (): VibeClient =>
    (client ??= new VibeClient(loadVibeConfig()));
  const factory = (): McpServer => createServer({ version, getClient, tools });

  const http = process.env["MCP_TRANSPORT"] === "http";
  const running = http
    ? await startHttpServer(factory, getHttpServerConfig())
    : serveStdio(factory);
  console.error(
    `[vibeco-mcp] v${version} running on ${http ? "HTTP" : "stdio"}`
  );

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void running.close().then(() => process.exit(0));
    });
  }
}

main().catch((error: unknown) => {
  console.error(
    `[vibeco-mcp] ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
});
