import { describe, expect, it } from "vitest";
import {
  computeFullPaperOutcome,
  computeLinearALevelGrade,
  scoreMcqAnswers,
} from "./scoring";
import type { DataResponseSubmissionResult } from "@/lib/data-response/types";
import type { FullPaperSectionEssayResult } from "./types";

describe("Unified Full Paper Simulator Scoring & Cambridge 9708 Grade Aggregation", () => {
  const mockSecA: DataResponseSubmissionResult = {
    id: "dr-1",
    paperId: "9708_22_2024_fm",
    paperTitle: "9708/22 Feb/March 2024",
    subjectCode: "9708",
    qualificationLevel: "as",
    totalMarksAwarded: 15,
    maxTotalMarks: 20,
    percentage: 75,
    cambridgeGrade: "A",
    overallBand: "Grade A",
    examinerExecutiveSummary: "Strong Section A.",
    questionResults: {
      "1(a)": {
        questionNumber: "1(a)",
        questionTitle: "Define AI investment",
        maxMark: 2,
        awardedMark: 2,
        category: "definition",
        extractContextCheck: { usedContext: true, contextQuality: "strong", feedback: "Good" },
        aoBreakdown: { knowledge: { awarded: 2, outOf: 2 }, analysis: { awarded: 0, outOf: 0 } },
        examinerRationale: "Full marks",
        evidenceQuotes: [],
        creditedPoints: [],
        missingMarkSchemePoints: [],
        modelAnswerSnippet: "",
        improvementTip: "",
      },
      "1(d)": {
        questionNumber: "1(d)",
        questionTitle: "Assess impact on unemployment",
        maxMark: 18,
        awardedMark: 13,
        category: "essay_evaluative",
        extractContextCheck: { usedContext: true, contextQuality: "strong", feedback: "Good" },
        aoBreakdown: {
          knowledge: { awarded: 4, outOf: 5 },
          analysis: { awarded: 6, outOf: 9 },
          evaluation: { awarded: 3, outOf: 4 },
        },
        examinerRationale: "Developed",
        evidenceQuotes: [],
        creditedPoints: [],
        missingMarkSchemePoints: [],
        modelAnswerSnippet: "",
        improvementTip: "",
      },
    },
    submittedAt: new Date().toISOString(),
  };

  const mockSecB: FullPaperSectionEssayResult = {
    section: "B",
    choiceId: "q2",
    choiceLabel: "Question 2 (Microeconomics)",
    topic: "Market Failure",
    awardedMark: 16,
    maxMark: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText: "Explain demerit goods",
        maxMark: 8,
        awardedMark: 7,
        essayText: "Sample",
        grading: null,
        wasBlank: false,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText: "Assess indirect taxes",
        maxMark: 12,
        awardedMark: 9,
        essayText: "Sample",
        grading: null,
        wasBlank: false,
      },
    ],
  };

  const mockSecC: FullPaperSectionEssayResult = {
    section: "C",
    choiceId: "q4",
    choiceLabel: "Question 4 (Macroeconomics)",
    topic: "Inflation",
    awardedMark: 14,
    maxMark: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText: "Explain cost-push inflation",
        maxMark: 8,
        awardedMark: 6,
        essayText: "Sample",
        grading: null,
        wasBlank: false,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText: "Assess monetary policy",
        maxMark: 12,
        awardedMark: 8,
        essayText: "Sample",
        grading: null,
        wasBlank: false,
      },
    ],
  };

  it("scores MCQ sheets strictly against official 30-question Cambridge answer keys", () => {
    const key: Record<string, "A" | "B" | "C" | "D"> = {};
    const ans: Record<number, "A" | "B" | "C" | "D"> = {};
    for (let i = 1; i <= 30; i++) {
      key[String(i)] = i % 2 === 0 ? "B" : "A";
      ans[i] = i <= 24 ? key[String(i)] : "D";
    }
    const res = scoreMcqAnswers({
      paperId: "p1",
      paperTitle: "9708 May/June 2024 Paper 12",
      answers: ans,
      answerKey: key,
    });
    expect(res.score).toBe(24);
    expect(res.total).toBe(30);
    expect(res.percentage).toBe(80);
  });

  it("computes combined Paper 2 (60m) + Paper 1 MCQ (30m) = /90 AS Grade accurately", () => {
    const outcome = computeFullPaperOutcome({
      packageId: "9708_22_2024_fm",
      packageTitle: "AS Full Exam — Feb/March 2024",
      qualificationLevel: "as",
      examMode: "combined",
      seriesId: "june_2026",
      sectionA: mockSecA,
      sectionB: mockSecB,
      sectionC: mockSecC,
      mcq: {
        source: "live_exam",
        paperId: "p1",
        paperTitle: "9708 Feb/March 2024 Paper 12",
        score: 24,
        total: 30,
        percentage: 80,
      },
    });

    expect(outcome.writtenAwarded).toBe(45); // 15 + 16 + 14
    expect(outcome.writtenMax).toBe(60);
    expect(outcome.combinedAwarded).toBe(69); // 45 + 24
    expect(outcome.combinedMax).toBe(90);
    expect(outcome.combinedPercentage).toBe(77);
    expect(outcome.cambridgeGrade).toBe("A");
  });

  it("computes A Level A* grade cleanly for combined Paper 4 + Paper 3 (/90) and Linear A Level (/180)", () => {
    const a2Outcome = computeFullPaperOutcome({
      packageId: "9708_42_2024_fm",
      packageTitle: "A2 Full Exam — Feb/March 2024",
      qualificationLevel: "a2",
      examMode: "combined",
      seriesId: "all_average",
      sectionA: { ...mockSecA, qualificationLevel: "a2", totalMarksAwarded: 16 },
      sectionB: { ...mockSecB, awardedMark: 16 },
      sectionC: { ...mockSecC, awardedMark: 16 },
      mcq: {
        source: "live_exam",
        paperId: "p3",
        paperTitle: "9708 Feb/March 2024 Paper 32",
        score: 24,
        total: 30,
        percentage: 80,
      },
    });
    expect(a2Outcome.combinedAwarded).toBe(72); // 48 + 24 = 80%
    expect(a2Outcome.cambridgeGrade).toBe("A*");

    const linear = computeLinearALevelGrade({
      asAwarded: 65,
      a2Awarded: 65,
      seriesId: "june_2026",
    });
    expect(linear.total).toBe(130);
    expect(linear.grade).toBe("A*");
  });
});
