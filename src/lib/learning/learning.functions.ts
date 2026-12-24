import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { CAMBRIDGE_CORE_DEFINITIONS } from "@/lib/cambridge-definitions";
import { ECONOMICS_EXAMPLES } from "@/lib/economics-examples";
import { GOLD_STANDARD_CANONICAL_NOTES } from "./canonical-notes-seed";
import {
  buildAllTopicMastery,
  computeReadinessProjection,
  generateDailyStudyPlan,
  pickNextRecommendedAction,
  type RawCardReview,
  type RawLearningEvent,
  type RawMistakeItem,
} from "./mastery-engine";
import { getSyllabusForQualification, getSyllabusNode } from "./syllabus-graph";
import type { CanonicalNoteRecord, QualificationTrack, SprintTrack } from "./types";

/**
 * Fetches a pristine canonical note for a topic at $0 AI cost.
 * Prefers published DB row in `canonical_notes`, falls back cleanly to
 * the gold-standard AS 1–2 seed or a structured syllabus preview for uncompiled topics.
 */
export const getCanonicalTopicNote = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ topicSlug: z.string().trim().min(1).max(120) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;

    let note: CanonicalNoteRecord | null = null;
    try {
      const { data: row } = await db
        .from("canonical_notes")
        .select("*")
        .eq("topic_slug", data.topicSlug)
        .eq("subtopic_slug", "overview")
        .eq("status", "published")
        .maybeSingle();

      if (row) {
        note = {
          syllabusVersion: row.syllabus_version,
          topicSlug: row.topic_slug,
          subtopicSlug: row.subtopic_slug,
          level: row.level,
          title: row.title,
          summary: row.summary,
          estimatedMinutes: row.estimated_minutes,
          modes: row.modes_json,
          syncedDiagram: row.synced_diagram_json ?? null,
          microChecks: row.micro_checks_json ?? [],
          starterFlashcards: row.starter_flashcards_json ?? [],
          definitionTerms: row.definition_ids ?? [],
          exampleIds: row.example_ids ?? [],
          diagramIds: row.diagram_ids ?? [],
          sourceCitations: row.source_citations_json ?? [],
        };
      }
    } catch {
      /* Pre-migration graceful fallback */
    }

    if (!note && GOLD_STANDARD_CANONICAL_NOTES[data.topicSlug]) {
      note = GOLD_STANDARD_CANONICAL_NOTES[data.topicSlug];
    }

    const node = getSyllabusNode(data.topicSlug);

    // Resolve exact linked definitions & real-world examples (0 AI tokens)
    const defTerms = new Set(
      (note?.definitionTerms ?? node?.definitionTerms ?? []).map((t) => t.toLowerCase()),
    );
    const definitions = CAMBRIDGE_CORE_DEFINITIONS.filter((d) =>
      defTerms.has(d.term.toLowerCase()) ||
      Array.from(defTerms).some((term) => d.term.toLowerCase().includes(term)),
    ).slice(0, 10);

    const exIds = new Set(note?.exampleIds ?? node?.exampleIds ?? []);
    const examples = ECONOMICS_EXAMPLES.filter((e) => exIds.has(e.id));

    return {
      note,
      node: node ?? null,
      definitions,
      examples,
      isGoldStandardCompiled: Boolean(note),
    };
  });

/**
 * Records an immutable evidence event ($0 AI) and returns updated topic mastery.
 */
export const recordLearningEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        topicSlug: z.string().trim().min(1).max(120),
        subtopicSlug: z.string().trim().max(120).optional(),
        eventType: z.enum([
          "diagnostic_item",
          "lesson_read",
          "lesson_check",
          "flashcard_review",
          "diagram_check",
          "application_drill",
          "mcq_item",
          "coach_point",
          "essay_graded",
          "data_response_graded",
          "full_paper",
          "mistake_cleared",
        ]),
        skillDimension: z
          .enum(["ao1", "ao2", "ao3", "application", "diagram", "recall", "exam_technique"])
          .default("ao1"),
        score: z.number().min(0),
        maxScore: z.number().positive().default(1),
        sourceRefId: z.string().max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const { userId } = context;

    try {
      await db.from("learning_events").insert({
        user_id: userId,
        topic_slug: data.topicSlug,
        subtopic_slug: data.subtopicSlug ?? null,
        event_type: data.eventType,
        skill_dimension: data.skillDimension,
        score: data.score,
        max_score: data.maxScore,
        source_ref_id: data.sourceRefId ?? null,
      });

      // Deterministic micro-reward XP
      const xp = data.eventType === "mistake_cleared" ? 30 : data.score / data.maxScore >= 0.7 ? 15 : 5;
      await db.from("reward_events").insert({
        user_id: userId,
        reward_key: `${data.eventType}:${data.topicSlug}:${Date.now()}`,
        reward_type: data.eventType === "mistake_cleared" ? "mistake_cleared" : "xp",
        title:
          data.eventType === "mistake_cleared"
            ? "Mistake cleared!"
            : `Completed ${data.eventType.replace("_", " ")}`,
        xp_amount: xp,
        metadata: { topicSlug: data.topicSlug },
      });
    } catch {
      /* Pre-migration graceful no-op */
    }

    return { ok: true };
  });

/**
 * Returns full Expansion 1.0 overview: mastery map, Continue Learning CTA,
 * daily study plan, evidence-gated readiness, and streak/XP ($0 AI cost).
 */
export const getLearningSystemOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const { userId } = context;

    let qualification: QualificationTrack = "full_a_level";
    let sprintTrack: SprintTrack = "60_day";
    let dailyMinutes = 150;
    let targetGrade = "A";
    let examSession = "june_2026";
    let onboardingCompleted = false;
    let streakDays = 0;
    let selfConfidenceByTopic: Record<string, number> = {};

    try {
      const { data: profile } = await db
        .from("student_learning_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (profile) {
        qualification = (profile.qualification as QualificationTrack) ?? "full_a_level";
        sprintTrack = (profile.sprint_track as SprintTrack) ?? "60_day";
        dailyMinutes = Number(profile.daily_study_minutes ?? 150);
        targetGrade = profile.target_grade ?? "A";
        examSession = profile.exam_session ?? "june_2026";
        onboardingCompleted = Boolean(profile.onboarding_completed_at);
        streakDays = Number(profile.streak_days ?? 0);
        selfConfidenceByTopic = profile.self_confidence_by_topic ?? {};
      }
    } catch {
      /* table may not exist yet before migration */
    }

    let events: RawLearningEvent[] = [];
    let reviews: RawCardReview[] = [];
    let mistakes: RawMistakeItem[] = [];
    let totalXp = 0;

    try {
      const { data: evRows } = await db
        .from("learning_events")
        .select("topic_slug, event_type, skill_dimension, score, max_score, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(500);

      events = (evRows ?? []).map((r: any) => ({
        topicSlug: r.topic_slug,
        eventType: r.event_type,
        skillDimension: r.skill_dimension,
        score: Number(r.score ?? 0),
        maxScore: Number(r.max_score ?? 1),
        createdAt: r.created_at,
      }));
    } catch {}

    try {
      const { data: revRows } = await db
        .from("study_card_reviews")
        .select("topic_slug, ease_factor, interval_days, repetitions, lapses, due_at")
        .eq("user_id", userId);

      reviews = (revRows ?? []).map((r: any) => ({
        topicSlug: r.topic_slug,
        easeFactor: Number(r.ease_factor ?? 2.5),
        intervalDays: Number(r.interval_days ?? 0),
        repetitions: Number(r.repetitions ?? 0),
        lapses: Number(r.lapses ?? 0),
        dueAt: r.due_at,
      }));
    } catch {}

    try {
      const { data: mRows } = await db
        .from("mistake_ledger")
        .select("topic_slug, marks_lost, resolved_at")
        .eq("user_id", userId);

      mistakes = (mRows ?? []).map((m: any) => ({
        topicSlug: m.topic_slug,
        marksLost: Number(m.marks_lost ?? 1),
        resolved: Boolean(m.resolved_at),
      }));
    } catch {}

    try {
      const { data: xpRows } = await db
        .from("reward_events")
        .select("xp_amount")
        .eq("user_id", userId);
      totalXp = (xpRows ?? []).reduce((acc: number, r: any) => acc + Number(r.xp_amount ?? 0), 0);
    } catch {}

    const snapshots = buildAllTopicMastery({
      qualification,
      events,
      reviews,
      mistakes,
      selfConfidenceByTopic,
    });

    const totalDueFlashcards = reviews.filter((r) => Date.parse(r.dueAt) <= Date.now()).length;
    const totalOpenMistakes = mistakes.filter((m) => !m.resolved).length;

    const nextAction = pickNextRecommendedAction({
      onboardingCompleted,
      qualification,
      snapshots,
      totalDueFlashcards,
      totalOpenMistakes,
    });

    const dailyPlan = generateDailyStudyPlan({
      qualification,
      sprintTrack,
      dailyMinutes,
      snapshots,
      totalDueFlashcards,
    });

    const readiness = computeReadinessProjection({
      qualification,
      seriesId: examSession,
      snapshots,
      targetGrade,
    });

    return {
      profile: {
        qualification,
        sprintTrack,
        dailyMinutes,
        targetGrade,
        examSession,
        onboardingCompleted,
        streakDays,
        totalXp,
      },
      syllabus: getSyllabusForQualification(qualification),
      snapshots,
      totalDueFlashcards,
      totalOpenMistakes,
      nextAction,
      dailyPlan,
      readiness,
    };
  });

/**
 * Queues a topic's compiled starter flashcards into `student_flashcards` ($0 AI cost).
 */
export const queueTopicStarterFlashcards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ topicSlug: z.string().trim().min(1).max(120) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = (supabaseAdmin || context.supabase) as any;
    const note = GOLD_STANDARD_CANONICAL_NOTES[data.topicSlug];
    if (!note || note.starterFlashcards.length === 0) return { added: 0 };

    try {
      const rows = note.starterFlashcards.map((c) => ({
        user_id: context.userId,
        card_key: c.key,
        topic_slug: data.topicSlug,
        card_kind: c.kind,
        front: c.front,
        back: c.back,
        diagram_id: c.diagramId ?? null,
        examiner_tip: c.examinerTip ?? null,
        source_type: "note",
      }));
      await db
        .from("student_flashcards")
        .upsert(rows, { onConflict: "user_id,card_key", ignoreDuplicates: true });
      return { added: rows.length };
    } catch {
      return { added: 0 };
    }
  });
