import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { isMarginalAdmin } from "@/lib/auth-admin";
import { DEFAULT_PRICING_PLANS, type PlatformPricingPlans } from "./pricing-plans";
import { assignUserSubscriptionTier } from "./subscription.server";
import type { PlanTier } from "./usage-limits";

/**
 * Public server function: retrieves the current active platform pricing plans.
 * Dynamic: reads custom prices set by Admin from site_settings (or defaults).
 */
export const getPlatformPricing = createServerFn({ method: "GET" }).handler(async () => {
  // 1. Primary: definitions table
  try {
    const { data: defRow } = await supabaseAdmin
      .from("definitions")
      .select("definition_text")
      .eq("term", "__SYS_PRICING_PLANS__")
      .maybeSingle();

    if (defRow?.definition_text) {
      const customPlans = JSON.parse(defRow.definition_text);
      if (customPlans && typeof customPlans === "object") {
        const merged: PlatformPricingPlans = { ...DEFAULT_PRICING_PLANS };
        for (const [key, val] of Object.entries(customPlans)) {
          if (val && typeof val === "object") {
            const base = (DEFAULT_PRICING_PLANS as any)[key] || {};
            merged[key] = {
              ...base,
              ...(val as any),
              restrictions: {
                ...(base.restrictions || {}),
                ...((val as any).restrictions || {}),
              },
            };
          }
        }
        return {
          plans: merged,
          isCustom: true,
        };
      }
    }
  } catch (err) {
    console.warn("Exception reading custom pricing from definitions:", err);
  }

  // 2. Secondary: site_settings table
  try {
    const { data } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("id", 1)
      .maybeSingle();

    if (data?.value && typeof data.value === "object" && "pricing_plans" in data.value) {
      const customPlans = (data.value as any).pricing_plans;
      if (customPlans && typeof customPlans === "object") {
        const merged: PlatformPricingPlans = { ...DEFAULT_PRICING_PLANS };
        for (const [key, val] of Object.entries(customPlans)) {
          if (val && typeof val === "object") {
            const base = (DEFAULT_PRICING_PLANS as any)[key] || {};
            merged[key] = {
              ...base,
              ...(val as any),
              restrictions: {
                ...(base.restrictions || {}),
                ...((val as any).restrictions || {}),
              },
            };
          }
        }
        return {
          plans: merged,
          isCustom: true,
        };
      }
    }
  } catch (err) {
    console.warn("Exception in getPlatformPricing, using defaults:", err);
  }

  return { plans: DEFAULT_PRICING_PLANS, isCustom: false };
});

const TierUpdateSchema = z.object({
  tier: z.string().min(1).max(64),
  name: z.string().optional(),
  tagline: z.string().optional(),
  monthlyPrice: z.number().int().min(0).max(1000000),
  annualPrice: z.number().int().min(0).max(10000000),
  essaysPerMonth: z.number().int().min(1).max(999999),
  liveCredits: z.number().int().min(0).max(999999),
  hasExperimentalLabs: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  badge: z.string().optional(),
  restrictions: z
    .object({
      // 1. AI Evaluation Engine
      allowSentenceAnalysis: z.boolean().optional(),
      allowEvaluativeEngine: z.boolean().optional(),
      allowArbitration: z.boolean().optional(),
      allowDefinitionsDrills: z.boolean().optional(),

      // 2. Exam Revision Studio
      allowHandwritingOcr: z.boolean().optional(),
      allowModelAnswers: z.boolean().optional(),
      allowDiagramStudio: z.boolean().optional(),
      allowPdfExport: z.boolean().optional(),

      // 3. Live Examiner Coaching & Classrooms
      allowLiveExaminer: z.boolean().optional(),
      allowClassrooms: z.boolean().optional(),
      allowDirectExaminerSupport: z.boolean().optional(),

      // 4. Quotas & Infrastructure
      allowPriorityQueue: z.boolean().optional(),
      mcqAccessLevel: z.enum(["full", "topics_only", "locked"]).optional(),
      maxEssayWords: z.number().optional(),
      dailyEssayLimit: z.number().optional(),
    })
    .optional(),
  features: z.array(z.string()).optional(),
});

/**
 * Admin-only server function: updates prices, quotas, credit allowances, visibility, and feature restrictions for any tier.
 * Immediately persists to definitions and site_settings.
 */
export const updatePlatformPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TierUpdateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const isAdmin =
      Boolean((context as any).isAdmin) ||
      isMarginalAdmin({
        userId: context.userId,
        claims: (context as any).claims,
        email: (context as any).email,
      });

    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can modify pricing plans.");
    }

    // Retrieve existing custom plans
    let currentPricing: Record<string, any> = { ...DEFAULT_PRICING_PLANS };
    try {
      const { data: defRow } = await supabaseAdmin
        .from("definitions")
        .select("definition_text")
        .eq("term", "__SYS_PRICING_PLANS__")
        .maybeSingle();

      if (defRow?.definition_text) {
        const parsed = JSON.parse(defRow.definition_text);
        if (parsed && typeof parsed === "object") {
          currentPricing = { ...currentPricing, ...parsed };
        }
      }
    } catch {
      /* fallback to defaults */
    }

    const tierKey = data.tier;
    const baseTier = currentPricing[tierKey] || (DEFAULT_PRICING_PLANS as any)[tierKey] || {
      name: data.name || tierKey,
      tagline: data.tagline || "Custom platform tier",
      monthlyPrice: data.monthlyPrice,
      annualPrice: data.annualPrice,
      annualEquivalentMonthly: Math.round(data.annualPrice / 12),
      savePct: 0,
      essaysPerMonth: data.essaysPerMonth,
      liveCredits: data.liveCredits,
      hasExperimentalLabs: Boolean(data.hasExperimentalLabs),
      isPublic: data.isPublic ?? false,
      badge: data.badge,
      restrictions: {
        allowHandwritingOcr: false,
        allowModelAnswers: false,
        allowDiagramStudio: true,
        allowArbitration: false,
        allowClassrooms: false,
        allowPriorityQueue: false,
        mcqAccessLevel: "full",
        maxEssayWords: 2000,
      },
      features: [
        `${data.essaysPerMonth} Graded Essays / month`,
        `${data.liveCredits} Live Examiner Credits / month`,
        "Cambridge 9708 Diagnostics & Syllabus Rubrics",
      ],
    };

    const savePct =
      data.annualPrice > 0 && data.monthlyPrice > 0
        ? Math.max(0, Math.round((1 - data.annualPrice / (data.monthlyPrice * 12)) * 100))
        : baseTier.savePct ?? 0;
    const annualEquivalentMonthly =
      data.annualPrice > 0 ? Math.round(data.annualPrice / 12) : data.monthlyPrice;

    const updatedTier = {
      ...baseTier,
      id: tierKey,
      name: data.name || baseTier.name,
      tagline: data.tagline || baseTier.tagline,
      monthlyPrice: data.monthlyPrice,
      annualPrice: data.annualPrice,
      annualEquivalentMonthly,
      savePct,
      essaysPerMonth: data.essaysPerMonth,
      liveCredits: data.liveCredits,
      hasExperimentalLabs:
        data.hasExperimentalLabs !== undefined
          ? data.hasExperimentalLabs
          : baseTier.hasExperimentalLabs,
      isPublic: data.isPublic !== undefined ? data.isPublic : baseTier.isPublic ?? true,
      badge: data.badge !== undefined ? data.badge : baseTier.badge,
      restrictions: {
        ...(baseTier.restrictions || {}),
        ...(data.restrictions || {}),
      },
      features: data.features || baseTier.features,
    };

    const nextPricing = {
      ...currentPricing,
      [tierKey]: updatedTier,
    };

    // 1. Primary: Save to definitions table
    try {
      const { data: existing } = await supabaseAdmin
        .from("definitions")
        .select("id")
        .eq("term", "__SYS_PRICING_PLANS__")
        .maybeSingle();

      if (existing?.id) {
        await supabaseAdmin
          .from("definitions")
          .update({
            definition_text: JSON.stringify(nextPricing),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
      } else {
        await supabaseAdmin.from("definitions").insert({
          term: "__SYS_PRICING_PLANS__",
          definition_text: JSON.stringify(nextPricing),
          category: "system_config",
          source_label: "admin_pricing_plans",
        });
      }
    } catch (err) {
      console.warn("Failed saving pricing plans to definitions table:", err);
    }

    // 2. Secondary: site_settings table
    try {
      const { data: row } = await supabaseAdmin
        .from("site_settings")
        .select("value")
        .eq("id", 1)
        .maybeSingle();
      const existingVal = row?.value && typeof row.value === "object" ? row.value : {};
      await supabaseAdmin.from("site_settings").upsert({
        id: 1,
        value: {
          ...existingVal,
          pricing_plans: nextPricing,
        },
        updated_at: new Date().toISOString(),
      });
    } catch {
      /* non-fatal fallback */
    }

    return {
      success: true,
      tier: tierKey,
      updatedTier,
      message: `Successfully saved ${updatedTier.name} (${updatedTier.isPublic ? "Public" : "Private"}). Changes are live.`,
    };
  });

/**
 * Admin-only server function: deletes a custom or unlisted tier.
 */
export const adminDeletePlatformTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tier: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    const isAdmin =
      Boolean((context as any).isAdmin) ||
      isMarginalAdmin({
        userId: context.userId,
        claims: (context as any).claims,
        email: (context as any).email,
      });

    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can delete pricing plans.");
    }

    try {
      const { data: defRow } = await supabaseAdmin
        .from("definitions")
        .select("id, definition_text")
        .eq("term", "__SYS_PRICING_PLANS__")
        .maybeSingle();

      let currentPricing: Record<string, any> = { ...DEFAULT_PRICING_PLANS };
      if (defRow?.definition_text) {
        currentPricing = JSON.parse(defRow.definition_text);
      }

      delete currentPricing[data.tier];

      if (defRow?.id) {
        await supabaseAdmin
          .from("definitions")
          .update({
            definition_text: JSON.stringify(currentPricing),
            updated_at: new Date().toISOString(),
          })
          .eq("id", defRow.id);
      }
      return { success: true, message: `Deleted plan "${data.tier}".` };
    } catch (err: any) {
      throw new Error(`Failed to delete tier: ${err.message}`);
    }
  });

/**
 * Admin-only server function: resets pricing back to hardcoded platform defaults.
 */
export const adminResetPlatformPricing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const isAdmin =
      Boolean((context as any).isAdmin) ||
      isMarginalAdmin({
        userId: context.userId,
        claims: (context as any).claims,
        email: (context as any).email,
      });

    if (!isAdmin) {
      throw new Error("Unauthorized.");
    }

    try {
      await supabaseAdmin.from("definitions").delete().eq("term", "__SYS_PRICING_PLANS__");
      return { success: true, message: "Pricing plans reset to platform defaults." };
    } catch (err: any) {
      throw new Error(`Failed to reset: ${err.message}`);
    }
  });

const AdminManageCreditsSchema = z.object({
  targetUserId: z.string().min(3).max(200).optional(),
  userId: z.string().min(3).max(200).optional(),
  emailOrId: z.string().min(3).max(200).optional(),
  tier: z
    .enum([
      "free",
      "foundation",
      "scholar_plus",
      "pro",
      "mastery",
      "elite",
      "revision_sprint",
      "institutional_scholar",
    ])
    .optional(),
  durationDays: z.number().int().min(0).max(3650).nullable().optional(),
  additionalCredits: z.number().int().optional(),
  bonusLiveCredits: z.number().int().min(0).max(1000).optional(),
  bonusEssays: z.number().int().min(0).max(5000).optional(),
  resetUsageCount: z.boolean().optional(),
});

async function resolveUserIdByEmailOrUuid(identifier: string): Promise<{ userId: string; email?: string }> {
  const clean = identifier.trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean);
  if (isUuid) {
    return { userId: clean };
  }

  const targetEmail = clean.toLowerCase();
  if (!targetEmail.includes("@")) {
    throw new Error("Please enter a valid user email address or UUID.");
  }

  let page = 1;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Auth lookup failed: ${error.message}`);
    const users = data?.users || [];
    const found = users.find((u) => (u.email || "").toLowerCase().trim() === targetEmail);
    if (found) {
      return { userId: found.id, email: found.email ?? targetEmail };
    }
    if (users.length < 200) break;
    page += 1;
  }

  throw new Error(`No registered account found for email "${clean}". Ask the user to sign up first.`);
}

/**
 * Admin-only server function: promotes/revokes user tier by Email or UUID, sets expiry duration,
 * grants bonus Live Examiner credits / essays, or resets cycle quota.
 */
export const adminManageUserCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AdminManageCreditsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const isAdmin =
      Boolean((context as any).isAdmin) ||
      isMarginalAdmin({
        userId: context.userId,
        claims: (context as any).claims,
        email: (context as any).email,
      });

    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can manage user credits.");
    }

    const rawIdentifier = (data.emailOrId || data.targetUserId || data.userId || "").trim();
    if (!rawIdentifier) {
      throw new Error("Please provide a user email or UUID.");
    }

    const resolved = await resolveUserIdByEmailOrUuid(rawIdentifier);
    const liveBonus = data.bonusLiveCredits ?? data.additionalCredits ?? 0;
    const essayBonus = data.bonusEssays ?? 0;

    if (data.tier) {
      const assignRes = await assignUserSubscriptionTier(supabaseAdmin, resolved.userId, data.tier as PlanTier, {
        durationDays: data.durationDays === 0 ? null : data.durationDays ?? 30,
        bonusLiveCredits: liveBonus > 0 ? liveBonus : undefined,
        bonusEssays: essayBonus > 0 ? essayBonus : undefined,
        resetQuota: data.resetUsageCount ?? true,
        grantedBy: (context as any).email || "admin",
        revoked: data.tier === "free",
      });
      if (!assignRes.success) {
        throw new Error(assignRes.message);
      }
    } else if (liveBonus > 0 || essayBonus > 0 || data.resetUsageCount) {
      const { getUserSubscriptionDetails } = await import("./subscription.server");
      const current = await getUserSubscriptionDetails(supabaseAdmin, resolved.userId);
      await assignUserSubscriptionTier(supabaseAdmin, resolved.userId, current.tier, {
        bonusLiveCredits: liveBonus > 0 ? liveBonus : undefined,
        bonusEssays: essayBonus > 0 ? essayBonus : undefined,
        resetQuota: Boolean(data.resetUsageCount),
        grantedBy: (context as any).email || "admin",
      });
    }

    if (liveBonus !== 0) {
      try {
        await supabaseAdmin.from("ai_usage_log").insert({
          user_id: resolved.userId,
          feature: "admin_credit_grant",
          model: `credits_${liveBonus > 0 ? "added" : "deducted"}`,
          prompt_tokens: Math.abs(liveBonus),
          ok: true,
          error_message: `Admin granted ${liveBonus} Live Examiner credits and ${essayBonus} bonus essays`,
        });
      } catch {}
    }

    return {
      success: true,
      userId: resolved.userId,
      email: resolved.email || null,
      message: `${resolved.email || resolved.userId.slice(0, 8)} updated${data.tier ? ` → ${data.tier}` : ""}.`,
    };
  });
