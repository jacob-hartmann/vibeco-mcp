/** Read-only JSON resources: the top-level lists and single objects. */
import {
  type McpServer,
  type ReadResourceResult,
  ResourceNotFoundError,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
import { errorText } from "../tools/define.js";
import type { VibeClient } from "../vibe/client.js";
import { VibeClientError } from "../vibe/types.js";

type Vars = Record<string, string>;

interface ResourceDef {
  name: string;
  uri: string;
  title: string;
  description: string;
  path: string;
  query?: (vars: Vars) => Record<string, unknown>;
  /** Narrows the API response to what the resource is about. */
  pick?: (data: unknown) => unknown;
}

const PAGE = { limit: 100 };

export const RESOURCES: ResourceDef[] = [
  {
    name: "advertisers",
    uri: "vibe://advertisers",
    title: "Vibe Advertisers",
    description: "Advertisers the app can access (first 100).",
    path: "/advertisers",
    query: () => PAGE,
  },
  {
    name: "campaigns",
    uri: "vibe://campaigns",
    title: "Vibe Campaigns",
    description: "Campaigns in the account (first 100).",
    path: "/campaigns",
    query: () => PAGE,
  },
  {
    name: "advertiser",
    uri: "vibe://advertisers/{advertiser_id}",
    title: "Advertiser",
    description: "One advertiser.",
    path: "/advertisers/{advertiser_id}",
  },
  {
    name: "advertiser-apps",
    uri: "vibe://advertisers/{advertiser_id}/apps",
    title: "Advertiser Apps",
    description: "The app IDs of one advertiser.",
    path: "/advertisers/{advertiser_id}",
    pick: (data) => ({ apps: (data as { apps?: unknown } | null)?.apps ?? [] }),
  },
  {
    name: "advertiser-campaigns",
    uri: "vibe://advertisers/{advertiser_id}/campaigns",
    title: "Advertiser Campaigns",
    description: "Campaigns of one advertiser (first 100).",
    path: "/campaigns",
    query: (vars) => ({ ...PAGE, advertiser_id: vars["advertiser_id"] }),
  },
  {
    name: "advertiser-audiences",
    uri: "vibe://advertisers/{advertiser_id}/audiences",
    title: "Advertiser Audiences",
    description: "Uploaded audiences of one advertiser (first 100).",
    path: "/audiences",
    query: (vars) => ({ ...PAGE, advertiser_id: vars["advertiser_id"] }),
  },
  {
    name: "campaign",
    uri: "vibe://campaigns/{campaign_id}",
    title: "Campaign",
    description: "One campaign.",
    path: "/campaigns/{campaign_id}",
  },
  {
    name: "strategy",
    uri: "vibe://strategies/{strategy_id}",
    title: "Strategy",
    description: "One strategy, including its targeting.",
    path: "/strategies/{strategy_id}",
  },
  {
    name: "creative",
    uri: "vibe://creatives/{creative_id}",
    title: "Creative",
    description: "One creative and its approval status.",
    path: "/creatives/{creative_id}",
  },
  {
    name: "audience",
    uri: "vibe://audiences/{audience_id}",
    title: "Audience",
    description: "One uploaded audience.",
    path: "/audiences/{audience_id}",
  },
  {
    name: "report",
    uri: "vibe://reports/{report_id}",
    title: "Report",
    description: "One report: status and download URL.",
    path: "/reports/{report_id}",
  },
];

/** Template variables that have a cheap list to complete from. */
const COMPLETIONS: Record<string, string> = {
  advertiser_id: "/advertisers",
  campaign_id: "/campaigns",
  strategy_id: "/strategies",
  creative_id: "/creatives",
};

async function complete(
  getClient: () => VibeClient,
  path: string,
  value: string
): Promise<string[]> {
  try {
    const list = (await getClient().request({
      method: "GET",
      path,
      query: PAGE,
      idempotent: true,
    })) as { data: { id: string }[] };
    return list.data
      .map((item) => item.id)
      .filter((id) => id.startsWith(value));
  } catch {
    return [];
  }
}

export function registerResources(
  server: McpServer,
  getClient: () => VibeClient
): void {
  for (const def of RESOURCES) {
    const metadata = {
      title: def.title,
      description: def.description,
      mimeType: "application/json",
    };
    const read = async (uri: URL, vars: Vars): Promise<ReadResourceResult> => {
      let data: unknown;
      try {
        data = await getClient().request({
          method: "GET",
          path: def.path,
          pathParams: vars,
          query: def.query?.(vars),
          idempotent: true,
        });
      } catch (error) {
        if (error instanceof VibeClientError && error.code === "NOT_FOUND") {
          throw new ResourceNotFoundError(uri.href);
        }
        throw new Error(errorText(error), { cause: error });
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(def.pick ? def.pick(data) : data, null, 2),
          },
        ],
      };
    };

    const names = [...def.uri.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "");
    if (names.length === 0) {
      server.registerResource(def.name, def.uri, metadata, (uri) =>
        read(uri, {})
      );
      continue;
    }
    const completers = Object.fromEntries(
      names.flatMap((name) => {
        const path = COMPLETIONS[name];
        return path
          ? [[name, (value: string) => complete(getClient, path, value)]]
          : [];
      })
    );
    server.registerResource(
      def.name,
      new ResourceTemplate(def.uri, {
        list: undefined,
        complete: completers,
      }),
      metadata,
      (uri, variables) => read(uri, variables as Vars)
    );
  }
}
