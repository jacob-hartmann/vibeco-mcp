import { DEFAULT_SERVER_PORT } from "../constants.js";

export interface HttpServerConfig {
  host: string;
  port: number;
}

export function getHttpServerConfig(
  env: NodeJS.ProcessEnv = process.env
): HttpServerConfig {
  return {
    host: env["MCP_SERVER_HOST"] ?? "127.0.0.1",
    port: parseInt(env["MCP_SERVER_PORT"] ?? DEFAULT_SERVER_PORT, 10),
  };
}
