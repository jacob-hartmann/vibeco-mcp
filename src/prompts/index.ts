/** Prompts for the jobs that take several tools. */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const optional = (description: string): z.ZodOptional<z.ZodString> =>
  z.string().optional().describe(description);

interface PromptDef {
  name: string;
  title: string;
  description: string;
  args: Record<string, z.ZodOptional<z.ZodString>>;
  text: string;
}

export const PROMPTS: PromptDef[] = [
  {
    name: "campaign-report",
    title: "Campaign Report",
    description: "Create a campaign performance report and fetch it.",
    args: {
      advertiser_id: optional("Advertiser ID"),
      start_date: optional("First day, YYYY-MM-DD"),
      end_date: optional("Day after the last one, YYYY-MM-DD"),
    },
    text:
      "Create a Vibe performance report.\n" +
      "1. If no advertiser is given, list them with vibe.advertisers.list and ask me.\n" +
      "2. Use vibe.campaigns.list to show that advertiser's campaigns.\n" +
      "3. Agree on a date range of at most 45 days (end_date is exclusive), metrics and dimensions.\n" +
      "4. Call vibe.reports.create, then vibe.reports.status at most every 10 seconds until READY or FAILED.\n" +
      "5. Give me the download URL.",
  },
  {
    name: "launch-campaign",
    title: "Launch a Campaign",
    description: "Set up a campaign, strategy and creative, then publish it.",
    args: {
      advertiser_id: optional("Advertiser ID"),
      brief: optional("Goal, budget, dates and audience in your own words"),
    },
    text:
      "Set up a Vibe campaign with me.\n" +
      "1. Pick the advertiser (vibe.advertisers.list) and check vibe.creatives.list for an AUTHORIZED creative; if there is none, use vibe.creatives.upload_url and vibe.creatives.create_video.\n" +
      "2. Create a draft with vibe.campaigns.create.\n" +
      "3. Find targeting IDs with vibe.geo.locations and vibe.channels.list, then call vibe.strategies.create with creative_ids.\n" +
      "4. Summarize the budget, dates and targeting. Publishing spends real money: call vibe.campaigns.publish only after I confirm.",
  },
  {
    name: "sync-audience",
    title: "Sync an Audience",
    description: "Create or refresh an uploaded audience from hashed data.",
    args: {
      advertiser_id: optional("Advertiser ID"),
      audience_id: optional("Existing audience ID"),
    },
    text:
      "Refresh a Vibe audience. The data may be personal: send only SHA-256 hashes of emails and phone numbers and do not repeat records back to me.\n" +
      "1. Find the audience with vibe.audiences.list, or create it with vibe.audiences.create.\n" +
      "2. A sync replaces all members, so confirm the data set is complete.\n" +
      "3. Either call vibe.audience_syncs.create and send batches with vibe.audience_syncs.upload_batch, or upload a CSV via vibe.audience_syncs.upload_url and call vibe.audience_syncs.upload.\n" +
      "4. Poll vibe.audience_syncs.get until it finishes, then show vibe.audiences.stats.",
  },
  {
    name: "pacing-review",
    title: "Review Budgets and Delivery",
    description: "Check what is running, what it spends and what is blocked.",
    args: { advertiser_id: optional("Advertiser ID") },
    text:
      "Review my live Vibe campaigns.\n" +
      "1. Use vibe.campaigns.list and vibe.strategies.list to find what is delivering, paused or blocked, with budgets and end dates.\n" +
      "2. Report recent spend with vibe.reports.create and vibe.reports.status.\n" +
      "3. Check vibe.creatives.list for blocked creatives.\n" +
      "4. Recommend changes. Do not change budgets or state (vibe.strategies.update, vibe.campaigns.action) without my confirmation.",
  },
];

export function registerPrompts(server: McpServer): void {
  for (const def of PROMPTS) {
    server.registerPrompt(
      def.name,
      {
        title: def.title,
        description: def.description,
        argsSchema: z.object(def.args),
      },
      (args) => {
        const given = Object.entries(args as Record<string, string | undefined>)
          .filter(([, value]) => value)
          .map(([name, value]) => `\n${name}: ${String(value)}`)
          .join("");
        return {
          messages: [
            {
              role: "user",
              content: { type: "text", text: `${def.text}${given}` },
            },
          ],
        };
      }
    );
  }
}
