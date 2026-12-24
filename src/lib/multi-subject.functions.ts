import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { getTopicBySlug, computeNextSm2 } from "@/lib/subjects/curriculum";
import { getSubjectSpec } from "@/lib/subjects/registry";
import type { SubjectSlug } from "@/lib/subjects/types";

const SubjectSlugSchema = z.enum([
  "economics",
  "mathematics",
  "business",
  "biology",
  "chemistry",
]);

const GradeSubjectInput = z.object({
  subject: SubjectSlugSchema,
  topicSlug: z.string().trim().max(120).optional(),
  question: z.string().trim().min(8, "Enter the question prompt.").max(3000),
  studentAnswer: z.string().trim().min(10, "Enter your working or answer.").max(40_000),
  maxMark: z.number().int().min(1).max(25),
  caseContext: z.string().trim().max(6000).optional(),
  essayType: z.string().trim().max(40).optional(),
  markSchemeImageDataUrls: z.array(z.string().trim().startsWith("data:image/")).max(4).optional(),
});

export const gradeSubjectWork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GradeSubjectInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;

    const { getUserSubscriptionDetails } = await import("./subscription.server");
    const sub = await getUserSubscriptionDetails(
      supabase,
      userId,
      (context as any).email,
      (context as any).claims,
    );

    const { gradeMultiSubjectSubmission } = await import("./engines/multi-subject-grader.server");
    const result = await gradeMultiSubjectSubmission(db, {
      subject: data.subject,
      question: data.question,
      studentAnswer: data.studentAnswer,
      maxMark: data.maxMark,
      caseContext: data.caseContext,
      essayType: data.essayType,
      markSchemeImageDataUrls: data.markSchemeImageDataUrls,
      userId,
      isFrontier: Boolean(sub.isAdmin || sub.isPaid),
    });

    // Persist submission (gracefully handles pre-migration columns)
    let savedSubmissionId: string | null = null;
    try {
      const { data: inserted, error } = await db
        .from("essay_submissions")
        .insert({
          user_id: userId,
          question: data.question,
          essay_text: data.studentAnswer,
          max_marks: result.maxMark,
          awarded_marks: Math.round(result.totalMark),
          band: result.band,
          subject_slug: data.subject,
          submission_type: data.subject === "mathematics" ? "math_work" : data.subject === "biology" || data.subject === "chemistry" ? "structured" : "essay",
          grading_result: result as unknown as Record<string, unknown>,
        })
        .select("id")
        .maybeSingle();

      if (error && /subject_slug|submission_type/i.test(error.message)) {
        const fallback = await db
          .from("essay_submissions")
          .insert({
            user_id: userId,
            question: `[${result.syllabusCode} ${data.subject.toUpperCase()}] ${data.question}`,
            essay_text: data.studentAnswer,
            max_marks: result.maxMark,
            awarded_marks: Math.round(result.totalMark),
            band: result.band,
            grading_result: result as unknown as Record<string, unknown>,
          })
          .select("id")
          .maybeSingle();
        savedSubmissionId = (fallback.data?.id as string | undefined) ?? null;
      } else {
        savedSubmissionId = (inserted?.id as string | undefined) ?? null;
      }
    } catch {
      /* non-fatal persistence fallback */
    }

    // Auto-record extracted mistakes into mistake_ledger
    if (result.extractedMistakes.length > 0) {
      try {
        await db.from("mistake_ledger").insert(
          result.extractedMistakes.map((m) => ({
            user_id: userId,
            subject_slug: data.subject,
            topic_slug: data.topicSlug || "general",
            source_type: "grade",
            source_id: savedSubmissionId,
            question_preview: data.question.slice(0, 180),
            error_category: m.errorCategory,
            what_went_wrong: m.whatWentWrong,
            correction_rule: m.correctionRule,
            marks_lost: m.marksLost,
          })),
        );
      } catch {
        /* table may not exist yet before migration */
      }
    }

    return {
      submissionId: savedSubmissionId,
      result,
    };
  });

export const getSubjectDashboardData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ subject: SubjectSlugSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;

    // 1. Recent graded submissions for this subject
    let recentSubmissions: Array<{
      id: string;
      question: string;
      awardedMarks: number;
      maxMarks: number;
      band: string | null;
      createdAt: string;
    }> = [];

    try {
      const { data: rows, error } = await db
        .from("essay_submissions")
        .select("id, question, awarded_marks, max_marks, band, created_at, subject_slug")
        .eq("user_id", userId)
        .eq("subject_slug", data.subject)
        .order("created_at", { ascending: false })
        .limit(20);

      if (!error && rows) {
        recentSubmissions = rows.map((r: any) => ({
          id: r.id,
          question: r.question,
          awardedMarks: Number(r.awarded_marks ?? 0),
          maxMarks: Number(r.max_marks ?? 12),
          band: r.band ?? null,
          createdAt: r.created_at,
        }));
      } else if (error && data.subject === "economics") {
        // Legacy pre-migration fallback for Economics
        const { data: legacyRows } = await db
          .from("essay_submissions")
          .select("id, question, awarded_marks, max_marks, band, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(20);
        recentSubmissions = (legacyRows ?? []).map((r: any) => ({
          id: r.id,
          question: r.question,
          awardedMarks: Number(r.awarded_marks ?? 0),
          maxMarks: Number(r.max_marks ?? 12),
          band: r.band ?? null,
          createdAt: r.created_at,
        }));
      }
    } catch {
      recentSubmissions = [];
    }

    // 2. Open mistakes from mistake_ledger
    let openMistakes: Array<{
      id: string;
      topicSlug: string;
      questionPreview: string;
      errorCategory: string;
      whatWentWrong: string;
      correctionRule: string;
      marksLost: number;
      createdAt: string;
    }> = [];
    try {
      const { data: mRows } = await db
        .from("mistake_ledger")
        .select("*")
        .eq("user_id", userId)
        .eq("subject_slug", data.subject)
        .is("resolved_at", null)
        .order("created_at", { ascending: false })
        .limit(25);
      openMistakes = (mRows ?? []).map((m: any) => ({
        id: m.id,
        topicSlug: m.topic_slug,
        questionPreview: m.question_preview,
        errorCategory: m.error_category,
        whatWentWrong: m.what_went_wrong,
        correctionRule: m.correction_rule,
        marksLost: Number(m.marks_lost ?? 1),
        createdAt: m.created_at,
      }));
    } catch {
      openMistakes = [];
    }

    // 3. Spaced repetition card states
    let cardReviews: Record<
      string,
      {
        easeFactor: number;
        intervalDays: number;
        repetitions: number;
        lapses: number;
        dueAt: string;
      }
    > = {};
    try {
      const { data: rRows } = await db
        .from("study_card_reviews")
        .select("*")
        .eq("user_id", userId)
        .eq("subject_slug", data.subject);
      for (const r of rRows ?? []) {
        cardReviews[r.card_key] = {
          easeFactor: Number(r.ease_factor ?? 2.5),
          intervalDays: Number(r.interval_days ?? 0),
          repetitions: Number(r.repetitions ?? 0),
          lapses: Number(r.lapses ?? 0),
          dueAt: r.due_at,
        };
      }
    } catch {
      cardReviews = {};
    }

    // 4. Topic progress
    let topicProgress: Record<
      string,
      {
        status: string;
        notesRead: boolean;
        drillAttempts: number;
        drillCorrect: number;
        lastStudiedAt: string;
      }
    > = {};
    try {
      const { data: pRows } = await db
        .from("learning_progress")
        .select("*")
        .eq("user_id", userId)
        .eq("subject_slug", data.subject);
      for (const p of pRows ?? []) {
        topicProgress[p.topic_slug] = {
          status: p.status,
          notesRead: Boolean(p.notes_read),
          drillAttempts: Number(p.drill_attempts ?? 0),
          drillCorrect: Number(p.drill_correct ?? 0),
          lastStudiedAt: p.last_studied_at,
        };
      }
    } catch {
      topicProgress = {};
    }

    return {
      recentSubmissions,
      openMistakes,
      cardReviews,
      topicProgress,
    };
  });

export const recordCardReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        subject: SubjectSlugSchema,
        topicSlug: z.string().trim().min(1),
        cardKey: z.string().trim().min(1),
        quality: z.union([z.literal(1), z.literal(3), z.literal(4), z.literal(5)]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;

    let prev = { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
    try {
      const { data: existing } = await db
        .from("study_card_reviews")
        .select("ease_factor, interval_days, repetitions, lapses")
        .eq("user_id", userId)
        .eq("card_key", data.cardKey)
        .maybeSingle();
      if (existing) {
        prev = {
          easeFactor: Number(existing.ease_factor ?? 2.5),
          intervalDays: Number(existing.interval_days ?? 0),
          repetitions: Number(existing.repetitions ?? 0),
          lapses: Number(existing.lapses ?? 0),
        };
      }
    } catch {}

    const next = computeNextSm2(prev, data.quality);
    try {
      await db.from("study_card_reviews").upsert(
        {
          user_id: userId,
          subject_slug: data.subject,
          topic_slug: data.topicSlug,
          card_key: data.cardKey,
          ease_factor: next.easeFactor,
          interval_days: next.intervalDays,
          repetitions: next.repetitions,
          lapses: next.lapses,
          due_at: next.dueAt,
          last_reviewed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,card_key" },
      );
    } catch {}
    return next;
  });

export const resolveMistakeItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ mistakeId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;
    try {
      await db
        .from("mistake_ledger")
        .update({ resolved_at: new Date().toISOString() })
        .eq("id", data.mistakeId)
        .eq("user_id", userId);
    } catch {}
    return { resolved: true };
  });

export const recordTopicProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        subject: SubjectSlugSchema,
        topicSlug: z.string().trim().min(1),
        notesRead: z.boolean().optional(),
        drillCorrectDelta: z.number().int().min(0).max(50).optional(),
        drillAttemptsDelta: z.number().int().min(0).max(50).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;

    try {
      const { data: existing } = await db
        .from("learning_progress")
        .select("*")
        .eq("user_id", userId)
        .eq("subject_slug", data.subject)
        .eq("topic_slug", data.topicSlug)
        .maybeSingle();

      const notesRead = Boolean(existing?.notes_read || data.notesRead);
      const drillAttempts = Number(existing?.drill_attempts ?? 0) + (data.drillAttemptsDelta ?? 0);
      const drillCorrect = Number(existing?.drill_correct ?? 0) + (data.drillCorrectDelta ?? 0);
      const accuracy = drillAttempts > 0 ? drillCorrect / drillAttempts : 0;
      const status =
        notesRead && drillAttempts >= 1 && accuracy >= 0.75
          ? "mastered"
          : notesRead || drillAttempts > 0
            ? "in_progress"
            : "not_started";

      await db.from("learning_progress").upsert(
        {
          user_id: userId,
          subject_slug: data.subject,
          topic_slug: data.topicSlug,
          notes_read: notesRead,
          drill_attempts: drillAttempts,
          drill_correct: drillCorrect,
          status,
          last_studied_at: new Date().toISOString(),
        },
        { onConflict: "user_id,subject_slug,topic_slug" },
      );
      return { status, drillAttempts, drillCorrect };
    } catch {
      return { status: "in_progress", drillAttempts: 0, drillCorrect: 0 };
    }
  });

export const askContextualSubjectTutor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        subject: SubjectSlugSchema,
        topicSlug: z.string().optional(),
        question: z.string().trim().min(2).max(2000),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() }))
          .max(10)
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || supabase) as any;
    const spec = getSubjectSpec(data.subject as SubjectSlug);
    const topic = getTopicBySlug(data.subject as SubjectSlug, data.topicSlug);

    let ragContext = "";
    try {
      const { data: subjRow } = await db
        .from("subjects")
        .select("id")
        .eq("code", spec.code)
        .maybeSingle();
      if (subjRow?.id) {
        const { retrieve, renderContext } = await import("./retrieval.server");
        const sources = await retrieve(db, {
          query: `${topic?.title ?? ""} ${data.question}`,
          matchCount: 4,
          subjectId: subjRow.id as string,
          subjectSlug: data.subject,
        });
        if (sources.length > 0) ragContext = renderContext(sources);
      }
    } catch {}

    const { chat } = await import("./ai.server");
    const { MODEL_COACH, TEMPERATURE_TUTOR } = await import("./examiner/config");

    const systemPrompt = `You are Marginal's expert Cambridge International AS & A Level ${spec.name} (${spec.code}) tutor.
Be crisp, accurate, and exam-focused. Highlight examiner traps, exact syllabus terminology, and step-by-step logic.
${topic ? `ACTIVE TOPIC: ${topic.code} ${topic.title} (${topic.level})\nKEY FACTS:\n${topic.coreNotes.join("\n")}` : ""}
${ragContext ? `\nSYLLABUS SOURCES:\n${ragContext}` : ""}`;

    const messages = [
      { role: "system" as const, content: systemPrompt },
      ...(data.history ?? []).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user" as const, content: data.question },
    ];

    const res = await chat({
      model: MODEL_COACH,
      messages,
      temperature: TEMPERATURE_TUTOR,
      feature: "econ_gpt_chat",
      userId,
    });

    return {
      reply: res.text,
      model: res.model,
    };
  });
