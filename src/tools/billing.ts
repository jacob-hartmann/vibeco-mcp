import { z } from "zod";
import type { ToolDef } from "./define.js";
import {
  accountId,
  day,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const invoice = obj({
  id: str,
  status: str,
  currency: str,
  amount_cents: num,
  amount_paid_cents: num,
  created_at: str,
  paid_at: str,
});

export const billingTools: ToolDef[] = [
  {
    name: "vibe.billing.balance",
    title: "Get Account Balance",
    description:
      "Get the balance in cents: positive is credit, negative is owed. Needs billing:read, which Vibe grants case by case.",
    effect: "read",
    path: "/billing/balance",
    input: { account_id: accountId },
    output: obj({
      account_id: num,
      currency: str,
      balance_cents: num,
      updated_at: str,
    }),
  },
  {
    name: "vibe.billing.operations",
    title: "List Cash Operations",
    description:
      "List daily spend, payments and credits, newest first. Use total_amount_cents for exact window totals; needs billing:read.",
    effect: "read",
    path: "/billing/operations",
    input: {
      from: day("First day, inclusive, in the account timezone.").optional(),
      to: day("End day, exclusive.").optional(),
      ...paging(100),
      account_id: accountId,
    },
    output: page(obj({ type: str, amount_cents: num, operation_date: str })),
  },
  {
    name: "vibe.invoices.list",
    title: "List Invoices",
    description: "List invoices. Needs billing:read.",
    effect: "read",
    path: "/billing/invoices",
    input: {
      status: z
        .enum(["open", "failed", "paid", "void"])
        .optional()
        .describe("Invoice status."),
      ...paging(100),
      account_id: accountId,
    },
    output: page(invoice),
  },
  {
    name: "vibe.invoices.get",
    title: "Get Invoice",
    description: "Get one invoice. Needs billing:read.",
    effect: "read",
    path: "/billing/invoices/{invoice_id}",
    input: { invoice_id: uuid("Invoice ID."), account_id: accountId },
    output: invoice,
  },
];
