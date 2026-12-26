/**
 * Shared input fields and output shapes. Outputs are loose and nearly every
 * field optional, so a new or missing vendor field never fails a call.
 */
import { z } from "zod";

export const uuid = (description: string): z.ZodString =>
  z.guid().describe(description) as unknown as z.ZodString;

export const id = (description: string): z.ZodString =>
  z.string().min(1).describe(description);

/** Calendar date, YYYY-MM-DD. */
export const day = (description: string): z.ZodType =>
  z.iso.date().describe(description);

export const accountId = z
  .int()
  .optional()
  .describe("Account ID. Required only for embedded apps.");

export const paging = (max?: number): Record<string, z.ZodType> => {
  const limit = max ? z.int().min(1).max(max) : z.int().min(1);
  return {
    limit: limit.optional().describe("Page size (default 20)."),
    offset: z.int().min(0).optional().describe("Number of items to skip."),
  };
};

export const str = z.string().nullish();
export const num = z.number().nullish();
export const bool = z.boolean().nullish();

export const obj = (shape: z.ZodRawShape): z.ZodType => z.looseObject(shape);

/** Vibe's offset-paginated envelope. */
export const page = (item: z.ZodType): z.ZodType =>
  z.looseObject({
    data: z.array(item).nullish(),
    total: num,
    limit: num,
    offset: num,
  });

export const dataList = (item: z.ZodType): z.ZodType =>
  z.looseObject({ data: z.array(item).nullish() });

export const done = obj({ success: bool });

export const named = obj({ id: str, name: str });
