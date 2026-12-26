import { z } from "zod";
import type { ToolDef } from "./define.js";
import { bool, day, id, num, obj, str, uuid } from "./schemas.js";

export const METRICS = [
  "spend",
  "impressions",
  "households",
  "frequency",
  "cpm",
  "completed_views",
  "cost_per_completed_view",
  "view_through_rate",
  "number_of_page_views",
  "cost_per_page_view",
  "number_of_sessions",
  "cost_per_session",
  "number_of_leads",
  "cost_per_lead",
  "installs",
  "cost_per_install",
  "number_of_purchases",
  "cost_per_purchase",
  "amount_of_purchases",
  "number_of_signups",
  "cost_per_signup",
  "number_of_custom_1",
  "cost_per_custom_1",
  "number_of_custom_2",
  "cost_per_custom_2",
  "number_of_custom_3",
  "cost_per_custom_3",
  "roas",
] as const;

const DIMENSIONS = [
  "advertiser_id",
  "advertiser_name",
  "campaign_id",
  "campaign_name",
  "strategy_id",
  "strategy_name",
  "creative_id",
  "creative_name",
  "event_source_id",
  "event_source_platform",
  "screen",
  "channel_name",
  "content_name",
  "geo_region",
  "geo_metro",
  "geo_city",
  "geo_zip",
  "segment_ages",
  "segment_career",
  "segment_educations",
  "segment_estimated_incomes",
  "segment_estimated_net_worth",
  "segment_ethnicity",
  "segment_family_composition",
  "segment_genders",
  "segment_interests",
  "segment_languages",
  "segment_political_status",
  "segment_retargeting",
  "custom_audiences",
] as const;

const timezone = z
  .enum([
    "UTC",
    "Europe/Amsterdam",
    "Europe/Berlin",
    "Europe/Helsinki",
    "Europe/Istanbul",
    "Europe/London",
    "Europe/Stockholm",
    "Asia/Seoul",
    "Asia/Shanghai",
    "Asia/Tel_Aviv",
    "America/Denver",
    "America/Los_Angeles",
    "America/New_York",
    "America/Phoenix",
  ])
  .optional()
  .describe("Timezone of the data (default UTC).");

const filters = z
  .array(
    z.object({
      dimension: z
        .enum(["event_source_id", "campaign_id", "strategy_id"])
        .describe("Dimension to filter on."),
      values: z.array(z.string()).min(1).describe("Values to keep."),
    })
  )
  .optional()
  .describe("Filters, combined with AND.");

const range = {
  start_date: day("First day, inclusive."),
  end_date: day(
    "Day after the last one (exclusive), at most 45 days after start_date."
  ),
};

/** Vibe accepts at most 45 days, with an exclusive end. */
function checkRange(args: Record<string, unknown>): string | undefined {
  const days =
    (Date.parse(String(args["end_date"])) -
      Date.parse(String(args["start_date"]))) /
    86_400_000;
  if (days < 1) return "end_date must be after start_date (it is exclusive).";
  if (days > 45) {
    return `The range is ${String(days)} days; the maximum is 45. Split it into several calls.`;
  }
  return undefined;
}

const report = obj({
  id: str,
  status: str,
  download_url: str,
  url_expiration_time: str,
  failure_reason: obj({ code: str, message: str }).nullish(),
  created_at: str,
  completed_at: str,
});

export const reportTools: ToolDef[] = [
  {
    name: "vibe.reports.create",
    title: "Create Report",
    description:
      "Start an async performance report over at most 45 days. Then poll vibe.reports.status with the returned id, no more than every 10 seconds.",
    effect: "write",
    method: "POST",
    path: "/reports",
    input: {
      ...range,
      advertiser_ids: z
        .array(uuid("Advertiser ID."))
        .min(1)
        .describe("Advertisers to include."),
      metrics: z.array(z.enum(METRICS)).min(1).describe("Metrics to compute."),
      dimensions: z
        .array(z.enum(DIMENSIONS))
        .optional()
        .describe("Columns to group by, besides the time period."),
      timezone,
      attribution_window: z
        .enum(["1h", "6h", "12h", "24h", "48h", "72h", "7 days", "30 days"])
        .optional()
        .describe("Attribution window (default 7 days)."),
      granularity: z
        .enum(["HOUR", "DAY", "WEEK", "MONTH"])
        .optional()
        .describe("Time period of each row (default DAY)."),
      filters,
      format: z
        .enum(["JSON", "CSV"])
        .optional()
        .describe("Format of the downloaded file (default JSON)."),
    },
    output: report,
    check: checkRange,
  },
  {
    name: "vibe.reports.status",
    title: "Report Status",
    description:
      "Get a report. When status is READY, download_url holds the file for 24 hours; fetch it without an Authorization header.",
    effect: "read",
    path: "/reports/{report_id}",
    input: { report_id: uuid("Report ID from vibe.reports.create.") },
    output: report,
  },
  {
    name: "vibe.purchases.list",
    title: "Query Purchase Events",
    description:
      "List purchases attributed to Vibe ads for one advertiser, over at most 45 days.",
    effect: "read",
    method: "POST",
    path: "/reports/purchases",
    input: {
      advertiser_id: uuid("Advertiser ID."),
      ...range,
      timezone,
      filters,
    },
    output: obj({
      data: z
        .array(
          obj({
            purchase_id: str,
            event_value: num,
            event_timestamp: str,
            campaign_id: str,
            strategy_id: str,
          })
        )
        .nullish(),
    }),
    check: checkRange,
  },
  {
    name: "vibe.attribution.lookup",
    title: "Look Up Attribution",
    description:
      "Check which web-pixel purchase IDs were attributed to Vibe impressions. Match results by purchase_id; needs attribution:read.",
    effect: "read",
    method: "POST",
    path: "/attribution/lookup",
    input: {
      purchase_ids: z
        .array(id("Purchase ID.").max(128))
        .min(1)
        .max(1000)
        .describe("Purchase IDs to look up."),
      last_day: day(
        "Last UTC day to include, up to 90 days ago (default today)."
      ).optional(),
      last_hour: z
        .int()
        .min(0)
        .max(23)
        .optional()
        .describe("Last UTC hour to include."),
      attribution_window_days: z
        .union(
          [0.04, 0.25, 0.5, 1, 2, 3, 7, 30].map((value) => z.literal(value))
        )
        .optional()
        .describe("Window in days; 0.04, 0.25, 0.5 mean 1, 6, 12 hours."),
    },
    output: obj({
      last_day: str,
      last_hour: num,
      attribution_window_days: num,
      records: z.array(obj({ purchase_id: str, attributed: bool })).nullish(),
    }),
  },
];
