import { z } from "zod";
import type { ToolDef } from "./define.js";
import { accountId, id, obj, page, paging, str, uuid } from "./schemas.js";

const INDUSTRIES = [
  "AUTOMOTIVE",
  "EDUCATION",
  "FINANCIAL_SERVICES",
  "FOOD_DRINK",
  "FOOD_DRINK_WINE",
  "GAMING",
  "GAMING_GAMBLING",
  "HEALTH_FITNESS",
  "HEALTH_FITNESS_ALTERNATIVE",
  "HUNTING_SHOOTING",
  "LAW_LEGAL_PRACTICE",
  "MEDIA_ENTERTAINMENT",
  "OTHER",
  "POLITICS",
  "PROFESSIONAL_SERVICES",
  "REAL_ESTATE",
  "RELIGION_SPIRITUALITY",
  "RETAIL",
  "TECHNOLOGY_TELECOMMUNICATIONS",
  "TOBACCO_SMOKING",
  "TRAVEL_HOSPITALITY",
] as const;

const industry = z.enum(INDUSTRIES).describe("Industry of the advertiser.");
const website = z
  .url()
  .describe(
    "Brand-owned website. Marketplace, app store and social media pages are rejected."
  );

const advertiser = obj({
  id: str,
  name: str,
  url: str,
  industry: str,
  apps: z.array(obj({ app_id: str, os: str })).nullish(),
  created_at: str,
  updated_at: str,
});

export const advertiserTools: ToolDef[] = [
  {
    name: "vibe.advertisers.list",
    title: "List Advertisers",
    description:
      "List advertisers the app can access, with their apps. Start here to find advertiser IDs.",
    effect: "read",
    path: "/advertisers",
    input: {
      id: uuid("Filter by advertiser ID.").optional(),
      name: z
        .string()
        .optional()
        .describe("Filter by name (contains, any case)."),
      url: z
        .string()
        .optional()
        .describe("Filter by URL (contains, any case)."),
      ...paging(),
      account_id: accountId,
    },
    output: page(advertiser),
  },
  {
    name: "vibe.advertisers.create",
    title: "Create Advertiser",
    description: "Create an advertiser (a brand) in the account.",
    effect: "write",
    method: "POST",
    path: "/advertisers",
    query: ["account_id"],
    input: {
      name: id("Advertiser name."),
      url: website,
      industry,
      account_id: accountId,
    },
    output: advertiser,
  },
  {
    name: "vibe.advertisers.get",
    title: "Get Advertiser",
    description: "Get one advertiser, including its app IDs.",
    effect: "read",
    path: "/advertisers/{advertiser_id}",
    input: {
      advertiser_id: uuid("Advertiser ID."),
      account_id: accountId,
    },
    output: advertiser,
  },
  {
    name: "vibe.advertisers.update",
    title: "Update Advertiser",
    description: "Change an advertiser's name, website or industry.",
    effect: "destructive",
    idempotent: true,
    method: "PATCH",
    path: "/advertisers/{advertiser_id}",
    query: ["account_id"],
    input: {
      advertiser_id: uuid("Advertiser ID."),
      name: z.string().optional().describe("New name."),
      url: website.optional(),
      industry: industry.optional(),
      account_id: accountId,
    },
    output: advertiser,
  },
];
