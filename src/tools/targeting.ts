import { z } from "zod";
import type { ToolDef } from "./define.js";
import {
  accountId,
  bool,
  dataList,
  id,
  named,
  num,
  obj,
  page,
  paging,
  str,
} from "./schemas.js";

const channel = obj({
  id: str,
  name: str,
  type: str,
  categories: z.array(z.string()).nullish(),
  deprecated: bool,
});

export const targetingTools: ToolDef[] = [
  {
    name: "vibe.channels.list",
    title: "List Channels",
    description: "List apps, channels and live sports you can target.",
    effect: "read",
    path: "/catalog/channels",
    input: {
      type: z
        .enum(["APPS_AND_CHANNELS", "LIVE_SPORTS"])
        .optional()
        .describe("Inventory type."),
      category: z.string().optional().describe("Category name."),
      search: z.string().optional().describe("Search by name."),
      deprecated: z
        .boolean()
        .optional()
        .describe("Include deprecated channels (default false)."),
      ...paging(),
    },
    output: page(channel),
  },
  {
    name: "vibe.channels.get",
    title: "Get Channel",
    description: "Get one channel.",
    effect: "read",
    path: "/catalog/channels/{channel_id}",
    input: { channel_id: id("Channel ID.") },
    output: channel,
  },
  {
    name: "vibe.geo.locations",
    title: "Search Locations",
    description:
      "Find location IDs for geo targeting. Give type, search, or both; id lookups need type.",
    effect: "read",
    path: "/geo/locations",
    input: {
      type: z
        .enum([
          "REGION",
          "METRO",
          "CITY",
          "ZIPCODE",
          "COUNTY",
          "CONGRESSIONAL_DISTRICT",
        ])
        .optional()
        .describe("Location type."),
      search: z
        .string()
        .min(2)
        .optional()
        .describe("Label search across types."),
      id: z
        .array(z.string().min(1).max(255))
        .min(1)
        .max(100)
        .optional()
        .describe("Look up these location IDs (needs type)."),
      deprecated: z
        .boolean()
        .optional()
        .describe("Include deprecated regions and cities."),
      ...paging(100),
    },
    output: page(obj({ id: str, label: str, type: str, reach: num })),
    check: (args) =>
      args["type"] || (args["search"] && !args["id"])
        ? undefined
        : "Give type or search; id needs type.",
  },
  {
    name: "vibe.segments.ages",
    title: "List Age Ranges",
    description: "List targetable age ranges.",
    effect: "read",
    path: "/segments/ages",
    output: dataList(named),
  },
  {
    name: "vibe.segments.genders",
    title: "List Genders",
    description: "List targetable genders.",
    effect: "read",
    path: "/segments/genders",
    output: dataList(named),
  },
  {
    name: "vibe.segments.demographics",
    title: "List Demographics",
    description: "List demographic segments by category.",
    effect: "read",
    path: "/segments/demographics",
    output: dataList(obj({ id: str, name: str, category: str })),
  },
  {
    name: "vibe.catalog.audiences",
    title: "List Walmart Audiences",
    description:
      "List the whole Walmart audience catalog (a few thousand entries; filter it). The account must first accept the Walmart audience terms in the Vibe app.",
    effect: "read",
    path: "/catalog/audiences",
    input: {
      type: z
        .enum(["RECENT_BUYERS", "IN_MARKET", "PERSONA"])
        .optional()
        .describe("Audience type."),
      search: z
        .string()
        .optional()
        .describe("Search names and category paths."),
      account_id: accountId,
    },
    output: obj({
      data: z
        .array(
          obj({
            id: str,
            name: str,
            type: str,
            category: str,
            reach: num,
          })
        )
        .nullish(),
      total: num,
    }),
  },
];
