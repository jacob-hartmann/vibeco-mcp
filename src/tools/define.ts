/** A tool is data: one tool is one Vibe API operation. */
import type {
  CallToolResult,
  McpServer,
  ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import type { HttpMethod, VibeClient } from "../vibe/client.js";
import { VibeClientError, type VibeErrorCode } from "../vibe/types.js";

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  /** read: changes nothing. destructive: deletes, overwrites, cancels or goes live. */
  effect: "read" | "write" | "destructive";
  /** Repeating the call has no extra effect. Reads always are. */
  idempotent?: boolean;
  method?: HttpMethod;
  /** `{name}` segments are filled from the input. */
  path: string;
  /** Input names sent in the query. On GET and DELETE every input is. */
  query?: readonly string[];
  /** Input properties, named as Vibe names them. */
  input?: Record<string, z.ZodType>;
  output: z.ZodType;
  /** This POST takes no body. */
  noBody?: boolean;
  /** Returns a message when the arguments break a documented rule. */
  check?: (args: Record<string, unknown>) => string | undefined;
}

const HINTS: Record<VibeErrorCode, string> = {
  CONFIG: "Fix the server configuration and restart it.",
  UNAUTHORIZED:
    "Check VIBE_CLIENT_ID, VIBE_CLIENT_SECRET and that the app is still active.",
  FORBIDDEN:
    "Check that the app was granted the scope this tool needs (and VIBE_SCOPES requests it) and that it can access this advertiser.",
  NOT_FOUND: "Check the ID with the matching list tool.",
  CONFLICT: "Read the current state, resolve the conflict, then try again.",
  GONE: "The API revision is sunset: set VIBE_API_REVISION to a current one.",
  RATE_LIMITED: "Wait before calling again.",
  VALIDATION_ERROR: "Correct the inputs and try again.",
  SERVER_ERROR:
    "Try again later. After a write, check the current state before repeating it.",
  NETWORK_ERROR:
    "Check the connection. After a write, check the current state before repeating it.",
  TIMEOUT: "After a write, check the current state before repeating it.",
  CANCELLED: "After a write, check the current state before repeating it.",
  UNKNOWN:
    "Check the configuration. After a write, check the current state before repeating it.",
};

export function errorText(error: unknown): string {
  if (error instanceof VibeClientError) {
    const status = error.status ? `, HTTP ${String(error.status)}` : "";
    return `Vibe API error (${error.code}${status}): ${error.message}\n${HINTS[error.code]}`;
  }
  return `Error: ${error instanceof Error ? error.message : String(error)}`;
}

/** Every result is an object: arrays go under `items`, 204 becomes success. */
function toObject(data: unknown): Record<string, unknown> {
  if (Array.isArray(data)) return { items: data };
  if (data !== null && typeof data === "object") {
    return data as Record<string, unknown>;
  }
  return { success: true };
}

/**
 * The SDK rejects structured content that breaks the output schema, which would
 * report a completed write as failed. Null out mismatches (the parent when a
 * null does not fit either). If that fails, say plainly that the call succeeded.
 */
export function toResult(
  schema: z.ZodType,
  data: Record<string, unknown>
): CallToolResult {
  const text = JSON.stringify(data, null, 2);
  const structured = structuredClone(data);
  let check = schema.safeParse(structured);
  for (let pass = 0; pass < 5 && !check.success; pass++) {
    for (const { path } of check.error.issues) nullAt(structured, path);
    check = schema.safeParse(structured);
  }
  if (!check.success) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `The request succeeded, so do not repeat it. Vibe returned an unexpected shape:\n${text}`,
        },
      ],
    };
  }
  return {
    content: [{ type: "text", text }],
    structuredContent: structured,
  };
}

/** Sets the value at `path` to null, or its parent if it already is. */
function nullAt(root: unknown, path: readonly PropertyKey[]): void {
  type Node = Record<PropertyKey, unknown> | null | undefined;
  const chain = [root as Node];
  for (const key of path.slice(0, -1)) {
    chain.push(chain.at(-1)?.[key] as Node);
  }
  let i = path.length - 1;
  if (chain[i]?.[path[i] ?? ""] === null) i--;
  const node = chain[i];
  if (node) node[path[i] ?? ""] = null;
}

export async function callApi(
  client: VibeClient,
  def: ToolDef,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const method = def.method ?? "GET";
  const hasBody = !["GET", "DELETE"].includes(method) && !def.noBody;
  const pathParams: Record<string, unknown> = {};
  const query: Record<string, unknown> = {};
  const body: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(args)) {
    if (value === undefined) continue;
    if (def.path.includes(`{${name}}`)) pathParams[name] = value;
    else if (!hasBody || def.query?.includes(name)) query[name] = value;
    else body[name] = value;
  }
  return toObject(
    await client.request({
      method,
      path: def.path,
      pathParams,
      query,
      ...(hasBody && { body }),
      idempotent: def.effect === "read" || def.idempotent === true,
      signal,
    })
  );
}

export function registerTool(
  server: McpServer,
  getClient: () => VibeClient,
  def: ToolDef
): void {
  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: z.object(def.input ?? {}),
      outputSchema: def.output,
      annotations: {
        readOnlyHint: def.effect === "read",
        destructiveHint: def.effect === "destructive",
        idempotentHint: def.effect === "read" || def.idempotent === true,
        openWorldHint: true,
      },
    },
    async (args: unknown, ctx: ServerContext): Promise<CallToolResult> => {
      const input = args as Record<string, unknown>;
      try {
        const problem = def.check?.(input);
        if (problem) throw new VibeClientError(problem, "VALIDATION_ERROR");
        const data = await callApi(getClient(), def, input, ctx.mcpReq.signal);
        return toResult(def.output, data);
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: errorText(error) }],
        };
      }
    }
  );
}
