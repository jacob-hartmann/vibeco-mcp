import type { McpServer } from "@modelcontextprotocol/server";
import type { VibeClient } from "../vibe/client.js";
import { accountTools } from "./accounts.js";
import { advertiserTools } from "./advertisers.js";
import { audienceTools } from "./audiences.js";
import { billingTools } from "./billing.js";
import { campaignTools } from "./campaigns.js";
import { creativeTools } from "./creatives.js";
import { registerTool, type ToolDef } from "./define.js";
import { reportTools } from "./reports.js";
import { strategyTools } from "./strategies.js";
import { targetingTools } from "./targeting.js";
import { TOOL_GROUPS, type ToolGroup, type ToolSettings } from "./toolsets.js";

export const TOOLS: Record<ToolGroup, ToolDef[]> = {
  accounts: accountTools,
  advertisers: advertiserTools,
  campaigns: campaignTools,
  strategies: strategyTools,
  creatives: creativeTools,
  audiences: audienceTools,
  targeting: targetingTools,
  reports: reportTools,
  billing: billingTools,
};

/** Registers in a fixed order, honouring the toolset settings. */
export function registerTools(
  server: McpServer,
  getClient: () => VibeClient,
  settings: ToolSettings
): void {
  for (const group of TOOL_GROUPS) {
    if (!settings.groups.has(group)) continue;
    for (const def of TOOLS[group]) {
      if (settings.readOnly && def.effect !== "read") continue;
      registerTool(server, getClient, def);
    }
  }
}
