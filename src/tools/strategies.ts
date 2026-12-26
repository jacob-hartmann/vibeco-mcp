import { z } from "zod";
import type { ToolDef } from "./define.js";
import { creative } from "./creatives.js";
import {
  accountId,
  bool,
  day,
  done,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const includeExclude = (what: string): z.ZodType =>
  z
    .object({
      include: z.array(z.string()).optional().describe(`${what} to include.`),
      exclude: z.array(z.string()).optional().describe(`${what} to exclude.`),
    })
    .optional()
    .describe(`${what} targeting.`);

const dayparting = z
  .object({
    preset: z
      .enum([
        "CUSTOM",
        "ANY_TIME_ANY_DAY",
        "AFTER_WORK",
        "WORK_HOURS",
        "SLEEPING_TIME",
        "WEEKEND",
        "WORK_DAYS",
      ])
      .optional()
      .describe("Time-of-week preset."),
    custom_ranges: z
      .array(
        z.object({
          start: z
            .int()
            .min(0)
            .max(10079)
            .describe(
              "Inclusive start, minutes since Sunday 00:00, a multiple of 30."
            ),
          end: z
            .int()
            .min(0)
            .max(10079)
            .describe("Inclusive end: a multiple of 30 minus 1."),
        })
      )
      .optional()
      .describe("Only used with preset CUSTOM."),
  })
  .describe("When ads run, in the targeted locations' timezones.");

/** Loose so that fields of another pinned revision still reach Vibe. */
const targeting = z
  .looseObject({
    geo: z
      .object({
        regions: includeExclude("Region IDs"),
        cities: includeExclude("City IDs"),
        metro_codes: includeExclude("Metro codes"),
        zip_codes: includeExclude("ZIP codes"),
        counties: includeExclude("County IDs"),
        congressional_districts: includeExclude("Congressional district IDs"),
      })
      .optional()
      .describe("Locations, with IDs from vibe.geo.locations."),
    inventory: z
      .object({
        type: z
          .enum(["APPS_AND_CHANNELS", "LIVE_SPORTS"])
          .optional()
          .describe("Inventory type."),
        include: z.array(z.string()).optional().describe("Channel IDs to use."),
        exclude: z
          .array(z.string())
          .optional()
          .describe("Channel IDs to avoid."),
      })
      .optional()
      .describe("Channels, with IDs from vibe.channels.list."),
    age_ranges: z
      .array(
        z.enum([
          "RANGE_18_20",
          "RANGE_21_24",
          "RANGE_25_34",
          "RANGE_35_44",
          "RANGE_45_54",
          "RANGE_55_64",
          "RANGE_65_MORE",
        ])
      )
      .optional()
      .describe("Age ranges."),
    genders: z
      .array(z.enum(["MALE", "FEMALE"]))
      .optional()
      .describe("Genders."),
    audiences: z
      .looseObject({
        include: z
          .array(uuid("Audience ID."))
          .optional()
          .describe("Uploaded, connected or Walmart audience IDs."),
        exclude: z
          .array(uuid("Audience ID."))
          .optional()
          .describe("Audiences to keep out. Walmart audiences cannot be."),
      })
      .optional()
      .describe(
        "Sending either list replaces every targeted audience; omit to keep them."
      ),
    dayparting: dayparting.optional(),
  })
  .describe("Who and where the strategy targets.");

const name = z.string().min(3).max(100).describe("Strategy name.");
const budget = z
  .int()
  .min(1)
  .describe(
    "Budget in USD: per day when budget_type is DAILY, for the whole flight when GLOBAL. Real ad money; an active strategy needs at least $50 a day unless the account differs."
  );
const budgetType = z.enum(["DAILY", "GLOBAL"]).describe("Budget type.");
const startsAt = day("First day, in the account timezone.");
const endsAt = z.iso
  .date()
  .nullable()
  .describe("Last day, in the account timezone. null for no end.");
const creativeIds = z
  .array(uuid("Creative ID."))
  .describe("Creatives to attach.");

/** Fields shared by create, update and the two duplicate operations. */
export const strategyOverrides: Record<string, z.ZodType> = {
  name: name.optional(),
  active: z.boolean().optional().describe("Whether the strategy delivers."),
  budget: budget.optional(),
  budget_type: budgetType.optional(),
  starts_at: startsAt.optional(),
  ends_at: endsAt.optional(),
  frequency_cap: z
    .int()
    .min(1)
    .optional()
    .describe("Max plays per household per day."),
  frequency_mode: z
    .enum(["AUTOMATIC", "MANUAL"])
    .optional()
    .describe("MANUAL requires frequency_cap."),
  bidding: z
    .object({
      mode: z
        .enum(["MANUAL", "AUTOMATIC", "CAPPED_AUTOMATIC"])
        .describe("Bidding mode."),
      cpm: z
        .int()
        .min(1)
        .max(200)
        .nullable()
        .optional()
        .describe("Whole-USD CPM: the bid (MANUAL) or cap (CAPPED_AUTOMATIC)."),
    })
    .optional()
    .describe("Bidding; automatic by default."),
  targeting: targeting.optional(),
  creative_ids: creativeIds.optional(),
};

const strategyId = uuid("Strategy ID.");

const strategy = obj({
  id: str,
  campaign_id: str,
  name: str,
  budget: num,
  budget_type: str,
  starts_at: str,
  ends_at: str,
  active: bool,
  state: str,
  creative_ids: z.array(z.string()).nullish(),
});

export const strategyTools: ToolDef[] = [
  {
    name: "vibe.strategies.list",
    title: "List Strategies",
    description:
      "List strategies: the budget, schedule, targeting and creatives under a campaign.",
    effect: "read",
    path: "/strategies",
    input: {
      campaign_id: uuid("Filter by campaign ID.").optional(),
      advertiser_id: uuid("Filter by advertiser ID.").optional(),
      active: z.boolean().optional().describe("Filter by active flag."),
      starts_at: day(
        "Keep strategies starting on or after this day."
      ).optional(),
      ends_at: day("Keep strategies ending on or before this day.").optional(),
      ...paging(),
      account_id: accountId,
    },
    output: page(strategy),
  },
  {
    name: "vibe.strategies.create",
    title: "Create Strategy",
    description:
      "Add a strategy to a campaign. On a published campaign an active strategy (the default) spends real ad money.",
    effect: "write",
    method: "POST",
    path: "/strategies",
    query: ["account_id"],
    input: {
      ...strategyOverrides,
      campaign_id: uuid("Campaign ID."),
      name,
      budget,
      budget_type: budgetType,
      starts_at: startsAt,
      account_id: accountId,
    },
    output: strategy,
  },
  {
    name: "vibe.strategies.get",
    title: "Get Strategy",
    description: "Get one strategy, including its targeting.",
    effect: "read",
    path: "/strategies/{strategy_id}",
    input: { strategy_id: strategyId, account_id: accountId },
    output: strategy,
  },
  {
    name: "vibe.strategies.update",
    title: "Update Strategy",
    description:
      "Change a strategy. Raising the budget, extending dates or setting active spends real ad money; confirm with the user. Lists and targeting fields sent replace the old ones.",
    effect: "destructive",
    idempotent: true,
    method: "PATCH",
    path: "/strategies/{strategy_id}",
    query: ["account_id"],
    input: {
      strategy_id: strategyId,
      ...strategyOverrides,
      account_id: accountId,
    },
    output: strategy,
  },
  {
    name: "vibe.strategies.delete",
    title: "Delete Strategy",
    description:
      "Delete a strategy. Only possible while its campaign is a draft.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/strategies/{strategy_id}",
    input: { strategy_id: strategyId, account_id: accountId },
    output: done,
  },
  {
    name: "vibe.strategies.duplicate",
    title: "Duplicate Strategy",
    description:
      "Copy a strategy, optionally into another campaign and with overrides. An active copy in a published campaign spends real ad money.",
    effect: "write",
    method: "POST",
    path: "/strategies/{strategy_id}/duplicate",
    query: ["account_id"],
    input: {
      strategy_id: strategyId,
      ...strategyOverrides,
      campaign_id: uuid("Campaign to copy into.").optional(),
      account_id: accountId,
    },
    output: strategy,
  },
  {
    name: "vibe.strategies.action",
    title: "Pause or Activate Strategy",
    description:
      "PAUSE stops delivery; ACTIVATE resumes it and spends real ad money. Confirm with the user before activating.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/strategies/{strategy_id}/actions",
    query: ["account_id"],
    input: {
      strategy_id: strategyId,
      action: z.enum(["PAUSE", "ACTIVATE"]).describe("Lifecycle action."),
      account_id: accountId,
    },
    output: strategy,
  },
  {
    name: "vibe.strategies.creatives",
    title: "List Strategy Creatives",
    description: "List the creatives attached to a strategy.",
    effect: "read",
    path: "/strategies/{strategy_id}/creatives",
    input: { strategy_id: strategyId, ...paging(), account_id: accountId },
    output: page(creative),
  },
  {
    name: "vibe.strategies.replace_creatives",
    title: "Replace Strategy Creatives",
    description:
      "Set the full list of creatives on a strategy; creatives not listed are detached.",
    effect: "destructive",
    idempotent: true,
    method: "PUT",
    path: "/strategies/{strategy_id}/creatives",
    query: ["account_id"],
    input: {
      strategy_id: strategyId,
      creative_ids: creativeIds.max(5000),
      account_id: accountId,
    },
    output: page(creative),
  },
];
