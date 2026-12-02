import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { supabaseAdmin } from "@/integrations/backend/client.server";
import { PRELOADED_DATA_RESPONSE_PAPERS } from "@/lib/data-response/preloaded-papers";
import {
  buildDataResponsePaperResult,
  gradeFullDataResponsePaper,
  markDataResponseQuestion,
} from "@/lib/data-response/marking-engine.server";
import type { QuestionEvaluationResult } from "@/lib/data-response/types";
import { defaultSplitForMaxMark } from "@/lib/examiner/config";
import { gradeEssay } from "@/lib/examiner/grade.server";
import { getUserSubscriptionDetails } from "@/lib/subscription.server";
import { computeFullPaperOutcome, scoreMcqAnswers } from "./full-paper/scoring";
import type {
  CompletedMcqAttemptLink,
  FullPaperAttemptSummary,
  FullPaperEssayChoice,
  FullPaperPackage,
  FullPaperSectionEssayResult,
  FullPaperSubmissionResult,
  PairedMcqPaperOption,
} from "./full-paper/types";

const FULL_PAPER_DEF_PREFIX = "__SYS_FULL_PAPER_";

const MICRO_KEYWORDS =
  /\b(demand|supply|elasticit|ped|pes|yed|xed|subsid|indirect tax|maximum price|minimum price|market failure|externalit|merit good|demerit good|public good|monopol|oligopol|contestab|ppc|opportunity cost|consumer surplus|producer surplus|price mechanism|efficiency|labour market|wage|buffer stock)\b/i;
const MACRO_KEYWORDS =
  /\b(inflation|deflation|unemployment|aggregate demand|aggregate supply|fiscal policy|monetary policy|supply[- ]side|interest rate|exchange rate|balance of payments|current account|economic growth|gdp|tariff|protectionism|free trade|comparative advantage|terms of trade|recession|multiplier|development|living standards)\b/i;

// Curated authentic Cambridge 9708 fallback pairs so Full Paper Simulator works 100% reliably
const FALLBACK_AS_MICRO: [FullPaperEssayChoice, FullPaperEssayChoice] = [
  {
    id: "as-micro-q2",
    section: "B",
    choiceNumber: 2,
    label: "Question 2 · Microeconomics (Market Failure & Intervention)",
    topic: "Market Failure & Indirect Taxes",
    totalMarks: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText:
          "Explain, with the help of a diagram, why demerit goods such as sugary drinks are overconsumed in a free market and how an indirect tax affects market equilibrium. [8]",
        maxMark: 8,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText:
          "Assess whether an indirect tax is the most effective government policy to reduce the consumption of demerit goods. [12]",
        maxMark: 12,
      },
    ],
  },
  {
    id: "as-micro-q3",
    section: "B",
    choiceNumber: 3,
    label: "Question 3 · Microeconomics (Subsidies & Price Controls)",
    topic: "Subsidies & Consumer/Producer Surplus",
    totalMarks: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText:
          "Explain, with the help of a diagram, how a government subsidy affects consumer surplus and producer surplus in a market. [8]",
        maxMark: 8,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText:
          "Assess whether maximum prices are always an effective method for governments to improve affordability of essential goods such as housing. [12]",
        maxMark: 12,
      },
    ],
  },
];

const FALLBACK_AS_MACRO: [FullPaperEssayChoice, FullPaperEssayChoice] = [
  {
    id: "as-macro-q4",
    section: "C",
    choiceNumber: 4,
    label: "Question 4 · Macroeconomics (Inflation & Policy)",
    topic: "Inflation & Macroeconomic Policies",
    totalMarks: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText:
          "Explain, with the help of an AD/AS diagram, the difference between demand-pull inflation and cost-push inflation. [8]",
        maxMark: 8,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText:
          "Assess whether contractionary monetary policy is the best method to reduce a high rate of inflation. [12]",
        maxMark: 12,
      },
    ],
  },
  {
    id: "as-macro-q5",
    section: "C",
    choiceNumber: 5,
    label: "Question 5 · Macroeconomics (Trade & Exchange Rates)",
    topic: "Exchange Rates & Current Account",
    totalMarks: 20,
    parts: [
      {
        partKey: "a",
        partLabel: "(a) [8 marks]",
        questionText:
          "Explain how a depreciation in a country's floating exchange rate may affect its current account balance and domestic inflation. [8]",
        maxMark: 8,
      },
      {
        partKey: "b",
        partLabel: "(b) [12 marks]",
        questionText:
          "Assess whether protectionist tariffs are the most effective way to correct a persistent current account deficit. [12]",
        maxMark: 12,
      },
    ],
  },
];

const FALLBACK_A2_MICRO: [FullPaperEssayChoice, FullPaperEssayChoice] = [
  {
    id: "a2-micro-q2",
    section: "B",
    choiceNumber: 2,
    label: "Question 2 · Microeconomics (Market Structures & Efficiency)",
    topic: "Monopoly, Contestability & Efficiency",
    totalMarks: 20,
    parts: [
      {
        partKey: "main",
        partLabel: "[20 marks]",
        questionText:
          "Evaluate whether a monopoly market structure is always less desirable for consumers than a perfectly competitive market. [20]",
        maxMark: 20,
      },
    ],
  },
  {
    id: "a2-micro-q3",
    section: "B",
    choiceNumber: 3,
    label: "Question 3 · Microeconomics (Labour Markets & Government Intervention)",
    topic: "Labour Markets & Minimum Wage",
    totalMarks: 20,
    parts: [
      {
        partKey: "main",
        partLabel: "[20 marks]",
        questionText:
          "Evaluate whether the introduction of a national minimum wage will always lead to higher unemployment in an imperfectly competitive labour market. [20]",
        maxMark: 20,
      },
    ],
  },
];

const FALLBACK_A2_MACRO: [FullPaperEssayChoice, FullPaperEssayChoice] = [
  {
    id: "a2-macro-q4",
    section: "C",
    choiceNumber: 4,
    label: "Question 4 · Macroeconomics (Fiscal, Monetary & Supply-Side Policy)",
    topic: "Macroeconomic Policy Conflicts",
    totalMarks: 20,
    parts: [
      {
        partKey: "main",
        partLabel: "[20 marks]",
        questionText:
          "Evaluate whether supply-side policies are more effective than demand-side policies in achieving sustainable economic growth without causing inflation. [20]",
        maxMark: 20,
      },
    ],
  },
  {
    id: "a2-macro-q5",
    section: "C",
    choiceNumber: 5,
    label: "Question 5 · Macroeconomics (Globalisation & Balance of Payments)",
    topic: "Exchange Rates & Globalisation",
    totalMarks: 20,
    parts: [
      {
        partKey: "main",
        partLabel: "[20 marks]",
        questionText:
          "Evaluate whether a floating exchange rate system is the most effective mechanism for correcting a persistent current account deficit. [20]",
        maxMark: 20,
      },
    ],
  },
];

function buildPackagesWithBankEssays(params: {
  bankEssays: Array<{
    id: string;
    level: string;
    topic: string;
    exam_series: string | null;
    question_text: string;
    max_mark: number;
  }>;
  mcqPapers: PairedMcqPaperOption[];
}): FullPaperPackage[] {
  const { bankEssays, mcqPapers } = params;

  const as8Micro = bankEssays.filter((e) => e.level === "as" && e.max_mark === 8 && MICRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));
  const as12Micro = bankEssays.filter((e) => e.level === "as" && e.max_mark === 12 && MICRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));
  const as8Macro = bankEssays.filter((e) => e.level === "as" && e.max_mark === 8 && MACRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));
  const as12Macro = bankEssays.filter((e) => e.level === "as" && e.max_mark === 12 && MACRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));

  const a2Micro = bankEssays.filter((e) => e.level === "a2" && e.max_mark === 20 && MICRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));
  const a2Macro = bankEssays.filter((e) => e.level === "a2" && e.max_mark === 20 && MACRO_KEYWORDS.test(`${e.topic} ${e.question_text}`));

  return PRELOADED_DATA_RESPONSE_PAPERS.map((drPaper, idx) => {
    const isAs = drPaper.qualificationLevel === "as";
    const yearMatch = drPaper.examSeries.match(/(20\d{2})/);
    const paperYear = yearMatch ? Number(yearMatch[1]) : null;

    // Pair with closest matching official Cambridge MCQ paper (Paper 1 for AS, Paper 3 for A2)
    const levelMcqs = mcqPapers.filter((m) => m.level === drPaper.qualificationLevel);
    const sameYearMcq = paperYear
      ? levelMcqs.find((m) => m.examYear === paperYear) ?? levelMcqs[0]
      : levelMcqs[0];

    let sectionBChoices: [FullPaperEssayChoice, FullPaperEssayChoice];
    let sectionCChoices: [FullPaperEssayChoice, FullPaperEssayChoice];

    if (isAs) {
      const makeAsChoice = (
        sec: "B" | "C",
        num: 2 | 3 | 4 | 5,
        pool8: typeof as8Micro,
        pool12: typeof as12Micro,
        offset: number,
        fallback: FullPaperEssayChoice,
      ): FullPaperEssayChoice => {
        if (pool8.length === 0 || pool12.length === 0) return fallback;
        const q8 = pool8[offset % pool8.length]!;
        const q12 = pool12[offset % pool12.length]!;
        return {
          id: `${drPaper.id}-q${num}`,
          section: sec,
          choiceNumber: num,
          label: `Question ${num} · ${sec === "B" ? "Microeconomics" : "Macroeconomics"} (${q12.topic})`,
          topic: q12.topic,
          examSeries: q12.exam_series ?? undefined,
          totalMarks: 20,
          parts: [
            {
              partKey: "a",
              partLabel: "(a) [8 marks]",
              questionText: q8.question_text,
              maxMark: 8,
            },
            {
              partKey: "b",
              partLabel: "(b) [12 marks]",
              questionText: q12.question_text,
              maxMark: 12,
            },
          ],
        };
      };

      sectionBChoices = [
        makeAsChoice("B", 2, as8Micro, as12Micro, idx * 2, FALLBACK_AS_MICRO[0]),
        makeAsChoice("B", 3, as8Micro, as12Micro, idx * 2 + 1, FALLBACK_AS_MICRO[1]),
      ];
      sectionCChoices = [
        makeAsChoice("C", 4, as8Macro, as12Macro, idx * 2, FALLBACK_AS_MACRO[0]),
        makeAsChoice("C", 5, as8Macro, as12Macro, idx * 2 + 1, FALLBACK_AS_MACRO[1]),
      ];
    } else {
      const makeA2Choice = (
        sec: "B" | "C",
        num: 2 | 3 | 4 | 5,
        pool20: typeof a2Micro,
        offset: number,
        fallback: FullPaperEssayChoice,
      ): FullPaperEssayChoice => {
        if (pool20.length === 0) return fallback;
        const q20 = pool20[offset % pool20.length]!;
        return {
          id: `${drPaper.id}-q${num}`,
          section: sec,
          choiceNumber: num,
          label: `Question ${num} · ${sec === "B" ? "Microeconomics" : "Macroeconomics"} (${q20.topic})`,
          topic: q20.topic,
          examSeries: q20.exam_series ?? undefined,
          totalMarks: 20,
          parts: [
            {
              partKey: "main",
              partLabel: "[20 marks]",
              questionText: q20.question_text,
              maxMark: 20,
            },
          ],
        };
      };

      sectionBChoices = [
        makeA2Choice("B", 2, a2Micro, idx * 2, FALLBACK_A2_MICRO[0]),
        makeA2Choice("B", 3, a2Micro, idx * 2 + 1, FALLBACK_A2_MICRO[1]),
      ];
      sectionCChoices = [
        makeA2Choice("C", 4, a2Macro, idx * 2, FALLBACK_A2_MACRO[0]),
        makeA2Choice("C", 5, a2Macro, idx * 2 + 1, FALLBACK_A2_MACRO[1]),
      ];
    }

    return {
      id: drPaper.id,
      title: `${isAs ? "AS Full Paper 2 + Paper 1" : "A Level Full Paper 4 + Paper 3"} · ${drPaper.seriesLabel} (${drPaper.extract.title})`,
      qualificationLevel: drPaper.qualificationLevel,
      writtenPaperCode: `9708/${drPaper.paperNumber}`,
      mcqPaperCode: isAs ? `9708/1${drPaper.paperNumber.slice(-1)}` : `9708/3${drPaper.paperNumber.slice(-1)}`,
      seriesLabel: drPaper.seriesLabel,
      writtenDurationMinutes: 120,
      mcqDurationMinutes: isAs ? 60 : 75,
      sectionA: drPaper,
      sectionBChoices,
      sectionCChoices,
      defaultMcqPaperId: sameYearMcq?.id ?? null,
    };
  });
}

export const listFullPaperPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = supabaseAdmin as any;
    const [essaysRes, mcqRes, historyRes] = await Promise.all([
      admin
        .from("bank_essay_questions")
        .select("id, level, topic, exam_series, question_text, max_mark")
        .eq("status", "approved")
        .in("max_mark", [8, 12, 20])
        .limit(400),
      admin
        .from("mcq_pdf_papers")
        .select("id, title, level, exam_year, exam_series, question_count, qp_url")
        .order("exam_year", { ascending: false })
        .order("title", { ascending: true })
        .limit(300),
      context.supabase
        .from("mcq_pdf_attempts")
        .select("id, paper_id, title, level, score, total, completed_at")
        .eq("user_id", context.userId)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false })
        .limit(50),
    ]);

    const mcqPapers: PairedMcqPaperOption[] = ((mcqRes.data ?? []) as any[]).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      level: r.level === "a2" ? "a2" : "as",
      examYear: typeof r.exam_year === "number" ? r.exam_year : null,
      examSeries: typeof r.exam_series === "string" ? r.exam_series : null,
      questionCount: Number(r.question_count ?? 30),
      qpUrl: typeof r.qp_url === "string" ? r.qp_url : null,
      qpPath: null,
    }));

    const completedMcqAttempts: CompletedMcqAttemptLink[] = ((historyRes.data ?? []) as any[]).map((r) => ({
      attemptId: String(r.id),
      paperId: r.paper_id ? String(r.paper_id) : null,
      title: String(r.title),
      level: r.level === "a2" ? "a2" : "as",
      score: Number(r.score ?? 0),
      total: Number(r.total ?? 30),
      completedAt: String(r.completed_at),
    }));

    const packages = buildPackagesWithBankEssays({
      bankEssays: (essaysRes.data ?? []) as any[],
      mcqPapers,
    });

    return {
      packages,
      mcqPapers,
      completedMcqAttempts,
    };
  });

const GradeFullPaperInput = z.object({
  packageId: z.string().min(1),
  examMode: z.enum(["combined", "written_only"]).default("combined"),
  seriesId: z.string().optional().default("all_average"),
  sectionAAnswers: z.record(z.string()),
  sectionBChoice: z.object({
    id: z.string(),
    label: z.string(),
    topic: z.string(),
    parts: z.array(
      z.object({
        partKey: z.string(),
        partLabel: z.string(),
        questionText: z.string(),
        maxMark: z.number().int().min(4).max(20),
        essayText: z.string(),
      }),
    ),
  }),
  sectionCChoice: z.object({
    id: z.string(),
    label: z.string(),
    topic: z.string(),
    parts: z.array(
      z.object({
        partKey: z.string(),
        partLabel: z.string(),
        questionText: z.string(),
        maxMark: z.number().int().min(4).max(20),
        essayText: z.string(),
      }),
    ),
  }),
  mcqPaperId: z.string().nullable().optional(),
  mcqAnswers: z.record(z.enum(["A", "B", "C", "D"])).optional(),
  linkedMcqAttemptId: z.string().nullable().optional(),
});

const SectionAQuestionInput = z.object({
  packageId: z.string().min(1),
  questionNumber: z.string().min(1),
  studentAnswer: z.string(),
  priorAnswersSummary: z.string().optional(),
  checkQuota: z.boolean().optional(),
});

const EssayPartInput = z.object({
  partKey: z.string(),
  partLabel: z.string(),
  questionText: z.string(),
  maxMark: z.number().int().min(4).max(20),
  essayText: z.string(),
});

const GradeEssayPartInput = z.object({
  packageId: z.string().min(1),
  part: EssayPartInput,
});

const FinalizeFullPaperInput = z.object({
  packageId: z.string().min(1),
  examMode: z.enum(["combined", "written_only"]).default("combined"),
  seriesId: z.string().optional().default("all_average"),
  sectionAQuestionResults: z.record(z.unknown()),
  sectionBChoice: z.object({
    id: z.string(),
    label: z.string(),
    topic: z.string(),
    parts: z.array(z.unknown()),
  }),
  sectionCChoice: z.object({
    id: z.string(),
    label: z.string(),
    topic: z.string(),
    parts: z.array(z.unknown()),
  }),
  mcqPaperId: z.string().nullable().optional(),
  mcqAnswers: z.record(z.enum(["A", "B", "C", "D"])).optional(),
  linkedMcqAttemptId: z.string().nullable().optional(),
});

async function gradeSingleEssayPart(params: {
  admin: any;
  supabase: any;
  userId: string;
  part: z.infer<typeof EssayPartInput>;
}) {
  const { admin, supabase, userId, part } = params;
  const { stripEmptyAndBrokenDiagramTags } = await import("./diagram-detection");
  const trimmed = stripEmptyAndBrokenDiagramTags(part.essayText || "").trim();
  if (trimmed.length < 30) {
    return {
      partKey: part.partKey,
      partLabel: part.partLabel,
      questionText: part.questionText,
      maxMark: part.maxMark,
      awardedMark: 0,
      essayText: trimmed,
      grading: null,
      wasBlank: true,
    };
  }
  const split = defaultSplitForMaxMark(part.maxMark, undefined, part.questionText);
  const outcome = await gradeEssay(admin || supabase, {
    question: part.questionText,
    essayText: trimmed,
    maxMark: part.maxMark,
    split,
    pipelineTier: "frontier",
    isBudgetTier: false,
    userId,
    skipSyllabusPreflight: true,
  });
  return {
    partKey: part.partKey,
    partLabel: part.partLabel,
    questionText: part.questionText,
    maxMark: part.maxMark,
    awardedMark: outcome.grading.total_mark,
    essayText: trimmed,
    grading: outcome.grading,
    wasBlank: false,
  };
}

async function resolveMcqOutcome(params: {
  supabase: any;
  admin: any;
  userId: string;
  examMode: "combined" | "written_only";
  linkedMcqAttemptId?: string | null;
  mcqPaperId?: string | null;
  mcqAnswers?: Record<string, "A" | "B" | "C" | "D">;
}): Promise<FullPaperSubmissionResult["mcq"]> {
  const { supabase, admin, userId, examMode, linkedMcqAttemptId, mcqPaperId, mcqAnswers } = params;
  if (examMode !== "combined") return null;
  if (linkedMcqAttemptId) {
    const { data: attemptRow } = await supabase
      .from("mcq_pdf_attempts")
      .select("id, paper_id, title, score, total")
      .eq("id", linkedMcqAttemptId)
      .eq("user_id", userId)
      .maybeSingle();
    if (attemptRow) {
      const score = Number((attemptRow as any).score ?? 0);
      const total = Number((attemptRow as any).total ?? 30);
      return {
        source: "linked_attempt",
        paperId: (attemptRow as any).paper_id ?? null,
        paperTitle: String((attemptRow as any).title),
        score,
        total,
        percentage: total > 0 ? Math.round((score / total) * 100) : 0,
      };
    }
  } else if (mcqPaperId) {
    const { data: mcqRow } = await admin
      .from("mcq_pdf_papers")
      .select("id, title, answer_key")
      .eq("id", mcqPaperId)
      .maybeSingle();
    if (mcqRow && mcqRow.answer_key) {
      const numericAnswers: Record<number, "A" | "B" | "C" | "D"> = {};
      for (const [k, v] of Object.entries(mcqAnswers ?? {})) {
        const n = Number(k);
        if (Number.isFinite(n) && n >= 1) numericAnswers[n] = v;
      }
      return scoreMcqAnswers({
        paperId: String(mcqRow.id),
        paperTitle: String(mcqRow.title),
        answers: numericAnswers,
        answerKey: mcqRow.answer_key as Record<string, "A" | "B" | "C" | "D">,
      });
    }
  }
  return null;
}

async function persistFullPaperOutcome(admin: any, userId: string, packageId: string, outcome: FullPaperSubmissionResult) {
  try {
    await admin.from("definitions").insert({
      term: `${FULL_PAPER_DEF_PREFIX}${userId}_${outcome.id}`,
      definition_text: JSON.stringify(outcome),
      category: "full_paper_attempt",
      source_label: packageId,
    });
  } catch (err) {
    console.warn("[full-paper] Could not persist attempt:", err);
  }
}

/** Grades one Section A Data Response sub-question in its own isolated Worker invocation. */
export const gradeFullPaperSectionAQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SectionAQuestionInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const drPaper = PRELOADED_DATA_RESPONSE_PAPERS.find((p) => p.id === data.packageId);
    if (!drPaper) {
      throw new Error(`Full Paper package "${data.packageId}" not found.`);
    }
    const { requirePaidProAccess } = await import("./pro-guard.server");
    await requirePaidProAccess(context, { requireEssayQuota: Boolean(data.checkQuota) });

    const question = drPaper.questions.find(
      (q) => q.number === data.questionNumber || q.id === data.questionNumber,
    );
    if (!question) {
      throw new Error(`Section A question "${data.questionNumber}" not found in "${data.packageId}".`);
    }

    const questionResult = await markDataResponseQuestion({
      extract: drPaper.extract,
      question,
      studentAnswer: data.studentAnswer.trim(),
      priorAnswersSummary: data.priorAnswersSummary,
      userId,
    });

    return { questionResult };
  });

/** Grades one Section B or C essay part in its own isolated Worker invocation using V10-Frontier. */
export const gradeFullPaperEssayPart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GradeEssayPartInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const admin = supabaseAdmin as any;
    const { requirePaidProAccess } = await import("./pro-guard.server");
    await requirePaidProAccess(context);

    const partResult = await gradeSingleEssayPart({
      admin,
      supabase,
      userId,
      part: data.part,
    });

    return { partResult };
  });

/** Compiles graded Section A/B/C parts, scores paired MCQ, persists attempt, and returns Statement of Results. */
export const finalizeFullPaperAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => FinalizeFullPaperInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const admin = supabaseAdmin as any;

    const drPaper = PRELOADED_DATA_RESPONSE_PAPERS.find((p) => p.id === data.packageId);
    if (!drPaper) {
      throw new Error(`Full Paper package "${data.packageId}" not found.`);
    }
    const { requirePaidProAccess } = await import("./pro-guard.server");
    await requirePaidProAccess(context);

    const sectionAResult = buildDataResponsePaperResult({
      paper: drPaper,
      questionResults: data.sectionAQuestionResults as Record<string, QuestionEvaluationResult>,
    });

    const buildEssaySection = (
      section: "B" | "C",
      choice: typeof data.sectionBChoice,
    ): FullPaperSectionEssayResult => {
      const parts = choice.parts as FullPaperSectionEssayResult["parts"];
      return {
        section,
        choiceId: choice.id,
        choiceLabel: choice.label,
        topic: choice.topic,
        awardedMark: parts.reduce((s, p) => s + Number(p.awardedMark ?? 0), 0),
        maxMark: parts.reduce((s, p) => s + Number(p.maxMark ?? 0), 0),
        parts,
      };
    };

    const mcqResult = await resolveMcqOutcome({
      supabase,
      admin,
      userId,
      examMode: data.examMode,
      linkedMcqAttemptId: data.linkedMcqAttemptId,
      mcqPaperId: data.mcqPaperId,
      mcqAnswers: data.mcqAnswers,
    });

    const isAs = drPaper.qualificationLevel === "as";
    const outcome = computeFullPaperOutcome({
      packageId: drPaper.id,
      packageTitle: `${isAs ? "AS Paper 2 + Paper 1" : "A Level Paper 4 + Paper 3"} · ${drPaper.seriesLabel}`,
      qualificationLevel: drPaper.qualificationLevel,
      examMode: data.examMode,
      seriesId: data.seriesId,
      sectionA: sectionAResult,
      sectionB: buildEssaySection("B", data.sectionBChoice),
      sectionC: buildEssaySection("C", data.sectionCChoice),
      mcq: mcqResult,
      pipelineVersion: "V10-Frontier",
    });

    await persistFullPaperOutcome(admin, userId, drPaper.id, outcome);
    return { result: outcome };
  });

export const gradeFullPaperAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GradeFullPaperInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const admin = supabaseAdmin as any;

    const drPaper = PRELOADED_DATA_RESPONSE_PAPERS.find((p) => p.id === data.packageId);
    if (!drPaper) {
      throw new Error(`Full Paper package "${data.packageId}" not found.`);
    }

    const { requirePaidProAccess } = await import("./pro-guard.server");
    await requirePaidProAccess(context, { requireEssayQuota: true });

    const gradeSectionChoice = async (
      section: "B" | "C",
      choice: typeof data.sectionBChoice,
    ): Promise<FullPaperSectionEssayResult> => {
      const partResults = await Promise.all(
        choice.parts.map((part) => gradeSingleEssayPart({ admin, supabase, userId, part })),
      );
      return {
        section,
        choiceId: choice.id,
        choiceLabel: choice.label,
        topic: choice.topic,
        awardedMark: partResults.reduce((s, p) => s + p.awardedMark, 0),
        maxMark: partResults.reduce((s, p) => s + p.maxMark, 0),
        parts: partResults,
      };
    };

    const [sectionAResult, sectionBResult, sectionCResult] = await Promise.all([
      gradeFullDataResponsePaper({
        paper: drPaper,
        answers: data.sectionAAnswers,
        userId,
      }),
      gradeSectionChoice("B", data.sectionBChoice),
      gradeSectionChoice("C", data.sectionCChoice),
    ]);

    const mcqResult = await resolveMcqOutcome({
      supabase,
      admin,
      userId,
      examMode: data.examMode,
      linkedMcqAttemptId: data.linkedMcqAttemptId,
      mcqPaperId: data.mcqPaperId,
      mcqAnswers: data.mcqAnswers,
    });

    const isAs = drPaper.qualificationLevel === "as";
    const outcome = computeFullPaperOutcome({
      packageId: drPaper.id,
      packageTitle: `${isAs ? "AS Paper 2 + Paper 1" : "A Level Paper 4 + Paper 3"} · ${drPaper.seriesLabel}`,
      qualificationLevel: drPaper.qualificationLevel,
      examMode: data.examMode,
      seriesId: data.seriesId,
      sectionA: sectionAResult,
      sectionB: sectionBResult,
      sectionC: sectionCResult,
      mcq: mcqResult,
      pipelineVersion: "V10-Frontier",
    });

    await persistFullPaperOutcome(admin, userId, drPaper.id, outcome);

    return { result: outcome };
  });

export const listMyFullPaperAttempts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = supabaseAdmin as any;
    const prefix = `${FULL_PAPER_DEF_PREFIX}${context.userId}_`;
    const { data } = await admin
      .from("definitions")
      .select("term, definition_text, created_at")
      .eq("category", "full_paper_attempt")
      .ilike("term", `${prefix}%`)
      .order("created_at", { ascending: false })
      .limit(20);

    const summaries: FullPaperAttemptSummary[] = [];
    const resultsById: Record<string, FullPaperSubmissionResult> = {};

    for (const row of data ?? []) {
      try {
        const parsed = JSON.parse(String(row.definition_text)) as FullPaperSubmissionResult;
        if (!parsed?.id) continue;
        resultsById[parsed.id] = parsed;
        summaries.push({
          id: parsed.id,
          packageId: parsed.packageId,
          packageTitle: parsed.packageTitle,
          qualificationLevel: parsed.qualificationLevel,
          examMode: parsed.examMode,
          combinedAwarded: parsed.combinedAwarded,
          combinedMax: parsed.combinedMax,
          combinedPercentage: parsed.combinedPercentage,
          cambridgeGrade: parsed.cambridgeGrade,
          writtenAwarded: parsed.writtenAwarded,
          mcqAwarded: parsed.mcq ? parsed.mcq.score : null,
          submittedAt: parsed.submittedAt,
        });
      } catch {
        /* skip malformed row */
      }
    }

    return { summaries, resultsById };
  });
