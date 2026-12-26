import { z } from "zod";
import type { ToolDef } from "./define.js";
import { accountId, done, obj, page, paging, str, uuid } from "./schemas.js";

export const creative = obj({
  id: str,
  advertiser_id: str,
  name: str,
  type: str,
  asset_url: str,
  vast_tag_url: str,
  approval_status: str,
  block_reasons: z.array(obj({ type: str, message: str })).nullish(),
});

const name = z.string().min(1).max(150).describe("Creative name.");
const creativeId = uuid("Creative ID.");

export const creativeTools: ToolDef[] = [
  {
    name: "vibe.creatives.list",
    title: "List Creatives",
    description: "List creatives and their approval status.",
    effect: "read",
    path: "/creatives",
    input: {
      advertiser_id: uuid("Filter by advertiser ID.").optional(),
      id: z
        .array(uuid("Creative ID."))
        .min(1)
        .max(100)
        .optional()
        .describe("Only return these creatives."),
      ...paging(),
      account_id: accountId,
    },
    output: page(creative),
  },
  {
    name: "vibe.creatives.get",
    title: "Get Creative",
    description: "Get one creative, including why it was blocked.",
    effect: "read",
    path: "/creatives/{creative_id}",
    input: { creative_id: creativeId, account_id: accountId },
    output: creative,
  },
  {
    name: "vibe.creatives.upload_url",
    title: "Get Video Upload URL",
    description:
      'Get a signed URL to upload an MP4 (100 KiB to 500 MiB, 16:9, at least 1280 px wide, 5 to 90 s, constant 23.976-30 fps). The user multipart-POSTs every returned field, one Content-Type field set to video/mp4, then "file" last, and passes upload_id to vibe.creatives.create_video; this server reads no local files.',
    effect: "write",
    path: "/creatives/upload-url",
    input: {
      advertiser_id: uuid("Advertiser ID."),
      account_id: accountId,
    },
    output: obj({
      upload_url: str,
      fields: z.record(z.string(), z.string()).nullish(),
      upload_id: str,
      expires_at: str,
    }),
  },
  {
    name: "vibe.creatives.create_video",
    title: "Create Video Creative",
    description:
      "Register a video creative from an upload_id or a public HTTPS url. A url answers with status processing and an upload_id: call again with that upload_id until the creative is returned.",
    effect: "write",
    method: "POST",
    path: "/creatives/video",
    query: ["account_id"],
    input: {
      advertiser_id: uuid("Advertiser ID."),
      name,
      upload_id: uuid(
        "ID from vibe.creatives.upload_url or an earlier url call."
      ).optional(),
      url: z
        .url()
        .max(2048)
        .optional()
        .describe("Public HTTPS URL of the video. Use this or upload_id."),
      account_id: accountId,
    },
    output: obj({ id: str, status: str, upload_id: str, name: str }),
    check: (args) =>
      args["upload_id"] || args["url"]
        ? undefined
        : "Send either upload_id or url.",
  },
  {
    name: "vibe.creatives.update",
    title: "Rename Creative",
    description: "Rename a creative.",
    effect: "destructive",
    idempotent: true,
    method: "PATCH",
    path: "/creatives/{creative_id}",
    query: ["account_id"],
    input: { creative_id: creativeId, name, account_id: accountId },
    output: creative,
  },
  {
    name: "vibe.creatives.delete",
    title: "Delete Creative",
    description: "Delete a creative.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/creatives/{creative_id}",
    input: { creative_id: creativeId, account_id: accountId },
    output: done,
  },
];
