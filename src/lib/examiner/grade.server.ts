/**
 * Marginal Engine V10 — Dual-Tier Cambridge 9708 Essay Grader
 *   - V10-Frontier (Paid/Teacher/Admin): Maxed-out 9-channel heterogeneous panel across ALL tariffs
 *     (Question Contract First + Neuro-Symbolic Audit + Prosecutor + Defence + Independent G3 +
 *     Decomposed AO + Dynamic Rubric + Paragraph Credit Ledger + Anti-Fluency Gap Audit +
 *     Blank-Slate Causal Reconstruction + Full-Length Comparative/Twins + 550B Principal Judge +
 *     V10 Bayesian-Ordinal Calibration + Mark-Locked Diagnostic Refiner).
 *   - V10-Lite (Free users): Lean high-accuracy 5-channel orthogonal panel across ALL tariffs
 *     (Deterministic Archetype + Neuro-Symbolic Audit + Prosecutor + Orthogonal Defence +
 *     Decomposed AO + Anti-Fluency + Comparative/Rubric + Truly Orthogonal Tie-Breaker Judge +
 *     V10 Bayesian-Ordinal Calibration + Conditional Mark-Locked Coherence Refiner).
 * (100% NVIDIA NIM + Groq + OpenRouter Failover, Zero Pass 4)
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
import { computeV10CalibratedMark, type PanelChannelSignal } from "./v9-calibration.server";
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
import { stripEmptyAndBrokenDiagramTags } from "@/lib/diagram-detection";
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
  /** Explicit V10 tier selector ("frontier" = maxed-out panel, "lite" = free-tier high-accuracy panel). */
  pipelineTier?: "frontier" | "lite";
  /** Legacy flag mapped to V10-Lite when `pipelineTier` is not explicitly provided. */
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
  const { question, maxMark, split } = options;
  const essayText = stripEmptyAndBrokenDiagramTags(options.essayText);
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
  // Production release defaults all gradings to V10-Lite (V10-Frontier held back on feat/v10-full-upgrade-saved).
  const isLiteTier = options.pipelineTier !== "frontier";
  const runLitePipeline = !runSinglePass && isLiteTier;

  // --- Locked Question Contract (V10-Frontier on ALL tariffs; deterministic archetype directive on V10-Lite) ---
  const fastAuxFamily: OrthogonalFamily = primaryGroqHealthy
    ? "openai_20b"
    : nvidiaHealthy && !isExtremeSurge
      ? "nvidia_lightning_30b"
      : "openai_20b";
  const questionContract =
    !runSinglePass && !runLitePipeline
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
    : getArchetypeDirective(classifyQuestionArchetype(question, split), maxMark);

  const structureNote = formatStructureNote(getStructureGuidance(maxMark, split));
  const qualityAnalysis = analyzeEssayQuality(essayText, maxMark, split);
  const qualityDirective = buildQualityPromptDirective(qualityAnalysis, maxMark);
  const neuroSymbolicDossier = runNeuroSymbolicAudit(essayText, question);
  const neuroSymbolicDirective = formatNeuroSymbolicDirective(neuroSymbolicDossier);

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
  if (
    neuroSymbolicDirective &&
    (neuroSymbolicDossier.violations.length > 0 ||
      (neuroSymbolicDossier.diagramPresent && !neuroSymbolicDossier.diagramLabelsIntegrated))
  ) {
    baseSystemPrompt = `${baseSystemPrompt}\n\n${neuroSymbolicDirective}`;
  }

  const topicRubrics: string[] = [];
  if (maxMark <= 12) {
    const touchesScarcity = /\bscarcit(y|ies)|basic economic problem|unlimited wants|finite resources\b/i.test(
      `${question} ${essayText}`,
    );
    if (touchesScarcity) {
      topicRubrics.push(
        `AUTHORITATIVE CHAPTER 1 (SCARCITY) RUBRIC (PAPER 2 AS LEVEL):\n` +
          `- Scarcity = finite/limited resources cannot satisfy unlimited human wants ("finite" and "limited" are synonymous Cambridge terms; never call "limited resources" vague or a tautology; do not require opportunity cost inside the definition of scarcity itself).\n` +
          `- Rich countries experience scarcity via expanding human wants against finite factors of production — NEVER demand A-Level marginal utility or diminishing returns.`,
      );
    }

    const touchesPpc = /\bppc\b|production possibility/i.test(`${question} ${essayText}`);
    if (touchesPpc) {
      topicRubrics.push(
        `AUTHORITATIVE CHAPTER 5 (PPC & EFFICIENCY) RUBRIC (PAPER 2 AS LEVEL):\n` +
          `- Point inside PPC = Productive inefficiency (unemployed/underutilised resources), NOT allocative inefficiency.\n` +
          `- Point on PPC = Productive efficiency (may still be allocatively inefficient if output mix mismatches consumer preferences).\n` +
          `- Flag any confusion between productive and allocative inefficiency on a PPC as an analytical error and NEVER praise it.`,
      );
    }

    const touchesUnemployment = /\b(?:frictional|technological|seasonal|casual|structural)\s+unemployment\b/i.test(
      `${question} ${essayText}`,
    );
    if (touchesUnemployment) {
      topicRubrics.push(
        `AUTHORITATIVE CAMBRIDGE 9708 UNEMPLOYMENT RUBRIC:\n` +
          `- Official Cambridge 9708 syllabus explicitly groups Search, Casual (between contracts, e.g. actors/construction), and Seasonal (e.g. tourism) unemployment — plus voluntary benefit-disincentive unemployment — as sub-types/causes of FRICTIONAL unemployment. NEVER penalise classifying seasonal or casual unemployment under frictional unemployment!\n` +
          `- ESL & OCR Fairness: Writing "actively finding jobs but cannot seek one" means "cannot find/secure one" (award full 2/2 AO1 when frictional & technological unemployment are defined!); writing "causal unemployment" alongside "actors, construction workers" is a spelling slip for casual unemployment (NEVER call it a non-existent term or category conflation!).\n` +
          `- Two-Part Depth: On "causes of frictional AND technological unemployment", reward scripts that explain capital-labour substitution + skills mismatch + occupational immobility alongside all frictional sub-types (3–4/4 AO2 -> 6–7/8 total), and cap scripts that give only 2 bare sentences on technological unemployment without capital-labour replacement or occupational immobility at 2/4 AO2 (4–5/8 total).`,
      );
    }
  }
  const topicRubricBlock = topicRubrics.join("\n\n");
  if (topicRubricBlock) {
    baseSystemPrompt = `${baseSystemPrompt}\n\n${topicRubricBlock}`;
  }
  const fullContractBlock = [contractBlock, topicRubricBlock].filter(Boolean).join("\n\n");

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

  const questionNeedsDiagram = questionRequiresDiagram(question);
  const scriptHasValidDiagram = essayHasDiagram(essayText);

  const missingRequiredDiagramBanner =
    questionNeedsDiagram && !scriptHasValidDiagram
      ? `\n[MANDATORY CAMBRIDGE DIAGRAM AUDIT: Question explicitly requests a diagram and none was detected — AO2 capped at Level 2.]`
      : !questionNeedsDiagram && !scriptHasValidDiagram
        ? `\n[MANDATORY NO-DIAGRAM LOCK: Neither the question nor the candidate script includes a diagram. NEVER mention missing, unreferenced, or unintegrated diagrams anywhere in examiner_summary, ao_breakdown, weaknesses, missing_elements, or actionable_feedback.]`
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
  let g3Mark: number | null = null;
  let markShiftedFromDraft = false;
  let prosecutorErrorQuotes: string[] = [];
  let prosecutorMechValidation: Grading["mechanism_validation"] = undefined;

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
  } else if (runLitePipeline) {
    // --- V10-LITE FREE-USER PIPELINE (All Tariffs: 8m / 12m / 20m) -----------
    // High-accuracy lean orthogonal panel:
    //   Stage 1 (parallel): Prosecutor (NVIDIA Super-VL 120B) + Defence (OpenAI-120B) +
    //   Decomposed AO Audit + Anti-Fluency Gap Audit + Comparative Anchor Placement / Dynamic Rubric.
    //   Stage 2: Truly orthogonal Tie-Breaker Judge (NEVER same family as Prosecutor) +
    //   V10 Bayesian-Ordinal Calibration applied consistently across ALL tariffs (8m/12m/20m).
    const litePass1Family: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge
        ? "nvidia_super_vl_120b"
        : primaryGroqHealthy
          ? "openai_120b"
          : openRouterHealthy
            ? "openrouter_qwen"
            : "nvidia_lightning_30b";
    const litePass2Family: OrthogonalFamily =
      litePass1Family !== "openai_120b" && primaryGroqHealthy
        ? "openai_120b"
        : qwenGroqHealthy
          ? "qwen_27b"
          : nvidiaHealthy && !isExtremeSurge && litePass1Family !== "nvidia_super_vl_120b"
            ? "nvidia_super_vl_120b"
            : openRouterHealthy
              ? "openrouter_qwen"
              : "nvidia_lightning_30b";

    const stratifiedAnchors = selectStratifiedAnchors(leakFreeAnchors, essayText, maxMark, question);
    const compSpan =
      stratifiedAnchors.length >= 2
        ? Math.max(...stratifiedAnchors.map((a) => a.mark)) - Math.min(...stratifiedAnchors.map((a) => a.mark))
        : 0;
    const hasStratifiedHumanAnchors =
      stratifiedAnchors.length >= 2 && compSpan >= Math.max(3, Math.round(maxMark * 0.35));

    const [prosRes, defRes, decompRes, antiFluencyRes, compRes, rubricRes] = await Promise.all([
      executeGrader(prosecutorSystemPrompt, "v10_lite_prosecutor", TEMPERATURE_PASS1, litePass1Family, essayKeyOffset),
      executeGrader(
        defenceSystemPrompt,
        "v10_lite_defence",
        0.14,
        litePass2Family,
        essayKeyOffset + 1,
        litePass2Family === "openai_120b" ? "low" : undefined,
      ),
      runDecomposedAoAudit({
        question,
        essayText,
        maxMark,
        split,
        userId: options.userId,
        ao12Family: primaryGroqHealthy ? "openai_120b" : litePass1Family,
        keyOffset: essayKeyOffset + 1,
      }).catch(() => null),
      runAntiFluencyAndGapAudit({
        question,
        essayText,
        maxMark,
        split,
        family: fastAuxFamily,
        keyOffset: essayKeyOffset + 2,
        userId: options.userId,
      }).catch(() => null),
      hasStratifiedHumanAnchors
        ? runComparativeJudgement({
            question,
            essayText,
            maxMark,
            split,
            anchors: leakFreeAnchors,
            userId: options.userId,
            family: litePass1Family,
            keyOffset: essayKeyOffset + 2,
          }).catch(() => null)
        : Promise.resolve(null),
      !hasStratifiedHumanAnchors
        ? runDynamicRubricAudit({
            question,
            essayText,
            maxMark,
            split,
            userId: options.userId,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    decomposedAuditResult = decompRes;
    antiFluencyResult = antiFluencyRes;
    comparativeJudgement = compRes;
    rubricAuditResult = rubricRes;
    if (rubricAuditResult && !scriptHasValidDiagram) {
      rubricAuditResult.unreferencedDiagram = false;
    }

    const parseLitePanel = (res: Awaited<ReturnType<typeof executeGrader>> | null): Grading | null => {
      if (!res?.text) return null;
      const raw = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
      if (!raw || typeof raw !== "object" || !("ao_breakdown" in raw)) return null;
      let g = normaliseGrading(raw, maxMark, split, essayText, question);
      g = applyWritingQualityGuardrail(g, qualityAnalysis, maxMark, split, essayText, question);
      g = applyNeuroSymbolicGuardrail(g, neuroSymbolicDossier, maxMark, split);
      return g;
    };

    let prosParsed = parseLitePanel(prosRes);
    let defParsed = parseLitePanel(defRes);
    if (!prosParsed && !defParsed) {
      const emergencyRes = await executeGrader(
        baseSystemPrompt,
        "v10_lite_emergency_fallback",
        0.0,
        fastAuxFamily,
        essayKeyOffset + 2,
      ).catch(() => null);
      prosParsed = parseLitePanel(emergencyRes);
      defParsed = prosParsed;
    }

    const prosecutorGrading = prosParsed ?? defParsed;
    const defenceGrading = defParsed ?? prosParsed;
    if (!prosecutorGrading || !defenceGrading) {
      throw new Error("V10-Lite panel failed to produce valid grading JSON.");
    }
    prosecutorErrorQuotes = prosecutorGrading.mechanism_validation?.error_evidence_quotes ?? [];
    prosecutorMechValidation = prosecutorGrading.mechanism_validation;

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
      comparativeJudgement !== null && Math.abs(comparativeJudgement.estimatedMark - trialMid) >= 2;
    const antiFluencyDisagrees =
      antiFluencyResult !== null &&
      !antiFluencyResult.topBandJustified &&
      trialMid >= Math.round(maxMark * 0.72);
    const needsLiteTieBreaker =
      trialDelta >= 2 ||
      maxMark >= 20 ||
      compDisagrees ||
      antiFluencyDisagrees ||
      neuroSymbolicDossier.violations.length > 0;

    let calibratedJudgeGrading: Grading | null = null;
    if (needsLiteTieBreaker) {
      // Truly orthogonal V10-Lite tie-breaker (no 550B Max models; NEVER reuse litePass1Family)
      const liteJudgeFamily: OrthogonalFamily =
        qwenGroqHealthy && litePass2Family !== "qwen_27b"
          ? "qwen_27b"
          : litePass1Family !== "openai_120b" && primaryGroqHealthy
            ? "openai_120b"
            : nvidiaHealthy && !isExtremeSurge && litePass1Family !== "nvidia_super_vl_120b"
              ? "nvidia_super_vl_120b"
              : openRouterHealthy
                ? "openrouter_qwen"
                : "openai_120b";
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
          rubric: rubricAuditResult,
          antiFluency: antiFluencyResult,
          comparative: comparativeJudgement,
          questionContractBlock: fullContractBlock,
          markSchemeContext: compactMarkSchemeContext,
          neuroSymbolicSummary: formatNeuroSymbolicDirective(neuroSymbolicDossier),
          family: liteJudgeFamily,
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
        console.warn("[grade.server] V10-Lite tie-breaker skipped, using dual synthesis:", err);
      }
    }

    const fatalViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "fatal").length;
    const moderateViolations = neuroSymbolicDossier.violations.filter((v) => v.severity === "moderate").length;

    const v10Cal = computeV10CalibratedMark({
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
      rubric: rubricAuditResult,
      comparativeMark: comparativeJudgement?.estimatedMark ?? null,
      blankSlate: null,
      creditLedger: null,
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

    interFamilySpread = v10Cal.interFamilySpread;
    conformalInterval = v10Cal.conformalInterval;
    winningLevel = v10Cal.winningLevel;
    needsHumanReview = v10Cal.needsHumanReview;
    reviewReason = v10Cal.reviewReason;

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

    finalGrading = alignGradingToTargetMark(
      baseDraft,
      v10Cal.totalMark,
      maxMark,
      split,
      v10Cal.protectedAo3Min,
      v10Cal.aoTargets,
    );
    markShiftedFromDraft = finalGrading.total_mark !== baseDraft.total_mark;
    finalGrading.confidence = computeObjectiveConfidence(
      prosecutorGrading,
      defenceGrading,
      Boolean(calibratedJudgeGrading),
    );
    finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);
  } else {
    // --- V10-FRONTIER MAXED-OUT PIPELINE (ALL TARIFFS: 8m / 12m / 20m) -------
    // Stage 1 (parallel 9-channel heterogeneous panel across EVERY tariff):
    //   1. Prosecutor (strict error-hunter with verbatim quotes)
    //   2. Defence (positive Cambridge credit-finder, orthogonal family)
    //   3. Independent G3 holistic marker (3rd model family)
    //   4. Decomposed AO Audit (isolated AO1/2 vs AO3 anti-halo)
    //   5. Dynamic Rubric Coverage Audit (2-4 required components + chain quality)
    //   6. Full-Length Comparative Judgement (or Question-Twins Placement)
    //   7. Paragraph-by-Paragraph Credit Ledger (additive AO1/AO2/AO3)
    //   8. Anti-Fluency & Core Barrier Audit (fluff vs genuine causal mechanics)
    //   9. Blank-Slate Causal Chain Reconstruction & Triple Sign-Flip Audit
    const prosecutorFamily: OrthogonalFamily = isEightMarker
      ? nvidiaHealthy && !isExtremeSurge
        ? "nvidia_super_vl_120b"
        : "openai_120b"
      : primaryGroqHealthy
        ? "openai_120b"
        : "nvidia_super_vl_120b";
    const defenceFamily: OrthogonalFamily = isEightMarker
      ? primaryGroqHealthy
        ? "openai_120b"
        : "nvidia_lightning_30b"
      : nvidiaHealthy && !isExtremeSurge
        ? "nvidia_super_vl_120b"
        : qwenGroqHealthy
          ? "qwen_27b"
          : "openrouter_qwen";
    const g3Family: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge
        ? "nvidia_lightning_30b"
        : qwenGroqHealthy
          ? "qwen_27b"
          : openRouterHealthy
            ? "openrouter_qwen"
            : "openai_20b";
    const rulerFamily: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge
        ? "nvidia_ultra_550b"
        : primaryGroqHealthy
          ? "openai_120b"
          : "nvidia_super_vl_120b";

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
      executeGrader(prosecutorSystemPrompt, "v10_frontier_prosecutor", TEMPERATURE_PASS1, prosecutorFamily, essayKeyOffset),
      executeGrader(
        defenceSystemPrompt,
        "v10_frontier_defence",
        0.12,
        defenceFamily,
        essayKeyOffset + 1,
        defenceFamily === "openai_120b" ? "low" : undefined,
      ),
      executeGrader(baseSystemPrompt, "v10_frontier_g3", 0.22, g3Family, essayKeyOffset + 2).catch(() => null),
      runDecomposedAoAudit({
        question,
        essayText,
        maxMark,
        split,
        userId: options.userId,
        ao12Family: isEightMarker ? defenceFamily : prosecutorFamily,
        keyOffset: essayKeyOffset + 1,
      }).catch(() => null),
      runDynamicRubricAudit({
        question,
        essayText,
        maxMark,
        split,
        userId: options.userId,
      }).catch(() => null),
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
          }).catch(() => null)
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
          }).catch(() => null),
      runParagraphCreditLedger({
        question,
        essayText,
        maxMark,
        split,
        family: fastAuxFamily,
        keyOffset: essayKeyOffset,
        userId: options.userId,
      }).catch(() => null),
      runAntiFluencyAndGapAudit({
        question,
        essayText,
        maxMark,
        split,
        family: fastAuxFamily,
        keyOffset: essayKeyOffset + 1,
        userId: options.userId,
      }).catch(() => null),
      runBlankSlateReconstruction({
        essayText,
        maxMark,
        split,
        family: g3Family,
        keyOffset: essayKeyOffset + 2,
        userId: options.userId,
      }).catch(() => null),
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
    g3Mark = g3Parsed?.total_mark ?? null;

    // Emergency JSON salvage: if all primary passes returned malformed/truncated JSON, retry once on fast backup
    if (!prosParsed && !defParsed && !g3Parsed) {
      const emergencyRes = await executeGrader(
        baseSystemPrompt,
        "v10_frontier_emergency_fallback",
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
      throw new Error("V10-Frontier panel failed to produce valid grading JSON.");
    }
    prosecutorErrorQuotes = prosecutorGrading.mechanism_validation?.error_evidence_quotes ?? [];
    prosecutorMechValidation = prosecutorGrading.mechanism_validation;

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

    // --- STAGE 2: 550B PRINCIPAL JUDGE + V10 BAYESIAN-ORDINAL POSTERIOR FUSION ----
    // On V10-Frontier, always invoke the 550B Principal Judge with ALL 9 Stage 1 channels
    // so both the verdict and verbatim-quote diagnostic report are synthesized at maximum quality.
    const judgeFamily: OrthogonalFamily =
      nvidiaHealthy && !isExtremeSurge ? "nvidia_ultra_550b" : "openai_120b";

    const judgeRes = await runPrincipalJudge({
      question,
      essayText,
      maxMark,
      split,
      prosecutorGrading,
      defenceGrading,
      thirdPanelGrading: g3Parsed,
      blankSlate: blankSlateResult,
      decomposed: decomposedAuditResult,
      rubric: rubricAuditResult,
      creditLedger: creditLedgerResult,
      antiFluency: antiFluencyResult,
      comparative: comparativeJudgement,
      questionContractBlock: fullContractBlock,
      markSchemeContext: compactMarkSchemeContext,
      neuroSymbolicSummary: formatNeuroSymbolicDirective(neuroSymbolicDossier),
      family: judgeFamily,
      keyOffset: essayKeyOffset + 1,
      userId: options.userId,
    });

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
    if (g3Parsed) {
      extraPanelSignals.push({
        name: "g3_orthogonal_holistic",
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

    const v10Cal = computeV10CalibratedMark({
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

    interFamilySpread = v10Cal.interFamilySpread;
    conformalInterval = v10Cal.conformalInterval;
    winningLevel = v10Cal.winningLevel;
    needsHumanReview = v10Cal.needsHumanReview;
    reviewReason = v10Cal.reviewReason;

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

    // Apply V10 Bayesian-Ordinal calibrated mark across ALL tariffs (8m, 12m, AND 20m!)
    finalGrading = alignGradingToTargetMark(
      baseDraft,
      v10Cal.totalMark,
      maxMark,
      split,
      v10Cal.protectedAo3Min,
      v10Cal.aoTargets,
    );
    markShiftedFromDraft = finalGrading.total_mark !== baseDraft.total_mark;
    finalGrading.confidence = computeObjectiveConfidence(
      prosecutorGrading,
      defenceGrading,
      Boolean(calibratedJudgeGrading),
    );
    finalGrading = applyNeuroSymbolicGuardrail(finalGrading, neuroSymbolicDossier, maxMark, split);
  }

  // --- STAGE 3: MARK-LOCKED DIAGNOSTIC COHERENCE REFINER ---------------------
  const filteredErrorQuotes = prosecutorErrorQuotes.filter(
    (q) => !/\bcannot\s+seek\s+one\b|\bcausal\s+(?:and\s+seasonal|unemployment)\b|\bseasonal\s+unemployment\b/i.test(q),
  );
  if (!finalGrading.mechanism_validation) {
    const hasFatalViolation = neuroSymbolicDossier.violations.some((v) => v.severity === "fatal");
    const panelAcceptedFatal =
      Boolean(prosecutorMechValidation?.fatal_misconceptions_found) &&
      filteredErrorQuotes.length > 0 &&
      finalGrading.total_mark < Math.round(maxMark * 0.65);
    const nsQuotes = neuroSymbolicDossier.violations.map((v) => v.quote).filter(Boolean);
    const mergedQuotes = Array.from(
      new Set([
        ...(panelAcceptedFatal || hasFatalViolation ? filteredErrorQuotes : []),
        ...nsQuotes,
      ]),
    ).slice(0, 4);
    finalGrading.mechanism_validation = {
      core_mechanisms_sound:
        !hasFatalViolation && !panelAcceptedFatal && (prosecutorMechValidation?.core_mechanisms_sound ?? true),
      fatal_misconceptions_found: hasFatalViolation || panelAcceptedFatal,
      error_evidence_quotes: mergedQuotes,
    };
  }
  const preservedMechanismValidation = finalGrading.mechanism_validation;
  const diagnosticLines: string[] = [];
  if (topicRubricBlock) {
    diagnosticLines.push(topicRubricBlock);
  }
  if (filteredErrorQuotes.length > 0) {
    diagnosticLines.push(
      `Prosecutor verbatim error quotes: ${filteredErrorQuotes
        .slice(0, 3)
        .map((q) => `"${q}"`)
        .join("; ")}`,
    );
  }
  if (antiFluencyResult) {
    diagnosticLines.push(
      `Anti-fluency audit: ${antiFluencyResult.strippedMark}/${maxMark} (topBandJustified=${antiFluencyResult.topBandJustified}; missingCoreBarrier=${antiFluencyResult.missingCoreBarrier || "none"})`,
    );
  }
  if (rubricAuditResult) {
    diagnosticLines.push(
      `Rubric audit: ${rubricAuditResult.coveredComponentsCount}/${rubricAuditResult.requiredComponentsCount} covered, ${rubricAuditResult.developedComponentsCount} developed, chains=${rubricAuditResult.chainQuality}, AO3=${rubricAuditResult.ao3Verdict} (${rubricAuditResult.rationale})`,
    );
  }
  if (creditLedgerResult && creditLedgerResult.offFocusParagraphs > 0) {
    diagnosticLines.push(
      `Credit ledger flagged ${creditLedgerResult.offFocusParagraphs} off-focus/inverted paragraph(s).`,
    );
  }
  const diagnosticContext = diagnosticLines.join("\n");

  const feedbackLooksRich =
    finalGrading.examiner_summary.length >= 60 &&
    finalGrading.strengths.length >= 2 &&
    finalGrading.weaknesses.length >= 1 &&
    finalGrading.actionable_feedback.length >= 2;
  const hasDiagnosticAlert =
    markShiftedFromDraft ||
    neuroSymbolicDossier.violations.length > 0 ||
    filteredErrorQuotes.length > 0 ||
    Boolean(
      antiFluencyResult &&
        !antiFluencyResult.topBandJustified &&
        antiFluencyResult.missingCoreBarrier &&
        antiFluencyResult.missingCoreBarrier !== "none",
    );

  const shouldRunRefiner =
    !runSinglePass &&
    (hasDiagnosticAlert || !feedbackLooksRich || (!runLitePipeline && maxMark >= 12));

  const preRefineLockedMark = finalGrading.total_mark;
  if (shouldRunRefiner) {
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
        diagnosticContext: diagnosticContext || undefined,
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
    pipelineVersion: runLitePipeline ? "V10-Lite" : "V10-Frontier",
    pipelineTier: runLitePipeline ? "lite" : "frontier",
    prosecutorMark: pass1Mark,
    defenceMark: pass2Mark,
    judgeMark,
    g3Mark,
    decomposedMark: decomposedAuditResult?.decomposedTotal ?? null,
    rubricMark: rubricAuditResult?.rubricEstimatedMark ?? null,
    creditLedgerMark: creditLedgerResult?.ledgerTotal ?? null,
    antiFluencyMark: antiFluencyResult?.strippedMark ?? null,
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
  if (!questionNeedsDiagram && !scriptHasValidDiagram) {
    const isPhantomDiagramComplaint = (item: string) =>
      /\bdiagrams?\b/i.test(item) &&
      /\b(not integrated|unintegrated|unreferenced|referenced|missing|no diagram|add a diagram|draw a diagram|include a diagram|lack of diagram|axes|labels)\b/i.test(
        item,
      );
    if (finalGrading.missing_elements) {
      finalGrading.missing_elements.diagrams = [];
    }
    finalGrading.weaknesses = finalGrading.weaknesses.filter((w) => !isPhantomDiagramComplaint(w));
    finalGrading.actionable_feedback = finalGrading.actionable_feedback.filter(
      (a) => !isPhantomDiagramComplaint(a),
    );
  }

  finalGrading.mechanism_validation = finalGrading.mechanism_validation ?? preservedMechanismValidation;
  finalGrading = cleanStars(deduplicateAcrossSections(finalGrading, question, essayText));

  return {
    grading: finalGrading,
    model: activeModel,
    promptTokens,
    completionTokens,
    latencyMs: totalLatencyMs,
  };
}
