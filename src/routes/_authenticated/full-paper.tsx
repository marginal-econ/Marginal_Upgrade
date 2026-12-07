import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Layers,
  ListChecks,
  Loader2,
  Pause,
  PenLine,
  Play,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/app/app-shell";
import { ProFeatureGate } from "@/components/app/pro-feature-gate";
import { MarkBreakdown } from "@/components/app/mark-breakdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  AVAILABLE_CAMBRIDGE_SERIES,
  CAMBRIDGE_SERIES_THRESHOLDS,
  calculatePredictedGradeFromThresholds,
  type CambridgeSeriesId,
} from "@/lib/cambridge-thresholds";
import {
  finalizeFullPaperAttempt,
  gradeFullPaperEssayPart,
  gradeFullPaperSectionAQuestion,
  listFullPaperPackages,
  listMyFullPaperAttempts,
} from "@/lib/full-paper.functions";
import { computeLinearALevelGrade, FULL_PAPER_GRADE_DESCRIPTIONS } from "@/lib/full-paper/scoring";
import type {
  FullPaperEssayChoice,
  FullPaperExamMode,
  FullPaperPackage,
  FullPaperQualification,
  FullPaperSubmissionResult,
} from "@/lib/full-paper/types";
import { cn, stripStars } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/full-paper")({
  head: () => ({
    meta: [
      { title: "Full Paper Simulator (P1+P2 / P3+P4) — Marginal Economics" },
      {
        name: "description",
        content:
          "Attempt a complete Cambridge 9708 Paper 2 + Paper 1 MCQ or Paper 4 + Paper 3 MCQ mock examination in one studio and receive an official Statement of Results with Cambridge grade thresholds.",
      },
    ],
  }),
  component: () => (
    <ProFeatureGate
      featureName="Full Paper Simulator"
      featureTag="Marginal Pro · 90-Mark Exam Mock"
      description="Complete timed Cambridge 9708 mocks (AS Paper 2 + Paper 1 or A Level Paper 4 + Paper 3) featuring official PDF inserts, side-by-side 30-question OMR bubble sheets, V10-Frontier 9-channel marking, and predicted Cambridge grades."
    >
      <FullPaperSimulatorPage />
    </ProFeatureGate>
  ),
});

type McqChoice = "A" | "B" | "C" | "D";
type McqMode = "live_exam" | "linked_attempt";
type ExamStage = "lobby" | "exam" | "results";
type ExamTab = "secA" | "secB" | "secC" | "mcq";

interface SavedDraft {
  sectionAAnswers: Record<string, string>;
  sectionBChoiceId: string;
  sectionBAnswers: Record<string, string>;
  sectionCChoiceId: string;
  sectionCAnswers: Record<string, string>;
  mcqAnswers: Record<string, McqChoice>;
  savedAt: string;
}

function draftStorageKey(packageId: string): string {
  return `marginal_full_paper_draft_${packageId}`;
}

function countWords(text: string | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function gradeBadgeClasses(grade: string): string {
  switch (grade) {
    case "A*":
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-500";
    case "A":
      return "border-teal-500/40 bg-teal-500/15 text-teal-500";
    case "B":
      return "border-sky-500/40 bg-sky-500/15 text-sky-500";
    case "C":
      return "border-indigo-500/40 bg-indigo-500/15 text-indigo-500";
    case "D":
      return "border-amber-500/40 bg-amber-500/15 text-amber-500";
    case "E":
      return "border-orange-500/40 bg-orange-500/15 text-orange-500";
    default:
      return "border-rose-500/40 bg-rose-500/15 text-rose-500";
  }
}

function targetWordGuide(maxMark: number): string {
  if (maxMark <= 8) return "Target: ~250–350 words";
  if (maxMark <= 12) return "Target: ~420–550 words";
  return "Target: ~700–900 words";
}

function FullPaperSimulatorPage() {
  const queryClient = useQueryClient();
  const listPackagesFn = useServerFn(listFullPaperPackages);
  const gradeSectionAQuestionFn = useServerFn(gradeFullPaperSectionAQuestion);
  const gradeEssayPartFn = useServerFn(gradeFullPaperEssayPart);
  const finalizeFullPaperFn = useServerFn(finalizeFullPaperAttempt);
  const listHistoryFn = useServerFn(listMyFullPaperAttempts);

  const packagesQuery = useQuery({
    queryKey: ["full-paper-packages"],
    queryFn: () => listPackagesFn(),
    staleTime: 60_000,
  });

  const historyQuery = useQuery({
    queryKey: ["full-paper-history"],
    queryFn: () => listHistoryFn(),
    staleTime: 30_000,
  });

  const [stage, setStage] = useState<ExamStage>("lobby");
  const [qualification, setQualification] = useState<FullPaperQualification>("as");
  const [examMode, setExamMode] = useState<FullPaperExamMode>("combined");
  const [seriesId, setSeriesId] = useState<CambridgeSeriesId>("all_average");
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [mcqMode, setMcqMode] = useState<McqMode>("live_exam");
  const [selectedMcqPaperId, setSelectedMcqPaperId] = useState<string>("");
  const [linkedMcqAttemptId, setLinkedMcqAttemptId] = useState<string>("");

  // Exam studio state
  const [activeTab, setActiveTab] = useState<ExamTab>("secA");
  const [activeSecAIndex, setActiveSecAIndex] = useState<number>(0);
  const [sectionAAnswers, setSectionAAnswers] = useState<Record<string, string>>({});
  const [sectionBChoiceId, setSectionBChoiceId] = useState<string>("");
  const [sectionBAnswers, setSectionBAnswers] = useState<Record<string, string>>({});
  const [sectionCChoiceId, setSectionCChoiceId] = useState<string>("");
  const [sectionCAnswers, setSectionCAnswers] = useState<Record<string, string>>({});
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, McqChoice>>({});

  // Timer & autosave state
  const [secondsLeft, setSecondsLeft] = useState<number>(180 * 60);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);
  const [markingStageLabel, setMarkingStageLabel] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Results state
  const [activeResult, setActiveResult] = useState<FullPaperSubmissionResult | null>(null);
  const [resultsSeriesOverride, setResultsSeriesOverride] = useState<CambridgeSeriesId>("all_average");
  const [resultsTab, setResultsTab] = useState<string>("secA");
  const [secAViewMode, setSecAViewMode] = useState<"pdf" | "text">("pdf");

  const filteredPackages = useMemo(() => {
    const list = packagesQuery.data?.packages ?? [];
    return list.filter((p) => p.qualificationLevel === qualification);
  }, [packagesQuery.data?.packages, qualification]);

  const levelMcqPapers = useMemo(() => {
    const list = packagesQuery.data?.mcqPapers ?? [];
    return list.filter((p) => p.level === qualification);
  }, [packagesQuery.data?.mcqPapers, qualification]);

  const levelCompletedAttempts = useMemo(() => {
    const list = packagesQuery.data?.completedMcqAttempts ?? [];
    return list.filter((a) => a.level === qualification);
  }, [packagesQuery.data?.completedMcqAttempts, qualification]);

  // Keep selectedPackageId synced with qualification filter
  useEffect(() => {
    if (filteredPackages.length === 0) return;
    const stillValid = filteredPackages.some((p) => p.id === selectedPackageId);
    if (!stillValid) {
      const first = filteredPackages[0]!;
      setSelectedPackageId(first.id);
      if (first.defaultMcqPaperId) {
        setSelectedMcqPaperId(first.defaultMcqPaperId);
      } else if (levelMcqPapers[0]) {
        setSelectedMcqPaperId(levelMcqPapers[0].id);
      }
    }
  }, [filteredPackages, selectedPackageId, levelMcqPapers]);

  // Keep selectedMcqPaperId synced when package changes
  const selectedPackage: FullPaperPackage | null = useMemo(
    () => filteredPackages.find((p) => p.id === selectedPackageId) ?? filteredPackages[0] ?? null,
    [filteredPackages, selectedPackageId],
  );

  useEffect(() => {
    if (!selectedPackage) return;
    if (
      !selectedMcqPaperId ||
      !levelMcqPapers.some((m) => m.id === selectedMcqPaperId)
    ) {
      setSelectedMcqPaperId(selectedPackage.defaultMcqPaperId ?? levelMcqPapers[0]?.id ?? "");
    }
  }, [selectedPackage, levelMcqPapers, selectedMcqPaperId]);

  useEffect(() => {
    if (mcqMode === "linked_attempt" && levelCompletedAttempts.length > 0) {
      if (!levelCompletedAttempts.some((a) => a.attemptId === linkedMcqAttemptId)) {
        setLinkedMcqAttemptId(levelCompletedAttempts[0]!.attemptId);
      }
    }
  }, [mcqMode, levelCompletedAttempts, linkedMcqAttemptId]);

  // Mark exam session active on document body while sitting the paper
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (stage === "exam") {
      document.body.dataset.inExamSession = "true";
      return () => {
        delete document.body.dataset.inExamSession;
      };
    }
    delete document.body.dataset.inExamSession;
  }, [stage]);

  // Countdown timer
  useEffect(() => {
    if (stage !== "exam" || timerPaused) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, timerPaused]);

  // Autosave draft locally while in exam studio
  useEffect(() => {
    if (stage !== "exam" || !selectedPackage) return;
    const handle = window.setTimeout(() => {
      try {
        const nowIso = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const payload: SavedDraft = {
          sectionAAnswers,
          sectionBChoiceId,
          sectionBAnswers,
          sectionCChoiceId,
          sectionCAnswers,
          mcqAnswers,
          savedAt: nowIso,
        };
        window.localStorage.setItem(draftStorageKey(selectedPackage.id), JSON.stringify(payload));
        setLastSavedAt(nowIso);
      } catch {
        /* ignore quota errors */
      }
    }, 600);
    return () => window.clearTimeout(handle);
  }, [
    stage,
    selectedPackage,
    sectionAAnswers,
    sectionBChoiceId,
    sectionBAnswers,
    sectionCChoiceId,
    sectionCAnswers,
    mcqAnswers,
  ]);

  const activeSecBChoice: FullPaperEssayChoice | null = useMemo(() => {
    if (!selectedPackage) return null;
    return (
      selectedPackage.sectionBChoices.find((c) => c.id === sectionBChoiceId) ??
      selectedPackage.sectionBChoices[0]
    );
  }, [selectedPackage, sectionBChoiceId]);

  const activeSecCChoice: FullPaperEssayChoice | null = useMemo(() => {
    if (!selectedPackage) return null;
    return (
      selectedPackage.sectionCChoices.find((c) => c.id === sectionCChoiceId) ??
      selectedPackage.sectionCChoices[0]
    );
  }, [selectedPackage, sectionCChoiceId]);

  const selectedMcqPaper = useMemo(
    () => levelMcqPapers.find((p) => p.id === selectedMcqPaperId) ?? null,
    [levelMcqPapers, selectedMcqPaperId],
  );

  const selectedLinkedAttempt = useMemo(
    () => levelCompletedAttempts.find((a) => a.attemptId === linkedMcqAttemptId) ?? null,
    [levelCompletedAttempts, linkedMcqAttemptId],
  );

  // Linear A Level combination calculator (/180) if user has both AS and A2 full combined attempts
  const linearCombination = useMemo(() => {
    const summaries = historyQuery.data?.summaries ?? [];
    const bestAs = summaries
      .filter((s) => s.qualificationLevel === "as" && s.combinedMax === 90)
      .sort((a, b) => b.combinedAwarded - a.combinedAwarded)[0];
    const bestA2 = summaries
      .filter((s) => s.qualificationLevel === "a2" && s.combinedMax === 90)
      .sort((a, b) => b.combinedAwarded - a.combinedAwarded)[0];
    if (!bestAs || !bestA2) return null;
    return {
      bestAs,
      bestA2,
      computed: computeLinearALevelGrade({
        asAwarded: bestAs.combinedAwarded,
        a2Awarded: bestA2.combinedAwarded,
        seriesId,
      }),
    };
  }, [historyQuery.data?.summaries, seriesId]);

  function startExamSession(pkg: FullPaperPackage) {
    let restored: SavedDraft | null = null;
    try {
      const raw = window.localStorage.getItem(draftStorageKey(pkg.id));
      if (raw) restored = JSON.parse(raw) as SavedDraft;
    } catch {
      restored = null;
    }

    setSectionAAnswers(restored?.sectionAAnswers ?? {});
    setSectionBChoiceId(
      restored?.sectionBChoiceId &&
        pkg.sectionBChoices.some((c) => c.id === restored!.sectionBChoiceId)
        ? restored.sectionBChoiceId
        : pkg.sectionBChoices[0].id,
    );
    setSectionBAnswers(restored?.sectionBAnswers ?? {});
    setSectionCChoiceId(
      restored?.sectionCChoiceId &&
        pkg.sectionCChoices.some((c) => c.id === restored!.sectionCChoiceId)
        ? restored.sectionCChoiceId
        : pkg.sectionCChoices[0].id,
    );
    setSectionCAnswers(restored?.sectionCAnswers ?? {});
    setMcqAnswers(restored?.mcqAnswers ?? {});
    setLastSavedAt(restored?.savedAt ?? null);

    const includeLiveMcqTime = examMode === "combined" && mcqMode === "live_exam";
    const totalMinutes =
      pkg.writtenDurationMinutes + (includeLiveMcqTime ? pkg.mcqDurationMinutes : 0);
    setSecondsLeft(totalMinutes * 60);
    setTimerPaused(false);
    setActiveTab("secA");
    setActiveSecAIndex(0);
    setStage("exam");
    if (restored) {
      toast.info("Restored your saved exam draft from this device.");
    }
  }

  function clearCurrentDraft() {
    if (!selectedPackage) return;
    try {
      window.localStorage.removeItem(draftStorageKey(selectedPackage.id));
    } catch {
      /* ignore */
    }
    setSectionAAnswers({});
    setSectionBAnswers({});
    setSectionCAnswers({});
    setMcqAnswers({});
    setLastSavedAt(null);
    toast.success("Cleared saved draft answers for this exam.");
  }

  const gradeMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPackage || !activeSecBChoice || !activeSecCChoice) {
        throw new Error("Please select a valid Full Paper package first.");
      }

      setSubmitError(null);

      // Step 1: Grade each Section A Data Response sub-question in its own Worker invocation (keeps Own Figure Rule intact and avoids Worker subrequest caps)
      const secAResults: Record<string, any> = {};
      const priorSnippets: string[] = [];
      const secAQuestions = selectedPackage.sectionA.questions;
      for (let i = 0; i < secAQuestions.length; i++) {
        const q = secAQuestions[i]!;
        setMarkingStageLabel(
          `1/4 · Marking Section A Data Response (${q.number}, ${i + 1}/${secAQuestions.length})...`,
        );
        const studentAnswer = (sectionAAnswers[q.number] ?? sectionAAnswers[q.id] ?? "").trim();
        const { questionResult } = await gradeSectionAQuestionFn({
          data: {
            packageId: selectedPackage.id,
            questionNumber: q.number,
            studentAnswer,
            priorAnswersSummary: priorSnippets.length > 0 ? priorSnippets.join("\n") : undefined,
            checkQuota: i === 0,
          },
        });
        secAResults[q.number] = questionResult;
        if (studentAnswer.length > 0) {
          priorSnippets.push(
            `${q.number}: ${studentAnswer.slice(0, 180)} (awarded ${questionResult.awardedMark}/${q.maxMark})`,
          );
        }
      }

      // Step 2: Grade Section B essay part(s) — each part runs in its own V10-Frontier Worker invocation
      setMarkingStageLabel("2/4 · Marking Section B Micro Essays (V10-Frontier)...");
      const secBPartsPayload = activeSecBChoice.parts.map((part) => ({
        partKey: part.partKey,
        partLabel: part.partLabel,
        questionText: part.questionText,
        maxMark: part.maxMark,
        essayText: sectionBAnswers[`${activeSecBChoice.id}:${part.partKey}`] ?? "",
      }));
      const secBGradedParts = await Promise.all(
        secBPartsPayload.map(async (part) => {
          const { partResult } = await gradeEssayPartFn({
            data: { packageId: selectedPackage.id, part },
          });
          return partResult;
        }),
      );

      // Step 3: Grade Section C essay part(s) — each part runs in its own V10-Frontier Worker invocation
      setMarkingStageLabel("3/4 · Marking Section C Macro Essays (V10-Frontier)...");
      const secCPartsPayload = activeSecCChoice.parts.map((part) => ({
        partKey: part.partKey,
        partLabel: part.partLabel,
        questionText: part.questionText,
        maxMark: part.maxMark,
        essayText: sectionCAnswers[`${activeSecCChoice.id}:${part.partKey}`] ?? "",
      }));
      const secCGradedParts = await Promise.all(
        secCPartsPayload.map(async (part) => {
          const { partResult } = await gradeEssayPartFn({
            data: { packageId: selectedPackage.id, part },
          });
          return partResult;
        }),
      );

      // Step 4: Score paired MCQ and compile official Statement of Results
      setMarkingStageLabel("4/4 · Scoring MCQ & Compiling Statement of Results...");
      const response = await finalizeFullPaperFn({
        data: {
          packageId: selectedPackage.id,
          examMode,
          seriesId,
          sectionAQuestionResults: secAResults,
          sectionBChoice: {
            id: activeSecBChoice.id,
            label: activeSecBChoice.label,
            topic: activeSecBChoice.topic,
            parts: secBGradedParts,
          },
          sectionCChoice: {
            id: activeSecCChoice.id,
            label: activeSecCChoice.label,
            topic: activeSecCChoice.topic,
            parts: secCGradedParts,
          },
          mcqPaperId:
            examMode === "combined" && mcqMode === "live_exam" ? selectedMcqPaperId || null : null,
          mcqAnswers: examMode === "combined" && mcqMode === "live_exam" ? mcqAnswers : undefined,
          linkedMcqAttemptId:
            examMode === "combined" && mcqMode === "linked_attempt"
              ? linkedMcqAttemptId || null
              : null,
        },
      });
      return response.result;
    },
    onSuccess: (result) => {
      setMarkingStageLabel(null);
      setSubmitError(null);
      setConfirmSubmitOpen(false);
      setActiveResult(result);
      setResultsSeriesOverride(result.seriesId);
      setResultsTab("secA");
      setStage("results");
      if (selectedPackage) {
        try {
          window.localStorage.removeItem(draftStorageKey(selectedPackage.id));
        } catch {
          /* ignore */
        }
      }
      queryClient.invalidateQueries({ queryKey: ["full-paper-history"] });
      toast.success(
        `Full Paper marked! ${result.combinedAwarded}/${result.combinedMax} (${result.combinedPercentage}%) — Grade ${result.cambridgeGrade}`,
      );
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : "Failed to grade full paper attempt.";
      setMarkingStageLabel(null);
      setSubmitError(message);
      setConfirmSubmitOpen(false);
      toast.error(message);
    },
  });

  // Progress counts for exam bar & submit confirmation dialog
  const progressStats = useMemo(() => {
    const secATotal = selectedPackage?.sectionA.questions.length ?? 0;
    const secAAnswered = (selectedPackage?.sectionA.questions ?? []).filter(
      (q) => (sectionAAnswers[q.number] ?? sectionAAnswers[q.id] ?? "").trim().length > 0,
    ).length;

    const secBParts = activeSecBChoice?.parts ?? [];
    const secBWords = secBParts.reduce(
      (sum, part) => sum + countWords(sectionBAnswers[`${activeSecBChoice?.id}:${part.partKey}`]),
      0,
    );
    const secBAnswered = secBParts.filter(
      (part) => (sectionBAnswers[`${activeSecBChoice?.id}:${part.partKey}`] ?? "").trim().length >= 30,
    ).length;

    const secCParts = activeSecCChoice?.parts ?? [];
    const secCWords = secCParts.reduce(
      (sum, part) => sum + countWords(sectionCAnswers[`${activeSecCChoice?.id}:${part.partKey}`]),
      0,
    );
    const secCAnswered = secCParts.filter(
      (part) => (sectionCAnswers[`${activeSecCChoice?.id}:${part.partKey}`] ?? "").trim().length >= 30,
    ).length;

    const mcqTotal = selectedMcqPaper?.questionCount ?? 30;
    const mcqAnswered = Object.keys(mcqAnswers).length;

    return {
      secATotal,
      secAAnswered,
      secBTotal: secBParts.length,
      secBAnswered,
      secBWords,
      secCTotal: secCParts.length,
      secCAnswered,
      secCWords,
      mcqTotal,
      mcqAnswered,
    };
  }, [
    selectedPackage,
    sectionAAnswers,
    activeSecBChoice,
    sectionBAnswers,
    activeSecCChoice,
    sectionCAnswers,
    selectedMcqPaper,
    mcqAnswers,
  ]);

  // Dynamic grade recalculation when candidate switches threshold series on Statement of Results
  const liveResultsGrade = useMemo(() => {
    if (!activeResult) return null;
    const thresholdLevel = activeResult.qualificationLevel === "as" ? "as_level" : "a2_level";
    const pred = calculatePredictedGradeFromThresholds(
      activeResult.combinedPercentage,
      thresholdLevel,
      resultsSeriesOverride,
    );
    const seriesDef =
      CAMBRIDGE_SERIES_THRESHOLDS[resultsSeriesOverride] || CAMBRIDGE_SERIES_THRESHOLDS.all_average;
    const cutoffs =
      activeResult.qualificationLevel === "as"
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
    let nextNote = "Highest Cambridge grade band achieved for this series.";
    const nextAbove = [...cutoffs].reverse().find((c) => activeResult.combinedPercentage < c.minPct);
    if (nextAbove) {
      const neededRaw = Math.max(
        1,
        Math.ceil((nextAbove.minPct / 100) * activeResult.combinedMax) - activeResult.combinedAwarded,
      );
      nextNote = `+${neededRaw} mark${neededRaw === 1 ? "" : "s"} needed for Grade ${nextAbove.grade} (${seriesDef.shortLabel})`;
    }
    return {
      grade: pred.projectedGrade,
      label: FULL_PAPER_GRADE_DESCRIPTIONS[pred.projectedGrade] || `Grade ${pred.projectedGrade}`,
      seriesLabel: seriesDef.shortLabel,
      nextNote,
    };
  }, [activeResult, resultsSeriesOverride]);

  function openSavedResult(id: string) {
    const found = historyQuery.data?.resultsById?.[id];
    if (!found) {
      toast.error("Could not load that full paper statement.");
      return;
    }
    setActiveResult(found);
    setResultsSeriesOverride(found.seriesId);
    setResultsTab("secA");
    setStage("results");
  }

  // ---------------------------------------------------------------------------
  // STAGE 3: OFFICIAL CANDIDATE STATEMENT OF RESULTS
  // ---------------------------------------------------------------------------
  if (stage === "results" && activeResult && liveResultsGrade) {
    const ao1Pct =
      activeResult.aoTotals.ao1Max > 0
        ? Math.round((activeResult.aoTotals.ao1Awarded / activeResult.aoTotals.ao1Max) * 100)
        : 0;
    const ao2Pct =
      activeResult.aoTotals.ao2Max > 0
        ? Math.round((activeResult.aoTotals.ao2Awarded / activeResult.aoTotals.ao2Max) * 100)
        : 0;
    const ao3Pct =
      activeResult.aoTotals.ao3Max > 0
        ? Math.round((activeResult.aoTotals.ao3Awarded / activeResult.aoTotals.ao3Max) * 100)
        : 0;

    return (
      <div className="w-full max-w-[1520px] mx-auto p-3 sm:p-5 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setStage("lobby")}
            className="gap-1.5"
          >
            <ArrowLeft className="size-4" />
            Back to Full Paper Lobby
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={resultsSeriesOverride}
              onValueChange={(v) => setResultsSeriesOverride(v as CambridgeSeriesId)}
            >
              <SelectTrigger className="w-[240px] h-9 text-xs">
                <SelectValue placeholder="Threshold Series" />
              </SelectTrigger>
              <SelectContent>
                {AVAILABLE_CAMBRIDGE_SERIES.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.shortLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5"
            >
              <Printer className="size-4" />
              Print Statement
            </Button>
            <Button
              size="sm"
              onClick={() => setStage("lobby")}
              className="gap-1.5"
            >
              <RotateCcw className="size-4" />
              Attempt Another Paper
            </Button>
          </div>
        </div>

        {/* Hero Official Statement of Results Card */}
        <Card className="border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card shadow-sm">
          <CardContent className="p-5 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[11px]">
                    CAMBRIDGE 9708 STATEMENT OF RESULTS
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {activeResult.qualificationLevel === "as" ? "AS Level (P2 + P1)" : "A Level (P4 + P3)"}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {activeResult.pipelineVersion}
                  </Badge>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {activeResult.packageTitle}
                </h1>
                <p className="text-sm text-muted-foreground max-w-2xl">
                  {liveResultsGrade.label} · Calibrated against{" "}
                  <span className="font-semibold text-foreground">{liveResultsGrade.seriesLabel}</span>{" "}
                  Cambridge thresholds. {liveResultsGrade.nextNote}
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right space-y-1">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                    Final Combined Mark
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-foreground">
                    {activeResult.combinedAwarded}
                    <span className="text-lg sm:text-xl text-muted-foreground font-semibold">
                      /{activeResult.combinedMax}
                    </span>
                  </div>
                  <div className="text-xs font-mono font-semibold text-primary">
                    {activeResult.combinedPercentage}% Overall
                  </div>
                </div>
                <div
                  className={cn(
                    "size-20 sm:size-24 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 shadow-xs",
                    gradeBadgeClasses(liveResultsGrade.grade),
                  )}
                >
                  <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                    Grade
                  </span>
                  <span className="text-3xl sm:text-4xl font-black leading-none mt-0.5">
                    {liveResultsGrade.grade}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Component Score Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Section A · Data Response
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {activeResult.sectionA.totalMarksAwarded}/{activeResult.sectionA.maxTotalMarks}
              </div>
              <Progress value={activeResult.sectionA.percentage} className="h-1.5" />
              <div className="text-xs text-muted-foreground">{activeResult.sectionA.percentage}%</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Section B · Micro Essay
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {activeResult.sectionB.awardedMark}/{activeResult.sectionB.maxMark}
              </div>
              <Progress
                value={
                  activeResult.sectionB.maxMark > 0
                    ? Math.round((activeResult.sectionB.awardedMark / activeResult.sectionB.maxMark) * 100)
                    : 0
                }
                className="h-1.5"
              />
              <div className="text-xs text-muted-foreground truncate">{activeResult.sectionB.topic}</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Section C · Macro Essay
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {activeResult.sectionC.awardedMark}/{activeResult.sectionC.maxMark}
              </div>
              <Progress
                value={
                  activeResult.sectionC.maxMark > 0
                    ? Math.round((activeResult.sectionC.awardedMark / activeResult.sectionC.maxMark) * 100)
                    : 0
                }
                className="h-1.5"
              />
              <div className="text-xs text-muted-foreground truncate">{activeResult.sectionC.topic}</div>
            </CardContent>
          </Card>

          <Card className="border-indigo-500/30 bg-indigo-500/5">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                Written Paper Total
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {activeResult.writtenAwarded}/{activeResult.writtenMax}
              </div>
              <Progress value={activeResult.writtenPercentage} className="h-1.5" />
              <div className="text-xs text-muted-foreground">
                {activeResult.writtenPercentage}% ({activeResult.qualificationLevel === "as" ? "Paper 2" : "Paper 4"})
              </div>
            </CardContent>
          </Card>

          <Card className="border-sky-500/30 bg-sky-500/5">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-600 dark:text-sky-400">
                {activeResult.qualificationLevel === "as" ? "Paper 1 · MCQ" : "Paper 3 · MCQ"}
              </div>
              {activeResult.mcq ? (
                <>
                  <div className="text-2xl font-bold font-mono tabular-nums">
                    {activeResult.mcq.score}/{activeResult.mcq.total}
                  </div>
                  <Progress value={activeResult.mcq.percentage} className="h-1.5" />
                  <div className="text-xs text-muted-foreground truncate">
                    {activeResult.mcq.percentage}% · {activeResult.mcq.source === "linked_attempt" ? "Linked" : "Live"}
                  </div>
                </>
              ) : (
                <div className="text-xs text-muted-foreground pt-2">
                  Written-only mode (MCQ excluded)
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Written AO1 / AO2 / AO3 Summary */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Target className="size-4 text-primary" />
              Written Paper Assessment Objective Profile (Sec A + Sec B + Sec C)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-sky-600 dark:text-sky-400">AO1 Knowledge & Understanding</span>
                <span className="font-mono">
                  {activeResult.aoTotals.ao1Awarded}/{activeResult.aoTotals.ao1Max} ({ao1Pct}%)
                </span>
              </div>
              <Progress value={ao1Pct} className="h-2" />
            </div>
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-indigo-600 dark:text-indigo-400">AO2 Causal Analysis & Application</span>
                <span className="font-mono">
                  {activeResult.aoTotals.ao2Awarded}/{activeResult.aoTotals.ao2Max} ({ao2Pct}%)
                </span>
              </div>
              <Progress value={ao2Pct} className="h-2" />
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-emerald-600 dark:text-emerald-400">AO3 Evaluation & Judgement</span>
                <span className="font-mono">
                  {activeResult.aoTotals.ao3Awarded}/{activeResult.aoTotals.ao3Max} ({ao3Pct}%)
                </span>
              </div>
              <Progress value={ao3Pct} className="h-2" />
            </div>
          </CardContent>
        </Card>

        {/* Detailed Section-by-Section Examiner Reports */}
        <Tabs value={resultsTab} onValueChange={setResultsTab} className="space-y-4">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="secA" className="gap-1.5">
              <FileSpreadsheet className="size-3.5" />
              Section A · Data Response ({activeResult.sectionA.totalMarksAwarded}/20)
            </TabsTrigger>
            <TabsTrigger value="secB" className="gap-1.5">
              <PenLine className="size-3.5" />
              Section B · Micro ({activeResult.sectionB.awardedMark}/20)
            </TabsTrigger>
            <TabsTrigger value="secC" className="gap-1.5">
              <PenLine className="size-3.5" />
              Section C · Macro ({activeResult.sectionC.awardedMark}/20)
            </TabsTrigger>
            {activeResult.mcq && (
              <TabsTrigger value="mcq" className="gap-1.5">
                <ListChecks className="size-3.5" />
                MCQ Paper ({activeResult.mcq.score}/{activeResult.mcq.total})
              </TabsTrigger>
            )}
          </TabsList>

          {/* Section A Detailed Data Response Breakdown */}
          <TabsContent value="secA" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{activeResult.sectionA.paperTitle}</CardTitle>
                <CardDescription>
                  {stripStars(activeResult.sectionA.examinerExecutiveSummary)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {Object.values(activeResult.sectionA.questionResults).map((qr) => (
                  <div
                    key={qr.questionNumber}
                    className="rounded-xl border border-border/80 bg-card/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono font-bold">
                            Q{qr.questionNumber}
                          </Badge>
                          {qr.rubricLevelAwarded && (
                            <Badge variant="secondary" className="text-[11px]">
                              Level {qr.rubricLevelAwarded.level} · {qr.rubricLevelAwarded.label} (
                              {qr.rubricLevelAwarded.marksRange})
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-medium text-foreground mt-1.5">
                          {qr.questionTitle}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="font-mono text-sm font-bold px-2.5 py-1 border-primary/40 bg-primary/10 text-primary"
                      >
                        {qr.awardedMark} / {qr.maxMark}
                      </Badge>
                    </div>

                    {/* AO Breakdown Chips */}
                    <div className="flex flex-wrap gap-2 text-xs">
                      <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono">
                        AO1: {qr.aoBreakdown.knowledge.awarded}/{qr.aoBreakdown.knowledge.outOf}
                      </Badge>
                      <Badge variant="outline" className="border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-mono">
                        AO2: {qr.aoBreakdown.analysis.awarded}/{qr.aoBreakdown.analysis.outOf}
                      </Badge>
                      {qr.aoBreakdown.evaluation && qr.aoBreakdown.evaluation.outOf > 0 && (
                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono">
                          AO3: {qr.aoBreakdown.evaluation.awarded}/{qr.aoBreakdown.evaluation.outOf}
                        </Badge>
                      )}
                      {qr.diagramEvaluation && (
                        <Badge variant="outline" className="border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400 font-mono">
                          Diagram: {qr.diagramEvaluation.marksAwarded}/
                          {qr.diagramEvaluation.maxMarks ?? 2}
                        </Badge>
                      )}
                    </div>

                    <p className="text-sm text-foreground/90 leading-relaxed">
                      {stripStars(qr.examinerRationale)}
                    </p>

                    {/* Itemized Mark-Point Ledger */}
                    {qr.pointBreakdown && qr.pointBreakdown.length > 0 && (
                      <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Itemized Cambridge Mark-Point Ledger
                        </div>
                        <div className="space-y-1.5">
                          {qr.pointBreakdown.map((pt, idx) => (
                            <div
                              key={idx}
                              className="flex items-start justify-between gap-3 text-xs border-b border-border/40 last:border-0 pb-1.5 last:pb-0"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold text-foreground flex items-center gap-1.5">
                                  <Badge variant="outline" className="text-[10px] px-1 py-0 font-mono">
                                    {pt.ao}
                                  </Badge>
                                  <span>{stripStars(pt.criterion)}</span>
                                </div>
                                <p className="text-muted-foreground">{stripStars(pt.reason)}</p>
                              </div>
                              <span className="font-mono font-bold shrink-0 text-primary">
                                {pt.marksAwarded}/{pt.maxMarks}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {qr.creditedPoints.length > 0 && (
                        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1">
                          <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Credited Points
                          </div>
                          <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                            {qr.creditedPoints.map((c, i) => (
                              <li key={i}>{stripStars(c)}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {qr.missingMarkSchemePoints.length > 0 && (
                        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 space-y-1">
                          <div className="font-semibold text-amber-600 dark:text-amber-400">
                            Missing Mark Scheme Points
                          </div>
                          <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                            {qr.missingMarkSchemePoints.map((m, i) => (
                              <li key={i}>{stripStars(m)}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {qr.improvementTip && (
                      <div className="text-xs rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-foreground/90">
                        <span className="font-semibold text-primary">Examiner Improvement Tip: </span>
                        {stripStars(qr.improvementTip)}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Section B Essay Report */}
          <TabsContent value="secB" className="space-y-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{activeResult.sectionB.choiceLabel}</CardTitle>
                <CardDescription>
                  Total Awarded: {activeResult.sectionB.awardedMark} / {activeResult.sectionB.maxMark} marks
                </CardDescription>
              </CardHeader>
            </Card>
            {activeResult.sectionB.parts.map((part) => (
              <div key={part.partKey} className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-bold text-foreground">
                    Part {part.partLabel}: {part.questionText}
                  </h3>
                  <Badge variant="outline" className="font-mono font-bold shrink-0">
                    {part.awardedMark}/{part.maxMark}
                  </Badge>
                </div>
                {part.wasBlank || !part.grading ? (
                  <Card className="border-amber-500/30 bg-amber-500/5">
                    <CardContent className="p-4 text-sm text-muted-foreground">
                      No substantial response was submitted for this essay part (0/{part.maxMark} marks awarded).
                    </CardContent>
                  </Card>
                ) : (
                  <MarkBreakdown grading={part.grading} question={part.questionText} />
                )}
              </div>
            ))}
          </TabsContent>

          {/* Section C Essay Report */}
          <TabsContent value="secC" className="space-y-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{activeResult.sectionC.choiceLabel}</CardTitle>
                <CardDescription>
                  Total Awarded: {activeResult.sectionC.awardedMark} / {activeResult.sectionC.maxMark} marks
                </CardDescription>
              </CardHeader>
            </Card>
            {activeResult.sectionC.parts.map((part) => (
              <div key={part.partKey} className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-bold text-foreground">
                    Part {part.partLabel}: {part.questionText}
                  </h3>
                  <Badge variant="outline" className="font-mono font-bold shrink-0">
                    {part.awardedMark}/{part.maxMark}
                  </Badge>
                </div>
                {part.wasBlank || !part.grading ? (
                  <Card className="border-amber-500/30 bg-amber-500/5">
                    <CardContent className="p-4 text-sm text-muted-foreground">
                      No substantial response was submitted for this essay part (0/{part.maxMark} marks awarded).
                    </CardContent>
                  </Card>
                ) : (
                  <MarkBreakdown grading={part.grading} question={part.questionText} />
                )}
              </div>
            ))}
          </TabsContent>

          {/* MCQ Paper Breakdown */}
          {activeResult.mcq && (
            <TabsContent value="mcq" className="space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">{activeResult.mcq.paperTitle}</CardTitle>
                      <CardDescription>
                        {activeResult.mcq.source === "linked_attempt"
                          ? "Imported from your completed MCQ Past Paper attempt."
                          : "Marked live against the official Cambridge 9708 answer key."}
                      </CardDescription>
                    </div>
                    <Badge className="font-mono text-base px-3 py-1">
                      {activeResult.mcq.score} / {activeResult.mcq.total} ({activeResult.mcq.percentage}%)
                    </Badge>
                  </div>
                </CardHeader>
                {activeResult.mcq.answerKey && (
                  <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2">
                      {Object.keys(activeResult.mcq.answerKey)
                        .map(Number)
                        .sort((a, b) => a - b)
                        .map((qNum) => {
                          const official = activeResult.mcq!.answerKey![String(qNum)];
                          const chosen = activeResult.mcq!.answers?.[qNum];
                          const isCorrect = Boolean(chosen && official && chosen === official);
                          return (
                            <div
                              key={qNum}
                              className={cn(
                                "rounded-lg border px-2.5 py-2 flex items-center justify-between text-xs font-mono",
                                isCorrect
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
                              )}
                            >
                              <span className="font-bold">Q{qNum}</span>
                              <span className="flex items-center gap-1">
                                <span>{chosen ?? "—"}</span>
                                {!isCorrect && (
                                  <span className="text-[10px] opacity-80">→ {official}</span>
                                )}
                                {isCorrect ? (
                                  <CheckCircle2 className="size-3.5 shrink-0" />
                                ) : (
                                  <XCircle className="size-3.5 shrink-0" />
                                )}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </CardContent>
                )}
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STAGE 2: UNIFIED FULL PAPER EXAM STUDIO
  // ---------------------------------------------------------------------------
  if (stage === "exam" && selectedPackage && activeSecBChoice && activeSecCChoice) {
    const secAQuestions = selectedPackage.sectionA.questions;
    const currentSecAQ = secAQuestions[activeSecAIndex] ?? secAQuestions[0];
    const currentSecAVal = currentSecAQ
      ? (sectionAAnswers[currentSecAQ.number] ?? sectionAAnswers[currentSecAQ.id] ?? "")
      : "";

    const timeCritical = secondsLeft <= 600;

    return (
      <div className="w-full max-w-[1600px] mx-auto p-3 sm:p-5 space-y-4">
        {/* Sticky Exam Control Header */}
        <div className="sticky top-14 lg:top-16 z-20 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-3 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStage("lobby")}
                disabled={gradeMutation.isPending}
                className="gap-1.5 shrink-0"
              >
                <ArrowLeft className="size-3.5" />
                Lobby
              </Button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {selectedPackage.writtenPaperCode}
                    {examMode === "combined" ? ` + ${selectedPackage.mcqPaperCode}` : ""}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {examMode === "combined" ? "90 Marks Total" : "60 Marks Written"}
                  </Badge>
                  {lastSavedAt && (
                    <span className="text-[11px] text-muted-foreground hidden md:inline-flex items-center gap-1">
                      <Save className="size-3 text-emerald-500" />
                      Saved {lastSavedAt}
                    </span>
                  )}
                </div>
                <h2 className="text-sm sm:text-base font-bold truncate text-foreground">
                  {selectedPackage.title}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className={cn(
                  "flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums",
                  timeCritical
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                    : "border-border bg-muted/50 text-foreground",
                )}
              >
                <Clock className="size-4" />
                {formatClock(secondsLeft)}
                <button
                  type="button"
                  onClick={() => setTimerPaused((p) => !p)}
                  className="ml-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  title={timerPaused ? "Resume timer" : "Pause timer"}
                >
                  {timerPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                </button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={clearCurrentDraft}
                disabled={gradeMutation.isPending}
                title="Clear draft answers"
              >
                <RotateCcw className="size-3.5" />
              </Button>

              <Button
                size="sm"
                onClick={() => setConfirmSubmitOpen(true)}
                disabled={gradeMutation.isPending}
                className="gap-1.5 font-semibold"
              >
                {gradeMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Marking Full Exam...
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="size-4" />
                    Submit & Grade Full Exam
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Section Switcher & Completion Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("secA")}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                activeTab === "secA"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <FileSpreadsheet className="size-3.5" />
              <span>Section A · Data Response (20m)</span>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {progressStats.secAAnswered}/{progressStats.secATotal}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("secB")}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                activeTab === "secB"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <PenLine className="size-3.5" />
              <span>Section B · Micro (20m)</span>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {progressStats.secBWords}w
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("secC")}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                activeTab === "secC"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <PenLine className="size-3.5" />
              <span>Section C · Macro (20m)</span>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {progressStats.secCWords}w
              </Badge>
            </button>

            {examMode === "combined" && (
              <button
                type="button"
                onClick={() => setActiveTab("mcq")}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  activeTab === "mcq"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <ListChecks className="size-3.5" />
                <span>
                  {qualification === "as" ? "Paper 1 · MCQ (30m)" : "Paper 3 · MCQ (30m)"}
                </span>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {mcqMode === "linked_attempt" && selectedLinkedAttempt
                    ? `Linked ${selectedLinkedAttempt.score}/${selectedLinkedAttempt.total}`
                    : `${progressStats.mcqAnswered}/${progressStats.mcqTotal}`}
                </Badge>
              </button>
            )}
          </div>
        </div>

        {/* Submission Error Banner */}
        {submitError && !gradeMutation.isPending && (
          <Card className="border-rose-500/40 bg-rose-500/10">
            <CardContent className="p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-rose-600 dark:text-rose-400">
                <XCircle className="size-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Examination Grading Interrupted</p>
                  <p className="text-xs mt-0.5">{submitError}</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSubmitError(null)}>
                Dismiss
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Grading Progress Banner */}
        {gradeMutation.isPending && (
          <Card className="border-primary/40 bg-primary/5">
            <CardContent className="p-5 flex items-center gap-4">
              <Loader2 className="size-6 animate-spin text-primary shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {markingStageLabel || "Marking Your Full Cambridge 9708 Examination..."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Section A Data Response + V10-Frontier Essays (Sections B &amp; C) + Official MCQ Key Scoring run step-by-step across isolated requests. Please keep this tab open.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* TAB 1: SECTION A DATA RESPONSE (20m) */}
        {activeTab === "secA" && currentSecAQ && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Left: Real Official Cambridge Insert PDF (default) with OCR Text Toggle */}
            <Card className="md:col-span-7 flex flex-col overflow-hidden h-[calc(100vh-200px)] min-h-[640px]">
              <CardHeader className="py-3 px-4 border-b border-border/60 shrink-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      SECTION A · OFFICIAL INSERT
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      20 Marks
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {selectedPackage.sectionA.pdfUrl && (
                      <div className="inline-flex rounded-lg border border-border/70 bg-muted/40 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSecAViewMode("pdf")}
                          className={cn(
                            "px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer",
                            secAViewMode === "pdf"
                              ? "bg-background text-primary shadow-2xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Real PDF Insert
                        </button>
                        <button
                          type="button"
                          onClick={() => setSecAViewMode("text")}
                          className={cn(
                            "px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer",
                            secAViewMode === "text"
                              ? "bg-background text-primary shadow-2xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          OCR Text
                        </button>
                      </div>
                    )}
                    {selectedPackage.sectionA.pdfUrl && (
                      <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-[11px] gap-1 shrink-0">
                        <a href={`${selectedPackage.sectionA.pdfUrl}#page=2`} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3" />
                          Open PDF
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
                <CardTitle className="text-base leading-snug">
                  {selectedPackage.sectionA.title}
                </CardTitle>
              </CardHeader>
              {secAViewMode === "pdf" && selectedPackage.sectionA.pdfUrl ? (
                <CardContent className="p-0 flex-1 min-h-0 bg-muted/20 flex flex-col">
                  <iframe
                    src={`${selectedPackage.sectionA.pdfUrl}#page=2&view=FitH`}
                    title={`${selectedPackage.sectionA.title} — Official Cambridge Insert`}
                    className="w-full flex-1 h-full border-0"
                  />
                </CardContent>
              ) : (
                <CardContent className="p-5 flex-1 overflow-y-auto space-y-4 text-sm leading-relaxed">
                  {selectedPackage.sectionA.extract.paragraphs.map((para, i) => (
                    <p key={i} className="text-foreground/90">
                      {para}
                    </p>
                  ))}

                  {selectedPackage.sectionA.extract.tables?.map((tbl, tIdx) => (
                    <div
                      key={tIdx}
                      className="rounded-xl border border-border/80 overflow-hidden bg-muted/20"
                    >
                      {tbl.title && (
                        <div className="px-3.5 py-2 bg-muted/60 border-b border-border/60 text-xs font-bold text-foreground">
                          {tbl.title}
                        </div>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/60 bg-muted/30">
                              {tbl.headers.map((h, hIdx) => (
                                <th
                                  key={hIdx}
                                  className="px-3 py-2 text-left font-semibold text-foreground"
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {tbl.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="border-b border-border/40 last:border-0">
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-3 py-1.5 text-muted-foreground font-mono">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {tbl.notes && (
                        <div className="px-3.5 py-1.5 text-[11px] text-muted-foreground border-t border-border/40">
                          {tbl.notes}
                        </div>
                      )}
                    </div>
                  ))}

                  {selectedPackage.sectionA.extract.figures?.map((fig) => (
                    <div
                      key={fig.id}
                      className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-1.5"
                    >
                      <div className="text-xs font-bold text-foreground">
                        {fig.id}: {fig.title}
                      </div>
                      {fig.caption && (
                        <p className="text-xs text-muted-foreground">{fig.caption}</p>
                      )}
                      {fig.dataPoints && fig.dataPoints.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                          {fig.dataPoints.map((dp, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-border/60 bg-background/70 px-2.5 py-1.5 text-xs"
                            >
                              <div className="text-muted-foreground text-[11px]">{dp.label}</div>
                              <div className="font-mono font-bold text-foreground">{dp.value}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {selectedPackage.sectionA.extract.sources && (
                    <p className="text-[11px] italic text-muted-foreground pt-2 border-t border-border/50">
                      Source: {selectedPackage.sectionA.extract.sources}
                    </p>
                  )}
                </CardContent>
              )}
            </Card>

            {/* Right: Sub-Questions Workspace */}
            <Card className="md:col-span-5 md:sticky md:top-4 flex flex-col max-h-[calc(100vh-200px)] overflow-y-auto">
              <CardHeader className="pb-3 border-b border-border/60 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {secAQuestions.map((q, idx) => {
                    const hasText =
                      (sectionAAnswers[q.number] ?? sectionAAnswers[q.id] ?? "").trim().length > 0;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveSecAIndex(idx)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold flex items-center gap-1 transition-all cursor-pointer",
                          idx === activeSecAIndex
                            ? "border-primary bg-primary text-primary-foreground"
                            : hasText
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span>{q.number}</span>
                        <span className="opacity-75">[{q.maxMark}m]</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono font-bold">
                      Question {currentSecAQ.number} · [{currentSecAQ.maxMark} marks]
                    </Badge>
                    <Badge variant="secondary" className="text-[10px] font-mono">
                      AO1 {currentSecAQ.tariff.ao1} · AO2 {currentSecAQ.tariff.ao2}
                      {currentSecAQ.tariff.ao3 > 0 ? ` · AO3 ${currentSecAQ.tariff.ao3}` : ""}
                    </Badge>
                    {currentSecAQ.hasDiagramRequirement && (
                      <Badge variant="outline" className="text-[10px] border-violet-500/40 text-violet-500">
                        Diagram Expected (describe axes, curves & shifts clearly)
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-foreground leading-snug">
                    {currentSecAQ.title}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="p-4 sm:p-5 flex-1 flex flex-col gap-3">
                <Textarea
                  value={currentSecAVal}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSectionAAnswers((prev) => ({
                      ...prev,
                      [currentSecAQ.number]: val,
                      [currentSecAQ.id]: val,
                    }));
                  }}
                  placeholder={`Write your answer for Question ${currentSecAQ.number} here. Reference exact figures from the extract where relevant...`}
                  className="min-h-[300px] flex-1 font-sans text-sm leading-relaxed resize-y"
                />
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-mono">{countWords(currentSecAVal)} words</span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activeSecAIndex === 0}
                      onClick={() => setActiveSecAIndex((i) => Math.max(0, i - 1))}
                    >
                      Previous Part
                    </Button>
                    {activeSecAIndex < secAQuestions.length - 1 ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          setActiveSecAIndex((i) => Math.min(secAQuestions.length - 1, i + 1))
                        }
                      >
                        Next Part
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => setActiveTab("secB")} className="gap-1">
                        Continue to Section B
                        <ArrowRight className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: SECTION B MICROECONOMICS ESSAY (20m) */}
        {activeTab === "secB" && (
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Section B · Microeconomics — Answer EITHER Question 2 OR Question 3 [20 marks]
                </CardTitle>
                <CardDescription>
                  Select the question you wish to answer. Only your selected question will be marked.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedPackage.sectionBChoices.map((choice) => {
                  const selected = choice.id === activeSecBChoice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => setSectionBChoiceId(choice.id)}
                      className={cn(
                        "text-left rounded-xl border p-4 transition-all space-y-2 cursor-pointer",
                        selected
                          ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                          : "border-border/80 bg-card hover:border-primary/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={selected ? "default" : "outline"} className="font-mono text-[11px]">
                          Question {choice.choiceNumber}
                        </Badge>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {choice.totalMarks} marks
                        </span>
                      </div>
                      <div className="text-sm font-bold text-foreground">{choice.topic}</div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        {choice.parts.map((p) => (
                          <p key={p.partKey} className="line-clamp-2">
                            <span className="font-semibold text-foreground">{p.partLabel}:</span>{" "}
                            {p.questionText}
                          </p>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <div className="space-y-4">
              {activeSecBChoice.parts.map((part) => {
                const key = `${activeSecBChoice.id}:${part.partKey}`;
                const val = sectionBAnswers[key] ?? "";
                return (
                  <Card key={key}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline" className="font-mono font-bold">
                          Question {activeSecBChoice.choiceNumber} {part.partLabel}
                        </Badge>
                        <span className="text-xs font-mono text-muted-foreground">
                          {countWords(val)} words · {targetWordGuide(part.maxMark)}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-foreground mt-1.5">
                        {part.questionText}
                      </p>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        value={val}
                        onChange={(e) =>
                          setSectionBAnswers((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder={`Write your full Cambridge 9708 response for Question ${activeSecBChoice.choiceNumber} ${part.partLabel}...`}
                        className="min-h-[260px] text-sm leading-relaxed resize-y"
                      />
                    </CardContent>
                  </Card>
                );
              })}

              <div className="flex justify-end">
                <Button onClick={() => setActiveTab("secC")} className="gap-1.5">
                  Continue to Section C (Macroeconomics)
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SECTION C MACROECONOMICS ESSAY (20m) */}
        {activeTab === "secC" && (
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Section C · Macroeconomics — Answer EITHER Question 4 OR Question 5 [20 marks]
                </CardTitle>
                <CardDescription>
                  Select the question you wish to answer. Only your selected question will be marked.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedPackage.sectionCChoices.map((choice) => {
                  const selected = choice.id === activeSecCChoice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => setSectionCChoiceId(choice.id)}
                      className={cn(
                        "text-left rounded-xl border p-4 transition-all space-y-2 cursor-pointer",
                        selected
                          ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                          : "border-border/80 bg-card hover:border-primary/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={selected ? "default" : "outline"} className="font-mono text-[11px]">
                          Question {choice.choiceNumber}
                        </Badge>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {choice.totalMarks} marks
                        </span>
                      </div>
                      <div className="text-sm font-bold text-foreground">{choice.topic}</div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        {choice.parts.map((p) => (
                          <p key={p.partKey} className="line-clamp-2">
                            <span className="font-semibold text-foreground">{p.partLabel}:</span>{" "}
                            {p.questionText}
                          </p>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <div className="space-y-4">
              {activeSecCChoice.parts.map((part) => {
                const key = `${activeSecCChoice.id}:${part.partKey}`;
                const val = sectionCAnswers[key] ?? "";
                return (
                  <Card key={key}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline" className="font-mono font-bold">
                          Question {activeSecCChoice.choiceNumber} {part.partLabel}
                        </Badge>
                        <span className="text-xs font-mono text-muted-foreground">
                          {countWords(val)} words · {targetWordGuide(part.maxMark)}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-foreground mt-1.5">
                        {part.questionText}
                      </p>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        value={val}
                        onChange={(e) =>
                          setSectionCAnswers((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder={`Write your full Cambridge 9708 response for Question ${activeSecCChoice.choiceNumber} ${part.partLabel}...`}
                        className="min-h-[260px] text-sm leading-relaxed resize-y"
                      />
                    </CardContent>
                  </Card>
                );
              })}

              <div className="flex justify-end gap-2">
                {examMode === "combined" ? (
                  <Button onClick={() => setActiveTab("mcq")} className="gap-1.5">
                    Continue to {qualification === "as" ? "Paper 1 MCQ" : "Paper 3 MCQ"} (30m)
                    <ArrowRight className="size-4" />
                  </Button>
                ) : (
                  <Button onClick={() => setConfirmSubmitOpen(true)} className="gap-1.5">
                    <ClipboardCheck className="size-4" />
                    Submit Written Paper for Grading
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PAIRED PAPER 1 / PAPER 3 MCQ (30m) */}
        {activeTab === "mcq" && examMode === "combined" && (
          <div className="space-y-4">
            {mcqMode === "linked_attempt" && selectedLinkedAttempt ? (
              <Card className="border-emerald-500/30 bg-emerald-500/5">
                <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-500 font-mono">
                      VERIFIED LINKED MCQ ATTEMPT
                    </Badge>
                    <h3 className="text-lg font-bold text-foreground">
                      {selectedLinkedAttempt.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Completed on{" "}
                      {new Date(selectedLinkedAttempt.completedAt).toLocaleDateString()} · This
                      verified score will automatically combine with your 60-mark written paper for
                      your official /90 Cambridge grade.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-3xl font-extrabold font-mono text-emerald-500">
                      {selectedLinkedAttempt.score}/{selectedLinkedAttempt.total}
                    </div>
                    <div className="text-xs font-mono text-muted-foreground">
                      {Math.round(
                        (selectedLinkedAttempt.score / Math.max(1, selectedLinkedAttempt.total)) *
                          100,
                      )}
                      %
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : selectedMcqPaper ? (
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_310px] gap-4 items-start">
                {/* Left: Official Cambridge MCQ PDF Viewer (Side-by-Side) */}
                <Card className="flex flex-col overflow-hidden h-[calc(100vh-200px)] min-h-[640px]">
                  <CardHeader className="py-3 px-4 border-b border-border/60 shrink-0 flex-row items-center justify-between gap-2 space-y-0">
                    <div className="min-w-0">
                      <CardTitle className="text-sm font-bold truncate">
                        {selectedMcqPaper.title}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Official Cambridge 9708 Question Paper · {selectedMcqPaper.questionCount}{" "}
                        questions
                      </CardDescription>
                    </div>
                    {selectedMcqPaper.qpUrl && (
                      <Button variant="outline" size="sm" asChild className="gap-1.5 shrink-0">
                        <a href={selectedMcqPaper.qpUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3.5" />
                          Open PDF
                        </a>
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent className="p-0 flex-1 min-h-0 bg-muted/20 flex flex-col">
                    {selectedMcqPaper.qpUrl ? (
                      <iframe
                        src={`${selectedMcqPaper.qpUrl}#view=FitH`}
                        title={selectedMcqPaper.title}
                        className="w-full flex-1 h-full border-0"
                      />
                    ) : (
                      <div className="h-[400px] flex items-center justify-center text-sm text-muted-foreground p-6 text-center">
                        PDF preview URL unavailable for this paper. Please select another paired MCQ
                        paper from the lobby.
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Right: Sticky Side-by-Side 1-30 Interactive OMR Bubble Sheet */}
                <Card className="md:sticky md:top-4 flex flex-col h-[calc(100vh-200px)] min-h-[640px]">
                  <CardHeader className="py-3 px-4 border-b border-border/60 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-bold">OMR Answer Sheet</CardTitle>
                      <Badge variant="secondary" className="font-mono text-xs">
                        {progressStats.mcqAnswered}/{progressStats.mcqTotal} answered
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-3 flex-1 overflow-y-auto space-y-1.5">
                    {Array.from({ length: selectedMcqPaper.questionCount || 30 }, (_, i) => i + 1).map(
                      (qNum) => {
                        const chosen = mcqAnswers[String(qNum)];
                        return (
                          <div
                            key={qNum}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors",
                              chosen
                                ? "border-primary/35 bg-primary/5"
                                : "border-border/60 bg-background/60",
                            )}
                          >
                            <span className="text-xs font-mono font-bold w-8 text-muted-foreground">
                              Q{qNum}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {(["A", "B", "C", "D"] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setMcqAnswers((prev) => ({
                                      ...prev,
                                      [String(qNum)]: opt,
                                    }))
                                  }
                                  className={cn(
                                    "size-7 rounded-md text-xs font-mono font-bold border transition-all cursor-pointer",
                                    chosen === opt
                                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                                      : "border-border/80 bg-card text-foreground hover:border-primary/50",
                                  )}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      },
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardContent className="p-6 text-sm text-muted-foreground">
                  No paired MCQ paper is selected. Return to the Lobby to select a Paper{" "}
                  {qualification === "as" ? "1" : "3"} exam or link a completed attempt.
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Submit Confirmation Dialog */}
        <Dialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <GraduationCap className="size-5 text-primary" />
                Submit Full Cambridge 9708 Examination?
              </DialogTitle>
              <DialogDescription>
                Your Data Response answers, Microeconomics & Macroeconomics essays, and paired MCQ
                paper will be graded together into an official Statement of Results.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2.5 py-2 text-xs">
              <div className="flex items-center justify-between rounded-lg border p-2.5">
                <span className="font-medium">Section A · Data Response (20m)</span>
                <Badge
                  variant={progressStats.secAAnswered === progressStats.secATotal ? "default" : "secondary"}
                  className="font-mono"
                >
                  {progressStats.secAAnswered}/{progressStats.secATotal} sub-questions
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-2.5">
                <span className="font-medium">Section B · Micro Essay (20m)</span>
                <Badge
                  variant={progressStats.secBAnswered === progressStats.secBTotal ? "default" : "secondary"}
                  className="font-mono"
                >
                  {progressStats.secBAnswered}/{progressStats.secBTotal} parts · {progressStats.secBWords}w
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-2.5">
                <span className="font-medium">Section C · Macro Essay (20m)</span>
                <Badge
                  variant={progressStats.secCAnswered === progressStats.secCTotal ? "default" : "secondary"}
                  className="font-mono"
                >
                  {progressStats.secCAnswered}/{progressStats.secCTotal} parts · {progressStats.secCWords}w
                </Badge>
              </div>
              {examMode === "combined" && (
                <div className="flex items-center justify-between rounded-lg border p-2.5">
                  <span className="font-medium">
                    {qualification === "as" ? "Paper 1 · MCQ (30m)" : "Paper 3 · MCQ (30m)"}
                  </span>
                  <Badge variant="default" className="font-mono">
                    {mcqMode === "linked_attempt" && selectedLinkedAttempt
                      ? `Linked ${selectedLinkedAttempt.score}/${selectedLinkedAttempt.total}`
                      : `${progressStats.mcqAnswered}/${progressStats.mcqTotal} answered`}
                  </Badge>
                </div>
              )}

              {(progressStats.secAAnswered < progressStats.secATotal ||
                progressStats.secBAnswered < progressStats.secBTotal ||
                progressStats.secCAnswered < progressStats.secCTotal) && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                  <span>
                    Some written parts appear brief or unanswered. Blank parts receive 0 marks,
                    just like a real Cambridge exam. You can still submit now or return to finish.
                  </span>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setConfirmSubmitOpen(false)}
                disabled={gradeMutation.isPending}
              >
                Keep Writing
              </Button>
              <Button
                onClick={() => gradeMutation.mutate()}
                disabled={gradeMutation.isPending}
                className="gap-1.5"
              >
                {gradeMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {markingStageLabel ? markingStageLabel.replace(/\.\.\.$/, "") : "Marking"}...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" />
                    Confirm & Mark Exam
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STAGE 1: FULL PAPER SIMULATOR LOBBY
  // ---------------------------------------------------------------------------
  return (
    <div className="w-full max-w-[1520px] mx-auto p-3 sm:p-5 md:p-6 space-y-6">
      <PageHeader
        title="Full Paper Simulator"
        description="Sit a complete Cambridge 9708 Paper 2 + Paper 1 MCQ (AS · 90 Marks) or Paper 4 + Paper 3 MCQ (A Level · 90 Marks) exam in one unified studio and receive your official Statement of Results."
      />

      {packagesQuery.isLoading ? (
        <Card>
          <CardContent className="p-10 flex items-center justify-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            Loading official Cambridge 9708 Full Paper packages & 220-paper MCQ library...
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 8 Cols: Exam Configuration & Launch */}
          <div className="lg:col-span-8 space-y-5">
            {/* Qualification & Mode Selector */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Layers className="size-4 text-primary" />
                  1. Choose Qualification & Exam Structure
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setQualification("as")}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1.5",
                      qualification === "as"
                        ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                        : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant={qualification === "as" ? "default" : "outline"} className="font-mono text-[11px]">
                        AS LEVEL · 9708
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">90 Marks</span>
                    </div>
                    <div className="font-bold text-foreground">Paper 2 (60m) + Paper 1 MCQ (30m)</div>
                    <p className="text-xs text-muted-foreground">
                      Sec A Data Response [20m] · Sec B Micro [8+12m] · Sec C Macro [8+12m] · Paper 1 MCQ [30m]
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQualification("a2")}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-all cursor-pointer space-y-1.5",
                      qualification === "a2"
                        ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                        : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant={qualification === "a2" ? "default" : "outline"} className="font-mono text-[11px]">
                        A LEVEL · 9708
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">90 Marks</span>
                    </div>
                    <div className="font-bold text-foreground">Paper 4 (60m) + Paper 3 MCQ (30m)</div>
                    <p className="text-xs text-muted-foreground">
                      Sec A Data Response [20m] · Sec B Micro [20m] · Sec C Macro [20m] · Paper 3 MCQ [30m]
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Exam Mode
                    </label>
                    <Select
                      value={examMode}
                      onValueChange={(v) => setExamMode(v as FullPaperExamMode)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="combined">
                          Full Combined Exam (/90 · Written + MCQ)
                        </SelectItem>
                        <SelectItem value="written_only">
                          Written Paper Only (/60 · Sec A + B + C)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Cambridge Grade Threshold Series
                    </label>
                    <Select
                      value={seriesId}
                      onValueChange={(v) => setSeriesId(v as CambridgeSeriesId)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABLE_CAMBRIDGE_SERIES.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.shortLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Step 2: Select Written Paper Package */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  2. Select {qualification === "as" ? "Paper 2" : "Paper 4"} Examination Package (
                  {filteredPackages.length} Available)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={selectedPackage?.id ?? ""}
                  onValueChange={(val) => {
                    setSelectedPackageId(val);
                    const found = filteredPackages.find((p) => p.id === val);
                    if (found?.defaultMcqPaperId) {
                      setSelectedMcqPaperId(found.defaultMcqPaperId);
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a Cambridge 9708 full paper package..." />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredPackages.map((pkg) => (
                      <SelectItem key={pkg.id} value={pkg.id}>
                        {pkg.writtenPaperCode} · {pkg.seriesLabel} — {pkg.sectionA.extract.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedPackage && (
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-foreground">
                        {selectedPackage.sectionA.extract.title}
                      </span>
                      <Badge variant="outline" className="font-mono">
                        {selectedPackage.writtenDurationMinutes} min written
                        {examMode === "combined" && mcqMode === "live_exam"
                          ? ` + ${selectedPackage.mcqDurationMinutes} min MCQ`
                          : ""}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div className="rounded-lg border border-border/60 bg-background/80 p-2.5 space-y-1">
                        <div className="font-semibold text-primary">Section A · 20 Marks</div>
                        <div className="text-muted-foreground">
                          {selectedPackage.sectionA.questions.length} Data Response sub-questions (
                          {selectedPackage.seriesLabel})
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/80 p-2.5 space-y-1">
                        <div className="font-semibold text-indigo-500">Section B · 20 Marks</div>
                        <div className="text-muted-foreground">
                          EITHER Q2 ({selectedPackage.sectionBChoices[0].topic}) OR Q3 (
                          {selectedPackage.sectionBChoices[1].topic})
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/80 p-2.5 space-y-1">
                        <div className="font-semibold text-emerald-500">Section C · 20 Marks</div>
                        <div className="text-muted-foreground">
                          EITHER Q4 ({selectedPackage.sectionCChoices[0].topic}) OR Q5 (
                          {selectedPackage.sectionCChoices[1].topic})
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Step 3: Paired MCQ Paper (only in combined mode) */}
            {examMode === "combined" && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ListChecks className="size-4 text-primary" />
                    3. Pair {qualification === "as" ? "Paper 1" : "Paper 3"} MCQ Paper (30 Marks)
                  </CardTitle>
                  <CardDescription>
                    Complete an official Cambridge MCQ paper live inside the exam studio, or link an
                    MCQ attempt you already completed.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={mcqMode === "live_exam" ? "default" : "outline"}
                      onClick={() => setMcqMode("live_exam")}
                    >
                      Take MCQ Paper Live Inline ({levelMcqPapers.length} papers)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={mcqMode === "linked_attempt" ? "default" : "outline"}
                      disabled={levelCompletedAttempts.length === 0}
                      onClick={() => setMcqMode("linked_attempt")}
                    >
                      Link Completed MCQ Attempt ({levelCompletedAttempts.length})
                    </Button>
                  </div>

                  {mcqMode === "live_exam" ? (
                    <Select value={selectedMcqPaperId} onValueChange={setSelectedMcqPaperId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose official Cambridge MCQ paper..." />
                      </SelectTrigger>
                      <SelectContent>
                        {levelMcqPapers.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.title} ({m.questionCount} Qs)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select value={linkedMcqAttemptId} onValueChange={setLinkedMcqAttemptId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a completed MCQ attempt to link..." />
                      </SelectTrigger>
                      <SelectContent>
                        {levelCompletedAttempts.map((a) => (
                          <SelectItem key={a.attemptId} value={a.attemptId}>
                            {a.title} — {a.score}/{a.total} (
                            {Math.round((a.score / Math.max(1, a.total)) * 100)}%)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Launch Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-foreground">
                  Ready to sit {selectedPackage?.writtenPaperCode ?? "Full Paper"}
                  {examMode === "combined"
                    ? ` + ${selectedPackage?.mcqPaperCode ?? "MCQ"} (/90 Marks)`
                    : " (/60 Marks)"}
                </div>
                <p className="text-xs text-muted-foreground">
                  Answers autosave locally in your browser while you write. Submit anytime to receive
                  your full V10 Essay + Data Response + MCQ Statement of Results.
                </p>
              </div>
              <Button
                size="lg"
                disabled={!selectedPackage}
                onClick={() => selectedPackage && startExamSession(selectedPackage)}
                className="gap-2 font-bold shrink-0"
              >
                <BookOpen className="size-4" />
                Start Full Examination
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>

          {/* Right 4 Cols: Linear A Level Combined Grade + Past Full Paper History */}
          <div className="lg:col-span-4 space-y-5">
            {linearCombination && (
              <Card className="border-emerald-500/35 bg-gradient-to-br from-emerald-500/10 via-card to-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Trophy className="size-4 text-emerald-500" />
                    Full Linear A Level Projection (/180)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Combines your highest AS (/90) and A2 (/90) Full Paper scores.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-extrabold font-mono">
                        {linearCombination.computed.total}/180
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {linearCombination.computed.percentage}% · {linearCombination.computed.seriesLabel}
                      </div>
                    </div>
                    <div
                      className={cn(
                        "size-14 rounded-xl border-2 flex items-center justify-center text-2xl font-black",
                        gradeBadgeClasses(linearCombination.computed.grade),
                      )}
                    >
                      {linearCombination.computed.grade}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="rounded-lg border p-2 bg-background/60">
                      AS Best: {linearCombination.bestAs.combinedAwarded}/90
                    </div>
                    <div className="rounded-lg border p-2 bg-background/60">
                      A2 Best: {linearCombination.bestA2.combinedAwarded}/90
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <History className="size-4 text-primary" />
                  Your Full Paper Statements
                </CardTitle>
                <CardDescription className="text-xs">
                  Click any past examination to inspect its full AO report and Cambridge grade.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {historyQuery.isLoading ? (
                  <div className="text-xs text-muted-foreground flex items-center gap-2 py-4">
                    <Loader2 className="size-3.5 animate-spin" /> Loading history...
                  </div>
                ) : (historyQuery.data?.summaries ?? []).length === 0 ? (
                  <div className="rounded-xl border border-dashed p-5 text-center space-y-1.5">
                    <Award className="size-7 text-muted-foreground/60 mx-auto" />
                    <p className="text-xs font-semibold text-foreground">No full papers attempted yet</p>
                    <p className="text-[11px] text-muted-foreground">
                      Complete your first Paper 2 + Paper 1 or Paper 4 + Paper 3 mock to unlock your
                      official Statement of Results.
                    </p>
                  </div>
                ) : (
                  (historyQuery.data?.summaries ?? []).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openSavedResult(item.id)}
                      className="w-full text-left rounded-xl border border-border/80 bg-background/60 hover:border-primary/40 hover:bg-muted/40 p-3 transition-all flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold text-foreground truncate">
                          {item.packageTitle}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          Written {item.writtenAwarded}/60
                          {item.mcqAwarded !== null ? ` · MCQ ${item.mcqAwarded}/30` : ""} ·{" "}
                          {new Date(item.submittedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold">
                          {item.combinedAwarded}/{item.combinedMax}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn("font-mono font-black px-2", gradeBadgeClasses(item.cambridgeGrade))}
                        >
                          {item.cambridgeGrade}
                        </Badge>
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
