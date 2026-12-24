import { BIOLOGY_CURRICULUM } from "./data/biology";
import { BUSINESS_CURRICULUM } from "./data/business";
import { CHEMISTRY_CURRICULUM } from "./data/chemistry";
import { ECONOMICS_CURRICULUM } from "./data/economics";
import { MATHEMATICS_CURRICULUM } from "./data/mathematics";
import type {
  FlashcardItem,
  SubjectCurriculum,
  SubjectSlug,
  SyllabusTopicContent,
  SyllabusUnit,
} from "./types";

export const CURRICULUM_BY_SUBJECT: Record<SubjectSlug, SubjectCurriculum> = {
  economics: ECONOMICS_CURRICULUM,
  mathematics: MATHEMATICS_CURRICULUM,
  business: BUSINESS_CURRICULUM,
  biology: BIOLOGY_CURRICULUM,
  chemistry: CHEMISTRY_CURRICULUM,
};

export function getCurriculumForSubject(slug: SubjectSlug): SubjectCurriculum {
  return CURRICULUM_BY_SUBJECT[slug] ?? ECONOMICS_CURRICULUM;
}

export function getUnitsForSubject(slug: SubjectSlug): SyllabusUnit[] {
  return getCurriculumForSubject(slug).units;
}

export function getTopicsForSubject(slug: SubjectSlug): SyllabusTopicContent[] {
  return getCurriculumForSubject(slug).topics;
}

export function getTopicBySlug(
  slug: SubjectSlug,
  topicSlug?: string | null,
): SyllabusTopicContent | undefined {
  const topics = getTopicsForSubject(slug);
  if (!topicSlug) return topics[0];
  return topics.find((t) => t.slug === topicSlug) ?? topics[0];
}

export function getAllFlashcardsForSubject(
  slug: SubjectSlug,
): Array<FlashcardItem & { topicSlug: string; topicTitle: string }> {
  return getTopicsForSubject(slug).flatMap((topic) =>
    topic.flashcards.map((card) => ({
      ...card,
      topicSlug: topic.slug,
      topicTitle: topic.title,
    })),
  );
}

/**
 * Deterministic SM-2 Spaced Repetition scheduler.
 * Quality rating: 1 (Again), 3 (Hard), 4 (Good), 5 (Easy).
 */
export type Sm2State = {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
};

export function computeNextSm2(
  prev: Sm2State,
  quality: 1 | 3 | 4 | 5,
  now = new Date(),
): Sm2State & { dueAt: string } {
  let { easeFactor, intervalDays, repetitions, lapses } = prev;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses += 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
  );

  if (quality === 3 && repetitions > 1) {
    intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
  } else if (quality === 5) {
    intervalDays = Math.round(intervalDays * 1.25);
  }

  const due = new Date(now.getTime() + intervalDays * 86_400_000);
  return {
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    lapses,
    dueAt: due.toISOString(),
  };
}
