# Vibe.co MCP Server

[![CI](https://github.com/jacob-hartmann/vibeco-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/jacob-hartmann/vibeco-mcp/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/jacob-hartmann/vibeco-mcp/badge.svg?branch=main)](https://coveralls.io/github/jacob-hartmann/vibeco-mcp?branch=main)
[![CodeQL](https://github.com/jacob-hartmann/vibeco-mcp/actions/workflows/codeql.yml/badge.svg)](https://github.com/jacob-hartmann/vibeco-mcp/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/jacob-hartmann/vibeco-mcp/badge)](https://securityscorecards.dev/viewer/?uri=github.com/jacob-hartmann/vibeco-mcp)
[![npm version](https://img.shields.io/npm/v/vibeco-mcp)](https://www.npmjs.com/package/vibeco-mcp)
[![npm downloads](https://img.shields.io/npm/dm/vibeco-mcp)](https://www.npmjs.com/package/vibeco-mcp)
[![License](https://img.shields.io/github/license/jacob-hartmann/vibeco-mcp)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

A [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for the [Vibe](https://vibe.co/) CTV/streaming advertising platform.

This server gives AI assistants one tool for each operation of the [Vibe API](https://developers.vibe.co/): advertisers, campaigns, strategies, creatives, audiences, reports and billing. It speaks MCP 2026-07-28 and still serves older clients.

Publishing or activating a campaign, and raising a budget, spends real ad money.

## Quick Start

You need Node.js 22.1 or later and a Vibe account.

### Step 1: Create API credentials

In the Vibe developer tool (<https://vibe.co/dashboard/settings/my-applications>), create an app with the **Client credentials** method, choose its scopes and copy the client ID and secret.

### Step 2: Configure your MCP client

This works for Claude Desktop (`claude_desktop_config.json`), Claude Code (`.mcp.json`) and Cursor:

```json
{
  "mcpServers": {
    "vibe": {
      "command": "npx",
      "args": ["-y", "vibeco-mcp"],
      "env": {
        "VIBE_CLIENT_ID": "your-client-id",
        "VIBE_CLIENT_SECRET": "your-client-secret"
      }
    }
  }
}
```

## Configuration

| Variable             | Required | Default               | Description                                                                                                                  |
| -------------------- | -------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `VIBE_CLIENT_ID`     | Yes      |                       | Client ID of your Vibe app                                                                                                   |
| `VIBE_CLIENT_SECRET` | Yes      |                       | Client secret of your Vibe app                                                                                               |
| `VIBE_SCOPES`        | No       | see below             | Space-separated scopes to request                                                                                            |
| `VIBE_TOOLSETS`      | No       | all                   | Comma-separated tool groups: accounts, advertisers, campaigns, strategies, creatives, audiences, targeting, reports, billing |
| `VIBE_READ_ONLY`     | No       | `false`               | `true` registers only tools that change nothing                                                                              |
| `VIBE_API_REVISION`  | No       | `2027-01-01`          | Value of `X-Vibe-Revision`                                                                                                   |
| `VIBE_API_BASE_URL`  | No       | `https://api.vibe.co` | For testing; https or localhost only                                                                                         |
| `MCP_TRANSPORT`      | No       | `stdio`               | `stdio` or `http`                                                                                                            |
| `MCP_SERVER_HOST`    | No       | `127.0.0.1`           | HTTP bind address                                                                                                            |
| `MCP_SERVER_PORT`    | No       | `3000`                | HTTP port                                                                                                                    |

### Scopes

By default the server requests `advertisers:read`, `advertisers:write`, `attribution:read`, `audiences:read`, `audiences:write`, `campaigns:read`, `campaigns:write`, `campaigns:publish`, `creatives:read`, `creatives:write` and `reporting:read`. If your app has fewer, set `VIBE_SCOPES` to the ones it has.

The billing tools need `billing:read`, and the account and external identity tools need `account:read` or `account:write`. Vibe grants these case by case. Once granted, add them to `VIBE_SCOPES`.

### API revision

The tool schemas follow revision `2027-01-01`. Vibe's earlier revision `2026-06-01` is deprecated on 2027-01-01 and sunset on 2027-02-01 according to <https://api.vibe.co/revisions>. `VIBE_API_REVISION` changes only the header, not the schemas.

### HTTP transport

The HTTP endpoint is `/mcp`. It has no client authentication, so anyone who can reach it uses your Vibe account. Keep it on loopback or put an authenticating proxy in front. It accepts browser requests from loopback origins only, allows 100 requests a minute and limits request bodies to 100 KB. Send larger audience syncs as several batches or use stdio.

## Features

### Tools

62 tools, one per API operation. Uploading a video or audience CSV takes two steps: a tool returns a signed URL, you upload the file yourself, then a second tool registers it. The server never reads local files.

#### accounts

| Tool                                             | Does                          |
| ------------------------------------------------ | ----------------------------- |
| `vibe.user.me`                                   | Get Current User              |
| `vibe.accounts.list`                             | List Accounts                 |
| `vibe.accounts.create`                           | Create Account                |
| `vibe.accounts.update`                           | Update Account                |
| `vibe.external_identities.get`                   | Get External Identity         |
| `vibe.external_identities.set_account_access`    | Set User Access to Account    |
| `vibe.external_identities.remove_account_access` | Remove User Access to Account |
| `vibe.external_identities.delete`                | Delete External Identity      |

#### advertisers

| Tool                      | Does              |
| ------------------------- | ----------------- |
| `vibe.advertisers.list`   | List Advertisers  |
| `vibe.advertisers.create` | Create Advertiser |
| `vibe.advertisers.get`    | Get Advertiser    |
| `vibe.advertisers.update` | Update Advertiser |

#### campaigns

| Tool                       | Does                       |
| -------------------------- | -------------------------- |
| `vibe.campaigns.list`      | List Campaigns             |
| `vibe.campaigns.create`    | Create Campaign            |
| `vibe.campaigns.get`       | Get Campaign               |
| `vibe.campaigns.update`    | Update Campaign            |
| `vibe.campaigns.delete`    | Delete Draft Campaign      |
| `vibe.campaigns.action`    | Pause or Activate Campaign |
| `vibe.campaigns.publish`   | Publish Campaign           |
| `vibe.campaigns.duplicate` | Duplicate Campaign         |
| `vibe.campaigns.creatives` | List Campaign Creatives    |

#### strategies

| Tool                                | Does                       |
| ----------------------------------- | -------------------------- |
| `vibe.strategies.list`              | List Strategies            |
| `vibe.strategies.create`            | Create Strategy            |
| `vibe.strategies.get`               | Get Strategy               |
| `vibe.strategies.update`            | Update Strategy            |
| `vibe.strategies.delete`            | Delete Strategy            |
| `vibe.strategies.duplicate`         | Duplicate Strategy         |
| `vibe.strategies.action`            | Pause or Activate Strategy |
| `vibe.strategies.creatives`         | List Strategy Creatives    |
| `vibe.strategies.replace_creatives` | Replace Strategy Creatives |

#### creatives

| Tool                          | Does                  |
| ----------------------------- | --------------------- |
| `vibe.creatives.list`         | List Creatives        |
| `vibe.creatives.get`          | Get Creative          |
| `vibe.creatives.upload_url`   | Get Video Upload URL  |
| `vibe.creatives.create_video` | Create Video Creative |
| `vibe.creatives.update`       | Rename Creative       |
| `vibe.creatives.delete`       | Delete Creative       |

#### audiences

| Tool                               | Does                        |
| ---------------------------------- | --------------------------- |
| `vibe.audiences.list`              | List Audiences              |
| `vibe.audiences.create`            | Create Audience             |
| `vibe.audiences.get`               | Get Audience                |
| `vibe.audiences.delete`            | Delete Audience             |
| `vibe.audiences.stats`             | Get Audience Stats          |
| `vibe.audience_syncs.create`       | Start Audience Sync         |
| `vibe.audience_syncs.upload_batch` | Upload Audience Batch       |
| `vibe.audience_syncs.upload_url`   | Get Audience CSV Upload URL |
| `vibe.audience_syncs.upload`       | Sync Audience from CSV      |
| `vibe.audience_syncs.get`          | Get Audience Sync           |
| `vibe.audience_syncs.action`       | Cancel Audience Sync        |

#### targeting

| Tool                         | Does                   |
| ---------------------------- | ---------------------- |
| `vibe.channels.list`         | List Channels          |
| `vibe.channels.get`          | Get Channel            |
| `vibe.geo.locations`         | Search Locations       |
| `vibe.segments.ages`         | List Age Ranges        |
| `vibe.segments.genders`      | List Genders           |
| `vibe.segments.demographics` | List Demographics      |
| `vibe.catalog.audiences`     | List Walmart Audiences |

#### reports

| Tool                      | Does                  |
| ------------------------- | --------------------- |
| `vibe.reports.create`     | Create Report         |
| `vibe.reports.status`     | Report Status         |
| `vibe.purchases.list`     | Query Purchase Events |
| `vibe.attribution.lookup` | Look Up Attribution   |

#### billing

| Tool                      | Does                 |
| ------------------------- | -------------------- |
| `vibe.billing.balance`    | Get Account Balance  |
| `vibe.billing.operations` | List Cash Operations |
| `vibe.invoices.list`      | List Invoices        |
| `vibe.invoices.get`       | Get Invoice          |

### Resources

`vibe://advertisers` and `vibe://campaigns` list the first 100 of each.

| Template                                       | Content        |
| ---------------------------------------------- | -------------- |
| `vibe://advertisers/{advertiser_id}`           | One advertiser |
| `vibe://advertisers/{advertiser_id}/apps`      | Its app IDs    |
| `vibe://advertisers/{advertiser_id}/campaigns` | Its campaigns  |
| `vibe://advertisers/{advertiser_id}/audiences` | Its audiences  |
| `vibe://campaigns/{campaign_id}`               | One campaign   |
| `vibe://strategies/{strategy_id}`              | One strategy   |
| `vibe://creatives/{creative_id}`               | One creative   |
| `vibe://audiences/{audience_id}`               | One audience   |
| `vibe://reports/{report_id}`                   | One report     |

### Prompts

| Prompt            | Workflow                                                      |
| ----------------- | ------------------------------------------------------------- |
| `campaign-report` | Create a performance report and fetch it                      |
| `launch-campaign` | Draft a campaign and strategy, then publish after you confirm |
| `sync-audience`   | Refresh an audience from hashed data                          |
| `pacing-review`   | Review budgets, delivery and blocked creatives                |

## Development

### Setup

```bash
# Clone the repo
git clone https://github.com/jacob-hartmann/vibeco-mcp.git
cd vibeco-mcp

# Use the Node.js version from .nvmrc
# (macOS/Linux nvm): nvm install && nvm use
# (Windows nvm-windows): nvm install 22 && nvm use 22
nvm install
nvm use

# Install dependencies
pnpm install

# Copy .env.example and configure
cp .env.example .env
# Edit .env with your client ID and secret
```

### Running Locally

```bash
# Development mode (auto-reload)
pnpm dev

# Production build
pnpm build

# Production run
pnpm start
```

### Debugging

You can use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) to debug the server:

```bash
# Run from source
pnpm inspect

# Run from built output
pnpm inspect:dist
```

`pnpm inspect` loads `.env` automatically via `dotenv` (see `.env.example`).

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on how to contribute to this project.

## Security

See [SECURITY.md](./SECURITY.md) for security policy and reporting vulnerabilities.

## Support

This is a community project provided "as is" with **no guaranteed support**. See [SUPPORT.md](./SUPPORT.md) for details.

## License

MIT © Jacob Hartmann
