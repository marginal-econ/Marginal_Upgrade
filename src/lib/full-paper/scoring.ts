import {
  CAMBRIDGE_SERIES_THRESHOLDS,
  calculatePredictedGradeFromThresholds,
  normalizeSeriesId,
  type CambridgeSeriesId,
} from "@/lib/cambridge-thresholds";
import type { DataResponseSubmissionResult } from "@/lib/data-response/types";
import type {
  FullPaperExamMode,
  FullPaperMcqResult,
  FullPaperQualification,
  FullPaperSectionEssayResult,
  FullPaperSubmissionResult,
} from "./types";

export const FULL_PAPER_GRADE_DESCRIPTIONS: Record<string, string> = {
  "A*": "A* — Exceptional Cambridge Distinction",
  A: "A — Top-Band Cambridge Mastery",
  B: "B — Strong Upper-Middle Performance",
  C: "C — Solid Cambridge Pass",
  D: "D — Developing Analytical Standard",
  E: "E — Pass Threshold Achieved",
  U: "U — Below Pass Threshold",
};

/**
 * Scores an MCQ answer sheet strictly against an official Cambridge 9708 answer key.
 */
export function scoreMcqAnswers(params: {
  paperId: string | null;
  paperTitle: string;
  answers: Record<number, "A" | "B" | "C" | "D">;
  answerKey: Record<string, "A" | "B" | "C" | "D">;
}): FullPaperMcqResult {
  const { paperId, paperTitle, answers, answerKey } = params;
  const keys = Object.keys(answerKey);
  const total = keys.length > 0 ? keys.length : 30;
  let score = 0;

  for (const k of keys) {
    const qNum = Number(k);
    const official = answerKey[k]?.toUpperCase();
    const chosen = answers[qNum]?.toUpperCase();
    if (official && chosen && official === chosen) {
      score += 1;
    }
  }

  return {
    source: "live_exam",
    paperId,
    paperTitle,
    score,
    total,
    percentage: total > 0 ? Math.round((score / total) * 100) : 0,
    answers,
    answerKey,
  };
}

/**
 * Aggregates Section A (20m) + Section B (20m) + Section C (20m) + optional MCQ (30m)
 * into an official Cambridge 9708 Candidate Statement of Results using exact thresholds.
 */
export function computeFullPaperOutcome(params: {
  id?: string;
  packageId: string;
  packageTitle: string;
  qualificationLevel: FullPaperQualification;
  examMode: FullPaperExamMode;
  seriesId?: CambridgeSeriesId | string;
  sectionA: DataResponseSubmissionResult;
  sectionB: FullPaperSectionEssayResult;
  sectionC: FullPaperSectionEssayResult;
  mcq: FullPaperMcqResult | null;
  pipelineVersion?: string;
}): FullPaperSubmissionResult {
  const {
    packageId,
    packageTitle,
    qualificationLevel,
    examMode,
    sectionA,
    sectionB,
    sectionC,
    mcq,
    pipelineVersion = "V10-Frontier",
  } = params;

  const normSeriesId = normalizeSeriesId(params.seriesId);
  const seriesDef = CAMBRIDGE_SERIES_THRESHOLDS[normSeriesId] || CAMBRIDGE_SERIES_THRESHOLDS.all_average;

  const secAAwarded = Math.max(0, Math.min(sectionA.maxTotalMarks, sectionA.totalMarksAwarded));
  const secBAwarded = Math.max(0, Math.min(sectionB.maxMark, sectionB.awardedMark));
  const secCAwarded = Math.max(0, Math.min(sectionC.maxMark, sectionC.awardedMark));

  const writtenAwarded = secAAwarded + secBAwarded + secCAwarded;
  const writtenMax = sectionA.maxTotalMarks + sectionB.maxMark + sectionC.maxMark; // 60
  const writtenPercentage = writtenMax > 0 ? Math.round((writtenAwarded / writtenMax) * 100) : 0;

  const includeMcq = examMode === "combined" && mcq !== null;
  const mcqAwarded = includeMcq ? Math.max(0, Math.min(mcq.total, mcq.score)) : 0;
  const mcqMax = includeMcq ? mcq.total : 0;

  const combinedAwarded = writtenAwarded + mcqAwarded;
  const combinedMax = writtenMax + mcqMax; // 90 when combined, 60 when written_only
  const combinedPercentage = combinedMax > 0 ? Math.round((combinedAwarded / combinedMax) * 100) : 0;

  // Compute exact official Cambridge grade using AS Level (a-e/u) or A Level (A*-E/U) thresholds
  const thresholdLevel = qualificationLevel === "as" ? "as_level" : "a2_level";
  const prediction = calculatePredictedGradeFromThresholds(combinedPercentage, thresholdLevel, normSeriesId);

  // Aggregate AO1 / AO2 / AO3 totals across the entire written paper (Sec A + Sec B + Sec C)
  let ao1Awarded = 0;
  let ao1Max = 0;
  let ao2Awarded = 0;
  let ao2Max = 0;
  let ao3Awarded = 0;
  let ao3Max = 0;

  for (const qr of Object.values(sectionA.questionResults)) {
    ao1Awarded += qr.aoBreakdown.knowledge.awarded;
    ao1Max += qr.aoBreakdown.knowledge.outOf;
    ao2Awarded += qr.aoBreakdown.analysis.awarded;
    ao2Max += qr.aoBreakdown.analysis.outOf;
    if (qr.aoBreakdown.evaluation) {
      ao3Awarded += qr.aoBreakdown.evaluation.awarded;
      ao3Max += qr.aoBreakdown.evaluation.outOf;
    }
  }

  for (const sec of [sectionB, sectionC]) {
    for (const part of sec.parts) {
      if (part.grading) {
        ao1Awarded += part.grading.ao_breakdown.knowledge.awarded;
        ao1Max += part.grading.ao_breakdown.knowledge.out_of;
        ao2Awarded += part.grading.ao_breakdown.analysis.awarded;
        ao2Max += part.grading.ao_breakdown.analysis.out_of;
        ao3Awarded += part.grading.ao_breakdown.evaluation.awarded;
        ao3Max += part.grading.ao_breakdown.evaluation.out_of;
      } else {
        // Unattempted essay part still contributes to max AO breakdown
        if (part.maxMark === 8) {
          ao1Max += 2;
          ao2Max += 4;
          ao3Max += 2;
        } else if (part.maxMark === 12) {
          ao1Max += 2;
          ao2Max += 6;
          ao3Max += 4;
        } else {
          ao1Max += 2;
          ao2Max += 12;
          ao3Max += 6;
        }
      }
    }
  }

  // Compute exact marks needed to reach the next Cambridge threshold
  const rawCutoffs =
    qualificationLevel === "as"
      ? [
          { grade: "A", minPct: seriesDef.asLevel.a },
          { grade: "B", minPct: seriesDef.asLevel.b },
          { grade: "C", minPct: seriesDef.asLevel.c },
          { grade: "D", minPct: seriesDef.asLevel.d },
          { grade: "E", minPct: seriesDef.asLevel.e },
        ]
      : [
          { grade: "A*", minPct: seriesDef.aLevel.aStar },
          { grade: "A", minPct: seriesDef.aLevel.a },
          { grade: "B", minPct: seriesDef.aLevel.b },
          { grade: "C", minPct: seriesDef.aLevel.c },
          { grade: "D", minPct: seriesDef.aLevel.d },
          { grade: "E", minPct: seriesDef.aLevel.e },
        ];

  let nextGradeNote = "Highest Cambridge grade band achieved for this series.";
  const nextAbove = [...rawCutoffs].reverse().find((c) => combinedPercentage < c.minPct);
  if (nextAbove) {
    const neededRaw = Math.max(1, Math.ceil((nextAbove.minPct / 100) * combinedMax) - combinedAwarded);
    nextGradeNote = `+${neededRaw} mark${neededRaw === 1 ? "" : "s"} needed for Grade ${nextAbove.grade} (${seriesDef.shortLabel})`;
  }

  return {
    id: params.id || `fp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    packageId,
    packageTitle,
    qualificationLevel,
    examMode,
    seriesId: normSeriesId,
    seriesLabel: seriesDef.shortLabel,
    sectionA,
    sectionB,
    sectionC,
    writtenAwarded,
    writtenMax,
    writtenPercentage,
    mcq: includeMcq ? mcq : null,
    combinedAwarded,
    combinedMax,
    combinedPercentage,
    cambridgeGrade: prediction.projectedGrade,
    gradeLabel: FULL_PAPER_GRADE_DESCRIPTIONS[prediction.projectedGrade] || `Grade ${prediction.projectedGrade}`,
    nextGradeNote,
    aoTotals: {
      ao1Awarded,
      ao1Max,
      ao2Awarded,
      ao2Max,
      ao3Awarded,
      ao3Max,
    },
    pipelineVersion,
    submittedAt: new Date().toISOString(),
  };
}

/**
 * Computes combined Linear A Level (/180) grade when a student combines an AS Full Paper (/90)
 * with an A2 Full Paper (/90).
 */
export function computeLinearALevelGrade(params: {
  asAwarded: number; // /90
  a2Awarded: number; // /90
  seriesId?: CambridgeSeriesId | string;
}) {
  const normSeriesId = normalizeSeriesId(params.seriesId);
  const total = Math.max(0, Math.min(180, Math.round(params.asAwarded + params.a2Awarded)));
  const percentage = Math.round((total / 180) * 100);
  const prediction = calculatePredictedGradeFromThresholds(percentage, "full_a_level", normSeriesId);
  return {
    total,
    max: 180,
    percentage,
    grade: prediction.projectedGrade,
    seriesLabel: prediction.seriesLabel,
  };
}
