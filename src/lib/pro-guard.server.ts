import type { SupabaseClient } from "@supabase/supabase-js";

import { getUserSubscriptionDetails } from "./subscription.server";
import {
  PAID_PRO_ACCESS_REQUIRED_MESSAGE,
  type UserSubscriptionDetails,
} from "./usage-limits";

export interface AuthContextForPro {
  supabase: SupabaseClient<any, any, any>;
  userId?: string;
  id?: string;
  email?: string | null;
  claims?: any;
  user?: { id?: string; email?: string | null } | null;
}

/**
 * Authoritative server-side Pro entitlement gate for the `marginal-pro` worker.
 *   - Admin (`marginal.econ.ai@gmail.com`) always passes immediately with unlimited access.
 *   - Unpaid or expired/revoked accounts are blocked cleanly across all Pro endpoints.
 */
export async function requirePaidProAccess(
  context: AuthContextForPro,
  options: {
    requireEssayQuota?: boolean;
    requireLiveCredits?: boolean;
  } = {},
): Promise<UserSubscriptionDetails> {
  const userId = context.userId ?? context.id ?? context.user?.id;
  if (!userId) {
    throw new Error("Please sign in to access Marginal Pro.");
  }

  const sub = await getUserSubscriptionDetails(
    context.supabase,
    userId,
    context.email ?? context.user?.email,
    context.claims,
  );

  if (sub.isAdmin) {
    return sub;
  }

  if (!sub.isPaid) {
    throw new Error(PAID_PRO_ACCESS_REQUIRED_MESSAGE);
  }

  if (options.requireEssayQuota && sub.essaysRemaining <= 0) {
    throw new Error(
      `Monthly essay quota reached (${sub.essaysLimit} V10-Frontier essays on your ${sub.tierName} plan). Upgrade or contact support to add bonus essays.`,
    );
  }

  if (options.requireLiveCredits && !sub.canUseLiveExaminer) {
    throw new Error(
      `Live Examiner credits exhausted for this billing cycle (${sub.tierName}). Upgrade your plan or contact support for bonus credits.`,
    );
  }

  return sub;
}
