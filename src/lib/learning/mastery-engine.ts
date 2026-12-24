import {
  CAMBRIDGE_SERIES_THRESHOLDS,
  normalizeSeriesId,
  type CambridgeSeriesId,
} from "@/lib/cambridge-thresholds";
import { getSyllabusForQualification, getUnlockedTopicSlugs } from "./syllabus-graph";
import type {
  MasteryStatus,
  QualificationTrack,
  RecommendedAction,
  SkillDimension,
  SprintTrack,
  StudyPlanTask,
  TopicMasterySnapshot,
} from "./types";

export interface RawLearningEvent {
  topicSlug: string;
  eventType: string;
  skillDimension: SkillDimension;
  score: number;
  maxScore: number;
  createdAt: string;
}

export interface RawMistakeItem {
  topicSlug: string;
  marksLost: number;
  resolved: boolean;
}

export interface RawCardReview {
  topicSlug: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: string;
}

export const MASTERY_STATUS_META: Record<
  MasteryStatus,
  { label: string; shortLabel: string; colorClass: string; bgClass: string; ringColor: string }
> = {
  not_started: {
    label: "Not started",
    shortLabel: "New",
    colorClass: "text-muted-foreground",
    bgClass: "bg-muted/60",
    ringColor: "#94a3b8",
  },
  learning: {
    label: "Learning",
    shortLabel: "Learning",
    colorClass: "text-sky-700 dark:text-sky-300",
    bgClass: "bg-sky-500/12",
    ringColor: "#0284c7",
  },
  developing: {
    label: "Developing",
    shortLabel: "Developing",
    colorClass: "text-amber-700 dark:text-amber-300",
    bgClass: "bg-amber-500/12",
    ringColor: "#d97706",
  },
  needs_revision: {
    label: "Needs revision",
    shortLabel: "Revise",
    colorClass: "text-rose-700 dark:text-rose-300",
    bgClass: "bg-rose-500/12",
    ringColor: "#e11d48",
  },
  exam_practice: {
    label: "Exam practice",
    shortLabel: "Exam Ready",
    colorClass: "text-indigo-700 dark:text-indigo-300",
    bgClass: "bg-indigo-500/12",
    ringColor: "#4f46e5",
  },
  mastered: {
    label: "Mastered",
    shortLabel: "Mastered",
    colorClass: "text-emerald-700 dark:text-emerald-300",
    bgClass: "bg-emerald-500/12",
    ringColor: "#059669",
  },
};

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Exponential recency weighting so recent performance counts more than stale attempts. */
function recencyWeight(createdAtIso: string, nowMs: number): number {
  const ts = Date.parse(createdAtIso);
  if (!Number.isFinite(ts)) return 0.6;
  const ageDays = Math.max(0, (nowMs - ts) / 86_400_000);
  // Half-life ~28 days
  return Math.pow(0.5, ageDays / 28);
}

function weightedAveragePct(events: RawLearningEvent[], nowMs: number): number {
  if (events.length === 0) return 0;
  let num = 0;
  let den = 0;
  for (const ev of events) {
    const max = ev.maxScore > 0 ? ev.maxScore : 1;
    const pct = clampPct((ev.score / max) * 100);
    const w = recencyWeight(ev.createdAt, nowMs);
    num += pct * w;
    den += w;
  }
  return den > 0 ? clampPct(num / den) : 0;
}

export function deriveMasteryStatus(params: {
  overallScore: number;
  recallScore: number;
  applicationScore: number;
  evidenceCount: number;
  examResponseCount: number;
  openCriticalMistakes: number;
  overdueDays: number;
}): MasteryStatus {
  const {
    overallScore,
    recallScore,
    applicationScore,
    evidenceCount,
    examResponseCount,
    openCriticalMistakes,
    overdueDays,
  } = params;

  if (evidenceCount === 0) return "not_started";
  if (openCriticalMistakes > 0 && overallScore >= 40) return "needs_revision";
  if (overdueDays > 7 && overallScore >= 45) return "needs_revision";
  if (
    overallScore >= 82 &&
    recallScore >= 75 &&
    applicationScore >= 75 &&
    examResponseCount >= 1 &&
    openCriticalMistakes === 0
  ) {
    return "mastered";
  }
  if (overallScore >= 70 && applicationScore >= 65) return "exam_practice";
  if (overallScore >= 45) return "developing";
  return "learning";
}

/**
 * Deterministic multi-signal topic mastery calculator ($0 AI tokens).
 * Weights:
 *   - 20% AO1 Knowledge
 *   - 15% Recall & Retention (SM-2)
 *   - 20% Application & Transfer
 *   - 10% Diagram Competency
 *   - 25% Analysis & Evaluation (AO2/AO3)
 *   - 10% Consistency across sessions
 */
export function computeTopicMastery(params: {
  topicSlug: string;
  events: RawLearningEvent[];
  reviews: RawCardReview[];
  mistakes: RawMistakeItem[];
  selfConfidence1to5?: number;
  now?: Date;
}): TopicMasterySnapshot {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const topicEvents = params.events.filter((e) => e.topicSlug === params.topicSlug);
  const topicReviews = params.reviews.filter((r) => r.topicSlug === params.topicSlug);
  const openMistakes = params.mistakes.filter(
    (m) => m.topicSlug === params.topicSlug && !m.resolved,
  );
  const openCriticalMistakes = openMistakes.filter((m) => m.marksLost >= 2).length;

  const byDim = (dim: SkillDimension) => topicEvents.filter((e) => e.skillDimension === dim);
  const ao1Score = weightedAveragePct(byDim("ao1"), nowMs);
  const ao2Score = weightedAveragePct(byDim("ao2"), nowMs);
  const ao3Score = weightedAveragePct(byDim("ao3"), nowMs);
  const applicationScore = weightedAveragePct(byDim("application"), nowMs);
  const diagramScore = weightedAveragePct(byDim("diagram"), nowMs);
  const examTechniqueScore = weightedAveragePct(byDim("exam_technique"), nowMs);

  // Recall score from SM-2 review history + recall events
  let recallScore = weightedAveragePct(byDim("recall"), nowMs);
  let dueFlashcardsCount = 0;
  let maxOverdueDays = 0;
  if (topicReviews.length > 0) {
    let reviewPts = 0;
    for (const r of topicReviews) {
      const dueMs = Date.parse(r.dueAt);
      const isDue = Number.isFinite(dueMs) && dueMs <= nowMs;
      if (isDue) {
        dueFlashcardsCount += 1;
        const overdue = Math.floor((nowMs - dueMs) / 86_400_000);
        if (overdue > maxOverdueDays) maxOverdueDays = overdue;
      }
      const repBonus = Math.min(100, r.repetitions * 28 + (r.easeFactor - 1.3) * 18);
      const lapsePenalty = Math.min(40, r.lapses * 10);
      const overduePenalty = isDue ? Math.min(25, Math.floor((nowMs - dueMs) / 86_400_000) * 3) : 0;
      reviewPts += clampPct(repBonus - lapsePenalty - overduePenalty);
    }
    const sm2Avg = clampPct(reviewPts / topicReviews.length);
    recallScore = byDim("recall").length > 0 ? clampPct(recallScore * 0.4 + sm2Avg * 0.6) : sm2Avg;
  }

  // Distinct active days for consistency bonus
  const distinctDays = new Set(topicEvents.map((e) => e.createdAt.slice(0, 10))).size;
  const consistencyScore = clampPct(Math.min(100, distinctDays * 35));

  // Combine AO2 & AO3 when present; avoid unfairly zeroing AS topics with no AO3 events
  const analysisEvalScore =
    byDim("ao2").length > 0 && byDim("ao3").length > 0
      ? ao2Score * 0.6 + ao3Score * 0.4
      : byDim("ao2").length > 0
        ? ao2Score
        : byDim("ao3").length > 0
          ? ao3Score
          : 0;

  // Dynamic normalization across signals that have actual evidence so early learners see honest movement
  const signalPairs: Array<{ score: number; weight: number; active: boolean }> = [
    { score: ao1Score, weight: 0.2, active: byDim("ao1").length > 0 },
    {
      score: recallScore,
      weight: 0.15,
      active: byDim("recall").length > 0 || topicReviews.length > 0,
    },
    { score: applicationScore, weight: 0.2, active: byDim("application").length > 0 },
    { score: diagramScore, weight: 0.1, active: byDim("diagram").length > 0 },
    {
      score: analysisEvalScore,
      weight: 0.25,
      active: byDim("ao2").length > 0 || byDim("ao3").length > 0,
    },
    { score: consistencyScore, weight: 0.1, active: topicEvents.length > 0 },
  ];

  const activeWeight = signalPairs.reduce((acc, s) => acc + (s.active ? s.weight : 0), 0);
  const overallScore =
    activeWeight > 0
      ? clampPct(
          signalPairs.reduce((acc, s) => acc + (s.active ? s.score * s.weight : 0), 0) /
            activeWeight,
        )
      : 0;

  const examResponseCount = topicEvents.filter(
    (e) =>
      e.eventType === "coach_point" ||
      e.eventType === "essay_graded" ||
      e.eventType === "data_response_graded" ||
      e.eventType === "full_paper",
  ).length;

  const status = deriveMasteryStatus({
    overallScore,
    recallScore,
    applicationScore,
    evidenceCount: topicEvents.length + topicReviews.length,
    examResponseCount,
    openCriticalMistakes,
    overdueDays: maxOverdueDays,
  });

  const selfPct = params.selfConfidence1to5 ? params.selfConfidence1to5 * 20 : 0;
  const confidenceGap =
    params.selfConfidence1to5 && topicEvents.length > 0 ? Math.round(selfPct - overallScore) : 0;

  const latestTs = topicEvents
    .map((e) => e.createdAt)
    .sort()
    .pop();

  return {
    topicSlug: params.topicSlug,
    status,
    overallScore,
    ao1Score,
    ao2Score,
    ao3Score,
    applicationScore,
    diagramScore,
    recallScore,
    examTechniqueScore,
    confidenceGap,
    evidenceCount: topicEvents.length + topicReviews.length,
    examResponseCount,
    dueFlashcardsCount,
    openMistakesCount: openMistakes.length,
    lastEvidenceAt: latestTs ?? null,
  };
}

export function buildAllTopicMastery(params: {
  qualification: QualificationTrack;
  events: RawLearningEvent[];
  reviews: RawCardReview[];
  mistakes: RawMistakeItem[];
  selfConfidenceByTopic?: Record<string, number>;
  now?: Date;
}): TopicMasterySnapshot[] {
  const nodes = getSyllabusForQualification(params.qualification);
  return nodes.map((node) =>
    computeTopicMastery({
      topicSlug: node.slug,
      events: params.events,
      reviews: params.reviews,
      mistakes: params.mistakes,
      selfConfidence1to5: params.selfConfidenceByTopic?.[node.slug],
      now: params.now,
    }),
  );
}

/** Single highest-impact "Continue Learning" action for the student dashboard. */
export function pickNextRecommendedAction(params: {
  onboardingCompleted: boolean;
  qualification: QualificationTrack;
  snapshots: TopicMasterySnapshot[];
  totalDueFlashcards: number;
  totalOpenMistakes: number;
}): RecommendedAction {
  if (!params.onboardingCompleted) {
    return {
      title: "Start with a 3-minute diagnostic",
      subtitle: "Personalise your path from zero knowledge to exam-ready.",
      reason: "We map what you genuinely know vs what you only recognise.",
      ctaLabel: "Begin Onboarding",
      route: "/onboarding",
      type: "onboard",
      estimatedMinutes: 3,
    };
  }

  const bySlug = Object.fromEntries(params.snapshots.map((s) => [s.topicSlug, s]));
  const scoreMap = Object.fromEntries(params.snapshots.map((s) => [s.topicSlug, s.overallScore]));
  const unlocked = getUnlockedTopicSlugs(params.qualification, scoreMap);
  const nodes = getSyllabusForQualification(params.qualification);

  // 1. Urgent remediation on topics with unresolved mistakes
  const urgent = nodes.find(
    (n) =>
      bySlug[n.slug]?.status === "needs_revision" && (bySlug[n.slug]?.openMistakesCount ?? 0) > 0,
  );
  if (urgent) {
    return {
      title: `Fix weak spot: ${urgent.shortTitle}`,
      subtitle: `${bySlug[urgent.slug]?.openMistakesCount} open mistake(s) flagged in your ledger.`,
      reason: "Clearing recurring errors yields the fastest mark gain.",
      ctaLabel: "Fix This Now",
      route: `/notes?topic=${urgent.slug}&mode=exam`,
      type: "remediate",
      topicSlug: urgent.slug,
      estimatedMinutes: 15,
    };
  }

  // 2. Due SM-2 recall queue
  if (params.totalDueFlashcards >= 5) {
    return {
      title: `Clear ${params.totalDueFlashcards} due flashcards`,
      subtitle: "10-minute active recall warm-up before new material.",
      reason: "Reviewing before you forget locks concepts into long-term memory.",
      ctaLabel: "Start Review",
      route: "/flashcards",
      type: "recall",
      estimatedMinutes: 10,
    };
  }

  // 3. First unlocked topic not yet developing
  const nextLearn = nodes.find((n) => {
    const status = bySlug[n.slug]?.status ?? "not_started";
    return unlocked.has(n.slug) && (status === "not_started" || status === "learning");
  });
  if (nextLearn) {
    return {
      title: `Learn ${nextLearn.unitLabel}: ${nextLearn.shortTitle}`,
      subtitle: "Pristine beginner notes + synced interactive diagram + instant checks.",
      reason: "Unlocks downstream syllabus topics on your mastery map.",
      ctaLabel: "Open Lesson",
      route: `/notes?topic=${nextLearn.slug}&mode=beginner`,
      type: "learn",
      topicSlug: nextLearn.slug,
      estimatedMinutes: 25,
    };
  }

  // 4. Developing topic with low diagram score
  const weakDiagram = nodes.find((n) => {
    const snap = bySlug[n.slug];
    return snap && snap.status === "developing" && snap.diagramScore < 60;
  });
  if (weakDiagram) {
    return {
      title: `Master diagram: ${weakDiagram.shortTitle}`,
      subtitle: "Step-by-step interactive shifts & exam-drawing checks.",
      reason: "Diagrams anchor both AO1 accuracy and AO2 analysis chains.",
      ctaLabel: "Open Diagram Studio",
      route: `/diagram-lab?preset=${weakDiagram.diagramPresets[0]}`,
      type: "diagram",
      topicSlug: weakDiagram.slug,
      estimatedMinutes: 15,
    };
  }

  // 5. Ready for exam practice
  const examTopic = nodes.find((n) => bySlug[n.slug]?.status === "exam_practice");
  if (examTopic) {
    return {
      title: `Exam practice: ${examTopic.shortTitle}`,
      subtitle: "Apply your knowledge to timed Cambridge 9708 questions.",
      reason: "Converts conceptual understanding into exam marks.",
      ctaLabel: "Practise Now",
      route: `/practice`,
      type: "exam",
      topicSlug: examTopic.slug,
      estimatedMinutes: 25,
    };
  }

  // 6. Full paper simulation
  return {
    title: "Attempt a Full Paper Simulation",
    subtitle: "Timed exam conditions with AO and topic breakdown.",
    reason: "Your syllabus coverage is strong enough for full-paper calibration.",
    ctaLabel: "Open Full Paper",
    route: "/full-paper",
    type: "full_paper",
    estimatedMinutes: 90,
  };
}

/**
 * Generates an optimal, balanced daily study plan ($0 AI tokens).
 * Follows the high-yield 30/60-day sprint cadence:
 *   Warm-up Recall → Deep Learn + Synced Diagram → Apply → Exam Output → Surgical Review
 */
export function generateDailyStudyPlan(params: {
  qualification: QualificationTrack;
  sprintTrack: SprintTrack;
  dailyMinutes: number;
  snapshots: TopicMasterySnapshot[];
  totalDueFlashcards: number;
}): StudyPlanTask[] {
  const nodes = getSyllabusForQualification(params.qualification);
  const bySlug = Object.fromEntries(params.snapshots.map((s) => [s.topicSlug, s]));
  const scoreMap = Object.fromEntries(params.snapshots.map((s) => [s.topicSlug, s.overallScore]));
  const unlocked = getUnlockedTopicSlugs(params.qualification, scoreMap);

  const primaryNode =
    nodes.find((n) => {
      const s = bySlug[n.slug]?.status ?? "not_started";
      return unlocked.has(n.slug) && (s === "not_started" || s === "learning");
    }) ??
    nodes.find((n) => bySlug[n.slug]?.status === "needs_revision") ??
    nodes.find((n) => bySlug[n.slug]?.status === "developing") ??
    nodes[0];

  const tasks: StudyPlanTask[] = [];
  let budget = Math.max(30, params.dailyMinutes);

  // 1. Recall Warm-up
  const recallMins = Math.min(15, Math.max(10, Math.round(budget * 0.12)));
  tasks.push({
    id: "task-recall",
    type: "recall",
    topicSlug: primaryNode.slug,
    title:
      params.totalDueFlashcards > 0
        ? `Clear ${Math.min(params.totalDueFlashcards, 20)} due flashcards`
        : `Review core definitions for ${primaryNode.shortTitle}`,
    reason: "Spaced repetition prevents forgetting before adding new material.",
    estimatedMinutes: recallMins,
    route: `/flashcards?topic=${primaryNode.slug}`,
    priority: 1,
    completed: false,
  });
  budget -= recallMins;

  // 2. Deep Learn + Synced Diagram
  const learnMins = Math.min(40, Math.max(15, Math.round(budget * 0.4)));
  const snap = bySlug[primaryNode.slug];
  const recommendedMode =
    snap && snap.overallScore >= 60 ? "revision" : snap && snap.overallScore >= 35 ? "comprehensive" : "beginner";
  tasks.push({
    id: `task-learn-${primaryNode.slug}`,
    type: "learn",
    topicSlug: primaryNode.slug,
    title: `Study ${primaryNode.shortTitle} (${recommendedMode} mode)`,
    reason:
      recommendedMode === "beginner"
        ? "Builds crystal-clear intuition from zero with synced diagrams."
        : "Targets exact definitions, chains, and examiner traps.",
    estimatedMinutes: learnMins,
    route: `/notes?topic=${primaryNode.slug}&mode=${recommendedMode}`,
    priority: 2,
    completed: false,
  });
  budget -= learnMins;

  // 3. Diagram Drill
  if (budget >= 15) {
    const diagMins = 15;
    tasks.push({
      id: `task-diagram-${primaryNode.slug}`,
      type: "diagram",
      topicSlug: primaryNode.slug,
      title: `Interactive diagram shifts: ${primaryNode.shortTitle}`,
      reason: "Mastering graph shifts turns words into visual reflexes.",
      estimatedMinutes: diagMins,
      route: `/diagram-lab?preset=${primaryNode.diagramPresets[0]}`,
      priority: 3,
      completed: false,
    });
    budget -= diagMins;
  }

  // 4. Exam Output (where live AI earns its cost)
  if (budget >= 15) {
    const examMins = Math.min(35, budget);
    tasks.push({
      id: `task-exam-${primaryNode.slug}`,
      type: "exam",
      topicSlug: primaryNode.slug,
      title: `Write & mark one ${primaryNode.level === "A2" ? "20-mark" : "8/12-mark"} answer`,
      reason:
        params.sprintTrack === "30_day"
          ? "30-day sprint requires daily written output under timed conditions."
          : "Builds AO2 analysis chains and AO3 evaluation habits early.",
      estimatedMinutes: examMins,
      route: "/grade",
      priority: 4,
      completed: false,
    });
  }

  return tasks;
}

export interface ReadinessProjection {
  hasSufficientEvidence: boolean;
  coveragePct: number;
  masteryAvgPct: number;
  gradeRange: string | null;
  currentBandLabel: string;
  evidenceSummary: string;
  gapsRemaining: string[];
}

/**
 * Evidence-based exam readiness projection using official Cambridge 9708 thresholds.
 * Never guarantees A/A* and never fabricates a grade range without real evidence.
 */
export function computeReadinessProjection(params: {
  qualification: QualificationTrack;
  seriesId?: string | null;
  snapshots: TopicMasterySnapshot[];
  targetGrade: string;
}): ReadinessProjection {
  const totalTopics = Math.max(1, params.snapshots.length);
  const coveredTopics = params.snapshots.filter((s) => s.evidenceCount > 0).length;
  const coveragePct = clampPct((coveredTopics / totalTopics) * 100);
  const totalExamResponses = params.snapshots.reduce((acc, s) => acc + s.examResponseCount, 0);

  const avgScore =
    coveredTopics > 0
      ? clampPct(
          params.snapshots
            .filter((s) => s.evidenceCount > 0)
            .reduce((acc, s) => acc + s.overallScore, 0) / coveredTopics,
        )
      : 0;

  const gapsRemaining: string[] = [];
  if (coveragePct < 40) gapsRemaining.push(`Cover at least 40% of syllabus (${coveragePct}% now)`);
  if (totalExamResponses < 3) {
    gapsRemaining.push(`Complete ${3 - totalExamResponses} more graded written response(s)`);
  }

  const hasSufficientEvidence = coveragePct >= 40 && totalExamResponses >= 3;
  const seriesId: CambridgeSeriesId = normalizeSeriesId(params.seriesId);
  const thresholds = CAMBRIDGE_SERIES_THRESHOLDS[seriesId];
  const isAsOnly = params.qualification === "as";

  const gradeForPct = (pct: number): string => {
    if (isAsOnly) {
      const t = thresholds.asLevel;
      if (pct >= t.a) return "a";
      if (pct >= t.b) return "b";
      if (pct >= t.c) return "c";
      if (pct >= t.d) return "d";
      if (pct >= t.e) return "e";
      return "U";
    }
    const t = thresholds.aLevel;
    if (pct >= t.aStar) return "A*";
    if (pct >= t.a) return "A";
    if (pct >= t.b) return "B";
    if (pct >= t.c) return "C";
    if (pct >= t.d) return "D";
    if (pct >= t.e) return "E";
    return "U";
  };

  if (!hasSufficientEvidence) {
    return {
      hasSufficientEvidence: false,
      coveragePct,
      masteryAvgPct: avgScore,
      gradeRange: null,
      currentBandLabel: "Gathering evidence",
      evidenceSummary:
        "Marginal only shows a provisional grade range after real syllabus coverage and graded answers.",
      gapsRemaining,
    };
  }

  const lowGrade = gradeForPct(Math.max(0, avgScore - 6));
  const highGrade = gradeForPct(Math.min(100, avgScore + 5));
  const gradeRange = lowGrade === highGrade ? lowGrade : `${lowGrade}–${highGrade}`;

  return {
    hasSufficientEvidence: true,
    coveragePct,
    masteryAvgPct: avgScore,
    gradeRange,
    currentBandLabel: `Provisional ${gradeRange} (Target: ${params.targetGrade})`,
    evidenceSummary: `Based on ${coveredTopics}/${totalTopics} topics covered and ${totalExamResponses} graded written responses against ${thresholds.shortLabel} thresholds.`,
    gapsRemaining,
  };
}
