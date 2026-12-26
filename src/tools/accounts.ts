import { z } from "zod";
import type { ToolDef } from "./define.js";
import { done, id, num, obj, str, uuid } from "./schemas.js";

const account = obj({
  id: num,
  name: str,
  currency: str,
  timezone: str,
  status: str,
  created_at: str,
  updated_at: str,
});

const identity = obj({
  ext_id: str,
  accounts: z.array(obj({ account_id: num })).nullish(),
});

const extId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._~-]+$/)
  .describe(
    "Your own identifier for one of your users. It is readable in the sub-token, so no personal data such as an email address."
  );

export const accountTools: ToolDef[] = [
  {
    name: "vibe.user.me",
    title: "Get Current User",
    description:
      "Get the authenticated Vibe user. Use it to check that the credentials work.",
    effect: "read",
    path: "/user/me",
    output: obj({ first_name: str, last_name: str, email: str }),
  },
  {
    name: "vibe.accounts.list",
    title: "List Accounts",
    description:
      "List the accounts the app can reach. Needs account:read, which Vibe grants case by case.",
    effect: "read",
    path: "/accounts",
    output: obj({ items: z.array(account).nullish() }),
  },
  {
    name: "vibe.accounts.create",
    title: "Create Account",
    description:
      "Create a Vibe account. Needs account:write, which Vibe grants case by case.",
    effect: "write",
    method: "POST",
    path: "/accounts",
    input: { name: id("Display name of the account.") },
    output: account,
  },
  {
    name: "vibe.accounts.update",
    title: "Update Account",
    description: "Rename an account. Needs account:write.",
    effect: "destructive",
    idempotent: true,
    method: "PATCH",
    path: "/accounts",
    input: {
      id: z.int().describe("ID of the account to update."),
      name: z.string().optional().describe("New display name."),
    },
    output: account,
  },
  {
    name: "vibe.external_identities.get",
    title: "Get External Identity",
    description:
      "List the accounts and advertisers one of your users can reach. For partner apps; needs account:read.",
    effect: "read",
    path: "/external-identities/{ext_id}",
    input: { ext_id: extId },
    output: identity,
  },
  {
    name: "vibe.external_identities.set_account_access",
    title: "Set User Access to Account",
    description:
      "Replace the advertisers one of your users can reach on an account. The next sub-token for that user carries them; needs account:write.",
    effect: "destructive",
    idempotent: true,
    method: "PUT",
    path: "/external-identities/{ext_id}/accounts/{account_id}",
    input: {
      ext_id: extId,
      account_id: z.int().min(1).describe("Account ID."),
      advertisers: z
        .array(z.union([z.literal("*"), uuid("Advertiser ID.")]))
        .min(1)
        .describe(
          'Advertiser IDs the user can reach, or ["*"] for all, now and later.'
        ),
    },
    output: identity,
  },
  {
    name: "vibe.external_identities.remove_account_access",
    title: "Remove User Access to Account",
    description:
      "Revoke one user's access to one account: the next sub-token for them is refused. Needs account:write.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/external-identities/{ext_id}/accounts/{account_id}",
    input: {
      ext_id: extId,
      account_id: z.int().min(1).describe("Account ID."),
    },
    output: done,
  },
  {
    name: "vibe.external_identities.delete",
    title: "Delete External Identity",
    description:
      "Revoke one user's access to every account: the next sub-token for them is refused. Needs account:write.",
    effect: "destructive",
    idempotent: true,
    method: "DELETE",
    path: "/external-identities/{ext_id}",
    input: { ext_id: extId },
    output: done,
  },
];
