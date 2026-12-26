/**
 * Vibe API client: OAuth2 client credentials, retries, rate limit tracking and
 * error mapping. Request bodies can hold personal data and are never logged.
 */
import { FETCH_TIMEOUT_MS } from "../constants.js";
import type { VibeConfig } from "./auth.js";
import { VibeClientError, type VibeErrorCode } from "./types.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions {
  method: HttpMethod;
  /** Path template, such as `/campaigns/{campaign_id}`. */
  path: string;
  pathParams?: Record<string, unknown> | undefined;
  query?: Record<string, unknown> | undefined;
  body?: unknown;
  /** Safe to repeat after a network error or a 502/503/504. */
  idempotent?: boolean;
  signal?: AbortSignal | undefined;
}

export interface RateWindow {
  limit: number;
  remaining: number;
  /** Epoch milliseconds at which the window resets. */
  resetAt: number;
}

export interface RateLimit {
  burst?: RateWindow;
  steady?: RateWindow;
}

const MAX_RETRIES = 2;
/** A longer Retry-After is reported to the caller instead of waited out. */
const MAX_WAIT_MS = 30_000;
/** Ask for a new token this long before the old one expires. */
const EXPIRY_MARGIN_MS = 60_000;

const CODES: Record<number, VibeErrorCode> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  410: "GONE",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function seconds(value: unknown): number | undefined {
  const n = Number(value ?? Number.NaN);
  return Number.isFinite(n) && n >= 0 ? n * 1000 : undefined;
}

function readWindow(headers: Headers, name: string): RateWindow | undefined {
  const read = (field: string): string | null =>
    headers.get(`x-ratelimit-${name}-${field}`);
  const limit = read("limit");
  const remaining = read("remaining");
  const reset = seconds(read("reset"));
  if (limit === null || remaining === null || reset === undefined) return;
  return {
    limit: Number(limit),
    remaining: Number(remaining),
    resetAt: Date.now() + reset,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancelled = (): void => {
      clearTimeout(timer);
      reject(new VibeClientError("Request cancelled", "CANCELLED"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancelled);
      resolve();
    }, ms);
    if (signal?.aborted) cancelled();
    else signal?.addEventListener("abort", cancelled, { once: true });
  });
}

/** Turns a failed response into an error that keeps the vendor's wording. */
function toError(status: number, text: string): VibeClientError {
  const body = record(parseJson(text));
  // The API uses { error: {...} }; the token endpoint uses the OAuth shape.
  const error = record(body["error"]);
  const type = error["type"] ?? body["error"];
  const message = error["message"] ?? body["error_description"];
  const parts = [
    typeof type === "string" ? type : undefined,
    typeof message === "string" ? message : undefined,
    error["detail"]
      ? `detail: ${JSON.stringify(error["detail"]).slice(0, 2000)}`
      : undefined,
    typeof error["request_id"] === "string"
      ? `request_id: ${error["request_id"]}`
      : undefined,
  ].filter(Boolean);
  const fallback = status >= 300 && status < 400 ? "Redirect refused" : "";
  return new VibeClientError(
    parts.join(". ") || fallback || `HTTP ${String(status)}`,
    CODES[status] ?? (status >= 500 ? "SERVER_ERROR" : "UNKNOWN"),
    status
  );
}

export class VibeClient {
  private token: { value: string; refreshAt: number } | undefined;
  private pending: Promise<string> | undefined;
  private readonly rateLimits = new Map<string, RateLimit>();

  constructor(private readonly config: VibeConfig) {}

  /** Last rate limit standing seen for an endpoint. */
  getRateLimit(method: HttpMethod, path: string): RateLimit | undefined {
    return this.rateLimits.get(`${method} ${path}`);
  }

  async request(options: RequestOptions): Promise<unknown> {
    const { method, path, signal } = options;
    const url = this.buildUrl(options);
    const key = `${method} ${path}`;
    let refreshed = false;

    for (let attempt = 0; ; attempt++) {
      const burst = this.rateLimits.get(key)?.burst;
      if (burst?.remaining === 0 && burst.resetAt > Date.now()) {
        await sleep(Math.min(burst.resetAt - Date.now(), 1000), signal);
      }

      const token = await this.getToken();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        "X-Vibe-Revision": this.config.revision,
        Accept: "application/json",
      };
      const init: RequestInit = { method, headers };
      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(options.body);
      }

      let response: { status: number; headers: Headers; text: string };
      try {
        response = await this.send(url, init, signal);
      } catch (error) {
        if (
          options.idempotent &&
          attempt < MAX_RETRIES &&
          (error as VibeClientError).code === "NETWORK_ERROR"
        ) {
          await sleep(500 * 2 ** attempt, signal);
          continue;
        }
        throw error;
      }

      const { status, text } = response;
      const burstNow = readWindow(response.headers, "burst");
      const steady = readWindow(response.headers, "steady");
      if (burstNow || steady) {
        this.rateLimits.set(key, {
          ...(burstNow && { burst: burstNow }),
          ...(steady && { steady }),
        });
      }

      if (status >= 200 && status < 300) {
        if (!text.trim()) return undefined;
        const data = parseJson(text);
        if (data === undefined) {
          throw new VibeClientError(
            options.method === "GET"
              ? "Vibe returned a response that is not JSON"
              : "The request succeeded, so do not repeat it, but Vibe returned a response that is not JSON",
            "UNKNOWN",
            status
          );
        }
        return data;
      }

      if (status === 401 && !refreshed) {
        refreshed = true;
        // Another call may already have replaced the rejected token.
        if (this.token?.value === token) this.token = undefined;
        attempt--;
        continue;
      }

      const retryable =
        status === 429 ||
        (options.idempotent === true && [502, 503, 504].includes(status));
      const wait =
        seconds(response.headers.get("retry-after")) ?? 500 * 2 ** attempt;
      if (retryable && attempt < MAX_RETRIES && wait <= MAX_WAIT_MS) {
        await sleep(wait, signal);
        continue;
      }

      const error = toError(status, text);
      if (status === 429) {
        throw new VibeClientError(
          `${error.message}. Retry after ${String(Math.ceil(wait / 1000))}s`,
          error.code,
          status
        );
      }
      throw error;
    }
  }

  private buildUrl({ path, pathParams, query }: RequestOptions): string {
    const filled = path.replace(/\{(\w+)\}/g, (_match, name: string) => {
      const raw = pathParams?.[name];
      const value =
        typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
      // URL parsing would resolve dot segments, even percent-encoded ones.
      if (value === "" || value === "." || value === "..") {
        throw new VibeClientError(`Invalid ${name}`, "VALIDATION_ERROR");
      }
      return encodeURIComponent(value);
    });
    const url = new URL(`${this.config.baseUrl}${filled}`);
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value === undefined) continue;
      // Array filters repeat the parameter.
      for (const item of Array.isArray(value) ? value : [value]) {
        url.searchParams.append(name, String(item));
      }
    }
    return url.toString();
  }

  private async send(
    url: string,
    init: RequestInit,
    signal?: AbortSignal
  ): Promise<{ status: number; headers: Headers; text: string }> {
    const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        ...init,
        redirect: "manual",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      return {
        status: response.status,
        headers: response.headers,
        text: await response.text(),
      };
    } catch (error) {
      if (signal?.aborted) {
        throw new VibeClientError("Request cancelled", "CANCELLED");
      }
      if (timeout.aborted) {
        throw new VibeClientError("Request timed out", "TIMEOUT");
      }
      const reason = error instanceof Error ? error.message : String(error);
      throw new VibeClientError(`Network error: ${reason}`, "NETWORK_ERROR");
    }
  }

  /** The cached token, or one refresh shared by every waiting caller. */
  private getToken(): Promise<string> {
    if (this.token && Date.now() < this.token.refreshAt) {
      return Promise.resolve(this.token.value);
    }
    this.pending ??= this.fetchToken().finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  private async fetchToken(): Promise<string> {
    const { clientId, clientSecret, scopes, baseUrl } = this.config;
    // RFC 6749 2.3.1: form-encode both halves before Base64.
    const basic = Buffer.from(
      `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`
    ).toString("base64");
    const init: RequestInit = {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        scope: scopes,
      }).toString(),
    };

    // Not tied to one caller's signal: other calls wait on the same refresh.
    for (let attempt = 0; ; attempt++) {
      const { status, headers, text } = await this.send(
        `${baseUrl}/oauth2/token`,
        init
      );
      const wait = seconds(headers.get("retry-after")) ?? 500 * 2 ** attempt;
      if (
        [429, 502, 503, 504].includes(status) &&
        attempt < MAX_RETRIES &&
        wait <= MAX_WAIT_MS
      ) {
        await sleep(wait);
        continue;
      }

      const body = record(parseJson(text));
      const value = body["access_token"];
      if (status === 200 && typeof value === "string") {
        const lifetime = Number(body["expires_in"]) * 1000 || 0;
        this.token = {
          value,
          refreshAt:
            Date.now() + lifetime - Math.min(EXPIRY_MARGIN_MS, lifetime / 2),
        };
        return value;
      }
      const error = toError(status, text);
      const hint =
        body["error"] === "invalid_scope"
          ? " Set VIBE_SCOPES to the space-separated scopes your app was granted."
          : "";
      throw new VibeClientError(
        `Token request failed: ${error.message}.${hint}`,
        status >= 500 ? "SERVER_ERROR" : "UNAUTHORIZED",
        status
      );
    }
  }
}
