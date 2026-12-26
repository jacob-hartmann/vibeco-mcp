import { z } from "zod";
import type { ToolDef } from "./define.js";
import {
  bool,
  done,
  id,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const audienceId = id("Audience ID.");
const syncId = id("Sync ID.");
const idempotencyKey = id("Your unique key, reused to retry safely.");

const sha256 = z
  .string()
  .regex(/^[a-fA-F0-9]{64}$/)
  .describe("SHA-256 hex digest.");

const member = z.object({
  hashed_emails: z.array(sha256).optional().describe("Hashed emails."),
  hashed_phone_numbers: z
    .array(sha256)
    .optional()
    .describe("Hashed phone numbers."),
  external_ids: z
    .array(z.string())
    .optional()
    .describe("Your own person IDs, for deduplication."),
  ips: z.array(z.string()).optional().describe("IP addresses."),
  ifas: z.array(z.string()).optional().describe("Advertising IDs."),
});

const audience = obj({
  id: str,
  advertiser_id: str,
  name: str,
  external_audience_key: str,
  status: str,
});

const sync = obj({
  id: str,
  audience_id: str,
  state: str,
  matched_count: num,
  audience_size: num,
  failure_reason: obj({ code: str, message: str }).nullish(),
  expires_at: str,
});

export const audienceTools: ToolDef[] = [
  {
    name: "vibe.audiences.list",
    title: "List Audiences",
    description: "List an advertiser's uploaded audiences.",
    effect: "read",
    path: "/audiences",
    input: { advertiser_id: id("Advertiser ID."), ...paging() },
    output: page(audience),
  },
  {
    name: "vibe.audiences.create",
    title: "Create Audience",
    description:
      "Create an empty audience, or update the one with the same external_audience_key. Fill it with a sync.",
    effect: "write",
    method: "POST",
    path: "/advertisers/{advertiser_id}/audiences",
    input: {
      advertiser_id: uuid("Advertiser ID."),
      name: id("Audience name."),
      external_audience_key: z
        .string()
        .optional()
        .describe("Your stable key, used to upsert."),
    },
    output: audience,
  },
  {
    name: "vibe.audiences.get",
    title: "Get Audience",
    description: "Get one uploaded audience.",
    effect: "read",
    path: "/audiences/{audience_id}",
    input: { audience_id: audienceId },
    output: audience,
  },
  {
    name: "vibe.audiences.delete",
    title: "Delete Audience",
    description:
      "Delete an audience. Refused while campaigns still target it; the error names them.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/audiences/{audience_id}",
    input: { audience_id: audienceId },
    output: done,
  },
  {
    name: "vibe.audiences.stats",
    title: "Get Audience Stats",
    description:
      "Get the latest reach snapshot of an audience. Refreshed periodically, not live.",
    effect: "read",
    path: "/audiences/{audience_id}/stats",
    input: { audience_id: audienceId },
    output: obj({
      audience_id: str,
      matched_reach: num,
      profiles: num,
      identifiers: num,
      updated_at: str,
    }),
  },
  {
    name: "vibe.audience_syncs.create",
    title: "Start Audience Sync",
    description:
      "Open a sync, then send members with vibe.audience_syncs.upload_batch. When it reaches READY the audience holds exactly what this sync sent.",
    effect: "write",
    method: "POST",
    path: "/audiences/{audience_id}/syncs",
    input: {
      audience_id: audienceId,
      idempotency_key: idempotencyKey.optional(),
    },
    output: sync,
  },
  {
    name: "vibe.audience_syncs.upload_batch",
    title: "Upload Audience Batch",
    description:
      "Send up to 10,000 hashed members (1 MB) to a sync; at most one batch a second. The final batch (last_batch_flag) replaces the audience's members.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/audiences/{audience_id}/syncs/{sync_id}/batches",
    input: {
      audience_id: audienceId,
      sync_id: syncId,
      batch_index: z.int().min(0).describe("Zero-based batch number."),
      record_count: z.int().min(0).describe("Number of records in this batch."),
      last_batch_flag: z.boolean().describe("True on the final batch."),
      idempotency_key: idempotencyKey,
      records: z.array(member).max(10_000).describe("Audience members."),
    },
    output: obj({ sync_id: str, batch_index: num, accepted: bool }),
  },
  {
    name: "vibe.audience_syncs.upload_url",
    title: "Get Audience CSV Upload URL",
    description:
      "Get a signed URL to upload an audience CSV. The user multipart-POSTs the returned fields and the file, then passes file_id to vibe.audience_syncs.upload; this server reads no local files.",
    effect: "write",
    path: "/audiences/{audience_id}/syncs/upload-url",
    input: { audience_id: audienceId },
    output: obj({
      upload_url: str,
      fields: z.record(z.string(), z.string()).nullish(),
      file_id: str,
      expires_at: str,
    }),
  },
  {
    name: "vibe.audience_syncs.upload",
    title: "Sync Audience from CSV",
    description:
      "Start a sync from an uploaded CSV. When it reaches READY it replaces the audience's members, so include existing people to add to them.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/audiences/{audience_id}/syncs/upload",
    input: {
      audience_id: audienceId,
      file_id: id("file_id from vibe.audience_syncs.upload_url."),
      idempotency_key: idempotencyKey,
    },
    output: sync,
  },
  {
    name: "vibe.audience_syncs.get",
    title: "Get Audience Sync",
    description:
      "Get a sync's state. Poll until READY, FAILED, CANCELLED or EXPIRED.",
    effect: "read",
    path: "/audiences/{audience_id}/syncs/{sync_id}",
    input: { audience_id: audienceId, sync_id: syncId },
    output: sync,
  },
  {
    name: "vibe.audience_syncs.action",
    title: "Cancel Audience Sync",
    description: "Cancel a running sync; the audience keeps its members.",
    effect: "destructive",
    idempotent: true,
    method: "POST",
    path: "/audiences/{audience_id}/syncs/{sync_id}/actions",
    input: {
      audience_id: audienceId,
      sync_id: syncId,
      action: z.enum(["CANCEL"]).describe("Action to perform."),
    },
    output: sync,
  },
];
