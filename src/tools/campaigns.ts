import { z } from "zod";
import type { ToolDef } from "./define.js";
import { creative } from "./creatives.js";
import {
  accountId,
  bool,
  done,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";
import { strategyOverrides } from "./strategies.js";

const goal = z
  .enum([
    "AWARENESS",
    "INSTALL",
    "TRAFFIC",
    "RETARGETING",
    "SALES",
    "LEADS",
    "ABM",
  ])
  .describe("Campaign goal.");

const attributionWindow = z
  .enum([
    "TWELVE_HOURS",
    "ONE_DAY",
    "FORTY_EIGHT_HOURS",
    "SEVENTY_TWO_HOURS",
    "SEVEN_DAYS",
    "THIRTY_DAYS",
  ])
  .describe("Attribution window.");

const optimizationGoal = z
  .object({
    type: z
      .enum([
        "COST_PER_SESSION",
        "COST_PER_LEAD",
        "COST_PER_CALL",
        "COST_PER_PURCHASE",
        "ROAS",
        "CPM",
        "COST_PER_INSTALL",
        "COST_PER_UNIQUE_HOUSEHOLD",
        "COST_PER_UNIQUE_COMPANY",
      ])
      .describe("Optimization goal type."),
    value: z.number().min(1).describe("Target value in USD, max 2 decimals."),
  })
  .describe("What delivery optimizes for.");

const name = z.string().min(10).max(100).describe("Campaign name.");
const active = z.boolean().optional().describe("Whether the campaign is on.");
const campaignId = uuid("Campaign ID.");

const campaign = obj({
  id: str,
  advertiser_id: str,
  name: str,
  goal: str,
  status: str,
  state: str,
  active: bool,
  budget: num,
  start_date: str,
  end_date: str,
  publication_date: str,
});

export const campaignTools: ToolDef[] = [
  {
    name: "vibe.campaigns.list",
    title: "List Campaigns",
    description: "List campaigns with their strategies, state and budget.",
    effect: "read",
    path: "/campaigns",
    input: {
      id: uuid("Filter by campaign ID.").optional(),
      advertiser_id: uuid("Filter by advertiser ID.").optional(),
      status: z
        .array(
          z.enum([
            "DRAFT",
            "UPCOMING_OR_DELIVERING",
            "PAUSED",
            "ARCHIVED",
            "COMPLETED",
            "BLOCKED",
          ])
        )
        .optional()
        .describe("Filter by status; several values are combined."),
      search: z
        .string()
        .min(2)
        .optional()
        .describe("Search campaign names (contains, any case)."),
      ...paging(),
      account_id: accountId,
    },
    output: page(campaign),
  },
  {
    name: "vibe.campaigns.create",
    title: "Create Campaign",
    description:
      "Create a draft campaign. Nothing is spent until it has strategies and is published with vibe.campaigns.publish.",
    effect: "write",
    method: "POST",
    path: "/campaigns",
    query: ["account_id"],
    input: {
      advertiser_id: uuid("Advertiser ID."),
      name,
      goal,
      optimization_goal: optimizationGoal,
      countries: z
        .array(z.literal("USA"))
        .length(1)
        .describe('Targeted countries. Must be ["USA"].'),
      active,
      attribution_window: attributionWindow.optional(),
      account_id: accountId,
    },
    output: campaign,
  },
  {
    name: "vibe.campaigns.get",
    title: "Get Campaign",
    description: "Get one campaign.",
    effect: "read",
    path: "/campaigns/{campaign_id}",
    input: { campaign_id: campaignId, account_id: accountId },
    output: campaign,
  },
  {
    name: "vibe.campaigns.update",
    title: "Update Campaign",
    description:
      "Change campaign settings. Setting active to true on a published campaign resumes real ad spend.",
    effect: "destructive",
    idempotent: true,
    method: "PATCH",
    path: "/campaigns/{campaign_id}",
    query: ["account_id"],
    input: {
      campaign_id: campaignId,
      name: name.optional(),
      goal: goal.optional(),
      attribution_window: attributionWindow.optional(),
      optimization_goal: optimizationGoal.optional(),
      active,
      account_id: accountId,
    },
    output: campaign,
  },
  {
    name: "vibe.campaigns.delete",
    title: "Delete Draft Campaign",
    description: "Delete a draft campaign. Published campaigns cannot be.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/campaigns/{campaign_id}",
    input: { campaign_id: campaignId, account_id: accountId },
    output: done,
  },
  {
    name: "vibe.campaigns.action",
    title: "Pause or Activate Campaign",
    description:
      "PAUSE stops delivery; ACTIVATE resumes it and spends real ad money. Confirm with the user before activating.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/campaigns/{campaign_id}/actions",
    query: ["account_id"],
    input: {
      campaign_id: campaignId,
      action: z.enum(["PAUSE", "ACTIVATE"]).describe("Lifecycle action."),
      account_id: accountId,
    },
    output: campaign,
  },
  {
    name: "vibe.campaigns.publish",
    title: "Publish Campaign",
    description:
      "Publish a draft campaign so it delivers and spends real ad money; confirm budgets and dates with the user first. A 422 lists every failed check; needs campaigns:publish.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/campaigns/{campaign_id}/publish",
    query: ["account_id"],
    noBody: true,
    input: { campaign_id: campaignId, account_id: accountId },
    output: campaign,
  },
  {
    name: "vibe.campaigns.duplicate",
    title: "Duplicate Campaign",
    description:
      "Copy a campaign with its strategies, optionally overriding settings. Check budgets and active flags: publishing the copy spends real ad money.",
    effect: "write",
    method: "POST",
    path: "/campaigns/{campaign_id}/duplicate",
    query: ["account_id"],
    input: {
      campaign_id: campaignId,
      name: name.optional(),
      goal: goal.optional(),
      attribution_window: attributionWindow.optional(),
      optimization_goal: optimizationGoal.optional(),
      active,
      strategies: z
        .array(
          z.object({
            id: uuid("Source strategy ID.").optional(),
            ...strategyOverrides,
          })
        )
        .optional()
        .describe("Strategies of the copy, with their overrides."),
      account_id: accountId,
    },
    output: obj({ id: str }),
  },
  {
    name: "vibe.campaigns.creatives",
    title: "List Campaign Creatives",
    description: "List the creatives attached to a campaign.",
    effect: "read",
    path: "/campaigns/{campaign_id}/creatives",
    input: { campaign_id: campaignId, ...paging(), account_id: accountId },
    output: page(creative),
  },
];
