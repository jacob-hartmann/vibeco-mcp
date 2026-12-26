# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-26

### Breaking changes

The server now uses the Vibe API at `api.vibe.co` with OAuth client credentials. The API-key reporting API it used before closes in early 2027. Set `VIBE_CLIENT_ID` and `VIBE_CLIENT_SECRET` and remove `VIBE_API_KEY`.

| Old                    | New                                       |
| ---------------------- | ----------------------------------------- |
| `VIBE_API_KEY`         | `VIBE_CLIENT_ID` and `VIBE_CLIENT_SECRET` |
| `vibe.ping`            | `vibe.user.me`                            |
| `vibe.apps.list`       | `apps` field of `vibe.advertisers.get`    |
| `setup-api-key` prompt | Removed; see the README                   |

- `vibe.advertisers.list`, `vibe.campaigns.list`, `vibe.reports.create`, `vibe.reports.status` and `vibe.purchases.list` keep their names but take and return what the new API defines.
- Report inputs changed (for example `advertiser_ids`, `metrics`, `dimensions`), and `end_date` is exclusive.
- HTTP transport is stateless: no session IDs, and no GET streams for 2025-era clients. Browser requests are accepted from loopback origins only.
- Node.js 22.1 or later is required.

### Added

- 62 tools, one per operation of API revision 2027-01-01, with output schemas and annotations.
- MCP 2026-07-28 support, with 2025-era clients still served.
- `VIBE_TOOLSETS`, `VIBE_READ_ONLY`, `VIBE_SCOPES` and `VIBE_API_REVISION`.
- Resources for campaigns, strategies, creatives, audiences and reports, with ID completion.
- Prompts `launch-campaign`, `sync-audience` and `pacing-review`.

### Changed

- Moved to `@modelcontextprotocol/server` 2.6.0.
- Requests are retried only when safe, and `Retry-After` is honoured.

### Fixed

- Resource list entries no longer assume a response shape the API did not return.

### Security

- The HTTP transport checks `Host` when bound to loopback and no longer allows every web origin.
- Redirects are refused, and path parameters are encoded.

## [0.2.0] - 2026-12-26

Dependency release. Tools, resources and prompts are unchanged. `0.1.0` was tagged
but never published to npm, so its changes also reach npm users in this release.

### Changed

- Updated runtime dependencies: `@modelcontextprotocol/sdk` 1.32.3, `express-rate-limit` 8.7.6, `helmet` 9.0.0 and `dotenv` 18.0.10.
- Updated development tooling, including TypeScript 6, Vitest 5 and ESLint 10.17, and the pinned GitHub Actions.

### Security

- Refreshed the lockfile to resolve a critical and two high advisories in `cross-spawn` (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f) and a low advisory in `hono` (GHSA-fchq-xxfc-3c5m). `pnpm audit` reports no known vulnerabilities.

## [0.1.0] - 2026-11-26

First stable release. The tool, prompt and resource surface is unchanged from
`0.1.0-rc.1`. `0.1.0-rc.2` was tagged but never published to npm.

### Added

- Initial release of the Vibe.co MCP server
- MCP tools for CTV/streaming advertising reporting via the Vibe API
- MCP resources for campaign and performance data
- Stdio and HTTP transport support
- Comprehensive test suite with coverage

### Changed

- Updated runtime dependencies: `@modelcontextprotocol/sdk` 1.32.2, `zod` 4.6.7,
  `express` 5.3, `express-rate-limit` 8.7, `helmet` 8.3, `dotenv` 17.4
- Tool input-validation errors (MCP error -32602) now come from the updated
  SDK as a readable message, for example
  `Invalid input: expected string, received undefined at advertiser_id`,
  instead of a JSON dump of the validation issues
- HTTP transport: the rate limiter uses express-rate-limit's `limit` option
  (renamed from `max`); the limit is unchanged at 100 requests per minute

### Security

- Resolved all known advisories in production dependencies (`pnpm audit --prod`
  is clean), including issues in `@modelcontextprotocol/sdk`, `zod`, `hono`,
  `@hono/node-server`, `fast-uri`, `path-to-regexp`, `body-parser` and
  `proxy-addr` that affected `0.1.0-rc.1`
