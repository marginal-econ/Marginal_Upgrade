import type { CambridgeSeriesId } from "@/lib/cambridge-thresholds";
import type { DataResponsePaper, DataResponseSubmissionResult } from "@/lib/data-response/types";
import type { Grading } from "@/lib/examiner/types";

export type FullPaperQualification = "as" | "a2";

export type FullPaperExamMode = "combined" | "written_only";

export type FullPaperEssayPart = {
  partKey: string; // e.g. "a" | "b" | "main"
  partLabel: string; // e.g. "(a) [8 marks]" | "(b) [12 marks]" | "[20 marks]"
  questionText: string;
  maxMark: number;
};

export type FullPaperEssayChoice = {
  id: string;
  section: "B" | "C";
  choiceNumber: 2 | 3 | 4 | 5;
  label: string; // e.g. "Question 2 (Microeconomics)"
  topic: string;
  examSeries?: string;
  totalMarks: number; // Always 20 (8+12 for Paper 2; 20 for Paper 4)
  parts: FullPaperEssayPart[];
};

export type PairedMcqPaperOption = {
  id: string;
  title: string;
  level: "as" | "a2";
  examYear: number | null;
  examSeries: string | null;
  questionCount: number;
  qpUrl: string | null;
  qpPath: string | null;
};

export type CompletedMcqAttemptLink = {
  attemptId: string;
  paperId: string | null;
  title: string;
  level: "as" | "a2";
  score: number;
  total: number;
  completedAt: string;
};

export type FullPaperPackage = {
  id: string;
  title: string;
  qualificationLevel: FullPaperQualification;
  writtenPaperCode: string; // e.g. "9708/22" or "9708/42"
  mcqPaperCode: string; // e.g. "9708/12" or "9708/32"
  seriesLabel: string;
  writtenDurationMinutes: number; // 120 min (Paper 2 & Paper 4)
  mcqDurationMinutes: number; // 60 min (Paper 1) or 75 min (Paper 3)
  sectionA: DataResponsePaper; // 20 marks
  sectionBChoices: [FullPaperEssayChoice, FullPaperEssayChoice]; // Q2 / Q3 (20 marks)
  sectionCChoices: [FullPaperEssayChoice, FullPaperEssayChoice]; // Q4 / Q5 (20 marks)
  defaultMcqPaperId: string | null;
};

export type FullPaperEssayPartResult = {
  partKey: string;
  partLabel: string;
  questionText: string;
  maxMark: number;
  awardedMark: number;
  essayText: string;
  grading: Grading | null;
  wasBlank: boolean;
};

export type FullPaperSectionEssayResult = {
  section: "B" | "C";
  choiceId: string;
  choiceLabel: string;
  topic: string;
  awardedMark: number;
  maxMark: number;
  parts: FullPaperEssayPartResult[];
};

export type FullPaperMcqResult = {
  source: "live_exam" | "linked_attempt";
  paperId: string | null;
  paperTitle: string;
  score: number;
  total: number;
  percentage: number;
  answers?: Record<number, "A" | "B" | "C" | "D">;
  answerKey?: Record<string, "A" | "B" | "C" | "D">;
};

export type FullPaperSubmissionResult = {
  id: string;
  packageId: string;
  packageTitle: string;
  qualificationLevel: FullPaperQualification;
  examMode: FullPaperExamMode;
  seriesId: CambridgeSeriesId;
  seriesLabel: string;
  sectionA: DataResponseSubmissionResult;
  sectionB: FullPaperSectionEssayResult;
  sectionC: FullPaperSectionEssayResult;
  writtenAwarded: number;
  writtenMax: number; // 60
  writtenPercentage: number;
  mcq: FullPaperMcqResult | null;
  combinedAwarded: number;
  combinedMax: number; // 90 (combined) or 60 (written_only)
  combinedPercentage: number;
  cambridgeGrade: "A*" | "A" | "B" | "C" | "D" | "E" | "U";
  gradeLabel: string;
  nextGradeNote: string;
  aoTotals: {
    ao1Awarded: number;
    ao1Max: number;
    ao2Awarded: number;
    ao2Max: number;
    ao3Awarded: number;
    ao3Max: number;
  };
  pipelineVersion: string;
  submittedAt: string;
};

export type FullPaperAttemptSummary = {
  id: string;
  packageId: string;
  packageTitle: string;
  qualificationLevel: FullPaperQualification;
  examMode: FullPaperExamMode;
  combinedAwarded: number;
  combinedMax: number;
  combinedPercentage: number;
  cambridgeGrade: string;
  writtenAwarded: number;
  mcqAwarded: number | null;
  submittedAt: string;
};
