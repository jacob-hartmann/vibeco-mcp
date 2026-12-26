/** VIBE_TOOLSETS and VIBE_READ_ONLY: which tools get registered. */
export const TOOL_GROUPS = [
  "accounts",
  "advertisers",
  "campaigns",
  "strategies",
  "creatives",
  "audiences",
  "targeting",
  "reports",
  "billing",
] as const;

export type ToolGroup = (typeof TOOL_GROUPS)[number];

export interface ToolSettings {
  groups: ReadonlySet<ToolGroup>;
  readOnly: boolean;
}

export function loadToolSettings(
  env: NodeJS.ProcessEnv = process.env
): ToolSettings {
  const names = (env["VIBE_TOOLSETS"] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  const unknown = names.filter(
    (name) => !(TOOL_GROUPS as readonly string[]).includes(name)
  );
  if (unknown.length > 0) {
    throw new Error(
      `Unknown VIBE_TOOLSETS: ${unknown.join(", ")}. Valid: ${TOOL_GROUPS.join(", ")}.`
    );
  }
  return {
    groups: new Set(
      names.length > 0 ? (names as ToolGroup[]) : [...TOOL_GROUPS]
    ),
    readOnly: env["VIBE_READ_ONLY"] === "true",
  };
}
