/** Vibe API base URL. */
export const VIBE_API_BASE_URL = "https://api.vibe.co";

/**
 * Value of the required X-Vibe-Revision header. The tool schemas are written
 * for this revision. Override with VIBE_API_REVISION.
 */
export const VIBE_API_REVISION = "2027-01-01";

/**
 * Scopes requested by default: the client credentials example in the token
 * endpoint reference. Vibe grants account:read, account:write and
 * billing:read case by case, so they are not requested unless VIBE_SCOPES
 * names them.
 */
export const DEFAULT_SCOPES = [
  "advertisers:read",
  "advertisers:write",
  "attribution:read",
  "audiences:read",
  "audiences:write",
  "campaigns:read",
  "campaigns:write",
  "campaigns:publish",
  "creatives:read",
  "creatives:write",
  "reporting:read",
].join(" ");

/** Timeout for one API request attempt in milliseconds. */
export const FETCH_TIMEOUT_MS = 30_000;

/** Default port for the HTTP server. */
export const DEFAULT_SERVER_PORT = "3000";
