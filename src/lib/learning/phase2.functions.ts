import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { computeNextSm2 } from "@/lib/subjects/curriculum";
import { GOLD_STANDARD_CANONICAL_NOTES } from "./canonical-notes-seed";
import { getDiagnosticItemsForTrack } from "./diagnostic-bank";
import type { DiagramPreset } from "@/lib/diagram-lab/types";

export const saveOnboardingAndDiagnostic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        experienceLevel: z.enum(["zero", "igcse", "as", "struggling", "revising"]),
        qualification: z.enum(["as", "a2", "full_a_level"]),
        examSession: z.string().trim().min(2).max(40).default("june_2026"),
        examDate: z.string().trim().optional().nullable(),
        targetGrade: z.enum(["A*", "A", "B", "C", "D", "E"]).default("A"),
        sprintTrack: z.enum(["30_day", "60_day", "self_paced"]).default("60_day"),
        dailyStudyMinutes: z.number().int().min(15).max(480).default(150),
        selfConfidenceByTopic: z.record(z.number().min(1).max(5)).default({}),
        diagnosticAnswers: z
          .array(
            z.object({
              itemId: z.string(),
              selectedIndex: z.number().int().min(0).max(3),
            }),
          )
          .default([]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const { userId } = context;

    const items = getDiagnosticItemsForTrack(data.qualification);
    const answerMap = new Map(data.diagnosticAnswers.map((a) => [a.itemId, a.selectedIndex]));

    let correctCount = 0;
    const skillBuckets: Record<string, { right: number; total: number }> = {};
    const scoredItems: Array<{
      itemId: string;
      topicSlug: string;
      skillTested: string;
      correct: boolean;
    }> = [];

    for (const item of items) {
      const picked = answerMap.get(item.id);
      const isCorrect = picked === item.correctIndex;
      if (isCorrect) correctCount += 1;
      const bucket = skillBuckets[item.skillTested] ?? { right: 0, total: 0 };
      bucket.total += 1;
      if (isCorrect) bucket.right += 1;
      skillBuckets[item.skillTested] = bucket;
      scoredItems.push({
        itemId: item.id,
        topicSlug: item.topicSlug,
        skillTested: item.skillTested,
        correct: isCorrect,
      });
    }

    const overallScore = items.length > 0 ? Math.round((correctCount / items.length) * 100) : 0;
    const skillScores = Object.fromEntries(
      Object.entries(skillBuckets).map(([k, v]) => [k, Math.round((v.right / Math.max(1, v.total)) * 100)]),
    );

    const recommendedStartSlug =
      scoredItems.find((i) => !i.correct)?.topicSlug ??
      (data.qualification === "a2" ? "a2-utility-efficiency" : "as-basic-ideas");

    const nowIso = new Date().toISOString();

    try {
      await db.from("student_learning_profiles").upsert(
        {
          user_id: userId,
          experience_level: data.experienceLevel,
          qualification: data.qualification,
          exam_session: data.examSession,
          exam_date: data.examDate || null,
          target_grade: data.targetGrade,
          sprint_track: data.sprintTrack,
          daily_study_minutes: data.dailyStudyMinutes,
          self_confidence_by_topic: data.selfConfidenceByTopic,
          onboarding_completed_at: nowIso,
          diagnostic_completed_at: scoredItems.length > 0 ? nowIso : null,
          updated_at: nowIso,
        },
        { onConflict: "user_id" },
      );

      if (scoredItems.length > 0) {
        await db.from("diagnostic_attempts").insert({
          user_id: userId,
          qualification: data.qualification,
          status: "completed",
          items_json: scoredItems,
          skill_scores_json: skillScores,
          recommended_start_slug: recommendedStartSlug,
          overall_score: overallScore,
          completed_at: nowIso,
        });

        await db.from("learning_events").insert(
          scoredItems.map((si) => {
            const meta = items.find((i) => i.id === si.itemId);
            return {
              user_id: userId,
              topic_slug: si.topicSlug,
              event_type: "diagnostic_item",
              skill_dimension: meta?.skillDimension ?? "ao1",
              score: si.correct ? 1 : 0,
              max_score: 1,
              source_ref_id: si.itemId,
            };
          }),
        );
      }
    } catch {
      /* Graceful fallback if DB is awaiting sync */
    }

    return {
      overallScore,
      correctCount,
      totalItems: items.length,
      skillScores,
      recommendedStartSlug,
    };
  });

export interface FlashcardQueueItem {
  cardKey: string;
  topicSlug: string;
  cardKind: string;
  front: string;
  back: string;
  diagramId: DiagramPreset | null;
  examinerTip: string | null;
  isDue: boolean;
  repetitions: number;
  intervalDays: number;
  lapses: number;
  dueAt: string | null;
}

export const getFlashcardsQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ topicSlug: z.string().trim().max(120).optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const { userId } = context;

    // 1. Seed cards from gold-standard compiled notes (guaranteed $0 rich deck even before user clicks queue)
    const cardMap = new Map<string, Omit<FlashcardQueueItem, "isDue" | "repetitions" | "intervalDays" | "lapses" | "dueAt">>();
    for (const note of Object.values(GOLD_STANDARD_CANONICAL_NOTES)) {
      if (data.topicSlug && note.topicSlug !== data.topicSlug) continue;
      for (const c of note.starterFlashcards) {
        cardMap.set(c.key, {
          cardKey: c.key,
          topicSlug: note.topicSlug,
          cardKind: c.kind,
          front: c.front,
          back: c.back,
          diagramId: c.diagramId ?? null,
          examinerTip: c.examinerTip ?? null,
        });
      }
    }

    // 2. Merge user's persisted student_flashcards
    try {
      let query = db
        .from("student_flashcards")
        .select("card_key, topic_slug, card_kind, front, back, diagram_id, examiner_tip")
        .eq("user_id", userId);
      if (data.topicSlug) query = query.eq("topic_slug", data.topicSlug);
      const { data: rows } = await query;
      for (const r of rows ?? []) {
        cardMap.set(r.card_key, {
          cardKey: r.card_key,
          topicSlug: r.topic_slug,
          cardKind: r.card_kind,
          front: r.front,
          back: r.back,
          diagramId: (r.diagram_id as DiagramPreset) ?? null,
          examinerTip: r.examiner_tip ?? null,
        });
      }
    } catch {}

    // 3. Merge SM-2 review state from existing study_card_reviews
    const reviewMap = new Map<
      string,
      { repetitions: number; intervalDays: number; lapses: number; dueAt: string }
    >();
    try {
      const { data: rRows } = await db
        .from("study_card_reviews")
        .select("card_key, repetitions, interval_days, lapses, due_at")
        .eq("user_id", userId);
      for (const r of rRows ?? []) {
        reviewMap.set(r.card_key, {
          repetitions: Number(r.repetitions ?? 0),
          intervalDays: Number(r.interval_days ?? 0),
          lapses: Number(r.lapses ?? 0),
          dueAt: r.due_at,
        });
      }
    } catch {}

    const nowMs = Date.now();
    const cards: FlashcardQueueItem[] = Array.from(cardMap.values()).map((c) => {
      const rev = reviewMap.get(c.cardKey);
      const isDue = !rev || Date.parse(rev.dueAt) <= nowMs;
      return {
        ...c,
        isDue,
        repetitions: rev?.repetitions ?? 0,
        intervalDays: rev?.intervalDays ?? 0,
        lapses: rev?.lapses ?? 0,
        dueAt: rev?.dueAt ?? null,
      };
    });

    // Due cards first, then most lapsed
    cards.sort((a, b) => {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return b.lapses - a.lapses;
    });

    return {
      cards,
      dueCount: cards.filter((c) => c.isDue).length,
      totalCount: cards.length,
    };
  });

export const reviewFlashcardSm2 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        cardKey: z.string().trim().min(1).max(160),
        topicSlug: z.string().trim().min(1).max(120),
        quality: z.union([z.literal(1), z.literal(3), z.literal(4), z.literal(5)]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const { userId } = context;

    let prev = { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
    try {
      const { data: row } = await db
        .from("study_card_reviews")
        .select("ease_factor, interval_days, repetitions, lapses")
        .eq("user_id", userId)
        .eq("card_key", data.cardKey)
        .maybeSingle();
      if (row) {
        prev = {
          easeFactor: Number(row.ease_factor ?? 2.5),
          intervalDays: Number(row.interval_days ?? 0),
          repetitions: Number(row.repetitions ?? 0),
          lapses: Number(row.lapses ?? 0),
        };
      }
    } catch {}

    const next = computeNextSm2(prev, data.quality);

    try {
      await db.from("study_card_reviews").upsert(
        {
          user_id: userId,
          subject_slug: "economics",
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

      await db.from("learning_events").insert({
        user_id: userId,
        topic_slug: data.topicSlug,
        event_type: "flashcard_review",
        skill_dimension: "recall",
        score: data.quality >= 3 ? data.quality : 0,
        max_score: 5,
        source_ref_id: data.cardKey,
      });
    } catch {}

    return next;
  });
