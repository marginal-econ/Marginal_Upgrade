import type { SupabaseClient } from "@supabase/supabase-js";

import { chat, visionChat } from "@/lib/ai.server";
import { MODEL_EXAMINER, TEMPERATURE_PASS1, TEMPERATURE_PASS2, defaultSplitForMaxMark } from "@/lib/examiner/config";
import { gradeEssay } from "@/lib/examiner/grade.server";
import { extractFirstJsonObject } from "@/lib/examiner/json";
import type { GroundingSource } from "@/lib/examiner/types";
import { retrieve, renderContext } from "@/lib/retrieval.server";
import { getSubjectSpec } from "@/lib/subjects/registry";
import type { SubjectSlug } from "@/lib/subjects/types";
import { analyzeMathWorking, type MathWorkingAudit } from "./math-verifier.server";
import { auditScienceResponseText } from "./science-verifier.server";

export type MarkPointAnnotation = {
  code: string;
  title: string;
  awarded: number;
  max: number;
  quote: string;
  verdict: "credited" | "partial" | "missed" | "rejected" | "ecf";
  explanation: string;
};

export type ExtractedMistake = {
  errorCategory: string;
  whatWentWrong: string;
  correctionRule: string;
  marksLost: number;
};

export type CriteriaScore = {
  key: string;
  code: string;
  name: string;
  awarded: number;
  outOf: number;
  comment: string;
};

export type MultiSubjectGradingResult = {
  subject: SubjectSlug;
  syllabusCode: string;
  totalMark: number;
  maxMark: number;
  percentage: number;
  band: string;
  criteriaBreakdown: CriteriaScore[];
  examinerSummary: string;
  markPoints: MarkPointAnnotation[];
  strengths: string[];
  weaknesses: string[];
  actionableFixes: string[];
  modelUpgrade: string;
  extractedMistakes: ExtractedMistake[];
  deterministicAuditSummary: string;
  mathAudit?: MathWorkingAudit;
  confidence: number;
  audited: boolean;
  sources: GroundingSource[];
  groundingStatus: "grounded" | "mark_scheme_image" | "rubric_anchored";
  model: string;
  latencyMs: number;
};

function computeBand(total: number, max: number): string {
  const pct = max > 0 ? (total / max) * 100 : 0;
  if (pct >= 80) return "Band 1 (Distinction / A*)";
  if (pct >= 65) return "Band 2 (High Credit / A–B)";
  if (pct >= 50) return "Band 3 (Developing / C–D)";
  return "Band 4 (Foundation / Needs Review)";
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

async function resolveSubjectId(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any>,
  code: string,
): Promise<string | null> {
  try {
    const { data } = await db
      .from("subjects")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    return (data?.id as string | undefined) ?? null;
  } catch {
    return null;
  }
}

function buildMathsPrompt(params: {
  question: string;
  studentAnswer: string;
  maxMark: number;
  mathAudit: MathWorkingAudit;
  contextBlock: string;
}): string {
  return `You are a Principal Cambridge International AS & A Level Mathematics (9709) Examiner.

CRITICAL GRADING RULES:
1. Mark strictly using official Cambridge M (Method), A (Accuracy), and B (Independent) marks summing to ${params.maxMark} marks total.
2. Apply ERROR CARRIED FORWARD (ECF / FT): if the student makes an early arithmetic/sign slip (loses an A mark) and then applies a valid downstream mathematical method to their wrong intermediate value, AWARD the downstream M (and eligible FT) marks!
3. Do NOT invent steps the student did not write. Quote the student's actual line or step.
4. Respect the deterministic symbolic/numeric verification results below—never credit an algebra step flagged as broken unless it is purely a rounding difference.

DETERMINISTIC SYMBOLIC VERIFICATION DOSSIER:
${params.mathAudit.summaryText}
${params.mathAudit.lineChecks
  .map((l) => `- Line ${l.lineNumber}: "${l.raw}"${l.equationTrue === false ? ` [FAILED EQUIVALENCE: ${l.note}]` : l.equationTrue === true ? " [VERIFIED EQUIVALENT]" : ""}`)
  .join("\n")}

SYLLABUS / MARK SCHEME CONTEXT:
${params.contextBlock || "No external mark scheme retrieved; derive exact canonical Cambridge 9709 M/A/B mark scheme from first principles."}

QUESTION (${params.maxMark} marks):
${params.question}

STUDENT WORKING:
${params.studentAnswer}

Return ONLY a valid JSON object matching this exact schema (no markdown fences):
{
  "total_mark": number,
  "criteria": {
    "M": { "awarded": number, "out_of": number, "comment": string },
    "A": { "awarded": number, "out_of": number, "comment": string },
    "B": { "awarded": number, "out_of": number, "comment": string }
  },
  "examiner_summary": string,
  "mark_points": [
    {
      "code": "M1" | "A1" | "B1" | "ECF",
      "title": string,
      "awarded": number,
      "max": number,
      "quote": string,
      "verdict": "credited" | "partial" | "missed" | "rejected" | "ecf",
      "explanation": string
    }
  ],
  "strengths": string[],
  "weaknesses": string[],
  "actionable_fixes": string[],
  "model_upgrade": string,
  "extracted_mistakes": [
    {
      "error_category": string,
      "what_went_wrong": string,
      "correction_rule": string,
      "marks_lost": number
    }
  ],
  "confidence": number
}`;
}

function buildBusinessPrompt(params: {
  question: string;
  studentAnswer: string;
  maxMark: number;
  caseContext?: string;
  contextBlock: string;
}): string {
  return `You are a Principal Cambridge International AS & A Level Business (9609) Examiner.

CRITICAL GRADING RULES:
1. Mark strictly across the 4 official Cambridge 9609 Assessment Objectives summing to ${params.maxMark}:
   - AO1 Knowledge & Understanding (accurate business terminology, models, quantitative formulas)
   - AO2 Application (MUST ground arguments in the specific business context, figures, ownership, or stakeholders—generic textbook answers score low AO2 and cannot reach top analysis/evaluation bands!)
   - AO3 Analysis (developed cause-and-effect chains showing impact on profit, cash flow, motivation, market share, or competitiveness)
   - AO4 Evaluation (justified strategic recommendation weighing short vs long run, risk, cost, and context)
2. If the answer includes financial ratios, break-even, ARR, Payback, or NPV calculations, verify the exact formula, arithmetic, and units (%, $, days, years).

CASE / DATA CONTEXT:
${params.caseContext?.trim() || "Use any business context stated in the question prompt."}

SYLLABUS / MARK SCHEME CONTEXT:
${params.contextBlock || "Derive standard Cambridge 9609 mark bands and AO splits accurately."}

QUESTION (${params.maxMark} marks):
${params.question}

STUDENT ANSWER:
${params.studentAnswer}

Return ONLY a valid JSON object matching this exact schema (no markdown fences):
{
  "total_mark": number,
  "criteria": {
    "ao1": { "awarded": number, "out_of": number, "comment": string },
    "ao2": { "awarded": number, "out_of": number, "comment": string },
    "ao3": { "awarded": number, "out_of": number, "comment": string },
    "ao4": { "awarded": number, "out_of": number, "comment": string }
  },
  "examiner_summary": string,
  "mark_points": [
    {
      "code": "AO1" | "AO2" | "AO3" | "AO4",
      "title": string,
      "awarded": number,
      "max": number,
      "quote": string,
      "verdict": "credited" | "partial" | "missed" | "rejected",
      "explanation": string
    }
  ],
  "strengths": string[],
  "weaknesses": string[],
  "actionable_fixes": string[],
  "model_upgrade": string,
  "extracted_mistakes": [
    {
      "error_category": string,
      "what_went_wrong": string,
      "correction_rule": string,
      "marks_lost": number
    }
  ],
  "confidence": number
}`;
}

function buildSciencePrompt(params: {
  subject: "biology" | "chemistry";
  question: string;
  studentAnswer: string;
  maxMark: number;
  scienceAuditSummary: string;
  contextBlock: string;
}): string {
  const isChem = params.subject === "chemistry";
  const subjectLabel = isChem ? "Chemistry (9701)" : "Biology (9700)";
  const precisionRules = isChem
    ? `- Enforce strict stoichiometry, balanced equations, state symbols when asked, charge conservation, ΔH negative/positive signs, SI units (kJ mol^-1, mol dm^-3), and 3 significant figures where required.
- Apply ECF (Error Carried Forward) on multi-step mole/enthalpy/equilibrium calculations when an intermediate number is wrong but subsequent formula & substitution are valid.
- For organic mechanisms, check curly-arrow origin (lone pair/bond) and partial charges (δ+/δ−).`
    : `- Enforce strict Cambridge Biology terminology: REJECT vague everyday phrasing (e.g. reject "enzymes die/are killed" -> require "denatured, tertiary structure/active site changes"; reject "water concentration" -> require "water potential gradient"; reject "kills bacteria" -> require specific mechanism).
- For calculations (magnification, % change, chi-squared, t-test), check formula, unit conversion (mm ↔ µm ×1000), and rounding.
- For experimental/planning questions, verify IV, DV, standardised control variables, and repeats.`;

  return `You are a Principal Cambridge International AS & A Level ${subjectLabel} Examiner.

CRITICAL GRADING RULES:
1. Decompose this ${params.maxMark}-mark question into ${params.maxMark} ATOMIC MARK POINTS (MP1..MP${params.maxMark}), each worth 1 mark, with explicit Cambridge Accept (A) and Reject (R) rules.
2. Science answers are NEVER marked for waffle or essay style—only exact scientific mechanisms, facts, equations, and calculations earn marks.
${precisionRules}

DETERMINISTIC SCIENCE VERIFICATION DOSSIER:
${params.scienceAuditSummary}

SYLLABUS / MARK SCHEME CONTEXT:
${params.contextBlock || "Derive the exact atomic Cambridge mark points from official syllabus specification."}

QUESTION (${params.maxMark} marks):
${params.question}

STUDENT ANSWER:
${params.studentAnswer}

Return ONLY a valid JSON object matching this exact schema (no markdown fences):
{
  "total_mark": number,
  "criteria": {
    "mp": { "awarded": number, "out_of": number, "comment": string },
    "term": { "awarded": number, "out_of": number, "comment": string },
    "calc": { "awarded": number, "out_of": number, "comment": string }
  },
  "examiner_summary": string,
  "mark_points": [
    {
      "code": string,
      "title": string,
      "awarded": number,
      "max": number,
      "quote": string,
      "verdict": "credited" | "partial" | "missed" | "rejected" | "ecf",
      "explanation": string
    }
  ],
  "strengths": string[],
  "weaknesses": string[],
  "actionable_fixes": string[],
  "model_upgrade": string,
  "extracted_mistakes": [
    {
      "error_category": string,
      "what_went_wrong": string,
      "correction_rule": string,
      "marks_lost": number
    }
  ],
  "confidence": number
}`;
}

export async function gradeMultiSubjectSubmission(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any>,
  input: {
    subject: SubjectSlug;
    question: string;
    studentAnswer: string;
    maxMark: number;
    caseContext?: string;
    essayType?: string;
    markSchemeImageDataUrls?: string[];
    userId?: string;
    isFrontier?: boolean;
  },
): Promise<MultiSubjectGradingResult> {
  const startedAt = Date.now();
  const spec = getSubjectSpec(input.subject);

  // 1. Economics uses the full existing V10 multi-channel examiner pipeline
  if (input.subject === "economics") {
    const split = defaultSplitForMaxMark(input.maxMark, input.essayType, input.question);
    const outcome = await gradeEssay(db, {
      question: input.question,
      essayText: input.studentAnswer,
      maxMark: input.maxMark,
      split,
      essayType: input.essayType,
      auditPass: true,
      markSchemeImageDataUrls: input.markSchemeImageDataUrls,
      userId: input.userId,
      pipelineTier: input.isFrontier ? "frontier" : "lite",
    });
    const v10 = outcome.grading;

    const criteriaBreakdown: CriteriaScore[] = [
      {
        key: "ao1",
        code: "AO1",
        name: "Knowledge & Understanding",
        awarded: v10.ao_breakdown.knowledge.awarded,
        outOf: v10.ao_breakdown.knowledge.out_of,
        comment: v10.ao_breakdown.knowledge.comment,
      },
      {
        key: "ao2",
        code: "AO2",
        name: "Analysis",
        awarded: v10.ao_breakdown.analysis.awarded,
        outOf: v10.ao_breakdown.analysis.out_of,
        comment: v10.ao_breakdown.analysis.comment,
      },
      {
        key: "ao3",
        code: "AO3",
        name: "Evaluation",
        awarded: v10.ao_breakdown.evaluation.awarded,
        outOf: v10.ao_breakdown.evaluation.out_of,
        comment: v10.ao_breakdown.evaluation.comment,
      },
    ];

    const markPoints: MarkPointAnnotation[] = (v10.rm_annotations ?? []).map((ann: any) => ({
      code: ann.code,
      title: ann.label,
      awarded: ann.code === "X" ? 0 : 1,
      max: 1,
      quote: ann.quote,
      verdict: ann.code === "X" ? "rejected" : "credited",
      explanation: ann.rationale,
    }));

    const extractedMistakes: ExtractedMistake[] = [
      ...v10.missing_elements.definitions.map((d: string) => ({
        errorCategory: "Missing Definition (AO1)",
        whatWentWrong: d,
        correctionRule: "Include precise syllabus terminology in the opening paragraph.",
        marksLost: 1,
      })),
      ...v10.missing_elements.analysis.map((a: string) => ({
        errorCategory: "Incomplete Analysis Chain (AO2)",
        whatWentWrong: a,
        correctionRule: "Develop explicit cause → mechanism → outcome links.",
        marksLost: 1,
      })),
      ...v10.missing_elements.evaluation.map((e: string) => ({
        errorCategory: "Weak Evaluation (AO3)",
        whatWentWrong: e,
        correctionRule: "Weigh competing effects with elasticity, magnitude, or time-lag criteria.",
        marksLost: 1,
      })),
    ].slice(0, 5);

    return {
      subject: "economics",
      syllabusCode: spec.code,
      totalMark: v10.total_mark,
      maxMark: v10.max_mark,
      percentage: v10.max_mark > 0 ? Math.round((v10.total_mark / v10.max_mark) * 100) : 0,
      band: v10.band,
      criteriaBreakdown,
      examinerSummary: v10.examiner_summary,
      markPoints,
      strengths: v10.strengths,
      weaknesses: v10.weaknesses,
      actionableFixes: v10.actionable_feedback,
      modelUpgrade: v10.suggested_practice?.[0] ?? "",
      extractedMistakes,
      deterministicAuditSummary: v10.neuro_symbolic
        ? `Neuro-Symbolic Audit: ${v10.neuro_symbolic.causalChainsDetected} causal chain(s), ${v10.neuro_symbolic.violations.length} violation(s), AO3 depth: ${v10.neuro_symbolic.ao3DepthTier}.`
        : "V10 Economics Pipeline completed.",
      confidence: v10.confidence,
      audited: v10.audited,
      sources: v10.sources,
      groundingStatus:
        v10.grounding_status === "mark_scheme_image"
          ? "mark_scheme_image"
          : v10.sources.length > 0
            ? "grounded"
            : "rubric_anchored",
      model: outcome.model ?? v10.model ?? MODEL_EXAMINER,
      latencyMs: outcome.latencyMs ?? v10.latencyMs ?? Date.now() - startedAt,
    };
  }

  // 2. Subject-isolated RAG retrieval (best effort)
  const subjectId = await resolveSubjectId(db, spec.code);
  let sources: GroundingSource[] = [];
  if (subjectId) {
    try {
      sources = await retrieve(db, {
        query: `${input.question}\n${input.studentAnswer.slice(0, 400)}`,
        matchCount: 6,
        subjectId,
        subjectSlug: input.subject,
      });
    } catch {
      sources = [];
    }
  }
  const contextBlock = sources.length > 0 ? renderContext(sources) : "";

  // 3. Deterministic verification pass BEFORE LLM judgement
  let deterministicAuditSummary = "";
  let mathAudit: MathWorkingAudit | undefined;
  let prompt = "";

  if (input.subject === "mathematics") {
    mathAudit = analyzeMathWorking(input.studentAnswer);
    deterministicAuditSummary = mathAudit.summaryText;
    prompt = buildMathsPrompt({
      question: input.question,
      studentAnswer: input.studentAnswer,
      maxMark: input.maxMark,
      mathAudit,
      contextBlock,
    });
  } else if (input.subject === "business") {
    const mathCheck = analyzeMathWorking(input.studentAnswer);
    deterministicAuditSummary =
      mathCheck.checkedEquations > 0
        ? `Quantitative check: ${mathCheck.summaryText}`
        : "Case-context AO2 gating & AO1–AO4 rubric active.";
    prompt = buildBusinessPrompt({
      question: input.question,
      studentAnswer: input.studentAnswer,
      maxMark: input.maxMark,
      caseContext: input.caseContext,
      contextBlock,
    });
  } else {
    const sciAudit = auditScienceResponseText(input.studentAnswer);
    deterministicAuditSummary = sciAudit.summaryText;
    prompt = buildSciencePrompt({
      subject: input.subject === "chemistry" ? "chemistry" : "biology",
      question: input.question,
      studentAnswer: input.studentAnswer,
      maxMark: input.maxMark,
      scienceAuditSummary: sciAudit.summaryText,
      contextBlock,
    });
  }

  // 4. Pass 1: Strict Principal Examiner (supports mark scheme screenshots via visionChat)
  const hasMsImages = Boolean(input.markSchemeImageDataUrls?.length);
  const pass1Result = hasMsImages
    ? await visionChat({
        model: MODEL_EXAMINER,
        feature: "grade_essay_multi",
        userId: input.userId ?? null,
        systemPrompt:
          "You are a strict Cambridge International Principal Examiner. Return ONLY valid JSON matching the requested schema.",
        prompt,
        imageDataUrls: input.markSchemeImageDataUrls!,
      })
    : await chat({
        model: MODEL_EXAMINER,
        temperature: TEMPERATURE_PASS1,
        json: true,
        feature: "grade_essay_multi",
        userId: input.userId ?? null,
        messages: [
          {
            role: "system",
            content:
              "You are a strict Cambridge International Principal Examiner. Return ONLY valid JSON matching the requested schema.",
          },
          { role: "user", content: prompt },
        ],
      });

  // 5. Pass 2: Independent Strict Auditor (reconciles over-generosity, Reject rules & ECF)
  const pass2Result = await chat({
    model: MODEL_EXAMINER,
    temperature: TEMPERATURE_PASS2,
    json: true,
    feature: "grade_essay_multi_audit",
    userId: input.userId ?? null,
    messages: [
      {
        role: "system",
        content:
          "You are a Senior Moderator auditing an examiner's provisional marking. Verify every awarded mark against strict syllabus Accept/Reject rules, deterministic verification results, and ECF rules. Return ONLY valid JSON with the exact same schema.",
      },
      {
        role: "user",
        content: `QUESTION (${input.maxMark} marks):\n${input.question}\n\nDETERMINISTIC CHECKS:\n${deterministicAuditSummary}\n\nSTUDENT WORK:\n${input.studentAnswer}\n\nPROVISIONAL MARKING JSON:\n${pass1Result.text}\n\nAudit and return the final reconciled JSON.`,
      },
    ],
  });

  const parsed =
    extractFirstJsonObject(pass2Result.text) ??
    extractFirstJsonObject(pass1Result.text) ??
    {};

  const rawMarkPoints: MarkPointAnnotation[] = Array.isArray((parsed as any).mark_points)
    ? (parsed as any).mark_points.map((mp: any) => ({
        code: String(mp?.code ?? "MP"),
        title: String(mp?.title ?? "Mark point"),
        awarded: Number(mp?.awarded ?? 0),
        max: Math.max(0.5, Number(mp?.max ?? 1)),
        quote: String(mp?.quote ?? ""),
        verdict: (["credited", "partial", "missed", "rejected", "ecf"].includes(mp?.verdict)
          ? mp.verdict
          : Number(mp?.awarded ?? 0) > 0
            ? "credited"
            : "missed") as MarkPointAnnotation["verdict"],
        explanation: String(mp?.explanation ?? ""),
      }))
    : [];

  const criteriaObj = ((parsed as any).criteria ?? {}) as Record<string, any>;
  const criteriaBreakdown: CriteriaScore[] = spec.markCriteria.map((criterion) => {
    const entry = criteriaObj[criterion.key] ?? criteriaObj[criterion.code] ?? {};
    const outOf = Math.max(0, Number(entry?.out_of ?? Math.round(input.maxMark / spec.markCriteria.length)));
    const awarded = clamp(Number(entry?.awarded ?? 0), 0, Math.max(outOf, input.maxMark));
    return {
      key: criterion.key,
      code: criterion.code,
      name: criterion.name,
      awarded,
      outOf,
      comment: String(entry?.comment ?? criterion.description),
    };
  });

  const sumCriteria = criteriaBreakdown.reduce((acc, c) => acc + c.awarded, 0);
  const rawTotal = Number((parsed as any).total_mark);
  const totalMark = clamp(
    Number.isFinite(rawTotal) ? Math.round(rawTotal * 2) / 2 : sumCriteria,
    0,
    input.maxMark,
  );

  const extractedMistakes: ExtractedMistake[] = Array.isArray((parsed as any).extracted_mistakes)
    ? (parsed as any).extracted_mistakes
        .filter((m: any) => m && (m.what_went_wrong || m.error_category))
        .map((m: any) => ({
          errorCategory: String(m.error_category ?? "Concept / Method Gap"),
          whatWentWrong: String(m.what_went_wrong ?? ""),
          correctionRule: String(m.correction_rule ?? ""),
          marksLost: Math.max(0.5, Number(m.marks_lost ?? 1)),
        }))
        .slice(0, 6)
    : [];

  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.map((x) => String(x)).filter(Boolean) : [];

  return {
    subject: input.subject,
    syllabusCode: spec.code,
    totalMark,
    maxMark: input.maxMark,
    percentage: input.maxMark > 0 ? Math.round((totalMark / input.maxMark) * 100) : 0,
    band: computeBand(totalMark, input.maxMark),
    criteriaBreakdown,
    examinerSummary: String(
      (parsed as any).examiner_summary ?? "Graded against official syllabus mark criteria.",
    ),
    markPoints: rawMarkPoints,
    strengths: toStringArray((parsed as any).strengths),
    weaknesses: toStringArray((parsed as any).weaknesses),
    actionableFixes: toStringArray((parsed as any).actionable_fixes),
    modelUpgrade: String((parsed as any).model_upgrade ?? ""),
    extractedMistakes,
    deterministicAuditSummary,
    mathAudit,
    confidence: clamp(Number((parsed as any).confidence ?? 0.85), 0.1, 0.99),
    audited: true,
    sources,
    groundingStatus: hasMsImages
      ? "mark_scheme_image"
      : sources.length > 0
        ? "grounded"
        : "rubric_anchored",
    model: pass2Result.model || MODEL_EXAMINER,
    latencyMs: Date.now() - startedAt,
  };
}
