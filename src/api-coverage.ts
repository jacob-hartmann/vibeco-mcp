/**
 * Every operation of the Vibe API, mapped to its tool or to the reason it has
 * none. Test data only; it is not bundled.
 *
 * Source: https://developers.vibe.co/v2027-01-01/llms.txt and the reference
 * pages it lists. API revision 2027-01-01. Fetched 2026-12-26.
 */
export interface Operation {
  method: string;
  path: string;
  tool?: string;
  excluded?: string;
  /** Path, query and body inputs the vendor requires. */
  required: string[];
  /** The vendor's query parameters; other non-path inputs go in the body. */
  query: string[];
}

const op = (
  method: string,
  path: string,
  tool: string,
  required: string[],
  query: string[] = []
): Operation => ({ method, path, tool, required, query });

const excluded = (method: string, path: string, reason: string): Operation => ({
  method,
  path,
  excluded: reason,
  required: [],
  query: [],
});

export const OPERATIONS: Operation[] = [
  op("GET", "/user/me", "vibe.user.me", []),
  op("GET", "/accounts", "vibe.accounts.list", []),
  op("POST", "/accounts", "vibe.accounts.create", ["name"]),
  op("PATCH", "/accounts", "vibe.accounts.update", ["id"]),
  op("GET", "/external-identities/{ext_id}", "vibe.external_identities.get", [
    "ext_id",
  ]),
  op(
    "PUT",
    "/external-identities/{ext_id}/accounts/{account_id}",
    "vibe.external_identities.set_account_access",
    ["account_id", "advertisers", "ext_id"]
  ),
  op(
    "DELETE",
    "/external-identities/{ext_id}/accounts/{account_id}",
    "vibe.external_identities.remove_account_access",
    ["account_id", "ext_id"]
  ),
  op(
    "DELETE",
    "/external-identities/{ext_id}",
    "vibe.external_identities.delete",
    ["ext_id"]
  ),
  op(
    "GET",
    "/advertisers",
    "vibe.advertisers.list",
    [],
    ["id", "name", "url", "limit", "offset", "account_id"]
  ),
  op(
    "POST",
    "/advertisers",
    "vibe.advertisers.create",
    ["industry", "name", "url"],
    ["account_id"]
  ),
  op(
    "GET",
    "/advertisers/{advertiser_id}",
    "vibe.advertisers.get",
    ["advertiser_id"],
    ["account_id"]
  ),
  op(
    "PATCH",
    "/advertisers/{advertiser_id}",
    "vibe.advertisers.update",
    ["advertiser_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/campaigns",
    "vibe.campaigns.list",
    [],
    ["id", "advertiser_id", "status", "search", "limit", "offset", "account_id"]
  ),
  op(
    "POST",
    "/campaigns",
    "vibe.campaigns.create",
    ["advertiser_id", "countries", "goal", "name", "optimization_goal"],
    ["account_id"]
  ),
  op(
    "GET",
    "/campaigns/{campaign_id}",
    "vibe.campaigns.get",
    ["campaign_id"],
    ["account_id"]
  ),
  op(
    "PATCH",
    "/campaigns/{campaign_id}",
    "vibe.campaigns.update",
    ["campaign_id"],
    ["account_id"]
  ),
  op(
    "DELETE",
    "/campaigns/{campaign_id}",
    "vibe.campaigns.delete",
    ["campaign_id"],
    ["account_id"]
  ),
  op(
    "POST",
    "/campaigns/{campaign_id}/actions",
    "vibe.campaigns.action",
    ["action", "campaign_id"],
    ["account_id"]
  ),
  op(
    "POST",
    "/campaigns/{campaign_id}/publish",
    "vibe.campaigns.publish",
    ["campaign_id"],
    ["account_id"]
  ),
  op(
    "POST",
    "/campaigns/{campaign_id}/duplicate",
    "vibe.campaigns.duplicate",
    ["campaign_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/campaigns/{campaign_id}/creatives",
    "vibe.campaigns.creatives",
    ["campaign_id"],
    ["limit", "offset", "account_id"]
  ),
  op(
    "GET",
    "/strategies",
    "vibe.strategies.list",
    [],
    [
      "limit",
      "offset",
      "campaign_id",
      "advertiser_id",
      "active",
      "starts_at",
      "ends_at",
      "account_id",
    ]
  ),
  op(
    "POST",
    "/strategies",
    "vibe.strategies.create",
    ["budget", "budget_type", "campaign_id", "name", "starts_at"],
    ["account_id"]
  ),
  op(
    "GET",
    "/strategies/{strategy_id}",
    "vibe.strategies.get",
    ["strategy_id"],
    ["account_id"]
  ),
  op(
    "PATCH",
    "/strategies/{strategy_id}",
    "vibe.strategies.update",
    ["strategy_id"],
    ["account_id"]
  ),
  op(
    "DELETE",
    "/strategies/{strategy_id}",
    "vibe.strategies.delete",
    ["strategy_id"],
    ["account_id"]
  ),
  op(
    "POST",
    "/strategies/{strategy_id}/duplicate",
    "vibe.strategies.duplicate",
    ["strategy_id"],
    ["account_id"]
  ),
  op(
    "POST",
    "/strategies/{strategy_id}/actions",
    "vibe.strategies.action",
    ["action", "strategy_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/strategies/{strategy_id}/creatives",
    "vibe.strategies.creatives",
    ["strategy_id"],
    ["limit", "offset", "account_id"]
  ),
  op(
    "PUT",
    "/strategies/{strategy_id}/creatives",
    "vibe.strategies.replace_creatives",
    ["creative_ids", "strategy_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/creatives",
    "vibe.creatives.list",
    [],
    ["advertiser_id", "limit", "offset", "id", "account_id"]
  ),
  op(
    "GET",
    "/creatives/{creative_id}",
    "vibe.creatives.get",
    ["creative_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/creatives/upload-url",
    "vibe.creatives.upload_url",
    ["advertiser_id"],
    ["advertiser_id", "account_id"]
  ),
  op(
    "POST",
    "/creatives/video",
    "vibe.creatives.create_video",
    ["advertiser_id", "name"],
    ["account_id"]
  ),
  op(
    "PATCH",
    "/creatives/{creative_id}",
    "vibe.creatives.update",
    ["creative_id", "name"],
    ["account_id"]
  ),
  op(
    "DELETE",
    "/creatives/{creative_id}",
    "vibe.creatives.delete",
    ["creative_id"],
    ["account_id"]
  ),
  op(
    "GET",
    "/audiences",
    "vibe.audiences.list",
    ["advertiser_id"],
    ["advertiser_id", "limit", "offset"]
  ),
  op(
    "POST",
    "/advertisers/{advertiser_id}/audiences",
    "vibe.audiences.create",
    ["advertiser_id", "name"]
  ),
  op("GET", "/audiences/{audience_id}", "vibe.audiences.get", ["audience_id"]),
  op("DELETE", "/audiences/{audience_id}", "vibe.audiences.delete", [
    "audience_id",
  ]),
  op("GET", "/audiences/{audience_id}/stats", "vibe.audiences.stats", [
    "audience_id",
  ]),
  op("POST", "/audiences/{audience_id}/syncs", "vibe.audience_syncs.create", [
    "audience_id",
  ]),
  op(
    "POST",
    "/audiences/{audience_id}/syncs/{sync_id}/batches",
    "vibe.audience_syncs.upload_batch",
    [
      "audience_id",
      "batch_index",
      "idempotency_key",
      "last_batch_flag",
      "record_count",
      "records",
      "sync_id",
    ]
  ),
  op(
    "GET",
    "/audiences/{audience_id}/syncs/upload-url",
    "vibe.audience_syncs.upload_url",
    ["audience_id"]
  ),
  op(
    "POST",
    "/audiences/{audience_id}/syncs/upload",
    "vibe.audience_syncs.upload",
    ["audience_id", "file_id", "idempotency_key"]
  ),
  op(
    "GET",
    "/audiences/{audience_id}/syncs/{sync_id}",
    "vibe.audience_syncs.get",
    ["audience_id", "sync_id"]
  ),
  op(
    "POST",
    "/audiences/{audience_id}/syncs/{sync_id}/actions",
    "vibe.audience_syncs.action",
    ["action", "audience_id", "sync_id"]
  ),
  op(
    "GET",
    "/catalog/channels",
    "vibe.channels.list",
    [],
    ["type", "category", "search", "deprecated", "limit", "offset"]
  ),
  op("GET", "/catalog/channels/{channel_id}", "vibe.channels.get", [
    "channel_id",
  ]),
  op(
    "GET",
    "/geo/locations",
    "vibe.geo.locations",
    [],
    ["type", "id", "search", "limit", "offset", "deprecated"]
  ),
  op("GET", "/segments/ages", "vibe.segments.ages", []),
  op("GET", "/segments/genders", "vibe.segments.genders", []),
  op("GET", "/segments/demographics", "vibe.segments.demographics", []),
  op(
    "GET",
    "/catalog/audiences",
    "vibe.catalog.audiences",
    [],
    ["type", "search", "account_id"]
  ),
  op("POST", "/reports", "vibe.reports.create", [
    "advertiser_ids",
    "end_date",
    "metrics",
    "start_date",
  ]),
  op("GET", "/reports/{report_id}", "vibe.reports.status", ["report_id"]),
  op("POST", "/reports/purchases", "vibe.purchases.list", [
    "advertiser_id",
    "end_date",
    "start_date",
  ]),
  op("POST", "/attribution/lookup", "vibe.attribution.lookup", [
    "purchase_ids",
  ]),
  op("GET", "/billing/balance", "vibe.billing.balance", [], ["account_id"]),
  op(
    "GET",
    "/billing/operations",
    "vibe.billing.operations",
    [],
    ["from", "to", "limit", "offset", "account_id"]
  ),
  op(
    "GET",
    "/billing/invoices",
    "vibe.invoices.list",
    [],
    ["status", "limit", "offset", "account_id"]
  ),
  op(
    "GET",
    "/billing/invoices/{invoice_id}",
    "vibe.invoices.get",
    ["invoice_id"],
    ["account_id"]
  ),
  excluded(
    "GET",
    "/oauth2/auth",
    "OAuth browser redirect for the authorization code grant"
  ),
  excluded(
    "POST",
    "/oauth2/token",
    "OAuth token plumbing; the client calls it itself"
  ),
  excluded(
    "POST",
    "https://t.vibe.co/conversions/events",
    "Vibe Conversion API: partner ingestion on another host with no documented authentication"
  ),
];
