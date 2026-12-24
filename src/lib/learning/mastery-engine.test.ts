import { describe, expect, it } from "vitest";
import {
  computeReadinessProjection,
  computeTopicMastery,
  generateDailyStudyPlan,
  pickNextRecommendedAction,
} from "./mastery-engine";
import { getSyllabusForQualification } from "./syllabus-graph";

describe("Marginal Expansion 1.0 mastery engine", () => {
  it("keeps untouched topics at not_started with score 0", () => {
    const snap = computeTopicMastery({
      topicSlug: "as-basic-ideas",
      events: [],
      reviews: [],
      mistakes: [],
    });
    expect(snap.status).toBe("not_started");
    expect(snap.overallScore).toBe(0);
    expect(snap.evidenceCount).toBe(0);
  });

  it("never marks a topic mastered without exam response & application & recall evidence", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    const snap = computeTopicMastery({
      topicSlug: "as-basic-ideas",
      events: [
        {
          topicSlug: "as-basic-ideas",
          eventType: "lesson_check",
          skillDimension: "ao1",
          score: 1,
          maxScore: 1,
          createdAt: now.toISOString(),
        },
      ],
      reviews: [],
      mistakes: [],
      now,
    });
    expect(snap.status).not.toBe("mastered");
  });

  it("reaches mastered when all core mastery signals are strong and no critical mistakes exist", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    const snap = computeTopicMastery({
      topicSlug: "as-basic-ideas",
      events: [
        { topicSlug: "as-basic-ideas", eventType: "lesson_check", skillDimension: "ao1", score: 9, maxScore: 10, createdAt: now.toISOString() },
        { topicSlug: "as-basic-ideas", eventType: "application_drill", skillDimension: "application", score: 9, maxScore: 10, createdAt: "2026-12-22T10:00:00Z" },
        { topicSlug: "as-basic-ideas", eventType: "diagram_check", skillDimension: "diagram", score: 10, maxScore: 10, createdAt: "2026-12-21T10:00:00Z" },
        { topicSlug: "as-basic-ideas", eventType: "essay_graded", skillDimension: "ao2", score: 5, maxScore: 6, createdAt: "2026-12-20T10:00:00Z" },
        { topicSlug: "as-basic-ideas", eventType: "essay_graded", skillDimension: "ao3", score: 4, maxScore: 4, createdAt: "2026-12-20T10:00:00Z" },
      ],
      reviews: [
        {
          topicSlug: "as-basic-ideas",
          easeFactor: 2.6,
          intervalDays: 12,
          repetitions: 4,
          lapses: 0,
          dueAt: "2027-01-05T10:00:00Z",
        },
      ],
      mistakes: [],
      now,
    });
    expect(snap.status).toBe("mastered");
    expect(snap.overallScore).toBeGreaterThanOrEqual(82);
  });

  it("gates provisional grade range behind sufficient evidence", () => {
    const asNodes = getSyllabusForQualification("as");
    const emptySnaps = asNodes.map((n) =>
      computeTopicMastery({ topicSlug: n.slug, events: [], reviews: [], mistakes: [] }),
    );
    const projection = computeReadinessProjection({
      qualification: "as",
      snapshots: emptySnaps,
      targetGrade: "A",
    });
    expect(projection.hasSufficientEvidence).toBe(false);
    expect(projection.gradeRange).toBeNull();
    expect(projection.gapsRemaining.length).toBeGreaterThan(0);
  });

  it("prioritises onboarding, then urgent mistakes, then due flashcards", () => {
    const asNodes = getSyllabusForQualification("as");
    const emptySnaps = asNodes.map((n) =>
      computeTopicMastery({ topicSlug: n.slug, events: [], reviews: [], mistakes: [] }),
    );
    const onboard = pickNextRecommendedAction({
      onboardingCompleted: false,
      qualification: "as",
      snapshots: emptySnaps,
      totalDueFlashcards: 0,
      totalOpenMistakes: 0,
    });
    expect(onboard.type).toBe("onboard");

    const plan = generateDailyStudyPlan({
      qualification: "as",
      sprintTrack: "30_day",
      dailyMinutes: 120,
      snapshots: emptySnaps,
      totalDueFlashcards: 12,
    });
    expect(plan.length).toBeGreaterThanOrEqual(3);
    expect(plan[0]?.type).toBe("recall");
  });
});
