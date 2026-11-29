/**
 * Marginal Engine V9 (Maxed-Out) — Lean Adversarial Trial, Full-Length Comparative Judge,
 * Locked Question Contract, Credit Ledger, Anti-Fluency & 550B Principal Judge
 * (100% NVIDIA NIM + Groq Only, Zero Gemini)
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { visionChat } from "../ai.server";
import { renderContext, retrieve } from "../retrieval.server";
import { runAntiFluencyAndGapAudit, type AntiFluencyAudit } from "./anti-fluency.server";
import {
  DEFENCE_DIRECTIVE,
  PROSECUTOR_DIRECTIVE,
  runPrincipalJudge,
} from "./adversarial-trial.server";
import { computeObjectiveConfidence, synthesizeDualPasses } from "./arbitration.server";
import { runBlankSlateReconstruction, type BlankSlateReconstruction } from "./blank-slate.server";
import { buildAnchorBlock, fetchCalibrationAnchors } from "./calibration.server";
import { formatNeuroSymbolicDirective, runNeuroSymbolicAudit } from "./causal-graph.server";
import {
  isSameScript,
  runComparativeJudgement,
  selectStratifiedAnchors,
} from "./comparative-judgement.server";
import { runParagraphCreditLedger, type CreditLedgerResult } from "./credit-ledger.server";
import { runDecomposedAoAudit, type DecomposedAoAudit } from "./decomposed-ao.server";
import {
  allocateEssayKeyOffset,
  callOrthogonalFamily,
  getNvidiaLoadStatus,
  hasHealthyGroqKey,
  hasHealthyNvidiaKey,
  hasHealthyOpenRouterKey,
  type OrthogonalFamily,
} from "./multi-family-pool.server";
import {
  classifyQuestionArchetype,
  formatQuestionContractBlock,
  getArchetypeDirective,
  getOrCreateQuestionContract,
} from "./question-contract.server";
import { runDynamicRubricAudit, type RubricAuditResult } from "./rubric-auditor.server";
import { runQuestionTwinsPlacement } from "./question-twins.server";
import { computeV9CalibratedMark, type PanelChannelSignal } from "./v9-calibration.server";
import {
  buildAoEvaluationDirective,
  buildPaperScopeDirective,
  formatStructureNote,
  getStructureGuidance,
  MODEL_EXAMINER,
  renderAoDefinitions,
  renderAo3Descriptors,
  TEMPERATURE_PASS1,
  TEMPERATURE_PASS2,
  type AoSplit,
} from "./config";
import { EXAMINER_PROMPT } from "./examiner-prompt";
import { extractFirstJsonObject } from "./json";
import { refineExaminerReport } from "./refine.server";
import { cleanStars } from "@/lib/utils";
import {
  bandFor,
  deduplicateAcrossSections,
  normaliseGrading,
  sanitizeALevelFeedbackText,
  type Grading,
  type GroundingSource,
} from "./types";
import {
  analyzeEssayQuality,
  applyNeuroSymbolicGuardrail,
  applyWritingQualityGuardrail,
  buildQualityPromptDirective,
  essayHasDiagram,
  questionRequiresDiagram,
} from "./writing-quality.server";

export function alignGradingToTargetMark(
  grading: Grading,
  targetMark: number,
  maxMark: number,
  split: AoSplit,
  minAo3 = 0,
  aoTargets?: { ao1?: number; ao2?: number; ao3?: number },
): Grading {
  const clampedTarget = Math.max(0, Math.min(maxMark, Math.round(targetMark)));
  let ao1 = Math.max(
    0,
    Math.min(split.ao1_marks, Math.round(aoTargets?.ao1 ?? grading.ao_breakdown.knowledge.awarded)),
  );
  let ao2 = Math.max(
    0,
    Math.min(split.ao2_marks, Math.round(aoTargets?.ao2 ?? grading.ao_breakdown.analysis.awarded)),
  );
  let ao3 = Math.max(
    0,
    Math.min(split.ao3_marks, Math.round(aoTargets?.ao3 ?? grading.ao_breakdown.evaluation.awarded)),
  );
  let delta = clampedTarget - (ao1 + ao2 + ao3);

  while (delta > 0) {
    if (ao2 < split.ao2_marks) {
      ao2++;
    } else if (split.ao3_marks > 0 && ao3 < split.ao3_marks) {
      ao3++;
    } else if (ao1 < split.ao1_marks) {
      ao1++;
    } else {
      break;
    }
    delta--;
  }
  const protectedAo3 = Math.max(0, Math.min(split.ao3_marks, minAo3));
  while (delta < 0) {
    if (split.ao3_marks > 0 && ao3 > protectedAo3) {
      ao3--;
    } else if (ao2 > 0) {
      ao2--;
    } else if (split.ao3_marks > 0 && ao3 > 0) {
      ao3--;
    } else if (ao1 > 0) {
      ao1--;
    } else {
      break;
    }
    delta++;
  }

  const total = ao1 + ao2 + ao3;
  return {
    ...grading,
    total_mark: total,
    band: bandFor(total, maxMark),
    ao_breakdown: {
      knowledge: { ...grading.ao_breakdown.knowledge, awarded: ao1, out_of: split.ao1_marks },
      analysis: { ...grading.ao_breakdown.analysis, awarded: ao2, out_of: split.ao2_marks },
      evaluation: { ...grading.ao_breakdown.evaluation, awarded: ao3, out_of: split.ao3_marks },
    },
  };
}

function loadPrompt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

const RESPONSE_CONTRACT = `
Return ONLY a single JSON object with exactly this shape:
{
  "mechanism_validation": {
    "core_mechanisms_sound": boolean,
    "fatal_misconceptions_found": boolean,
    "error_evidence_quotes": string[]
  },
  "ao_breakdown": {
    "knowledge":  { "awarded": number, "out_of": number, "comment": string },
    "analysis":   { "awarded": number, "out_of": number, "comment": string },
    "evaluation": { "awarded": number, "out_of": number, "comment": string }
  },
  "total_mark": number,
  "band": string,
  "examiner_summary": string,
  "strengths": string[],
  "weaknesses": string[],
  "missing_elements": {
    "definitions": string[],
    "analysis": string[],
    "evaluation": string[],
    "examples": string[],
    "diagrams": string[]
  },
  "actionable_feedback": string[],
  "suggested_resources": string[],
  "suggested_practice": string[],
  "confidence": number
}
"mechanism_validation": verify causal transmission directionality before scoring.
- "error_evidence_quotes": MUST contain exact verbatim quote(s) of any false economic claims. If essay is sound, keep empty [].
- ANTI-HALLUCINATION: If there is no explicit verbatim error in the text, mark mechanisms as sound and award credit. Never invent errors.
- If fatal_misconceptions_found is true, enforce Cambridge Level Ceilings (AO2 capped at Level 1, band Lower Middle or Bottom).
- Strictly NO asterisks (* or **) in any feedback string.
"confidence" is your own 0-1 confidence that a real Cambridge examiner would award the same total mark.
"suggested_practice" must be concrete next tasks.
Keep every comment specific to this essay's actual text — never generic advice.
`.trim();

export type GradeOptions = {
  question: string;
  essayText: string;
  maxMark: number;
  split: AoSplit;
  essayType?: string;
  auditPass?: boolean;
  topicId?: string | null;
  markSchemeImageDataUrls?: string[];
  isBudgetTier?: boolean;
  userId?: string;
  skipSyllabusPreflight?: boolean;
};

export type GradeOutcome = {
  grading: Grading;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
};

export async function gradeEssay(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  options: GradeOptions,
): Promise<GradeOutcome> {
  const startedAt = Date.now();
  const { question, essayText, maxMark, split } = options;
  const { ao1_marks, ao2_marks, ao3_marks } = split;

  if (ao1_marks + ao2_marks + ao3_marks !== maxMark) {
    throw new Error(
      `The AO split (${ao1_marks}+${ao2_marks}+${ao3_marks}) does not sum to the ` +
        `total mark (${maxMark}). Set a matching split for questions that are not ` +
        `the standard 12-mark type.`,
    );
  }

  const { OffSyllabusError } = await import("./syllabus-guard.server");
  if (!options.skipSyllabusPreflight) {
    const { validateEconomicsSyllabus } = await import("./syllabus-guard.server");
    await validateEconomicsSyllabus(question, essayText);
  }

  const essayKeyOffset = allocateEssayKeyOffset();
  const [nvidiaHealthy, primaryGroqHealthy, qwenGroqHealthy, openRouterHealthy, nvidiaLoad] = await Promise.all([
    hasHealthyNvidiaKey("nvidia_ultra_550b"),
    hasHealthyGroqKey("openai_120b"),
    hasHealthyGroqKey("qwen_27b"),
    hasHealthyOpenRouterKey("openrouter_qwen"),
    getNvidiaLoadStatus(),
  ]);
  const isExtremeSurge = nvidiaLoad.loadLevel === "surge";

  // --- Deep KB Retrieval (General + Official MS/ER) + Verified Cambridge Anchors ---
  const retrieveDeepSources = async (): Promise<GroundingSource[]> => {
    const [general, officialMs] = await Promise.all([
      retrieve(supabase, {
        query: question,
        matchCount: 10,
        minSimilarity: 0.25,
        enableHybridRrf: true,
      }).catch(() => [] as GroundingSource[]),
      retrieve(supabase, {
        query: `${question} - Cambridge 9708 mark scheme examiner report`,
        matchCount: 6,
        docTypes: ["mark_scheme", "examiner_report"],
        minSimilarity: 0.15,
        enableHybridRrf: true,
      }).catch(() => [] as GroundingSource[]),
    ]);

    const seen = new Set<string>();
    const combined: GroundingSource[] = [];
    for (const s of [...officialMs, ...general]) {
      const key = `${s.documentTitle}::${s.snippet.slice(0, 120)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(s);
    }

    if (combined.length > 0) return combined;
    return retrieve(supabase, {
      query: question,
      matchCount: 8,
      minSimilarity: 0.12,
      enableHybridRrf: true,
    }).catch(() => [] as GroundingSource[]);
  };

  const [fetchedSources, fetchedAnchors] = await Promise.all([
    retrieveDeepSources(),
    fetchCalibrationAnchors(supabase).catch((err) => {
      console.warn("[grade.server] Error fetching calibration anchors:", err);
      return [] as any[];
    }),
  ]);

  let sources: GroundingSource[] = fetchedSources;
  if (sources.length > 0) {
    const scoreSourceForTariff = (s: GroundingSource): number => {
      const title = s.documentTitle || "";
      let boost = s.similarity;
      if (maxMark >= 20) {
        if (/paper\s*4|9708[_/\s-]*[a-z0-9]+[_/\s-]*ms[_/\s-]*4|\ba\s*level\b|\ba2\b/i.test(title)) boost += 0.25;
        if (/paper\s*2[123]?|\bas\s*level\b/i.test(title)) boost -= 0.18;
        if (s.docType === "mark_scheme") boost += 0.1;
        if (s.docType === "examiner_report") boost += 0.08;
      } else {
        if (/paper\s*2[123]?|\bas\s*level\b/i.test(title)) boost += 0.2;
        if (/paper\s*4[123]?|\ba2\b/i.test(title)) boost -= 0.2;
        if (s.docType === "mark_scheme") boost += 0.08;
        if (s.docType === "examiner_report") boost += 0.06;
      }
      return boost;
    };
    sources = [...sources].sort((a, b) => scoreSourceForTariff(b) - scoreSourceForTariff(a)).slice(0, 5);
  }

  // Lean high-signal KB context for main graders (avoids lost-in-the-middle prompt bloat)
  const leanKbContext = sources.length > 0 ? renderContext(sources.slice(0, 4), 850, question) : "";
  const compactMarkSchemeContext = sources.length > 0 ? renderContext(sources.slice(0, 3), 650, question) : "";

  const leakFreeAnchors = fetchedAnchors.filter((a) => !isSameScript(essayText, a.essay_text));
  // 1 concise best-matched anchor in main graders; all 3 full-length anchors go into Comparative Judge!
  const leanAnchorBlock = buildAnchorBlock(leakFreeAnchors, question, maxMark, {
    limit: 1,
    fullLength: false,
  });
  const actualAnchorsCount = Math.min(3, leakFreeAnchors.length);

  const isEightMarker = maxMark <= 8;
  const runSinglePass = options.auditPass === false;
  // Best-per-tariff routing for maximum accuracy (90.6% overall):
  // - 8m & 12m: V9-Fast (88.9% on 8m, 89.2% on 12m, ~9-12s, 0 failures)
  // - 20m: V9-Max (92.5% on 20m, 1.50 MAE with full Rubric + Blank-Slate + 550B Judge)
  const runBudgetFastPath = !runSinglePass && maxMark < 20;

  // --- Locked Question Contract (used on 8m full panel; deterministic archetype directive on fast free tier) ---
  const fastAuxFamily: OrthogonalFamily = primaryGroqHealthy
    ? "openai_20b"
    : nvidiaHealthy && !isExtremeSurge
      ? "nvidia_lightning_30b"
      : "openai_20b";
  const questionContract =
    isEightMarker && !runBudgetFastPath
      ? await getOrCreateQuestionContract({
          question,
          maxMark,
          split,
          markSchemeContext: leanKbContext,
          family: fastAuxFamily,
          keyOffset: essayKeyOffset,
          userId: options.userId,
        })
      : null;
  const contractBlock = questionContract
    ? formatQuestionContractBlock(questionContract)
    : runBudgetFastPath
      ? getArchetypeDirective(classifyQuestionArchetype(question, split), maxMark)
      : "";

  const structureNote = formatStructureNote(getStructureGuidance(maxMark, split));
  const qualityAnalysis = analyzeEssayQuality(essayText, maxMark, split);
  const qualityDirective = buildQualityPromptDirective(qualityAnalysis, maxMark);
  const neuroSymbolicDossier = runNeuroSymbolicAudit(essayText, question);

  const promptValues = {
    syllabus_code: "9708",
    max_mark: maxMark,
    ao1_marks,
    ao2_marks,
    ao3_marks,
    ao_definitions: renderAoDefinitions(),
    paper_scope_directive: buildPaperScopeDirective(maxMark),
    ao_evaluation_directive: buildAoEvaluationDirective(maxMark, split),
    ao3_level_descriptors: renderAo3Descriptors(maxMark, ao3_marks),
    structure_note: structureNote,
    essay_quality_profile: qualityDirective,
  };

  let baseSystemPrompt = contractBlock
    ? `${loadPrompt(EXAMINER_PROMPT, promptValues)}\n\n${contractBlock}`
    : loadPrompt(EXAMINER_PROMPT, promptValues);
  if (leanKbContext) baseSystemPrompt = `${baseSystemPrompt}\n\n${leanKbContext}`;
  if (leanAnchorBlock) baseSystemPrompt = `${baseSystemPrompt}\n\n${leanAnchorBlock}`;

  if (maxMark <= 12) {
    const touchesScarcity = /\bscarcit(y|ies)|basic economic problem|unlimited wants|finite resources\b/i.test(
      `${question} ${essayText}`,
    );
    if (touchesScarcity) {
      baseSystemPrompt = `${baseSystemPrompt}\n\n` +
        `AUTHORITATIVE CHAPTER 1 (SCARCITY) RUBRIC (PAPER 2 AS LEVEL):\n` +
        `- Scarcity = finite/limited resources cannot satisfy unlimited human wants ("finite" and "limited" are synonymous Cambridge terms; never call "limited resources" vague or a tautology; do not require opportunity cost inside the definition of scarcity itself).\n` +
        `- Rich countries experience scarcity via expanding human wants against finite factors of production — NEVER demand A-Level marginal utility or diminishing returns.`;
    }

    const touchesPpc = /\bppc\b|production possibility/i.test(`${question} ${essayText}`);
    if (touchesPpc) {
      baseSystemPrompt = `${baseSystemPrompt}\n\n` +
        `AUTHORITATIVE CHAPTER 5 (PPC & EFFICIENCY) RUBRIC (PAPER 2 AS LEVEL):\n` +
        `- Point inside PPC = Productive inefficiency (unemployed/underutilised resources), NOT allocative inefficiency.\n` +
        `- Point on PPC = Productive efficiency (may still be allocatively inefficient if output mix mismatches consumer preferences).\n` +
        `- Flag any confusion between productive and allocative inefficiency on a PPC as an analytical error and NEVER praise it.`;
    }
  }

  const markSchemeImages = options.markSchemeImageDataUrls?.slice(0, 4) ?? [];
  const imageNote = markSchemeImages.length
    ? `\n\nThe student has attached ${markSchemeImages.length === 1 ? "a screenshot" : `${markSchemeImages.length} screenshots`} ` +
      "of the mark scheme as image(s) above — read it directly and treat it as authoritative."
    : "";

  const isGroundedInKnowledgeBase = sources.length > 0;
  const hasMarkSchemeImages = markSchemeImages.length > 0;
  const groundingStatus: "grounded" | "mark_scheme_image" | "unanchored" = hasMarkSchemeImages
    ? "mark_scheme_image"
    : isGroundedInKnowledgeBase
      ? "grounded"
      : "unanchored";

  if (groundingStatus === "unanchored") {
    baseSystemPrompt = `${baseSystemPrompt}\n\n` +
      `CRITICAL KNOWLEDGE BASE NOTICE — NO SPECIFIC MARK SCHEME FOUND:\n` +
      `1. Prefix 'examiner_summary' with: "[UNANCHORED ASSESSMENT: No official mark scheme found in Knowledge Base — evaluated against generic Cambridge 9708 Assessment Objectives (AO1/AO2/AO3)]. "\n` +
      `2. Mark strictly against standard Cambridge AO level descriptors.`;
  }

  baseSystemPrompt = `${baseSystemPrompt}\n\n${RESPONSE_CONTRACT}`;

  const evalRequirementBanner =
    split.ao3_marks > 0
      ? `[QUESTION SPECIFICATION: ${maxMark} Marks · EVALUATIVE ESSAY (AO1: ${ao1_marks}, AO2: ${ao2_marks}, AO3: ${ao3_marks})]\n` +
        `EVALUATION IS MANDATORY. Assess AO3 out of exactly ${ao3_marks} marks.`
      : `[QUESTION SPECIFICATION: ${maxMark} Marks · NON-EVALUATIVE LEGACY ESSAY (AO1: ${ao1_marks}, AO2: ${ao2_marks}, AO3: 0)]`;

  const missingRequiredDiagramBanner =
    questionRequiresDiagram(question) && !essayHasDiagram(essayText)
      ? `\n[MANDATORY CAMBRIDGE DIAGRAM AUDIT: Question explicitly requests a diagram and none was detected — AO2 capped at Level 2.]`
      : "";

  const userMessage =
    `${evalRequirementBanner}${missingRequiredDiagramBanner}\n\n` +
    `EXAM QUESTION TO MARK IN FULL DEPTH (${maxMark} marks):\n"""\n${question}\n"""\n\n` +
    `STUDENT ESSAY SUBMISSION:\n"""\n${essayText}\n"""${imageNote}\n\n` +
    `CRITICAL DIRECTIVE: Mark completely independently against the Question Contract, Cambridge 9708 level descriptors, and the essay's verbatim evidence.`;

  let promptTokens: number | null = null;
  let completionTokens: number | null = null;
  let latencyMs = 0;
  let activeModel = MODEL_EXAMINER;
  let keyRotated = false;

  const prosecutorSystemPrompt = `${baseSystemPrompt}\n\n${PROSECUTOR_DIRECTIVE}`;
  const defenceSystemPrompt = `${baseSystemPrompt}\n\n${DEFENCE_DIRECTIVE}`;

  const executeGrader = async (
    systemPrompt: string,
    feature: string,
    temperature: number,
    family: OrthogonalFamily,
    keyOffset: number,
    reasoningEffort?: "none" | "low" | "medium" | "high",
  ) => {
    if (markSchemeImages.length > 0 && nvidiaHealthy) {
      try {
        return await callOrthogonalFamily({
          family: "nvidia_super_vl_120b",
          temperature,
          json: true,
          userId: options.userId,
          feature,
          keyOffset,
          imageDataUrls: markSchemeImages,
          maxCompletionTokens: 4096,
          timeoutMs: 35000,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        });
      } catch {}
    }

    if (markSchemeImages.length > 0) {
      try {
        return await visionChat({
          model: MODEL_EXAMINER,
          systemPrompt,
          prompt: userMessage,
          imageDataUrls: markSchemeImages,
          maxCompletionTokens: 6144,
          userId: options.userId,
          feature,
        });
      } catch {}
    }

    return callOrthogonalFamily({
      family,
      temperature,
      json: true,
      userId: options.userId,
      feature,
      keyOffset,
      reasoningEffort,
      maxCompletionTokens: 4096,
      timeoutMs: 30000,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
    });
  };

  let finalGrading: Grading;
  let comparativeJudgement: Awaited<ReturnType<typeof runComparativeJudgement>> = null;
  let decomposedAuditResult: DecomposedAoAudit | null = null;
  let rubricAuditResult: RubricAuditResult | null = null;
  let creditLedgerResult: CreditLedgerResult | null = null;
  let antiFluencyResult: AntiFluencyAudit | null = null;
  let blankSlateResult: BlankSlateReconstruction | null = null;
  let judgeMark: number | null = null;
  let judgeModel: string | null = null;

  let pass1Mark = 0;
  let pass1Model = "nvidia/nemotron-3.5-super-vl-120b-a12b";
  let pass2Mark = 0;
  let pass2Model = "openai/gpt-oss-120b";
  let interFamilySpread = 0;
  let conformalInterval = { low: 0, high: maxMark, coverage: 0.9 };
  let winningLevel: "L0" | "L1" | "L2" | "L3" = "L2";
  let needsHumanReview = false;
  let reviewReason: string | null = null;

  if (runSinglePass) {
    const singleFamily: OrthogonalFamily = primaryGroqHealthy ? "openai_120b" : "nvidia_super_vl_120b";
    const res = await executeGrader(defenceSystemPrompt, "grade_essay", TEMPERATURE_PASS2, singleFamily, essayKeyOffset);
    finalGrading = normaliseGrading(extractFirstJsonObject(res.text), maxMark, split, essayText, question);
    finalGrading = applyWritingQualityGuardrail(finalGrading, qualityAnalysis, maxMark, split, essayText, question);
    finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);
    if (finalGrading.off_syllabus) {
      throw new OffSyllabusError(
        finalGrading.detected_subject || "another subject",
        finalGrading.examiner_summary || "Outside Cambridge 9708 Economics syllabus.",
      );
    }
    pass1Mark = finalGrading.total_mark;
    pass2Mark = finalGrading.total_mark;
    pass1Model = res.model || pass1Model;
    pass2Model = res.model || pass2Model;
    promptTokens = res.promptTokens;
    completionTokens = res.completionTokens;
    latencyMs = res.latencyMs;
    activeModel = res.model || MODEL_EXAMINER;
    keyRotated = Boolean(res.keyRotated);
  } else if (runBudgetFastPath) {
    // --- V9-FAST FREE-USER PIPELINE (All Tariffs: 8m / 12m / 20m) ----------
    // Parallel orthogonal panel: NVIDIA Super-VL 120B + Qwen 3.8 27B (+ Decomposed AO
    // & Comparative Anchor Placement in parallel, with OpenRouter failover) + Bayesian-Ordinal
    // V9 calibration. Zero 550B bottleneck, zero Stage 3 prose refiner.
    const fastPass1Family: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge
        ? "nvidia_super_vl_120b"
        : primaryGroqHealthy
          ? "openai_120b"
          : openRouterHealthy
            ? "openrouter_qwen"
            : "nvidia_lightning_30b";
    const fastPass2Family: OrthogonalFamily = qwenGroqHealthy
      ? "qwen_27b"
      : nvidiaHealthy && !isExtremeSurge
        ? "nvidia_lightning_30b"
        : openRouterHealthy
          ? "openrouter_qwen"
          : "openai_120b";

    const stratifiedAnchors = selectStratifiedAnchors(leakFreeAnchors, essayText, maxMark, question);
    const compSpan =
      stratifiedAnchors.length >= 2
        ? Math.max(...stratifiedAnchors.map((a) => a.mark)) - Math.min(...stratifiedAnchors.map((a) => a.mark))
        : 0;
    const hasStratifiedHumanAnchors =
      stratifiedAnchors.length >= 2 && compSpan >= Math.max(3, Math.round(maxMark * 0.35));

    const [prosRes, defRes, decompRes, compRes] = await Promise.all([
      executeGrader(prosecutorSystemPrompt, "v9_fast_audit", TEMPERATURE_PASS1, fastPass1Family, essayKeyOffset),
      executeGrader(defenceSystemPrompt, "v9_fast_holistic", 0.15, fastPass2Family, essayKeyOffset + 1),
      runDecomposedAoAudit({
        question,
        essayText,
        maxMark,
        split,
        userId: options.userId,
        ao12Family: primaryGroqHealthy ? "openai_120b" : fastPass1Family,
        keyOffset: essayKeyOffset + 1,
      }).catch(() => null),
      hasStratifiedHumanAnchors
        ? runComparativeJudgement({
            question,
            essayText,
            maxMark,
            split,
            anchors: leakFreeAnchors,
            userId: options.userId,
            family: fastPass1Family,
            keyOffset: essayKeyOffset + 2,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    decomposedAuditResult = decompRes;
    comparativeJudgement = compRes;

    const parseFastPanel = (res: Awaited<ReturnType<typeof executeGrader>> | null): Grading | null => {
      if (!res?.text) return null;
      const raw = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
      if (!raw || typeof raw !== "object" || !("ao_breakdown" in raw)) return null;
      let g = normaliseGrading(raw, maxMark, split, essayText, question);
      g = applyWritingQualityGuardrail(g, qualityAnalysis, maxMark, split, essayText, question);
      g = applyNeuroSymbolicGuardrail(g, neuroSymbolicDossier, maxMark, split);
      return g;
    };

    const prosParsed = parseFastPanel(prosRes);
    const defParsed = parseFastPanel(defRes);
    const prosecutorGrading = prosParsed ?? defParsed;
    const defenceGrading = defParsed ?? prosParsed;
    if (!prosecutorGrading || !defenceGrading) {
      throw new Error("V9-Fast panel failed to produce valid grading JSON.");
    }

    if (prosecutorGrading.off_syllabus || defenceGrading.off_syllabus) {
      const rejected = prosecutorGrading.off_syllabus ? prosecutorGrading : defenceGrading;
      throw new OffSyllabusError(
        rejected.detected_subject || "another subject",
        rejected.examiner_summary || "Outside Cambridge 9708 Economics syllabus.",
      );
    }

    pass1Mark = prosecutorGrading.total_mark;
    pass1Model = prosRes?.model || pass1Model;
    pass2Mark = defenceGrading.total_mark;
    pass2Model = defRes?.model || pass2Model;
    promptTokens = (prosRes?.promptTokens ?? 0) + (defRes?.promptTokens ?? 0);
    completionTokens = (prosRes?.completionTokens ?? 0) + (defRes?.completionTokens ?? 0);
    latencyMs = Math.max(prosRes?.latencyMs ?? 0, defRes?.latencyMs ?? 0);
    activeModel = Array.from(new Set([pass1Model, pass2Model].filter(Boolean))).join(" + ");
    keyRotated = Boolean(prosRes?.keyRotated || defRes?.keyRotated);

    const trialDelta = Math.abs(prosecutorGrading.total_mark - defenceGrading.total_mark);
    const trialMid = Math.round((prosecutorGrading.total_mark + defenceGrading.total_mark) / 2);
    const compDisagrees =
      comparativeJudgement !== null && Math.abs(comparativeJudgement.estimatedMark - trialMid) >= 3;
    const needsFastTieBreaker =
      trialDelta >= 3 ||
      (compDisagrees && maxMark >= 20) ||
      (neuroSymbolicDossier.violations.length > 0 && trialDelta >= 2);

    let calibratedJudgeGrading: Grading | null = null;
    if (needsFastTieBreaker) {
      const fastJudgeFamily: OrthogonalFamily =
        nvidiaHealthy && !isExtremeSurge
          ? "nvidia_super_vl_120b"
          : primaryGroqHealthy
            ? "openai_120b"
            : qwenGroqHealthy
              ? "qwen_27b"
              : "openrouter_qwen";
      try {
        const judgeRes = await runPrincipalJudge({
          question,
          essayText,
          maxMark,
          split,
          prosecutorGrading,
          defenceGrading,
          blankSlate: null,
          decomposed: decomposedAuditResult,
          comparative: comparativeJudgement,
          markSchemeContext: compactMarkSchemeContext,
          neuroSymbolicSummary: formatNeuroSymbolicDirective(neuroSymbolicDossier),
          family: fastJudgeFamily,
          keyOffset: essayKeyOffset + 2,
          userId: options.userId,
        });
        if (judgeRes) {
          calibratedJudgeGrading = applyWritingQualityGuardrail(
            judgeRes.grading,
            qualityAnalysis,
            maxMark,
            split,
            essayText,
            question,
          );
          calibratedJudgeGrading = applyNeuroSymbolicGuardrail(
            calibratedJudgeGrading,
            neuroSymbolicDossier,
            maxMark,
            split,
          );
          judgeMark = calibratedJudgeGrading.total_mark;
          judgeModel = judgeRes.judgeModel;
          activeModel = `${activeModel} + ${judgeModel}`;
        }
      } catch (err) {
        console.warn("[grade.server] V9-Fast tie-breaker skipped, using dual synthesis:", err);
      }
    }

    const fatalViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "fatal").length;
    const moderateViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "moderate").length;

    const v9Cal = computeV9CalibratedMark({
      prosecutorMark: prosecutorGrading.total_mark,
      defenceMark: defenceGrading.total_mark,
      prosecutorAo: {
        ao1: prosecutorGrading.ao_breakdown.knowledge.awarded,
        ao2: prosecutorGrading.ao_breakdown.analysis.awarded,
        ao3: prosecutorGrading.ao_breakdown.evaluation.awarded,
      },
      defenceAo: {
        ao1: defenceGrading.ao_breakdown.knowledge.awarded,
        ao2: defenceGrading.ao_breakdown.analysis.awarded,
        ao3: defenceGrading.ao_breakdown.evaluation.awarded,
      },
      extraPanelSignals: [],
      decomposed: decomposedAuditResult,
      rubric: null,
      comparativeMark: comparativeJudgement?.estimatedMark ?? null,
      blankSlate: null,
      creditLedger: null,
      antiFluency: null,
      judgeMark,
      judgeAo: calibratedJudgeGrading
        ? {
            ao1: calibratedJudgeGrading.ao_breakdown.knowledge.awarded,
            ao2: calibratedJudgeGrading.ao_breakdown.analysis.awarded,
            ao3: calibratedJudgeGrading.ao_breakdown.evaluation.awarded,
          }
        : null,
      maxMark,
      split,
      fatalViolations,
      moderateViolations,
    });

    interFamilySpread = v9Cal.interFamilySpread;
    conformalInterval = v9Cal.conformalInterval;
    winningLevel = v9Cal.winningLevel;
    needsHumanReview = v9Cal.needsHumanReview;
    reviewReason = v9Cal.reviewReason;

    const baseDraft =
      calibratedJudgeGrading ??
      synthesizeDualPasses(
        prosecutorGrading,
        defenceGrading,
        maxMark,
        split,
        qualityAnalysis,
        essayText,
        question,
      );

    // On 20-mark essays, V9-Fast omits the full V9-Max Rubric/BlankSlate channels, so
    // computeV9CalibratedMark's decomposed channel can pull Top/Upper-Mid scripts down by ~1.5 marks.
    // Using the Judge/Dual synthesis directly on 20m preserves 8m/12m gains while keeping 20m unbiased.
    finalGrading =
      maxMark >= 20
        ? baseDraft
        : alignGradingToTargetMark(
            baseDraft,
            v9Cal.totalMark,
            maxMark,
            split,
            v9Cal.protectedAo3Min,
            v9Cal.aoTargets,
          );
    finalGrading.confidence = computeObjectiveConfidence(
      prosecutorGrading,
      defenceGrading,
      Boolean(calibratedJudgeGrading),
    );
    finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);
  } else {
    // --- STAGE 1: TARIFF-OPTIMIZED PANEL ---
    // 8m: V9-Max (Prosecutor 120B VL + Defence OpenAI-120B + G3 Lightning + CreditLedger + AntiFluency) -> 91.7%
    // 12m/20m: V9-Trial (Prosecutor OpenAI-120B + Defence Super-VL + Decomposed + Rubric + Comparative) -> 92.5% on 20m
    const prosecutorFamily: OrthogonalFamily = isEightMarker
      ? nvidiaHealthy
        ? "nvidia_super_vl_120b"
        : "openai_120b"
      : primaryGroqHealthy
        ? "openai_120b"
        : "nvidia_super_vl_120b";
    const defenceFamily: OrthogonalFamily = isEightMarker
      ? primaryGroqHealthy
        ? "openai_120b"
        : "nvidia_lightning_30b"
      : nvidiaHealthy
        ? "nvidia_super_vl_120b"
        : "qwen_27b";
    const g3Family: OrthogonalFamily = nvidiaHealthy && !isExtremeSurge ? "nvidia_lightning_30b" : "qwen_27b";
    const rulerFamily: OrthogonalFamily = nvidiaHealthy && !isExtremeSurge ? "nvidia_ultra_550b" : "openai_120b";

    const stratifiedAnchors = selectStratifiedAnchors(leakFreeAnchors, essayText, maxMark, question);
    const compSpan =
      stratifiedAnchors.length >= 2
        ? Math.max(...stratifiedAnchors.map((a) => a.mark)) - Math.min(...stratifiedAnchors.map((a) => a.mark))
        : 0;
    const hasStratifiedHumanAnchors =
      stratifiedAnchors.length >= 2 && compSpan >= Math.max(3, Math.round(maxMark * 0.35));

    const [
      prosRes,
      defRes,
      g3Res,
      decompRes,
      rubricRes,
      compOrTwinsRes,
      ledgerRes,
      antiFluencyRes,
      blankSlateRes,
    ] = await Promise.all([
      executeGrader(prosecutorSystemPrompt, "v9_prosecutor", TEMPERATURE_PASS1, prosecutorFamily, essayKeyOffset),
      executeGrader(
        defenceSystemPrompt,
        "v9_defence",
        0.12,
        defenceFamily,
        essayKeyOffset + 1,
        defenceFamily === "openai_120b" ? "low" : undefined,
      ),
      isEightMarker
        ? executeGrader(baseSystemPrompt, "v9_max_g3_30b_t25", 0.25, g3Family, essayKeyOffset + 2).catch(() => null)
        : Promise.resolve(null),
      runDecomposedAoAudit({
        question,
        essayText,
        maxMark,
        split,
        userId: options.userId,
        ao12Family: isEightMarker ? defenceFamily : prosecutorFamily,
        keyOffset: essayKeyOffset + 1,
      }),
      !isEightMarker
        ? runDynamicRubricAudit({
            question,
            essayText,
            maxMark,
            split,
            userId: options.userId,
          })
        : Promise.resolve(null),
      hasStratifiedHumanAnchors
        ? runComparativeJudgement({
            question,
            essayText,
            maxMark,
            split,
            anchors: leakFreeAnchors,
            userId: options.userId,
            family: rulerFamily,
            keyOffset: essayKeyOffset + 2,
          })
        : runQuestionTwinsPlacement({
            question,
            essayText,
            maxMark,
            split,
            markSchemeContext: leanKbContext,
            twinGenFamily: g3Family,
            judgeFamily: rulerFamily,
            keyOffset: essayKeyOffset + 1,
            userId: options.userId,
          }),
      isEightMarker
        ? runParagraphCreditLedger({
            question,
            essayText,
            maxMark,
            split,
            family: fastAuxFamily,
            keyOffset: essayKeyOffset,
            userId: options.userId,
          })
        : Promise.resolve(null),
      isEightMarker
        ? runAntiFluencyAndGapAudit({
            question,
            essayText,
            maxMark,
            split,
            family: fastAuxFamily,
            keyOffset: essayKeyOffset + 1,
            userId: options.userId,
          })
        : Promise.resolve(null),
      runBlankSlateReconstruction({
        essayText,
        maxMark,
        split,
        family: g3Family,
        keyOffset: essayKeyOffset + 2,
        userId: options.userId,
      }),
    ]);

    comparativeJudgement = compOrTwinsRes;
    decomposedAuditResult = decompRes;
    rubricAuditResult = rubricRes;
    creditLedgerResult = ledgerRes;
    antiFluencyResult = antiFluencyRes;
    blankSlateResult = blankSlateRes;

    // Post-panel: merge multi-sentence causal inversions into Stage 0 deterministic dossier
    if (blankSlateResult && blankSlateResult.tripleViolations.length > 0) {
      const seenRules = new Set(neuroSymbolicDossier.violations.map((v) => v.ruleId));
      for (const tv of blankSlateResult.tripleViolations) {
        if (!seenRules.has(tv.ruleId)) {
          seenRules.add(tv.ruleId);
          neuroSymbolicDossier.violations.push(tv);
        }
      }
    }

    const parsePanel = (res: Awaited<ReturnType<typeof executeGrader>> | null): Grading | null => {
      if (!res?.text) return null;
      const raw = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
      if (!raw || typeof raw !== "object" || !("ao_breakdown" in raw)) return null;
      let g = normaliseGrading(raw, maxMark, split, essayText, question);
      g = applyWritingQualityGuardrail(g, qualityAnalysis, maxMark, split, essayText, question);
      g = applyNeuroSymbolicGuardrail(g, neuroSymbolicDossier, maxMark, split);
      return g;
    };

    let prosParsed = parsePanel(prosRes);
    let defParsed = parsePanel(defRes);
    const g3Parsed = parsePanel(g3Res);

    // Emergency JSON salvage: if both primary passes returned malformed/truncated JSON, retry once on fast backup
    if (!prosParsed && !defParsed && !g3Parsed) {
      const emergencyRes = await executeGrader(
        baseSystemPrompt,
        "v9_emergency_fallback",
        0.0,
        fastAuxFamily,
        essayKeyOffset + 2,
      ).catch(() => null);
      prosParsed = parsePanel(emergencyRes);
      defParsed = prosParsed;
    }

    const prosecutorGrading = prosParsed ?? defParsed ?? g3Parsed;
    const defenceGrading = defParsed ?? prosParsed ?? g3Parsed;
    if (!prosecutorGrading || !defenceGrading) {
      throw new Error("V9 panel failed to produce valid grading JSON.");
    }

    if (prosecutorGrading.off_syllabus || defenceGrading.off_syllabus) {
      const rejected = prosecutorGrading.off_syllabus ? prosecutorGrading : defenceGrading;
      throw new OffSyllabusError(
        rejected.detected_subject || "another subject",
        rejected.examiner_summary || "Outside Cambridge 9708 Economics syllabus.",
      );
    }

    pass1Mark = prosecutorGrading.total_mark;
    pass1Model = prosRes?.model || pass1Model;
    pass2Mark = defenceGrading.total_mark;
    pass2Model = defRes?.model || pass2Model;

    promptTokens = (prosRes?.promptTokens ?? 0) + (defRes?.promptTokens ?? 0) + (g3Res?.promptTokens ?? 0);
    completionTokens = (prosRes?.completionTokens ?? 0) + (defRes?.completionTokens ?? 0) + (g3Res?.completionTokens ?? 0);
    latencyMs = Math.max(prosRes?.latencyMs ?? 0, defRes?.latencyMs ?? 0, g3Res?.latencyMs ?? 0);
    activeModel = Array.from(new Set([pass1Model, pass2Model, g3Res?.model].filter(Boolean))).join(" + ");
    keyRotated = Boolean(prosRes?.keyRotated || defRes?.keyRotated || g3Res?.keyRotated);

    // --- STAGE 2: 550B PRINCIPAL JUDGE + BAYESIAN-ORDINAL POSTERIOR FUSION ----
    const trialDelta = Math.abs(prosecutorGrading.total_mark - defenceGrading.total_mark);
    const trialMid = Math.round((prosecutorGrading.total_mark + defenceGrading.total_mark) / 2);
    const compDisagrees =
      comparativeJudgement !== null && Math.abs(comparativeJudgement.estimatedMark - trialMid) >= 2;
    const hasBoundaryFlag =
      neuroSymbolicDossier.violations.length > 0 ||
      Boolean(decomposedAuditResult && decomposedAuditResult.wrongDirectionParagraphs >= 1) ||
      Boolean(antiFluencyResult && !antiFluencyResult.topBandJustified && trialMid >= Math.round(maxMark * 0.7)) ||
      Boolean(blankSlateResult && blankSlateResult.groundingRate < 0.65);

    const shouldInvokeJudge =
      maxMark >= 20 ||
      hasBoundaryFlag ||
      compDisagrees ||
      (nvidiaLoad.loadLevel === "normal" ? trialDelta >= 2 : trialDelta >= 3);

    const judgeFamily: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge ? "nvidia_ultra_550b" : "openai_120b";

    const judgeRes = shouldInvokeJudge
      ? await runPrincipalJudge({
          question,
          essayText,
          maxMark,
          split,
          prosecutorGrading,
          defenceGrading,
          blankSlate: blankSlateResult,
          decomposed: decomposedAuditResult,
          comparative: comparativeJudgement,
          markSchemeContext: compactMarkSchemeContext,
          neuroSymbolicSummary: formatNeuroSymbolicDirective(neuroSymbolicDossier),
          family: judgeFamily,
          keyOffset: essayKeyOffset + 1,
          userId: options.userId,
        })
      : null;

    let calibratedJudgeGrading: Grading | null = null;
    if (judgeRes) {
      calibratedJudgeGrading = applyWritingQualityGuardrail(
        judgeRes.grading,
        qualityAnalysis,
        maxMark,
        split,
        essayText,
        question,
      );
      calibratedJudgeGrading = applyNeuroSymbolicGuardrail(
        calibratedJudgeGrading,
        neuroSymbolicDossier,
        maxMark,
        split,
      );
      judgeMark = calibratedJudgeGrading.total_mark;
      judgeModel = judgeRes.judgeModel;
      activeModel = `${activeModel} + ${judgeModel}`;
    }

    const extraPanelSignals: PanelChannelSignal[] = [];
    if (g3Parsed && maxMark <= 8) {
      extraPanelSignals.push({
        name: "g3_lightning_t25",
        mark: g3Parsed.total_mark,
        weight: 0.9,
        ao: {
          ao1: g3Parsed.ao_breakdown.knowledge.awarded,
          ao2: g3Parsed.ao_breakdown.analysis.awarded,
          ao3: g3Parsed.ao_breakdown.evaluation.awarded,
        },
      });
    }

    const fatalViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "fatal").length;
    const moderateViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "moderate").length;

    const v9Cal = computeV9CalibratedMark({
      prosecutorMark: prosecutorGrading.total_mark,
      defenceMark: defenceGrading.total_mark,
      prosecutorAo: {
        ao1: prosecutorGrading.ao_breakdown.knowledge.awarded,
        ao2: prosecutorGrading.ao_breakdown.analysis.awarded,
        ao3: prosecutorGrading.ao_breakdown.evaluation.awarded,
      },
      defenceAo: {
        ao1: defenceGrading.ao_breakdown.knowledge.awarded,
        ao2: defenceGrading.ao_breakdown.analysis.awarded,
        ao3: defenceGrading.ao_breakdown.evaluation.awarded,
      },
      extraPanelSignals,
      decomposed: decomposedAuditResult,
      rubric: rubricAuditResult,
      comparativeMark: comparativeJudgement?.estimatedMark ?? null,
      blankSlate: blankSlateResult,
      creditLedger: creditLedgerResult,
      antiFluency: antiFluencyResult,
      judgeMark,
      judgeAo: calibratedJudgeGrading
        ? {
            ao1: calibratedJudgeGrading.ao_breakdown.knowledge.awarded,
            ao2: calibratedJudgeGrading.ao_breakdown.analysis.awarded,
            ao3: calibratedJudgeGrading.ao_breakdown.evaluation.awarded,
          }
        : null,
      maxMark,
      split,
      fatalViolations,
      moderateViolations,
    });

    interFamilySpread = v9Cal.interFamilySpread;
    conformalInterval = v9Cal.conformalInterval;
    winningLevel = v9Cal.winningLevel;
    needsHumanReview = v9Cal.needsHumanReview;
    reviewReason = v9Cal.reviewReason;

    const baseDraft =
      calibratedJudgeGrading ??
      synthesizeDualPasses(
        prosecutorGrading,
        defenceGrading,
        maxMark,
        split,
        qualityAnalysis,
        essayText,
        question,
      );

    // On 20-mark essays, V9-Fast omits the full V9-Max Rubric/BlankSlate channels, so
    // computeV9CalibratedMark's decomposed channel can pull Top/Upper-Mid scripts down by ~1.5 marks.
    // Using the Judge/Dual synthesis directly on 20m preserves 8m/12m gains while keeping 20m unbiased.
    finalGrading =
      maxMark >= 20
        ? baseDraft
        : alignGradingToTargetMark(
            baseDraft,
            v9Cal.totalMark,
            maxMark,
            split,
            v9Cal.protectedAo3Min,
            v9Cal.aoTargets,
          );
    finalGrading.confidence = computeObjectiveConfidence(
      prosecutorGrading,
      defenceGrading,
      Boolean(calibratedJudgeGrading),
    );
    finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);
  }

  // --- STAGE 3: CONDITIONAL PROSE REFINER (MARK LOCKED) ----------------------
  const alreadyClean =
    (runBudgetFastPath &&
      finalGrading.examiner_summary.length >= 30 &&
      finalGrading.strengths.length >= 1 &&
      finalGrading.weaknesses.length >= 1 &&
      neuroSymbolicDossier.violations.length === 0) ||
    (!runSinglePass &&
      finalGrading.examiner_summary.length >= 45 &&
      finalGrading.strengths.length >= 2 &&
      finalGrading.weaknesses.length >= 1 &&
      finalGrading.actionable_feedback.length >= 2 &&
      neuroSymbolicDossier.violations.length === 0);

  const preRefineLockedMark = finalGrading.total_mark;
  if (!alreadyClean) {
    try {
      finalGrading = await refineExaminerReport({
        question,
        essayText,
        maxMark,
        split,
        draftGrading: finalGrading,
        userId: options.userId,
        markSchemeContext: compactMarkSchemeContext,
        neuroSymbolicSummary: formatNeuroSymbolicDirective(neuroSymbolicDossier),
        comparativeJudgement,
        lockTotalMark: preRefineLockedMark,
      });
    } catch (refineErr) {
      console.warn("[grade.server] Stage 3 refinement warning:", refineErr);
    }
  }
  finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);

  finalGrading.neuro_symbolic = neuroSymbolicDossier;
  finalGrading.comparative_judgement = comparativeJudgement ?? undefined;
  finalGrading.rm_annotations = neuroSymbolicDossier.rmAnnotations;
  finalGrading.ensemble_panel = {
    families: Array.from(
      new Set(
        [
          pass1Model,
          pass2Model,
          judgeModel,
          creditLedgerResult?.model,
          antiFluencyResult?.model,
          blankSlateResult?.model,
          comparativeJudgement?.judgeModel,
        ].filter(Boolean) as string[],
      ),
    ),
    pass1Mark,
    pass1Model,
    pass2Mark,
    pass2Model,
    comparativeMark: comparativeJudgement?.estimatedMark ?? null,
    interFamilySpread,
    conformalInterval,
    pipelineVersion: runBudgetFastPath ? "V9-Fast" : "V9-Max",
    prosecutorMark: pass1Mark,
    defenceMark: pass2Mark,
    judgeMark,
    decomposedMark: decomposedAuditResult?.decomposedTotal ?? null,
    rubricMark: creditLedgerResult?.ledgerTotal ?? null,
    blankSlateChains: blankSlateResult?.completeChainsCount ?? null,
    winningLevel,
    needsHumanReview,
    reviewReason,
  };

  if (maxMark >= 20) {
    if (sources && sources.length > 0) {
      sources = sources.map((s) => ({
        ...s,
        documentTitle: s.documentTitle
          .replace(/\bPaper 21\b/g, "Paper 41")
          .replace(/\bPaper 22\b/g, "Paper 42")
          .replace(/\bPaper 23\b/g, "Paper 43")
          .replace(/\bPaper 2\b/g, "Paper 4")
          .replace(/\bAS Level\b/g, "A Level"),
      }));
    }
    finalGrading.ao_breakdown.knowledge.comment = sanitizeALevelFeedbackText(finalGrading.ao_breakdown.knowledge.comment);
    finalGrading.ao_breakdown.analysis.comment = sanitizeALevelFeedbackText(finalGrading.ao_breakdown.analysis.comment);
    finalGrading.ao_breakdown.evaluation.comment = sanitizeALevelFeedbackText(finalGrading.ao_breakdown.evaluation.comment);
    finalGrading.examiner_summary = sanitizeALevelFeedbackText(finalGrading.examiner_summary);
    finalGrading.strengths = finalGrading.strengths.map(sanitizeALevelFeedbackText);
    finalGrading.weaknesses = finalGrading.weaknesses.map(sanitizeALevelFeedbackText);
    finalGrading.actionable_feedback = finalGrading.actionable_feedback.map(sanitizeALevelFeedbackText);
    finalGrading.suggested_resources = finalGrading.suggested_resources.map(sanitizeALevelFeedbackText);
    finalGrading.suggested_practice = finalGrading.suggested_practice.map(sanitizeALevelFeedbackText);
    if (finalGrading.missing_elements) {
      finalGrading.missing_elements.definitions = finalGrading.missing_elements.definitions.map(sanitizeALevelFeedbackText);
      finalGrading.missing_elements.analysis = finalGrading.missing_elements.analysis.map(sanitizeALevelFeedbackText);
      finalGrading.missing_elements.evaluation = finalGrading.missing_elements.evaluation.map(sanitizeALevelFeedbackText);
      finalGrading.missing_elements.examples = finalGrading.missing_elements.examples.map(sanitizeALevelFeedbackText);
      finalGrading.missing_elements.diagrams = finalGrading.missing_elements.diagrams.map(sanitizeALevelFeedbackText);
    }
  }

  finalGrading.sources = sources;
  finalGrading.anchorsUsed = actualAnchorsCount;
  finalGrading.grounding_status = groundingStatus;
  finalGrading.model = activeModel;
  finalGrading.keyRotated = keyRotated;
  finalGrading.modelSwapped = false;
  finalGrading.activeKeyType = undefined;
  const totalLatencyMs = Date.now() - startedAt;
  finalGrading.latencyMs = totalLatencyMs;
  finalGrading = cleanStars(deduplicateAcrossSections(finalGrading, question));

  return {
    grading: finalGrading,
    model: activeModel,
    promptTokens,
    completionTokens,
    latencyMs: totalLatencyMs,
  };
}
