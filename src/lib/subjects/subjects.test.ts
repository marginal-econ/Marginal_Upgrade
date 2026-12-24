import { describe, expect, it } from "vitest";

import {
  computeNextSm2,
  getAllFlashcardsForSubject,
  getCurriculumForSubject,
  getTopicsForSubject,
} from "./curriculum";
import { SUBJECT_ORDER, SUBJECT_REGISTRY, getSubjectSpec, isValidSubjectSlug } from "./registry";

describe("Multi-subject registry & curriculum", () => {
  it("registers all 5 core subjects with valid syllabus codes and thresholds", () => {
    expect(SUBJECT_ORDER).toEqual([
      "economics",
      "mathematics",
      "business",
      "biology",
      "chemistry",
    ]);

    for (const slug of SUBJECT_ORDER) {
      const spec = SUBJECT_REGISTRY[slug];
      expect(spec.code).toBeTruthy();
      expect(spec.markCriteria.length).toBeGreaterThanOrEqual(3);
      expect(spec.gradeModes.length).toBeGreaterThanOrEqual(1);
      expect(spec.thresholds.aStar).toBeGreaterThan(spec.thresholds.a);
      expect(spec.thresholds.a).toBeGreaterThan(spec.thresholds.b);
      expect(spec.quickPrompts.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("validates subject slugs and falls back cleanly to economics", () => {
    expect(isValidSubjectSlug("mathematics")).toBe(true);
    expect(isValidSubjectSlug("physics")).toBe(false);
    expect(getSubjectSpec("chemistry").code).toBe("9701");
    expect(getSubjectSpec("unknown").slug).toBe("economics");
  });

  it("provides units, topics, and flashcards for every subject", () => {
    for (const slug of SUBJECT_ORDER) {
      const curriculum = getCurriculumForSubject(slug);
      expect(curriculum.units.length).toBeGreaterThanOrEqual(4);
      expect(getTopicsForSubject(slug).length).toBeGreaterThanOrEqual(2);
      expect(getAllFlashcardsForSubject(slug).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("schedules SM-2 spaced repetition intervals accurately", () => {
    const start = new Date("2026-12-17T00:00:00.000Z");
    const first = computeNextSm2(
      { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 },
      4,
      start,
    );
    expect(first.intervalDays).toBe(1);
    expect(first.repetitions).toBe(1);

    const second = computeNextSm2(first, 4, start);
    expect(second.intervalDays).toBe(6);
    expect(second.repetitions).toBe(2);

    const lapsed = computeNextSm2(second, 1, start);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);
    expect(lapsed.lapses).toBe(1);
  });
});
