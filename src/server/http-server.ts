/**
 * Stateless Streamable HTTP transport. It has no client authentication: whoever
 * can reach it acts with the configured Vibe credentials.
 */
import type { Server } from "node:http";
import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  type McpServer,
  validateHostHeader,
  validateOriginHeader,
} from "@modelcontextprotocol/server";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import type { HttpServerConfig } from "./config.js";

const RATE_LIMIT_MAX = 100;
const RATE_LIMIT_WINDOW_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 5000;

export interface HttpServer {
  server: Server;
  close: () => Promise<void>;
}

function jsonRpcError(
  res: express.Response,
  status: number,
  code: number,
  message: string
): void {
  res.status(status).json({
    jsonrpc: "2.0",
    error: { code, message },
    id: null,
  });
}

export async function startHttpServer(
  createServer: () => McpServer,
  config: HttpServerConfig
): Promise<HttpServer> {
  const { host, port } = config;
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
  const handler = createMcpHandler(createServer, {
    onerror: (error) => {
      console.error(`[vibeco-mcp] MCP error: ${error.message}`);
    },
  });
  const node = toNodeHandler(handler);
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'none'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    "/mcp",
    rateLimit({
      windowMs: RATE_LIMIT_WINDOW_MS,
      limit: RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests, please try again later" },
    })
  );

  // DNS rebinding and cross-site protection.
  app.use((req, res, next) => {
    if (
      loopback &&
      !validateHostHeader(req.headers.host, localhostAllowedHostnames()).ok
    ) {
      res.status(403).json({ error: "Host not allowed" });
      return;
    }
    const origin = req.headers.origin;
    if (origin === undefined) {
      next();
      return;
    }
    if (
      req.path !== "/mcp" ||
      !validateOriginHeader(origin, localhostAllowedOrigins()).ok
    ) {
      res.status(403).json({ error: "Cross-origin requests not allowed" });
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name"
    );
    res.setHeader("Access-Control-Max-Age", "86400");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use("/mcp", (_req, res, next) => {
    res.setHeader(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });

  app.use(express.json());

  app.all("/mcp", async (req, res) => {
    await node(req, res, req.body);
  });

  app.use(
    (
      error: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      // Body parser errors carry a 4xx status. Never log the body.
      if (error.status && error.status < 500) {
        jsonRpcError(res, error.status, -32700, "Invalid request body");
        return;
      }
      console.error(`[vibeco-mcp] Unhandled error: ${error.message}`);
      jsonRpcError(res, 500, -32603, "Internal server error");
    }
  );

  const server = await new Promise<Server>((resolve, reject) => {
    const listening = app.listen(port, host, (error) => {
      if (error) reject(error);
      else resolve(listening);
    });
  });
  console.error(
    `[vibeco-mcp] HTTP server listening on ${host}:${String(port)}`
  );
  if (!loopback) {
    console.error(
      "[vibeco-mcp] WARNING: no client authentication. Anyone who can reach this port can use your Vibe account."
    );
  }

  return {
    server,
    close: async () => {
      await handler.close();
      await new Promise<void>((resolve) => {
        setTimeout(() => {
          server.closeAllConnections();
        }, SHUTDOWN_TIMEOUT_MS).unref();
        server.close(() => {
          resolve();
        });
      });
    },
  };
}
