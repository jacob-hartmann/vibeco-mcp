export type VibeErrorCode =
  | "CONFIG"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "GONE"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "SERVER_ERROR"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "CANCELLED"
  | "UNKNOWN";

/** A failed Vibe call, with the vendor's own message when there is one. */
export class VibeClientError extends Error {
  constructor(
    message: string,
    readonly code: VibeErrorCode,
    readonly status?: number
  ) {
    super(message);
    this.name = "VibeClientError";
  }
}
