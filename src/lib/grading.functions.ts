import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { essayLimitMessage, FREE_ESSAY_LIMIT_MESSAGE } from "@/lib/usage-limits";

const GradeInput = z.object({
  question: z.string().trim().min(10, "Paste the exam question.").max(2000),
  essayText: z.string().trim().min(40, "That essay is too short to mark.").max(40_000),
  // Ceiling of 20, not 30 — no 9708 question is worth more than 20 marks
  // (matches essay.functions.ts's generator validator and grade.tsx's
  // dropdown, which only ever offers 8/12/20).
  maxMark: z.number().int().min(4).max(20),
  essayType: z.string().optional(),
  essayId: z.string().uuid().nullable().optional(),
  auditPass: z.boolean().optional(),
  /**
   * A [DIAGRAM: ...] tag describing a diagram the student referenced for a
   * typed (non-handwritten) essay — either picked from the diagram library
   * or generated from a pasted image URL. Appended to the graded text so it
   * gets the same credit a scanned script's hand-drawn diagram would.
   */
  // Up to a few diagrams can be attached to one essay (e.g. a
  // supply/demand diagram AND a PPC diagram), each contributing its own
  // [DIAGRAM: ...] tag joined together — 1000 chars only fit one, so this
  // is sized for several without inviting arbitrary essay-length input.
  diagramReference: z.string().trim().max(4000).optional(),
  /**
   * Screenshot(s) of the relevant mark scheme page, pasted straight into the
   * grader or Live Examiner (see mark-scheme-screenshot.tsx). Sent to the
   * examiner as an actual image (vision), not just text — on top of, not
   * instead of, the retrieval-grounded knowledge base context.
   */
  markSchemeImageDataUrls: z.array(z.string().trim().startsWith("data:image/")).max(4).optional(),
});

/**
 * Mark an essay and persist it as a new version of the same essay thread, so a
 * student can rewrite and watch the mark move rather than losing the history.
 */
export const gradeEssaySubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GradeInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Fast pre-flight check: reject non-economics questions before consuming quota or incurring AI cost
    const { validateEconomicsSyllabus } = await import("./examiner/syllabus-guard.server");
    await validateEconomicsSyllabus(data.question, data.essayText);

    // Tier-aware quota & engine selection:
    //   - Admin & Paid subscribers run V10-Frontier (9-channel max panel) within their monthly plan quota
    //   - Free Community Edition runs V10-Lite (5-channel panel) with unlimited grading
    const { getUserSubscriptionDetails } = await import("./subscription.server");
    const sub = await getUserSubscriptionDetails(supabase, userId, (context as any).email, (context as any).claims);
    if (!sub.canGradeEssay) {
      const { FREE_ESSAY_LIMIT_MESSAGE, TEACHER_FREE_ESSAY_LIMIT_MESSAGE } = await import("./usage-limits");
      if (sub.isTeacher && !sub.isPaid) {
        throw new Error(TEACHER_FREE_ESSAY_LIMIT_MESSAGE);
      }
      if (!sub.isPaid) {
        throw new Error(FREE_ESSAY_LIMIT_MESSAGE);
      }
      throw new Error(
        `Monthly essay quota reached (${sub.essaysLimit} essays on your ${sub.tierName} plan). Upgrade or contact support to add bonus essays.`,
      );
    }

    // Optional daily cap reservation in database (if RPC installed)
    try {
      const { data: reservation, error: reserveError } = await supabase.rpc("reserve_essay_grading");
      if (!reserveError && reservation && !(reservation as { allowed?: boolean }).allowed) {
        const { essayLimitMessage } = await import("./usage-limits");
        // In unlimited mode, do not block grading
      }
    } catch (err) {
      const { DAILY_LIMIT_PREFIX } = await import("./usage-limits");
      if (err instanceof Error && err.message.startsWith(DAILY_LIMIT_PREFIX)) {
        throw err;
      }
      // RPC not present in schema cache; the authoritative tier quota check above governs
    }

    const { gradeEssay } = await import("./examiner/grade.server");
    const { defaultSplitForMaxMark } = await import("./examiner/config");

    const split = defaultSplitForMaxMark(data.maxMark, data.essayType, data.question);

    // Sanitize, deduplicate, and cap diagram tags (max 1 on 8m/12m; max 2 on 20m)
    // so corrupted/nested `[DIAGRAM: ...]` or `[DIAGRAM: none ...]` tags NEVER pollute prose or word count.
    const {
      capAndDeduplicateDiagramTags,
      extractDiagramReferences,
      stripEmptyAndBrokenDiagramTags,
    } = await import("./diagram-detection");
    const maxAllowedDiagrams = data.maxMark >= 20 ? 2 : 1;

    let preparedEssayText = stripEmptyAndBrokenDiagramTags(data.essayText);
    const inText = extractDiagramReferences(preparedEssayText);

    // Replace inline `(Diagram: ...)` shorthand with clean structured tags (up to maxAllowedDiagrams)
    let inlineUsed = 0;
    for (const rep of inText.inlineReplacements) {
      if (inlineUsed >= maxAllowedDiagrams) {
        // Strip excess redundant diagram tags beyond the tariff cap
        if (rep.matchText !== rep.tag) {
          preparedEssayText = preparedEssayText.replace(rep.matchText, "");
        }
        continue;
      }
      inlineUsed += 1;
      if (rep.matchText !== rep.tag && !preparedEssayText.includes(rep.tag)) {
        preparedEssayText = preparedEssayText.replace(rep.matchText, `\n\n${rep.tag}\n\n`);
      }
    }

    const extraAttachedRaw = data.diagramReference
      ? stripEmptyAndBrokenDiagramTags(data.diagramReference)
          .split(/\n\s*\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const allValidTags = capAndDeduplicateDiagramTags(
      [...inText.detectedTags, ...extraAttachedRaw],
      maxAllowedDiagrams,
    );

    // Only append tags that are NOT already present inline in preparedEssayText (zero duplication!)
    const missingFromBody = allValidTags.filter((tag) => !preparedEssayText.includes(tag));
    const gradedText =
      missingFromBody.length > 0
        ? `${preparedEssayText.trim()}\n\n${missingFromBody.join("\n\n")}`
        : preparedEssayText.trim();

    // Route Paid & Admin users to V10-Frontier (9-channel max panel); Free tier runs V10-Lite (5-channel panel)
    const useFrontier = Boolean(sub.isAdmin || sub.isPaid);
    const isLiteTier = !useFrontier;
    const pipelineTier: "lite" | "frontier" = useFrontier ? "frontier" : "lite";

    let outcome;
    try {
      outcome = await gradeEssay(supabaseAdmin || supabase, {
        question: data.question,
        essayText: gradedText,
        maxMark: data.maxMark,
        split,
        essayType: data.essayType,
        auditPass: data.auditPass,
        markSchemeImageDataUrls: data.markSchemeImageDataUrls,
        pipelineTier,
        isBudgetTier: isLiteTier,
        userId,
        skipSyllabusPreflight: true,
      });
    } catch (error) {
      // The grading never happened, so it shouldn't use up today's allowance.
      try {
        await supabase.rpc("refund_essay_grading");
      } catch {
        /* best-effort */
      }
      const failurePayload = JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
        question: data.question,
        essayText: data.essayText,
        maxMark: data.maxMark,
        diagramReference: data.diagramReference ?? null,
        pipelineTier,
        failedAt: new Date().toISOString(),
      });
      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "grade_essay_failed",
        model: `marginal-v10-${pipelineTier}`,
        ok: false,
        error_message: failurePayload,
      });
      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "grade_essay",
        model: `marginal-v10-${pipelineTier}`,
        ok: false,
        error_message: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }

    // Reuse the existing essay thread on a rewrite ONLY when it belongs to this user
    // AND has the exact same max_mark tariff. Switching tariff (e.g. 8M -> 12M) for the
    // same question must open a new thread so versions never corrupt an essay's denominator.
    let targetEssayId: string | null = data.essayId ?? null;
    if (targetEssayId) {
      const { data: existingEssay } = await supabase
        .from("essays")
        .select("id, max_mark")
        .eq("id", targetEssayId)
        .eq("user_id", userId)
        .maybeSingle();

      if (!existingEssay || Number(existingEssay.max_mark) !== Number(data.maxMark)) {
        targetEssayId = null;
      }
    }

    const { grading } = outcome;

    // Final persistence invariant: never store a total_mark or max_mark outside data.maxMark.
    const safeMaxMark = data.maxMark;
    const safeTotalMark = Math.max(0, Math.min(safeMaxMark, Math.round(Number(grading.total_mark) || 0)));
    const safeGrading =
      grading.max_mark === safeMaxMark && grading.total_mark === safeTotalMark
        ? grading
        : {
            ...grading,
            max_mark: safeMaxMark,
            total_mark: safeTotalMark,
          };

    // Clean up any live drafting telemetry now that essay has been graded
    try {
      await supabaseAdmin
        .from("ai_usage_log")
        .delete()
        .eq("user_id", userId)
        .eq("feature", "LIVE_DRAFT_GRADE");
    } catch {}

    // Reuse the verified matching essay thread on a rewrite; otherwise open a new one.
    let essayId = targetEssayId;
    if (essayId) {
      await supabase
        .from("essays")
        .update({ latest_mark: safeGrading.total_mark, updated_at: new Date().toISOString() })
        .eq("id", essayId)
        .eq("user_id", userId);
    } else {
      const { data: essay, error } = await supabase
        .from("essays")
        .insert({
          user_id: userId,
          question: data.question,
          max_mark: safeMaxMark,
          latest_mark: safeGrading.total_mark,
        })
        .select("id")
        .single();
      if (error || !essay) throw new Error(error?.message ?? "Could not save this essay.");
      essayId = essay.id;
    }

    const { data: latestVersionRow } = await supabase
      .from("essay_versions")
      .select("version")
      .eq("essay_id", essayId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latestVersionRow?.version ?? 0) + 1;

    const { data: version, error: versionError } = await supabase
      .from("essay_versions")
      .insert({
        essay_id: essayId,
        user_id: userId,
        version: nextVersion,
        essay_text: gradedText,
        grading: safeGrading as unknown as never,
        total_mark: safeGrading.total_mark,
        ao1_awarded: safeGrading.ao_breakdown.knowledge.awarded,
        ao2_awarded: safeGrading.ao_breakdown.analysis.awarded,
        ao3_awarded: safeGrading.ao_breakdown.evaluation.awarded,
        confidence: safeGrading.confidence,
        audited: safeGrading.audited,
        sources: safeGrading.sources as unknown as never,
        model: outcome.model,
      })
      .select("id, version")
      .single();

    if (versionError) throw new Error(versionError.message);

    await supabaseAdmin.from("ai_usage_log").insert({
      user_id: userId,
      feature: "grade_essay",
      model: outcome.model || `marginal-v10-${pipelineTier}`,
      prompt_tokens: outcome.promptTokens,
      completion_tokens: outcome.completionTokens,
      latency_ms: outcome.latencyMs,
      ok: true,
    });

    try {
      const todayDateStr = new Date().toISOString().slice(0, 10);
      const { data: curDfu } = await supabaseAdmin
        .from("daily_feature_usage")
        .select("uses")
        .eq("user_id", userId)
        .eq("feature", "essay_grade")
        .eq("usage_day", todayDateStr)
        .maybeSingle();

      const newUses = (curDfu?.uses ?? 0) + 1;
      await supabaseAdmin.from("daily_feature_usage").upsert({
        user_id: userId,
        feature: "essay_grade",
        usage_day: todayDateStr,
        uses: newUses,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,feature,usage_day" });
    } catch (dfuErr) {
      console.warn("Could not update daily_feature_usage:", dfuErr);
    }

    return {
      essayId,
      versionId: version?.id ?? null,
      version: version?.version ?? 1,
      grading,
      latencyMs: outcome.latencyMs,
    };
  });

export const listMyEssays = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("essays")
      .select("id, question, max_mark, latest_mark, created_at, updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getEssayThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ essayId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { isUserAdmin } = await import("@/lib/auth-admin");
    const isAdmin = isUserAdmin({
      userId: context.userId,
      email: (context as any).email,
      claims: (context as any).claims,
    });
    const client = isAdmin
      ? (await import("@/integrations/backend/client.server")).supabaseAdmin
      : context.supabase;

    const { data: essay, error } = await client
      .from("essays")
      .select("id, question, max_mark, latest_mark, created_at, user_id")
      .eq("id", data.essayId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!essay) throw new Error("That essay could not be found.");

    const { data: versions, error: versionError } = await client
      .from("essay_versions")
      .select("id, version, essay_text, grading, total_mark, confidence, audited, created_at")
      .eq("essay_id", data.essayId)
      .order("version", { ascending: true });
    if (versionError) throw new Error(versionError.message);

    return { essay, versions: versions ?? [] };
  });

/** Student progress figures for the dashboard. */
export const getProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("essay_versions")
      .select("id, essay_id, total_mark, ao1_awarded, ao2_awarded, ao3_awarded, confidence, created_at, essays(id, max_mark, question)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Proactively check if a question matches verified Cambridge Knowledge Base materials (coursebooks, mark schemes, syllabus, notes) */
export const checkQuestionGrounding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ question: z.string().trim().max(2000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (data.question.length < 15) return { checked: false, grounded: false, sourceCount: 0 };
    const { retrieve } = await import("./retrieval.server");
    try {
      const { supabaseAdmin } = await import("@/integrations/backend/client.server");
      const cleanedPrefix = data.question
        .replace(/^[\s\da-z().-]+/i, "")
        .replace(/[\[(]\s*\d+\s*(?:marks?|m)?\s*[\])]\s*$/i, "")
        .trim()
        .slice(0, 75);

      const bankPromise =
        cleanedPrefix.length >= 20
          ? (supabaseAdmin as any)
              .from("bank_essay_questions")
              .select("max_mark, question_text")
              .eq("status", "approved")
              .ilike("question_text", `%${cleanedPrefix}%`)
              .limit(3)
          : Promise.resolve({ data: null });

      // 1. Direct question against coursebooks, syllabus, notes, and past papers + bank tariff check
      let [sources, bankRes] = await Promise.all([
        retrieve(context.supabase, {
          query: data.question,
          matchCount: 6,
          minSimilarity: 0.35,
        }),
        bankPromise.catch(() => ({ data: null })),
      ]);

      // 2. Second search fallback: broader similarity threshold ensuring all Cambridge questions ground
      if (!sources || sources.length === 0) {
        sources = await retrieve(context.supabase, {
          query: data.question,
          matchCount: 6,
          minSimilarity: 0.28,
        });
      }

      let matchedMaxMark: number | null = null;
      const bankRows = Array.isArray(bankRes?.data) ? bankRes.data : [];
      if (bankRows.length > 0) {
        const m = Number(bankRows[0]?.max_mark);
        if (m === 8 || m === 12 || m === 20) matchedMaxMark = m;
      }

      const top = sources?.[0];
      return {
        checked: true,
        grounded: (sources?.length ?? 0) > 0,
        sourceCount: sources?.length ?? 0,
        topMatchTitle: top?.documentTitle ?? null,
        topMatchDocType: top?.docType ?? null,
        topSimilarity: top?.similarity ?? null,
        matchedMaxMark,
      };
    } catch (err) {
      console.warn("[checkQuestionGrounding] Retrieval warning:", err);
      return { checked: false, grounded: false, sourceCount: 0 };
    }
  });

const LiveDraftInput = z.object({
  question: z.string().max(2000),
  essayText: z.string().max(30000),
  maxMark: z.number().int().min(1).max(100).default(12),
  wordCount: z.number().int().nonnegative().optional(),
});

/**
 * Real-time draft telemetry sync: informs God Mode what question and essay text
 * the student is currently writing in the Essay Grader.
 */
export const syncLiveEssayDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => LiveDraftInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/backend/client.server");

    try {
      const trimmedText = data.essayText.trim();
      const trimmedQ = data.question.trim();

      // If user completely cleared both fields, wipe their draft telemetry
      if (!trimmedText && !trimmedQ) {
        await supabaseAdmin
          .from("ai_usage_log")
          .delete()
          .eq("user_id", userId)
          .eq("feature", "LIVE_DRAFT_GRADE");
        return { ok: true, cleared: true };
      }

      const words = data.wordCount ?? (trimmedText ? trimmedText.split(/\s+/).length : 0);
      const payload = JSON.stringify({
        question: data.question,
        essayText: data.essayText,
        maxMark: data.maxMark,
        wordCount: words,
        charCount: data.essayText.length,
        updatedAt: new Date().toISOString(),
      });

      // Keep only latest draft snapshot for this user
      await supabaseAdmin
        .from("ai_usage_log")
        .delete()
        .eq("user_id", userId)
        .eq("feature", "LIVE_DRAFT_GRADE");

      await supabaseAdmin.from("ai_usage_log").insert({
        user_id: userId,
        feature: "LIVE_DRAFT_GRADE",
        model: "live-telemetry",
        ok: true,
        error_message: payload,
      });
    } catch {
      /* non-blocking telemetry */
    }

    return { ok: true };
  });
