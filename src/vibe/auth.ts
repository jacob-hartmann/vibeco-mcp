import {
  DEFAULT_SCOPES,
  VIBE_API_BASE_URL,
  VIBE_API_REVISION,
} from "../constants.js";
import { VibeClientError } from "./types.js";

export interface VibeConfig {
  clientId: string;
  clientSecret: string;
  scopes: string;
  baseUrl: string;
  revision: string;
}

export const MIGRATION_MESSAGE =
  "VIBE_API_KEY is no longer supported: Vibe is retiring API-key access. " +
  "In the Vibe developer tool (https://vibe.co/dashboard/settings/my-applications) " +
  "create a Client Credentials app, then set VIBE_CLIENT_ID and VIBE_CLIENT_SECRET " +
  "and remove VIBE_API_KEY. See " +
  "https://developers.vibe.co/docs/migration-guide-from-api-key";

/** True when only the old API key is configured. */
export function needsMigration(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env["VIBE_API_KEY"] && !(env["VIBE_CLIENT_ID"] && env["VIBE_CLIENT_SECRET"])
  );
}

export function loadVibeConfig(
  env: NodeJS.ProcessEnv = process.env
): VibeConfig {
  // A blank line in a copied .env file means unset.
  const read = (name: string): string | undefined =>
    env[name]?.trim() === "" ? undefined : env[name];
  if (needsMigration(env)) {
    throw new VibeClientError(MIGRATION_MESSAGE, "CONFIG");
  }
  const clientId = env["VIBE_CLIENT_ID"];
  const clientSecret = env["VIBE_CLIENT_SECRET"];
  if (!clientId || !clientSecret) {
    throw new VibeClientError(
      "Set VIBE_CLIENT_ID and VIBE_CLIENT_SECRET to the credentials of a Vibe Client Credentials app.",
      "CONFIG"
    );
  }

  const baseUrl = (read("VIBE_API_BASE_URL") ?? VIBE_API_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const url = URL.canParse(baseUrl) ? new URL(baseUrl) : undefined;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(
    url?.hostname ?? ""
  );
  if (!url || (url.protocol !== "https:" && !local)) {
    throw new VibeClientError("VIBE_API_BASE_URL must use https.", "CONFIG");
  }

  return {
    clientId,
    clientSecret,
    scopes: read("VIBE_SCOPES") ?? DEFAULT_SCOPES,
    baseUrl,
    revision: read("VIBE_API_REVISION") ?? VIBE_API_REVISION,
  };
}
