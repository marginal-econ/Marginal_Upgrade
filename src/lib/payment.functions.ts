import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { optionalSupabaseAuth, requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import type { Database } from "@/integrations/supabase/types";
import { isMarginalAdmin, MARGINAL_ADMIN_EMAIL } from "./auth-admin";
import { evaluateCouponServerSide, recordCouponUsageInDb } from "./coupon.functions";
import { DEFAULT_PRICING_PLANS } from "./pricing-plans";
import { assignUserSubscriptionTier, getUserSubscriptionDetails } from "./subscription.server";
import { TIER_LIMITS, type PlanTier } from "./usage-limits";

const ActivateInput = z.object({
  tier: z.string().min(1).max(50),
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
  paymentId: z.string().optional(),
  orderId: z.string().optional(),
  signature: z.string().optional(),
  isSimulation: z.boolean().optional(),
  method: z.enum(["razorpay", "upi_direct", "sandbox"]).optional(),
  utrReference: z.string().optional(),
  couponCode: z.string().optional(),
  fullName: z.string().optional(),
  phoneNumber: z.string().optional(),
  location: z.string().optional(),
  school: z.string().optional(),
});

const UpiSubmissionInput = z.object({
  tier: z.string().min(1).max(50),
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
  amount: z.number().int().min(1),
  utrReference: z.string().min(6).max(50),
  couponCode: z.string().optional(),
  fullName: z.string().optional(),
  phoneNumber: z.string().optional(),
  location: z.string().optional(),
  school: z.string().optional(),
});

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getPlanDisplayName(tier: string): string {
  if (tier === "school_starter") return "Department Starter (50 seats)";
  if (tier === "school_campus") return "Campus Standard (150 seats)";
  if (tier === "school_institution") return "Institution Premium (400 seats)";
  return TIER_LIMITS[tier as PlanTier]?.name || tier;
}

async function resolveUserPaymentMeta(
  userId: string,
  claims?: any,
  contextEmail?: string | null,
): Promise<{
  email: string;
  role: "admin" | "teacher" | "student";
  fullName: string | null;
  school: string | null;
}> {
  let email =
    (typeof contextEmail === "string" ? contextEmail : "") ||
    (typeof claims?.email === "string" ? claims.email : "") ||
    (typeof claims?.user_metadata?.email === "string" ? claims.user_metadata.email : "") ||
    "";
  let fullName: string | null =
    (typeof claims?.user_metadata?.full_name === "string" ? claims.user_metadata.full_name : null) ||
    (typeof claims?.user_metadata?.name === "string" ? claims.user_metadata.name : null);
  let school: string | null =
    typeof claims?.user_metadata?.school === "string" ? claims.user_metadata.school : null;

  let role: "admin" | "teacher" | "student" = isMarginalAdmin({ userId, email, claims })
    ? "admin"
    : claims?.user_metadata?.role === "teacher" || claims?.app_metadata?.role === "teacher"
      ? "teacher"
      : "student";

  try {
    const [profileRes, rolesRes, authUserRes] = await Promise.allSettled([
      supabaseAdmin.from("profiles").select("full_name, school").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
      !email || !fullName ? supabaseAdmin.auth.admin.getUserById(userId) : Promise.resolve(null),
    ]);

    if (profileRes.status === "fulfilled" && profileRes.value?.data) {
      fullName = profileRes.value.data.full_name || fullName;
      school = profileRes.value.data.school || school;
    }

    if (rolesRes.status === "fulfilled" && rolesRes.value?.data) {
      const roleNames = rolesRes.value.data.map((r: any) => r.role);
      if (role !== "admin" && (roleNames.includes("teacher") || roleNames.includes("teacher_pending"))) {
        role = "teacher";
      }
    }

    if (authUserRes.status === "fulfilled" && authUserRes.value && (authUserRes.value as any)?.data?.user) {
      const authUser = (authUserRes.value as any).data.user;
      email = email || authUser.email || "";
      fullName = fullName || authUser.user_metadata?.full_name || authUser.user_metadata?.name || null;
      school = school || authUser.user_metadata?.school || null;
      if (
        role !== "admin" &&
        (authUser.user_metadata?.role === "teacher" || authUser.app_metadata?.role === "teacher")
      ) {
        role = "teacher";
      }
    }
  } catch (err) {
    console.warn("[payment] Failed resolving extra user metadata:", err);
  }

  return { email, role, fullName, school };
}

async function sendMailjetMessages(
  messages: Array<{
    From: { Email: string; Name: string };
    To: Array<{ Email: string; Name?: string }>;
    Subject: string;
    HTMLPart: string;
  }>,
): Promise<void> {
  if (messages.length === 0) return;
  try {
    const { readEnv } = await import("@/server/env");
    const apiKey = readEnv("MAILJET_API_KEY");
    const secretKey = readEnv("MAILJET_SECRET_KEY");
    if (!apiKey || !secretKey) {
      console.warn("[payment] Mailjet credentials not configured; skipping email notification.");
      return;
    }

    const res = await fetch("https://api.mailjet.com/v3.1/send", {
      method: "POST",
      headers: {
        authorization: `Basic ${btoa(`${apiKey}:${secretKey}`)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ Messages: messages }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.warn(`[payment] Mailjet returned HTTP ${res.status}:`, txt);
    }
  } catch (err) {
    console.warn("[payment] Failed to send Mailjet notification:", err);
  }
}

async function getPaymentSenderEmail(): Promise<string> {
  try {
    const { readEnv } = await import("@/server/env");
    return readEnv("MAILJET_SENDER_EMAIL") || MARGINAL_ADMIN_EMAIL;
  } catch {
    return MARGINAL_ADMIN_EMAIL;
  }
}

export async function getActiveMerchantUpiFromStore(): Promise<string> {
  // 1. Primary Store: definitions table (guaranteed active in Supabase)
  try {
    const { data: defRow } = await supabaseAdmin
      .from("definitions")
      .select("definition_text")
      .eq("term", "__SYS_MERCHANT_UPI__")
      .maybeSingle();

    if (defRow?.definition_text && defRow.definition_text.trim()) {
      return defRow.definition_text.trim();
    }
  } catch (err) {
    console.warn("Failed reading merchant UPI from definitions:", err);
  }

  // 2. Secondary Store: site_settings table (if table exists)
  try {
    const { data: settingsRow } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("id", 1)
      .maybeSingle();

    if (
      settingsRow?.value &&
      typeof settingsRow.value === "object" &&
      (settingsRow.value as any).merchant_upi_id
    ) {
      return String((settingsRow.value as any).merchant_upi_id).trim();
    }
  } catch {
    /* fallback */
  }

  // 3. Fallback: Environment variable
  let envUpi: string | undefined;
  try {
    const { readEnv } = await import("@/server/env");
    envUpi = readEnv("MERCHANT_UPI_ID") || readEnv("VITE_MERCHANT_UPI_ID");
  } catch {
    /* server env not loaded yet */
  }
  if (!envUpi && typeof process !== "undefined") {
    envUpi = process.env?.MERCHANT_UPI_ID || process.env?.VITE_MERCHANT_UPI_ID;
  }

  if (envUpi && envUpi.trim()) {
    return envUpi.trim();
  }

  return "8754256082-2@ybl";
}

export async function setActiveMerchantUpiInStore(trimmedUpi: string): Promise<void> {
  // 1. Primary Store: definitions table
  try {
    const { data: existing } = await supabaseAdmin
      .from("definitions")
      .select("id")
      .eq("term", "__SYS_MERCHANT_UPI__")
      .maybeSingle();

    if (existing?.id) {
      const { error: updErr } = await supabaseAdmin
        .from("definitions")
        .update({
          definition_text: trimmedUpi,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (updErr) throw new Error(updErr.message);
    } else {
      const { error: insErr } = await supabaseAdmin.from("definitions").insert({
        term: "__SYS_MERCHANT_UPI__",
        definition_text: trimmedUpi,
        category: "system_config",
        source_label: "admin_upi_setting",
      });
      if (insErr) throw new Error(insErr.message);
    }
  } catch (err) {
    console.error("Critical: Failed saving UPI to definitions table:", err);
    throw new Error(`Failed to persist UPI ID in database: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Secondary Store: site_settings table (for forward compatibility)
  try {
    const { data: row } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("id", 1)
      .maybeSingle();

    const existing = (row?.value as Record<string, any>) || {};
    await supabaseAdmin
      .from("site_settings")
      .upsert({
        id: 1,
        value: {
          ...existing,
          merchant_upi_id: trimmedUpi,
        },
        updated_at: new Date().toISOString(),
      });
  } catch {
    /* non-fatal fallback */
  }
}

export const getPaymentConfig = createServerFn({ method: "GET" })
  .middleware([optionalSupabaseAuth])
  .handler(async ({ context }) => {
    let keyId: string | undefined;
    try {
      const { readEnv } = await import("@/server/env");
      keyId = readEnv("RAZORPAY_KEY_ID") || readEnv("VITE_RAZORPAY_KEY_ID");
    } catch {
      /* ignore */
    }
    if (!keyId && typeof process !== "undefined") {
      keyId = process.env?.RAZORPAY_KEY_ID || process.env?.VITE_RAZORPAY_KEY_ID;
    }
    keyId = keyId || "rzp_test_marginal_placeholder";

    const merchantUpiId = await getActiveMerchantUpiFromStore();

    // Optional Authentication: extract user details if session is active
    let currentTier: PlanTier = "free";
    let pendingRequest: {
      id: string;
      utr: string;
      tier: string;
      amount: number;
      submittedAt: string;
      status: string;
    } | null = null;
    let rejectedRequest: {
      id: string;
      utr: string;
      tier: string;
      amount: number;
      submittedAt: string;
      reason: string;
    } | null = null;

    try {
      const userId = (context as any)?.userId as string | null | undefined;
      const supabase = ((context as any)?.supabase ?? supabaseAdmin) as ReturnType<
        typeof import("@supabase/supabase-js").createClient<Database>
      >;
      const email = (context as any)?.email as string | null | undefined;
      const claims = (context as any)?.claims;

      if (userId) {
        const currentSub = await getUserSubscriptionDetails(supabase, userId, email, claims);
        currentTier = currentSub.tier;

        // Check if this user has an active pending or recently rejected UPI payment request
        const { data: userLogs, error: logsError } = await supabaseAdmin
          .from("definitions")
          .select("id, definition_text, created_at")
          .eq("category", "upi_payment_request")
          .ilike("definition_text", `%"userId":"${userId}"%`)
          .order("created_at", { ascending: false })
          .limit(10);

        if (logsError) {
          console.warn("[getPaymentConfig] Failed querying user UPI requests:", logsError.message);
        }

        if (userLogs && userLogs.length > 0) {
          for (const log of userLogs) {
            if (!log.definition_text) continue;
            try {
              const parsed = JSON.parse(log.definition_text);
              if (parsed.status === "pending" && !pendingRequest) {
                pendingRequest = {
                  id: log.id,
                  utr: parsed.utr,
                  tier: parsed.tier,
                  amount: parsed.amount,
                  submittedAt: parsed.submittedAt || log.created_at,
                  status: "pending",
                };
                break;
              }
              if (parsed.status === "rejected" && !rejectedRequest && !pendingRequest && currentTier === "free") {
                rejectedRequest = {
                  id: log.id,
                  utr: parsed.utr,
                  tier: parsed.tier,
                  amount: parsed.amount,
                  submittedAt: parsed.submittedAt || log.created_at,
                  reason: parsed.rejectionReason || "UTR reference could not be matched in bank credits.",
                };
                break;
              }
              if (parsed.status === "approved") {
                break;
              }
            } catch {
              /* ignore parse error */
            }
          }
        }
      }
    } catch (err) {
      console.warn("[getPaymentConfig] Optional auth lookup warning:", err);
    }

    return {
      keyId,
      merchantUpiId,
      isTestMode: keyId.startsWith("rzp_test_") || keyId.includes("placeholder"),
      currentTier,
      tierDetails: TIER_LIMITS,
      pendingRequest,
      rejectedRequest,
    };
  });

/**
 * Submits a direct UPI transaction reference (UTR / Transaction ID) for administrator verification.
 * Accepts standard 12-digit UTRs as well as alphanumeric UPI/bank reference IDs (8-40 chars).
 */
export const submitUpiPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => UpiSubmissionInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const cleanUtr = data.utrReference
      .trim()
      .replace(/^#/, "")
      .replace(/[^A-Za-z0-9_-]/g, "")
      .toUpperCase();

    // 1. Validate format (12-digit UTR or alphanumeric 8-40 char UPI/Bank Transaction ID)
    if (!/^[A-Z0-9_-]{8,40}$/.test(cleanUtr)) {
      throw new Error(
        "Invalid UPI reference: Please enter the 12-digit UTR or Transaction ID (8–40 letters/digits) from your GPay, PhonePe, or Paytm receipt.",
      );
    }

    // 2. Prevent duplicate UTR usage across accounts
    const utrTerm = `__UPI_REQ_${cleanUtr}`;
    const { data: duplicate, error: dupErr } = await supabaseAdmin
      .from("definitions")
      .select("id, definition_text")
      .eq("term", utrTerm)
      .maybeSingle();

    if (dupErr) {
      console.error("[submitUpiPaymentRequest] Duplicate lookup error:", dupErr);
      throw new Error(`Could not verify UPI reference uniqueness: ${dupErr.message}`);
    }

    if (duplicate?.id) {
      let existingUserId = "";
      let existingStatus = "";
      try {
        const parsed = JSON.parse(duplicate.definition_text || "{}");
        existingUserId = parsed.userId || "";
        existingStatus = parsed.status || "";
      } catch {}
      if (existingUserId === userId && existingStatus === "pending") {
        throw new Error(
          `Reference #${cleanUtr} is already submitted and waiting for administrator verification.`,
        );
      }
      throw new Error(
        "This UPI reference / Transaction ID has already been submitted for verification. If you need assistance, please contact marginal.econ.ai@gmail.com.",
      );
    }

    // 3. Resolve full payer identity, email, and role (Teacher vs Student)
    const userMeta = await resolveUserPaymentMeta(
      userId,
      (context as any).claims,
      (context as any).email,
    );

    const resolvedFullName = data.fullName?.trim() || userMeta.fullName || null;
    const resolvedSchool = data.school?.trim() || userMeta.school || null;
    const resolvedPhone = data.phoneNumber?.trim() || null;
    const resolvedLocation = data.location?.trim() || null;

    const payload = {
      utr: cleanUtr,
      tier: data.tier,
      amount: data.amount,
      billingCycle: data.billingCycle,
      couponCode: data.couponCode ? data.couponCode.trim().toUpperCase() : null,
      userId,
      userEmail: userMeta.email,
      userRole: userMeta.role,
      fullName: resolvedFullName,
      phoneNumber: resolvedPhone,
      location: resolvedLocation,
      school: resolvedSchool,
      status: "pending",
      submittedAt: new Date().toISOString(),
    };

    try {
      if (resolvedFullName || resolvedSchool) {
        await supabaseAdmin
          .from("profiles")
          .update({
            ...(resolvedFullName ? { full_name: resolvedFullName } : {}),
            ...(resolvedSchool ? { school: resolvedSchool } : {}),
          })
          .eq("id", userId);
      }
    } catch {
      /* ignore profile sync errors */
    }

    const { error: insertError } = await supabaseAdmin.from("definitions").insert({
      term: utrTerm,
      definition_text: JSON.stringify(payload),
      category: "upi_payment_request",
      source_label: cleanUtr,
    });

    if (insertError) {
      console.error("[submitUpiPaymentRequest] Failed inserting payment request:", insertError);
      throw new Error(
        `Could not record payment submission: ${insertError.message}. Please screenshot your receipt and email marginal.econ.ai@gmail.com.`,
      );
    }

    const planName = getPlanDisplayName(data.tier);

    // 4. Write audit trail to ai_usage_log
    try {
      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "upi_payment_submitted",
        model: `tier_${data.tier}`,
        ok: true,
        error_message: `UTR #${cleanUtr} | ${userMeta.role.toUpperCase()} | ${userMeta.email || userId} | ₹${data.amount} (${data.billingCycle})`,
      });
    } catch {
      /* non-fatal audit log */
    }

    // 5. Email Administrator immediately + send confirmation receipt to payer
    try {
      const sender = await getPaymentSenderEmail();
      const payerLabel = resolvedFullName || userMeta.email || `User ${userId.slice(0, 8)}`;
      const roleLabel =
        userMeta.role === "teacher" ? "Teacher / Educator" : userMeta.role === "admin" ? "Admin" : "Student";

      const mailMessages: Parameters<typeof sendMailjetMessages>[0] = [
        {
          From: { Email: sender, Name: "Marginal Payment Alerts" },
          To: [{ Email: MARGINAL_ADMIN_EMAIL, Name: "Marginal Admin" }],
          Subject: `[UPI Payment Pending] ₹${data.amount} · ${planName} · ${payerLabel} (${roleLabel})`,
          HTMLPart: `
            <div style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
              <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
                <h2 style="margin-top:0;color:#059669">New UPI Payment Verification Request</h2>
                <p>A <strong>${escapeHtml(roleLabel)}</strong> just submitted a UPI transaction reference for verification.</p>
                <table style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0">
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Amount:</strong></td><td style="padding:6px 0"><strong>₹${data.amount}</strong> (${escapeHtml(data.billingCycle)})</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Plan:</strong></td><td style="padding:6px 0">${escapeHtml(planName)}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>UTR / Ref:</strong></td><td style="padding:6px 0"><code style="background:#f1f5f9;padding:3px 6px;border-radius:4px;font-weight:bold">${escapeHtml(cleanUtr)}</code></td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Name:</strong></td><td style="padding:6px 0">${escapeHtml(resolvedFullName || "Not provided")}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Email:</strong></td><td style="padding:6px 0">${escapeHtml(userMeta.email || "Not provided")}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Role:</strong></td><td style="padding:6px 0">${escapeHtml(roleLabel)}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>School:</strong></td><td style="padding:6px 0">${escapeHtml(resolvedSchool || "Not provided")}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Phone:</strong></td><td style="padding:6px 0">${escapeHtml(resolvedPhone || "Not provided")}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b"><strong>Location:</strong></td><td style="padding:6px 0">${escapeHtml(resolvedLocation || "Not provided")}</td></tr>
                </table>
                <div style="margin-top:20px">
                  <a href="https://marginal-econ.com/admin?tab=payments" style="background:#059669;color:#ffffff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Open UPI Payments Desk &rarr;</a>
                </div>
              </div>
            </div>
          `,
        },
      ];

      if (userMeta.email && userMeta.email.includes("@")) {
        mailMessages.push({
          From: { Email: sender, Name: "Marginal Billing" },
          To: [{ Email: userMeta.email, Name: resolvedFullName || userMeta.email }],
          Subject: `Payment Reference Received (#${cleanUtr}) — Marginal Economics`,
          HTMLPart: `
            <div style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
              <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
                <h2 style="margin-top:0;color:#4f46e5">UPI Reference Submitted</h2>
                <p>Hi ${escapeHtml(resolvedFullName || "there")},</p>
                <p>We received your UPI payment reference <strong>#${escapeHtml(cleanUtr)}</strong> for <strong>${escapeHtml(planName)}</strong> (₹${data.amount}, ${escapeHtml(data.billingCycle)}).</p>
                <p>Our team is verifying this reference against our bank statement and will activate your plan shortly. You will receive a confirmation email as soon as your upgrade is active.</p>
                <p style="font-size:12px;color:#64748b;margin-top:20px">Questions? Reply to <a href="mailto:${MARGINAL_ADMIN_EMAIL}">${MARGINAL_ADMIN_EMAIL}</a>.</p>
              </div>
            </div>
          `,
        });
      }

      await sendMailjetMessages(mailMessages);
    } catch {
      /* email dispatch is non-fatal */
    }

    return {
      success: true,
      pending: true,
      utr: cleanUtr,
      tier: data.tier,
      tierName: planName,
      message: `Your payment reference (#${cleanUtr}) for the ${planName} plan has been submitted! Our team has been notified and will verify and activate it shortly.`,
    };
  });

async function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${orderId}|${paymentId}`));
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return computedHex.toLowerCase() === signature.trim().toLowerCase();
}

/**
 * Hardened subscription activation:
 *   - Admin test bypass (`isMarginalAdmin`)
 *   - Server-verified 100%-off voucher/coupon code
 *   - Cryptographically verified Razorpay HMAC signature (`RAZORPAY_KEY_SECRET`)
 * Rejects unverified client `isSimulation` / placeholder requests from non-admins!
 */
export const activateSubscriptionTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ActivateInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const isAdmin = isMarginalAdmin({
      userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });

    const isSchoolTier = data.tier.startsWith("school_");
    const mappedTier: PlanTier = isSchoolTier
      ? "elite"
      : data.tier in TIER_LIMITS && data.tier !== "free"
        ? (data.tier as PlanTier)
        : "pro";

    let livePlans: Record<string, any> = { ...DEFAULT_PRICING_PLANS };
    try {
      const { data: defRow } = await supabaseAdmin
        .from("definitions")
        .select("definition_text")
        .eq("term", "__SYS_PRICING_PLANS__")
        .maybeSingle();
      if (defRow?.definition_text) {
        const parsed = JSON.parse(defRow.definition_text);
        if (parsed && typeof parsed === "object") {
          livePlans = { ...livePlans, ...parsed };
        }
      }
    } catch {}

    const planConfig = livePlans[data.tier] ?? livePlans[mappedTier] ?? (DEFAULT_PRICING_PLANS as any)[mappedTier];
    const baseAmount =
      data.billingCycle === "annual"
        ? planConfig?.annualPrice ?? 4990
        : planConfig?.monthlyPrice ?? 499;

    // Authorization check: ONLY Admin, 100%-verified coupon grant, or valid Razorpay HMAC signature!
    let verifiedBy: "admin_grant" | "coupon_100" | "razorpay_hmac" | null = null;

    if (isAdmin && data.isSimulation) {
      verifiedBy = "admin_grant";
    } else if (data.couponCode && data.couponCode.trim()) {
      const couponRes = await evaluateCouponServerSide(data.couponCode, data.tier, baseAmount);
      if (couponRes.isFreeGrant) {
        verifiedBy = "coupon_100";
      }
    }

    if (!verifiedBy && data.paymentId && data.orderId && data.signature) {
      let rzpSecret: string | undefined;
      try {
        const { readEnv } = await import("@/server/env");
        rzpSecret = readEnv("RAZORPAY_KEY_SECRET");
      } catch {}
      if (!rzpSecret && typeof process !== "undefined") {
        rzpSecret = process.env?.RAZORPAY_KEY_SECRET;
      }
      if (
        rzpSecret &&
        (await verifyRazorpaySignature(data.orderId, data.paymentId, data.signature, rzpSecret))
      ) {
        verifiedBy = "razorpay_hmac";
      }
    }

    if (!verifiedBy) {
      throw new Error(
        "Direct activation requires a verified 100% access voucher, verified card payment signature, or Direct UPI UTR approval by the administrator.",
      );
    }

    // Sync profile details if provided
    try {
      if (data.fullName || data.school) {
        await supabaseAdmin
          .from("profiles")
          .update({
            ...(data.fullName ? { full_name: data.fullName } : {}),
            ...(data.school ? { school: data.school } : {}),
          })
          .eq("id", userId);
      }
    } catch {
      /* ignore profile sync errors */
    }

    // Log the transaction attempt
    try {
      const contactInfo = `[Cust: ${data.fullName || "N/A"} | Ph: ${data.phoneNumber || "N/A"} | Loc: ${data.location || "N/A"} | Sch: ${data.school || "N/A"}]`;
      const errorMsg =
        verifiedBy === "coupon_100"
          ? `Activated via 100% voucher (${data.couponCode}) ${contactInfo}`
          : verifiedBy === "admin_grant"
            ? `Admin test activation ${contactInfo}`
            : `Razorpay verified payment ID: ${data.paymentId} ${contactInfo}`;

      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "payment_activation",
        model: `tier_${data.tier}`,
        ok: true,
        error_message: errorMsg,
      });
    } catch {
      /* logging failure is non-fatal */
    }

    const durationDays = data.billingCycle === "annual" ? 365 : 30;
    const result = await assignUserSubscriptionTier(supabaseAdmin, userId, mappedTier, {
      durationDays,
      grantedBy: verifiedBy,
      resetQuota: true,
    });
    if (!result.success) {
      throw new Error(result.message);
    }

    if (data.couponCode) {
      await recordCouponUsageInDb(data.couponCode);
    }

    const limits = TIER_LIMITS[mappedTier];
    const planName =
      data.tier === "school_starter"
        ? "School Department Starter (50 seats)"
        : data.tier === "school_campus"
        ? "School Campus Standard (150 seats)"
        : data.tier === "school_institution"
        ? "School Institution Premium (400 seats)"
        : limits.name;

    return {
      success: true,
      tier: data.tier,
      tierName: planName,
      expiresAt: result.expiresAt ?? null,
      liveExaminerCredits: limits.liveExaminerCredits,
      maxEssays: limits.maxEssaysPerMonth,
      message: `Congratulations! Your ${planName} is now active${result.expiresAt ? ` until ${new Date(result.expiresAt).toLocaleDateString()}` : ""}.`,
    };
  });

/* ── Admin Management Functions ────────────────────────────────────────── */

/**
 * Lists all incoming UPI payment verification requests for Admin review.
 */
export const listUpiPaymentRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const isAdmin = isMarginalAdmin({
      userId: context.userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });
    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can review payment approvals.");
    }

    const { data: rows, error } = await supabaseAdmin
      .from("definitions")
      .select("id, term, definition_text, created_at, updated_at")
      .eq("category", "upi_payment_request")
      .order("created_at", { ascending: false })
      .limit(250);

    if (error) {
      throw new Error(error.message);
    }

    // Map rows to clean typed request objects
    const requests = (rows || []).map((row) => {
      let parsed: any = {};
      try {
        if (row.definition_text) {
          parsed = JSON.parse(row.definition_text);
        }
      } catch {
        parsed = { utr: row.term.replace("__UPI_REQ_", ""), status: "pending" };
      }

      return {
        id: row.id,
        userId: parsed.userId || "",
        userEmail: parsed.userEmail || "User (" + (parsed.userId?.slice(0, 8) || "") + ")",
        userRole: (parsed.userRole || "student") as "student" | "teacher" | "admin",
        fullName: parsed.fullName || null,
        phoneNumber: parsed.phoneNumber || null,
        school: parsed.school || null,
        location: parsed.location || null,
        billingCycle: parsed.billingCycle || "monthly",
        tier: (parsed.tier || "foundation") as PlanTier,
        amount: parsed.amount || (parsed.tier === "foundation" ? 299 : parsed.tier === "pro" ? 499 : 599),
        utr: parsed.utr || row.term.replace("__UPI_REQ_", ""),
        status: (parsed.status || "pending") as "pending" | "approved" | "rejected",
        submittedAt: parsed.submittedAt || row.created_at,
        reviewedAt: parsed.reviewedAt,
        reviewedBy: parsed.reviewedBy,
        rejectionReason: parsed.rejectionReason,
        couponCode: parsed.couponCode || null,
      };
    });

    return { requests };
  });

/**
 * Admin action: approves a student's UPI payment, unlocks their tier, and grants credits.
 */
export const approveUpiPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        logId: z.string(),
        userId: z.string(),
        tier: z.string().min(1).max(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = isMarginalAdmin({
      userId: context.userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });
    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can approve payments.");
    }

    // 1. Read log record first to check billing cycle (monthly = 30d, annual = 365d)
    const { data: row, error: readErr } = await supabaseAdmin
      .from("definitions")
      .select("id, definition_text")
      .eq("id", data.logId)
      .maybeSingle();

    if (readErr) {
      throw new Error(`Failed to load payment request: ${readErr.message}`);
    }
    if (!row?.id) {
      throw new Error("Payment request record could not be found.");
    }

    let parsed: any = {};
    try {
      if (row.definition_text) parsed = JSON.parse(row.definition_text);
    } catch {}

    const durationDays = parsed?.billingCycle === "annual" ? 365 : 30;

    // 2. Upgrade user tier and assign timed expiry + credits
    const isSchoolTier = data.tier.startsWith("school_");
    const mappedTier: PlanTier = isSchoolTier
      ? "elite"
      : data.tier in TIER_LIMITS && data.tier !== "free"
        ? (data.tier as PlanTier)
        : "pro";

    const result = await assignUserSubscriptionTier(supabaseAdmin, data.userId, mappedTier, {
      durationDays,
      grantedBy: "admin_upi_approval",
      resetQuota: true,
    });
    if (!result.success) {
      throw new Error(result.message);
    }

    const updatedPayload = {
      ...parsed,
      status: "approved",
      expiresAt: result.expiresAt ?? null,
      reviewedAt: new Date().toISOString(),
      reviewedBy: "Marginal Admin",
    };

    const { error: updErr } = await supabaseAdmin
      .from("definitions")
      .update({
        definition_text: JSON.stringify(updatedPayload),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    if (updErr) {
      throw new Error(`Subscription upgraded, but failed updating payment log status: ${updErr.message}`);
    }

    if (parsed.couponCode) {
      await recordCouponUsageInDb(parsed.couponCode);
    }

    // 3. Log approval to ai_usage_log
    try {
      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: data.userId,
        feature: "payment_activation",
        model: `tier_${data.tier}`,
        ok: true,
        error_message: `Admin verified & approved UPI UTR #${parsed.utr || ""} (${mappedTier}, ${durationDays} days)`,
      });
    } catch {
      /* non-fatal audit log */
    }

    // 4. Send activation confirmation email to the user
    const limits = TIER_LIMITS[mappedTier];
    try {
      const userMeta = await resolveUserPaymentMeta(data.userId, null, parsed.userEmail);
      const targetEmail = parsed.userEmail || userMeta.email;
      if (targetEmail && targetEmail.includes("@")) {
        const sender = await getPaymentSenderEmail();
        const planName = getPlanDisplayName(data.tier);
        await sendMailjetMessages([
          {
            From: { Email: sender, Name: "Marginal Billing" },
            To: [{ Email: targetEmail, Name: parsed.fullName || userMeta.fullName || targetEmail }],
            Subject: `Payment Verified — ${planName} is Now Active!`,
            HTMLPart: `
              <div style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
                <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
                  <h2 style="margin-top:0;color:#059669">Payment Verified &amp; Plan Unlocked</h2>
                  <p>Hi ${escapeHtml(parsed.fullName || userMeta.fullName || "there")},</p>
                  <p>Your UPI payment (Ref: <strong>#${escapeHtml(parsed.utr || "")}</strong>) has been verified! Your <strong>${escapeHtml(planName)}</strong> subscription is now active${result.expiresAt ? ` until <strong>${new Date(result.expiresAt).toLocaleDateString()}</strong>` : ""}.</p>
                  <ul style="line-height:1.7;font-size:13px">
                    <li><strong>Graded Essays:</strong> ${limits.maxEssaysPerMonth > 1000 ? "Unlimited" : `${limits.maxEssaysPerMonth} / month`}</li>
                    <li><strong>Live Examiner Credits:</strong> ${limits.liveExaminerCredits} credits unlocked</li>
                  </ul>
                  <div style="margin-top:20px">
                    <a href="https://marginal-econ.com/dashboard" style="background:#059669;color:#ffffff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Open Marginal Dashboard &rarr;</a>
                  </div>
                </div>
              </div>
            `,
          },
        ]);
      }
    } catch {
      /* non-fatal email */
    }

    return {
      success: true,
      message: `Payment verified! User upgraded to ${limits.name} (${limits.liveExaminerCredits} Live Examiner credits unlocked, valid ${durationDays} days).`,
    };
  });

/**
 * Admin action: rejects a fraudulent or invalid UPI submission.
 */
export const rejectUpiPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        logId: z.string(),
        reason: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = isMarginalAdmin({
      userId: context.userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });
    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can reject payments.");
    }

    const { data: row, error: readErr } = await supabaseAdmin
      .from("definitions")
      .select("id, definition_text")
      .eq("id", data.logId)
      .maybeSingle();

    if (readErr) {
      throw new Error(`Failed to load payment request: ${readErr.message}`);
    }
    if (!row?.id) {
      throw new Error("Payment request record could not be found.");
    }

    let parsed: any = {};
    try {
      if (row.definition_text) parsed = JSON.parse(row.definition_text);
    } catch {}

    const rejectionReason = data.reason || "UTR reference not found in bank statement.";
    const updatedPayload = {
      ...parsed,
      status: "rejected",
      reviewedAt: new Date().toISOString(),
      reviewedBy: "Marginal Admin",
      rejectionReason,
    };

    const { error: updErr } = await supabaseAdmin
      .from("definitions")
      .update({
        definition_text: JSON.stringify(updatedPayload),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    if (updErr) {
      throw new Error(`Failed updating payment status: ${updErr.message}`);
    }

    try {
      const targetEmail = parsed.userEmail;
      if (targetEmail && targetEmail.includes("@")) {
        const sender = await getPaymentSenderEmail();
        await sendMailjetMessages([
          {
            From: { Email: sender, Name: "Marginal Billing" },
            To: [{ Email: targetEmail, Name: parsed.fullName || targetEmail }],
            Subject: `UPI Payment Verification Update (#${parsed.utr || ""}) — Marginal Economics`,
            HTMLPart: `
              <div style="font-family:sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
                <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
                  <h2 style="margin-top:0;color:#dc2626">Payment Reference Could Not Be Matched</h2>
                  <p>Hi ${escapeHtml(parsed.fullName || "there")},</p>
                  <p>We could not match your UPI reference <strong>#${escapeHtml(parsed.utr || "")}</strong> against our bank statement yet.</p>
                  <p><strong>Reason:</strong> ${escapeHtml(rejectionReason)}</p>
                  <p>If your payment succeeded, please double-check your 12-digit UTR / Transaction ID and resubmit on <a href="https://marginal-econ.com/payment">the payment page</a>, or reply to <a href="mailto:${MARGINAL_ADMIN_EMAIL}">${MARGINAL_ADMIN_EMAIL}</a> with a screenshot of your receipt.</p>
                </div>
              </div>
            `,
          },
        ]);
      }
    } catch {
      /* non-fatal email */
    }

    return {
      success: true,
      message: "Payment submission rejected and logged.",
    };
  });

/**
 * Admin action: revokes an approved subscription if a dispute occurs or bank payment bounced.
 */
export const revokeUpiPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        logId: z.string(),
        userId: z.string(),
        reason: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = isMarginalAdmin({
      userId: context.userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });
    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can revoke payments.");
    }

    // Reset user to free tier cleanly with explicit revocation
    await assignUserSubscriptionTier(supabaseAdmin, data.userId, "free", {
      revoked: true,
      grantedBy: "admin_revoke",
    });

    const { data: row } = await supabaseAdmin
      .from("definitions")
      .select("id, definition_text")
      .eq("id", data.logId)
      .maybeSingle();

    let parsed: any = {};
    try {
      if (row?.definition_text) parsed = JSON.parse(row.definition_text);
    } catch {}

    const updatedPayload = {
      ...parsed,
      status: "rejected",
      revokedAt: new Date().toISOString(),
      rejectionReason: data.reason || "Subscription access revoked by administrator.",
    };

    if (row?.id) {
      const { error: updErr } = await supabaseAdmin
        .from("definitions")
        .update({
          definition_text: JSON.stringify(updatedPayload),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updErr) {
        throw new Error(`Subscription revoked, but failed updating payment log: ${updErr.message}`);
      }
    }

    return {
      success: true,
      message: "User plan revoked and reset to Free tier.",
    };
  });

/**
 * Admin action: updates the active Merchant UPI ID dynamically.
 * Persists immediately and reflects across all pages in real time.
 */
export const updateMerchantUpiConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ upiId: z.string().min(3).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = isMarginalAdmin({
      userId: context.userId,
      claims: (context as any).claims,
      email: (context as any).email,
    });
    if (!isAdmin) {
      throw new Error("Unauthorized: Only the platform administrator can update merchant UPI.");
    }

    const trimmedUpi = data.upiId.trim();

    // Persist to database definitions and site_settings
    await setActiveMerchantUpiInStore(trimmedUpi);

    return {
      success: true,
      merchantUpiId: trimmedUpi,
      message: `Merchant UPI handle updated to ${trimmedUpi}! Reflecting live across the platform.`,
    };
  });
