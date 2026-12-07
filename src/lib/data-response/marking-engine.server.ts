import { chat } from "../ai.server";
import { calculatePredictedGradeFromThresholds } from "../cambridge-thresholds";
import { isEvaluativeQuestion, MODEL_EXAMINER } from "../examiner/config";
import { extractFirstJsonObject } from "../examiner/json";
import { callOrthogonalFamily, hasHealthyGroqKey, hasHealthyNvidiaKey } from "../examiner/multi-family-pool.server";
import { cleanStars, stripStars } from "@/lib/utils";
import type {
  DataResponseQuestion,
  DataResponseExtract,
  QuestionEvaluationResult,
  DataResponseSubmissionResult,
  DataResponsePaper,
  DiagramEvaluationResult,
  PointLedgerItem,
  RubricLevelSpec,
} from "./types";

const DATA_RESPONSE_MARKING_SYSTEM = `You are a Principal Examiner for Cambridge International AS & A Level Economics (9708), marking Section A Data Response scripts with 100% concrete, itemized precision.

### CORE CAMBRIDGE 9708 SECTION A MARKING PROTOCOL

1. STRICT POSITIVE MARKING & ZERO UNJUSTIFIED MARK LOSS:
- Award marks positively for EVERY valid economic concept, calculation step, extract reference, causal mechanism, diagram element, and evaluative judgement demonstrated.
- NEVER deduct marks for stylistic preferences, minor wording differences from the mark scheme, or omitting points that the mark scheme does NOT require.
- Credit valid syllabus-aligned alternative economic mechanisms even if phrased differently from mark scheme examples, provided the logic is accurate and directly answers the question stem VERBATIM.
- NEVER invent external requirements (e.g., never demand third-party externalities, extra diagrams, or unmentioned statistics unless explicitly required by the question stem or mark scheme).

2. POINT-BASED (1–5 MARKS) VS LEVEL-BASED EVALUATIVE (6+ MARKS):
- Point-based questions (definitions, calculations, data interpretations, 2–5m short explanations): award marks strictly item-by-item against the official marking guide and indicative points.
  * Short numerical or single-phrase answers (e.g. "0.6", "-4%", "normal good", "5.8%") earn FULL MARKS when they match the official answer or accepted tolerance range!
  * Apply Own Figure Rule (OFR) strictly using prior sub-question answers if provided: if a candidate uses an earlier incorrect figure correctly in a subsequent calculation or explanation, award FULL OFR method/follow-through credit.
- Evaluative questions (6–9 marks, e.g. Assess / Discuss / Evaluate / Consider):
  * Match candidate arguments against both sides of the debate, extract context, and official rubric level descriptors.
  * Top level requires balanced analysis on both sides AND a reasoned concluding judgement directly answering the command word.
  * Non-evaluative 6m questions (e.g. "Explain" / "Analyse" with AO3 = 0) are marked purely on AO1 + AO2 depth — NEVER penalize them for lacking evaluation!

3. ITEMIZED MARK-POINT LEDGER (MANDATORY FOR CONCRETE CONSISTENCY):
- You MUST build "pointBreakdown" listing each discrete marking criterion (sum of maxMarks === question maxMark; sum of marksAwarded === awardedMark).
- Every awarded point MUST include a short verbatim quote from the candidate's response in "verbatimEvidence" and a concrete 1-sentence "reason".
- Every missed mark MUST clearly explain the exact missing Cambridge criterion and how to earn it — NEVER vague filler.

4. EXACT MATHEMATICAL CONSISTENCY INVARIANTS:
- Cambridge 9708 has ONLY 3 Assessment Objectives: AO1 (Knowledge & Understanding), AO2 (Analysis & Application to extract/data), AO3 (Evaluation).
- awardedMark MUST strictly equal: knowledge.awarded + analysis.awarded + (evaluation.awarded if evaluative).
- awardedMark MUST strictly equal the sum of pointBreakdown[i].marksAwarded.
- Every AO awarded mark MUST be <= its outOf maximum.
- If a diagram is required, diagramEvaluation.marksAwarded MUST be <= diagram maxMarks AND <= awardedMark, and clearly match what the student wrote/described/attached.
- examinerRationale MUST match the exact awardedMark and AO breakdown — ZERO internal contradictions!

5. FORMATTING MANDATE:
- Strictly NO asterisks (* or **) or markdown formatting in ANY field. Clean plain Cambridge examiner English only.

RETURN ONLY A SINGLE VALID JSON OBJECT:
{
  "awardedMark": <integer 0..maxMark>,
  "pointBreakdown": [
    {
      "criterion": "<concrete mark scheme criterion or analytical/evaluative element>",
      "marksAwarded": <integer 0..maxMarks>,
      "maxMarks": <integer >= 1>,
      "ao": "AO1" | "AO2" | "AO3",
      "verbatimEvidence": "<exact short quote from candidate script, or empty string if missed>",
      "reason": "<concrete 1-sentence examiner justification>"
    }
  ],
  "extractContextCheck": {
    "usedContext": <boolean>,
    "contextQuality": "strong" | "adequate" | "limited" | "generic_or_missing",
    "feedback": "<concrete 1-sentence check of extract/table usage>"
  },
  "aoBreakdown": {
    "knowledge": { "awarded": <int>, "outOf": <int>, "comment": "<specific AO1 justification>" },
    "analysis": { "awarded": <int>, "outOf": <int>, "comment": "<specific AO2 analysis & extract application justification>" },
    "evaluation": { "awarded": <int>, "outOf": <int>, "comment": "<specific AO3 evaluation justification (or 'Not assessed on this sub-question.' if outOf=0)>" }
  },
  "diagramEvaluation": {
    "detected": <boolean>,
    "name": "<diagram name>",
    "axesLabelledCorrectly": <boolean>,
    "curvesDrawnCorrectly": <boolean>,
    "shiftDirectionCorrect": <boolean>,
    "equilibriumLabelled": <boolean>,
    "examinerComment": "<concrete diagram audit>",
    "marksAwarded": <int>
  },
  "specificCriteriaMet": [
    {
      "criterion": "<official mark scheme point met>",
      "candidateEvidence": "<verbatim quote from candidate>"
    }
  ],
  "examinerRationale": "<concrete, authoritative 2-4 sentence examiner rationale matching awardedMark exactly>",
  "evidenceQuotes": ["<verbatim quote 1>", "<verbatim quote 2>"],
  "creditedPoints": ["<concrete point credited 1>"],
  "missingMarkSchemePoints": ["<exact mark scheme criterion missed — empty [] if full marks>"],
  "constructiveFeedback": ["<concrete how-to-earn rewrite — empty [] if full marks>"],
  "modelAnswerSnippet": "<concise Cambridge full-mark model answer>",
  "improvementTip": "<1 concrete actionable tip>"
}`;

export interface ReconciledAoBreakdown {
  knowledge: { awarded: number; outOf: number; comment?: string };
  analysis: { awarded: number; outOf: number; comment?: string };
  evaluation?: { awarded: number; outOf: number; comment?: string };
  application?: { awarded: number; outOf: number; comment?: string };
}

function parseFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim().length > 0) {
    const cleaned = val.trim().replace(/\/.*$/, "").trim();
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Deterministically resolves the exact Cambridge rubric level descriptor from `awardedMark`
 * so the displayed Rubric Level badge can NEVER contradict `awardedMark`.
 */
export function resolveRubricLevelForMark(
  awardedMark: number,
  maxMark: number,
  rubricLevels?: RubricLevelSpec[],
  evaluativeComment?: string,
): QuestionEvaluationResult["rubricLevelAwarded"] {
  if (!rubricLevels || rubricLevels.length === 0) {
    return undefined;
  }
  if (awardedMark <= 0) {
    return {
      level: 0,
      label: "Level 0: No Creditable Response",
      marksRange: "0 marks",
      evaluativeComment: evaluativeComment || "No mark-scheme criteria satisfied.",
    };
  }

  for (const spec of rubricLevels) {
    const rangeMatch = spec.marksRange.match(/(\d+)\s*[–\-to]+\s*(\d+)/i);
    if (rangeMatch) {
      const lo = Number(rangeMatch[1]);
      const hi = Number(rangeMatch[2]);
      if (awardedMark >= lo && awardedMark <= hi) {
        return {
          level: spec.level,
          label: stripStars(spec.label),
          marksRange: stripStars(spec.marksRange),
          evaluativeComment: evaluativeComment ? stripStars(evaluativeComment) : stripStars(spec.description),
        };
      }
    } else {
      const single = spec.marksRange.match(/(\d+)/);
      if (single && awardedMark === Number(single[1])) {
        return {
          level: spec.level,
          label: stripStars(spec.label),
          marksRange: stripStars(spec.marksRange),
          evaluativeComment: evaluativeComment ? stripStars(evaluativeComment) : stripStars(spec.description),
        };
      }
    }
  }

  // Fallback proportional lookup sorted by level ascending
  const sorted = [...rubricLevels].sort((a, b) => a.level - b.level);
  const ratio = maxMark > 0 ? awardedMark / maxMark : 0;
  const picked =
    ratio >= 0.75
      ? sorted[sorted.length - 1]!
      : ratio >= 0.4
        ? sorted[Math.min(1, sorted.length - 1)]!
        : sorted[0]!;
  return {
    level: picked.level,
    label: stripStars(picked.label),
    marksRange: stripStars(picked.marksRange),
    evaluativeComment: evaluativeComment ? stripStars(evaluativeComment) : stripStars(picked.description),
  };
}

export function reconcileAoBreakdown(params: {
  awardedMark: number;
  maxMark: number;
  tariff: { ao1: number; ao2: number; ao3: number; ao4?: number };
  questionTitle?: string;
  rawAo?: {
    knowledge?: { awarded?: number; outOf?: number; comment?: string };
    application?: { awarded?: number; outOf?: number; comment?: string };
    analysis?: { awarded?: number; outOf?: number; comment?: string };
    evaluation?: { awarded?: number; outOf?: number; comment?: string };
  };
}): { awardedMark: number; aoBreakdown: ReconciledAoBreakdown } {
  const { maxMark, tariff, rawAo, questionTitle } = params;
  let awarded = Math.min(maxMark, Math.max(0, Math.round(Number(params.awardedMark ?? 0))));
  if (isNaN(awarded)) awarded = 0;

  let ao1Max = Math.max(0, Number(tariff?.ao1 ?? 0));
  let ao2Max = Math.max(0, Number(tariff?.ao2 ?? 0));
  let ao3Max = Math.max(0, Number(tariff?.ao3 ?? 0));

  // If legacy tariff passed ao4 as evaluation and ao2 as application, map them properly:
  if (tariff?.ao4 !== undefined) {
    ao2Max = ao2Max + ao3Max;
    ao3Max = Number(tariff.ao4);
  }

  // Respect explicit tariff.ao3; ONLY synthesize AO3 on 6+ mark questions if question stem is evaluative (or title omitted for legacy callers)
  const stemAllowsEval = questionTitle ? isEvaluativeQuestion(questionTitle) : true;
  const hasEvaluation = ao3Max > 0 || (maxMark >= 6 && stemAllowsEval);
  if (hasEvaluation && ao3Max === 0) {
    ao3Max = 2;
  }

  if (hasEvaluation) {
    const nonEval = Math.max(0, maxMark - ao3Max);
    if (ao1Max + ao2Max !== nonEval) {
      if (maxMark === 6 && ao3Max === 2) {
        ao1Max = 2;
        ao2Max = 2;
      } else {
        const currentNonEval = ao1Max + ao2Max;
        if (currentNonEval === 0) {
          ao1Max = Math.ceil(nonEval / 2);
          ao2Max = nonEval - ao1Max;
        } else {
          const factor = nonEval / currentNonEval;
          ao1Max = Math.round(ao1Max * factor);
          ao2Max = Math.max(0, nonEval - ao1Max);
        }
      }
    }
  } else {
    ao3Max = 0;
    const currentSum = ao1Max + ao2Max;
    if (currentSum !== maxMark) {
      if (currentSum === 0) {
        ao1Max = Math.ceil(maxMark / 2);
        ao2Max = maxMark - ao1Max;
      } else {
        const factor = maxMark / currentSum;
        ao1Max = Math.round(ao1Max * factor);
        ao2Max = Math.max(0, maxMark - ao1Max);
      }
    }
  }

  // Parse raw awarded values clamped to their respective max
  let a1 = Math.min(ao1Max, Math.max(0, Math.round(parseFiniteNumber(rawAo?.knowledge?.awarded) ?? 0)));

  // Application comes under Analysis (AO2): combine raw analysis + application
  const rawAn = parseFiniteNumber(rawAo?.analysis?.awarded);
  const rawApp = parseFiniteNumber(rawAo?.application?.awarded);
  const rawA2 = (rawAn ?? 0) + (rawApp ?? 0);
  let a2 = Math.min(ao2Max, Math.max(0, Math.round(rawA2)));

  let a3 = hasEvaluation
    ? Math.min(ao3Max, Math.max(0, Math.round(parseFiniteNumber(rawAo?.evaluation?.awarded) ?? 0)))
    : 0;

  if (awarded === 0) {
    a1 = 0;
    a2 = 0;
    a3 = 0;
  } else {
    // Cambridge 9708 Level 3 evaluative rule: 5 or 6 marks on a 6-mark evaluative question requires AO3 evaluation
    if (hasEvaluation && maxMark === 6 && ao3Max >= 2) {
      if (awarded === 6 && a3 < 2) a3 = 2;
      else if (awarded === 5 && a3 < 1) a3 = 1;
    }

    let currentSum = a1 + a2 + (hasEvaluation ? a3 : 0);

    if (currentSum < awarded) {
      let deficit = awarded - currentSum;
      if (hasEvaluation && awarded >= 5 && a3 < ao3Max && deficit > 0) {
        const add = Math.min(deficit, ao3Max - a3);
        a3 += add;
        deficit -= add;
      }
      const order = hasEvaluation ? [1, 2, 3] : [1, 2];
      for (const aoIdx of order) {
        if (deficit <= 0) break;
        if (aoIdx === 1 && a1 < ao1Max) {
          const add = Math.min(deficit, ao1Max - a1);
          a1 += add;
          deficit -= add;
        } else if (aoIdx === 2 && a2 < ao2Max) {
          const add = Math.min(deficit, ao2Max - a2);
          a2 += add;
          deficit -= add;
        } else if (aoIdx === 3 && hasEvaluation && a3 < ao3Max) {
          const add = Math.min(deficit, ao3Max - a3);
          a3 += add;
          deficit -= add;
        }
      }
    } else if (currentSum > awarded) {
      let excess = currentSum - awarded;
      const minA3 = hasEvaluation && maxMark === 6 && ao3Max >= 2 && awarded >= 5 ? (awarded === 6 ? 2 : 1) : 0;
      const deductOrder = hasEvaluation ? [2, 1, 3] : [2, 1];
      for (const aoIdx of deductOrder) {
        if (excess <= 0) break;
        if (aoIdx === 2 && a2 > 0) {
          const sub = Math.min(excess, a2);
          a2 -= sub;
          excess -= sub;
        } else if (aoIdx === 1 && a1 > 0) {
          const sub = Math.min(excess, a1);
          a1 -= sub;
          excess -= sub;
        } else if (aoIdx === 3 && hasEvaluation && a3 > minA3) {
          const sub = Math.min(excess, a3 - minA3);
          a3 -= sub;
          excess -= sub;
        }
      }
    }

    const finalSum = a1 + a2 + (hasEvaluation ? a3 : 0);
    if (finalSum !== awarded) {
      awarded = finalSum;
    }
  }

  const aoBreakdown: ReconciledAoBreakdown = {
    knowledge: {
      awarded: a1,
      outOf: ao1Max,
      comment: rawAo?.knowledge?.comment ? stripStars(rawAo.knowledge.comment) : undefined,
    },
    analysis: {
      awarded: a2,
      outOf: ao2Max,
      comment: rawAo?.analysis?.comment
        ? stripStars(rawAo.analysis.comment)
        : rawAo?.application?.comment
          ? stripStars(rawAo.application.comment)
          : undefined,
    },
    ...(hasEvaluation && ao3Max > 0
      ? {
          evaluation: {
            awarded: a3,
            outOf: ao3Max,
            comment: rawAo?.evaluation?.comment ? stripStars(rawAo.evaluation.comment) : undefined,
          },
        }
      : {}),
  };

  return { awardedMark: awarded, aoBreakdown };
}

async function callDataResponseModel(params: {
  systemPrompt: string;
  userPrompt: string;
  preferSecondaryFamily?: boolean;
  userId?: string;
}): Promise<{ text: string; model: string }> {
  const { systemPrompt, userPrompt, preferSecondaryFamily = false, userId } = params;
  const [nvidiaOk, groqOk] = await Promise.all([
    hasHealthyNvidiaKey("nvidia_super_vl_120b").catch(() => false),
    hasHealthyGroqKey("openai_120b").catch(() => false),
  ]);

  const primaryOrder: Array<"nvidia_super_vl_120b" | "openai_120b"> = preferSecondaryFamily
    ? ["openai_120b", "nvidia_super_vl_120b"]
    : ["nvidia_super_vl_120b", "openai_120b"];

  for (const fam of primaryOrder) {
    if (fam === "nvidia_super_vl_120b" && !nvidiaOk) continue;
    if (fam === "openai_120b" && !groqOk) continue;
    try {
      const res = await callOrthogonalFamily({
        family: fam,
        temperature: 0.0,
        json: true,
        maxCompletionTokens: 2800,
        timeoutMs: 26000,
        userId,
        feature: "data_response_grade",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
      if (res?.text && res.text.trim().length > 10) {
        return { text: res.text, model: res.model };
      }
    } catch (err) {
      console.warn(`[data-response] Orthogonal family ${fam} failed, trying fallback:`, err);
    }
  }

  // Fallback to primary gateway chat() with economy-mode bypass feature tag
  const fallbackRes = await chat({
    model: MODEL_EXAMINER,
    feature: "data_response_grade",
    userId,
    temperature: 0.05,
    json: true,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    maxCompletionTokens: 2800,
  });
  return { text: fallbackRes.text, model: fallbackRes.model ?? MODEL_EXAMINER };
}

function parseRawMarkingJson(rawText: string, maxMark: number): Record<string, any> | null {
  const extracted = extractFirstJsonObject(rawText);
  if (!extracted || typeof extracted !== "object" || Object.keys(extracted).length === 0) {
    return null;
  }
  const obj = extracted as Record<string, any>;
  // Check that at least one core grading signal is present
  const hasMark = parseFiniteNumber(obj.awardedMark) !== null;
  const hasPoints = Array.isArray(obj.pointBreakdown) && obj.pointBreakdown.length > 0;
  const hasAo = obj.aoBreakdown && typeof obj.aoBreakdown === "object";
  if (!hasMark && !hasPoints && !hasAo) return null;

  // Derive consistent awardedMark if omitted or formatted as string
  let awarded = parseFiniteNumber(obj.awardedMark);
  if (awarded === null && hasPoints) {
    awarded = obj.pointBreakdown.reduce(
      (sum: number, item: any) => sum + Math.max(0, parseFiniteNumber(item?.marksAwarded) ?? 0),
      0,
    );
  }
  if (awarded === null && hasAo) {
    const a1 = parseFiniteNumber(obj.aoBreakdown?.knowledge?.awarded) ?? 0;
    const a2 =
      (parseFiniteNumber(obj.aoBreakdown?.analysis?.awarded) ?? 0) +
      (parseFiniteNumber(obj.aoBreakdown?.application?.awarded) ?? 0);
    const a3 = parseFiniteNumber(obj.aoBreakdown?.evaluation?.awarded) ?? 0;
    awarded = a1 + a2 + a3;
  }
  obj.awardedMark = Math.min(maxMark, Math.max(0, Math.round(awarded ?? 0)));
  return obj;
}

function reconcilePointBreakdown(
  rawPoints: unknown,
  awardedMark: number,
  maxMark: number,
): PointLedgerItem[] {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];
  const items: PointLedgerItem[] = [];
  for (const raw of rawPoints) {
    if (!raw || typeof raw !== "object") continue;
    const criterion = stripStars(String((raw as any).criterion ?? "")).trim();
    if (!criterion) continue;
    const itemMax = Math.max(1, Math.min(maxMark, Math.round(parseFiniteNumber((raw as any).maxMarks) ?? 1)));
    const itemAw = Math.max(0, Math.min(itemMax, Math.round(parseFiniteNumber((raw as any).marksAwarded) ?? 0)));
    const rawAo = String((raw as any).ao ?? "AO2").trim().toUpperCase();
    const ao: "AO1" | "AO2" | "AO3" = rawAo === "AO1" || rawAo === "AO3" ? rawAo : "AO2";
    items.push({
      criterion,
      marksAwarded: itemAw,
      maxMarks: itemMax,
      ao,
      verbatimEvidence: (raw as any).verbatimEvidence ? stripStars(String((raw as any).verbatimEvidence)) : undefined,
      reason: stripStars(String((raw as any).reason ?? (itemAw > 0 ? "Criterion satisfied." : "Criterion not demonstrated."))),
    });
  }
  if (items.length === 0) return [];

  // Reconcile ledger item sum to match `awardedMark` exactly so UI ledger NEVER conflicts with total!
  let sum = items.reduce((s, it) => s + it.marksAwarded, 0);
  while (sum > awardedMark) {
    const idx = [...items].reverse().findIndex((it) => it.marksAwarded > 0);
    if (idx === -1) break;
    const realIdx = items.length - 1 - idx;
    items[realIdx]!.marksAwarded -= 1;
    sum -= 1;
  }
  while (sum < awardedMark) {
    const idx = items.findIndex((it) => it.marksAwarded < it.maxMarks);
    if (idx === -1) break;
    items[idx]!.marksAwarded += 1;
    sum += 1;
  }
  return items;
}

export async function markDataResponseQuestion(params: {
  extract: DataResponseExtract;
  question: DataResponseQuestion;
  studentAnswer: string;
  /** Optional summary of earlier sub-question answers on the same paper for Own Figure Rule (OFR). */
  priorAnswersSummary?: string;
  userId?: string;
}): Promise<QuestionEvaluationResult> {
  const { extract, question, studentAnswer, priorAnswersSummary, userId } = params;

  const diagramMaxMarks = question.hasDiagramRequirement
    ? Math.min(question.maxMark, Math.max(1, question.diagramGuidance?.marksAllocated ?? 2))
    : 0;

  // ONLY truly blank answers receive automatic 0 (NEVER auto-zero valid 1-3 char numerical answers like "0.6" or "-4%"!)
  if (!studentAnswer || studentAnswer.trim().length === 0) {
    const { aoBreakdown: blankAo } = reconcileAoBreakdown({
      awardedMark: 0,
      maxMark: question.maxMark,
      tariff: question.tariff,
      questionTitle: question.title,
    });
    return cleanStars({
      questionNumber: question.number,
      questionTitle: question.title,
      maxMark: question.maxMark,
      awardedMark: 0,
      category: question.category,
      extractContextCheck: {
        usedContext: false,
        contextQuality: "generic_or_missing",
        feedback: "No answer was provided for this sub-question.",
      },
      aoBreakdown: blankAo,
      rubricLevelAwarded: resolveRubricLevelForMark(0, question.maxMark, question.rubricLevels, "Blank submission."),
      diagramEvaluation: question.hasDiagramRequirement
        ? {
            detected: false,
            name: question.diagramGuidance?.diagramName || "Economics Diagram",
            axesLabelledCorrectly: false,
            curvesDrawnCorrectly: false,
            shiftDirectionCorrect: false,
            equilibriumLabelled: false,
            examinerComment: "Expected economic diagram was omitted.",
            marksAwarded: 0,
            maxMarks: diagramMaxMarks,
          }
        : undefined,
      pointBreakdown: [],
      specificCriteriaMet: [],
      examinerRationale: "Candidate left this sub-question blank (0 marks).",
      evidenceQuotes: [],
      creditedPoints: [],
      missingMarkSchemePoints: question.indicativePoints || ["Complete response adhering to the mark scheme."],
      constructiveFeedback: ["Attempt every sub-question — even concise definitions, formulas, or extract figures earn credit."],
      modelAnswerSnippet: "Provide a complete answer addressing the prompt with direct reference to the case study.",
      improvementTip: "Always attempt every sub-question; Cambridge positive marking rewards partial working and definitions.",
    });
  }

  const { aoBreakdown: expectedAoShape } = reconcileAoBreakdown({
    awardedMark: question.maxMark,
    maxMark: question.maxMark,
    tariff: question.tariff,
    questionTitle: question.title,
  });
  const ao3Out = expectedAoShape.evaluation?.outOf ?? 0;

  const prompt = `
CASE STUDY EXTRACT:
Title: ${extract.title}
${extract.paragraphs.map((p, i) => `[Para ${i + 1}] ${p}`).join("\n\n")}
${extract.tables && extract.tables.length > 0 ? `\nDATA TABLES FROM PAPER:\n${JSON.stringify(extract.tables, null, 2)}` : ""}
${priorAnswersSummary ? `\nPRIOR SUB-QUESTION ANSWERS ON THIS SCRIPT (for Own Figure Rule / OFR follow-through ONLY):\n${priorAnswersSummary}` : ""}

QUESTION DETAILS:
Question Number: ${question.number}
Question Text (VERBATIM): ${question.title}
Max Marks: ${question.maxMark}
Category: ${question.category}
EXACT FIXED AO ALLOCATION (MUST USE THESE EXACT outOf VALUES):
- AO1 Knowledge: ${expectedAoShape.knowledge.outOf}
- AO2 Analysis & Application: ${expectedAoShape.analysis.outOf}
- AO3 Evaluation: ${ao3Out}${ao3Out === 0 ? " (NON-EVALUATIVE — DO NOT PENALISE ABSENCE OF EVALUATION!)" : ""}
Diagram Expected: ${question.hasDiagramRequirement ? `YES (${question.diagramGuidance?.diagramName || "Standard Diagram"}, max ${diagramMaxMarks} diagram marks)` : "No"}
${question.diagramGuidance ? `Diagram Guidance:\n${JSON.stringify(question.diagramGuidance, null, 2)}` : ""}
Extract Linkage Expected: ${question.extractLinkageExpected ? "YES — reward direct use of extract facts/figures/context" : "General theory / definition"}

OFFICIAL CAMBRIDGE 9708 MARK SCHEME:
${question.markingGuide}
${question.indicativePoints && question.indicativePoints.length > 0 ? `\nINDICATIVE MARK SCHEME POINTS:\n- ${question.indicativePoints.join("\n- ")}` : ""}
${question.calculationGuidance ? `\nCALCULATION GUIDANCE & OFR RULES:\n${JSON.stringify(question.calculationGuidance, null, 2)}` : ""}
${question.rubricLevels && question.rubricLevels.length > 0 ? `\nOFFICIAL RUBRIC LEVEL DESCRIPTORS:\n${JSON.stringify(question.rubricLevels, null, 2)}` : ""}

CANDIDATE'S WRITTEN RESPONSE:
"""
${studentAnswer}
"""
`.trim();

  try {
    let raw: Record<string, any> | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await callDataResponseModel({
          systemPrompt: DATA_RESPONSE_MARKING_SYSTEM,
          userPrompt: prompt,
          preferSecondaryFamily: attempt === 1,
          userId,
        });
        raw = parseRawMarkingJson(res.text, question.maxMark);
        if (raw) break;
      } catch (err) {
        lastError = err;
        if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
      }
    }

    if (!raw) {
      throw new Error(
        `Examiner marking service returned unusable output for ${question.number}: ${
          lastError instanceof Error ? lastError.message : "Invalid JSON response"
        }. Please retry.`,
      );
    }

    // Orthogonal 2nd verification pass on 6+ mark evaluative questions (prevents single-model under/over-marking!)
    const wordCount = studentAnswer.trim().split(/\s+/).filter(Boolean).length;
    if (question.maxMark >= 6 && wordCount >= 45) {
      try {
        const auditRes = await callDataResponseModel({
          systemPrompt: DATA_RESPONSE_MARKING_SYSTEM,
          userPrompt: prompt,
          preferSecondaryFamily: true,
          userId,
        });
        const auditRaw = parseRawMarkingJson(auditRes.text, question.maxMark);
        if (auditRaw) {
          const m1 = Number(raw.awardedMark);
          const m2 = Number(auditRaw.awardedMark);
          // Positive-marking consensus: take rounded average when models differ by >= 1 (eliminates random harsh drops!)
          if (Number.isFinite(m1) && Number.isFinite(m2) && m1 !== m2) {
            const consensusMark = Math.round((m1 + m2) / 2);
            // Prefer the richer response object (more criteria/evidence), calibrated to consensusMark
            const richer =
              (Array.isArray(auditRaw.pointBreakdown) ? auditRaw.pointBreakdown.length : 0) >
              (Array.isArray(raw.pointBreakdown) ? raw.pointBreakdown.length : 0)
                ? auditRaw
                : raw;
            raw = { ...richer, awardedMark: consensusMark };
          }
        }
      } catch {
        // Primary pass already succeeded cleanly
      }
    }

    // Strict AO Reconciliation: guarantees knowledge + analysis + evaluation === awardedMark
    const { awardedMark: awarded, aoBreakdown: reconciledAo } = reconcileAoBreakdown({
      awardedMark: Number(raw.awardedMark),
      maxMark: question.maxMark,
      tariff: question.tariff,
      questionTitle: question.title,
      rawAo: raw.aoBreakdown,
    });

    // Strict Point-Ledger Reconciliation: guarantees sum(pointBreakdown.marksAwarded) === awarded
    const pointBreakdown = reconcilePointBreakdown(raw.pointBreakdown, awarded, question.maxMark);

    // Strict Diagram Audit Reconciliation: maxMarks stored on result, marksAwarded <= min(diagramMaxMarks, awarded)
    let diagramEval: DiagramEvaluationResult | undefined = undefined;
    if (question.hasDiagramRequirement) {
      const rawDiag = raw.diagramEvaluation || {};
      const parsedDiagMarks = parseFiniteNumber(rawDiag.marksAwarded);
      const safeDiagMarks = Math.min(
        diagramMaxMarks,
        awarded,
        Math.max(0, Math.round(parsedDiagMarks ?? (rawDiag.detected ? Math.min(diagramMaxMarks, awarded) : 0))),
      );
      diagramEval = {
        detected: Boolean(rawDiag.detected),
        name: stripStars(String(rawDiag.name || question.diagramGuidance?.diagramName || "Economics Diagram")),
        axesLabelledCorrectly: Boolean(rawDiag.axesLabelledCorrectly),
        curvesDrawnCorrectly: Boolean(rawDiag.curvesDrawnCorrectly),
        shiftDirectionCorrect: Boolean(rawDiag.shiftDirectionCorrect),
        equilibriumLabelled: Boolean(rawDiag.equilibriumLabelled),
        examinerComment: stripStars(
          String(
            rawDiag.examinerComment ||
              (rawDiag.detected
                ? "Diagram elements evaluated against Cambridge 9708 conventions."
                : "Expected diagram or explicit shift/axis description was not detected."),
          ),
        ),
        marksAwarded: safeDiagMarks,
        maxMarks: diagramMaxMarks,
      };
    }

    // Specific criteria met (derive from pointBreakdown if specificCriteriaMet omitted)
    let specificCriteriaMet: Array<{ criterion: string; candidateEvidence?: string }> = [];
    if (Array.isArray(raw.specificCriteriaMet) && raw.specificCriteriaMet.length > 0) {
      specificCriteriaMet = raw.specificCriteriaMet
        .filter((item: any) => item && (typeof item === "string" || item.criterion))
        .map((item: any) => ({
          criterion: stripStars(typeof item === "string" ? item : item.criterion),
          candidateEvidence: item.candidateEvidence ? stripStars(item.candidateEvidence) : undefined,
        }));
    } else if (pointBreakdown.some((p) => p.marksAwarded > 0)) {
      specificCriteriaMet = pointBreakdown
        .filter((p) => p.marksAwarded > 0)
        .map((p) => ({
          criterion: `${p.criterion} (+${p.marksAwarded} ${p.ao})`,
          candidateEvidence: p.verbatimEvidence,
        }));
    } else if (Array.isArray(raw.creditedPoints) && raw.creditedPoints.length > 0) {
      specificCriteriaMet = raw.creditedPoints
        .filter((p: any) => typeof p === "string" && p.length > 0)
        .map((p: any) => ({ criterion: stripStars(p) }));
    }

    // Missing points & constructive feedback (always empty when full marks achieved!)
    const missingMarkSchemePoints =
      awarded >= question.maxMark
        ? []
        : Array.isArray(raw.missingMarkSchemePoints) && raw.missingMarkSchemePoints.length > 0
          ? raw.missingMarkSchemePoints
              .filter((m: any) => typeof m === "string" && m.trim().length > 0)
              .map((m: string) => stripStars(m))
          : pointBreakdown
              .filter((p) => p.marksAwarded < p.maxMarks)
              .map((p) => `${p.criterion}: ${p.reason}`);

    const constructiveFeedback =
      awarded >= question.maxMark
        ? []
        : Array.isArray(raw.constructiveFeedback) && raw.constructiveFeedback.length > 0
          ? raw.constructiveFeedback
              .filter((f: any) => typeof f === "string" && f.trim().length > 0)
              .map((f: string) => stripStars(f))
          : missingMarkSchemePoints;

    // Deterministic rubric level resolution (NEVER contradicts awardedMark!)
    const rubricLevelAwarded = resolveRubricLevelForMark(
      awarded,
      question.maxMark,
      question.rubricLevels,
      reconciledAo.evaluation?.comment || raw.rubricLevelAwarded?.evaluativeComment,
    );

    const creditedPoints =
      Array.isArray(raw.creditedPoints) && raw.creditedPoints.length > 0
        ? raw.creditedPoints.filter((p: any) => typeof p === "string" && p.length > 0).map((p: string) => stripStars(p))
        : specificCriteriaMet.map((s) => s.criterion);

    const evidenceQuotes = Array.isArray(raw.evidenceQuotes)
      ? raw.evidenceQuotes.filter((q: any) => typeof q === "string" && q.trim().length > 0).map((q: string) => stripStars(q))
      : pointBreakdown
          .map((p) => p.verbatimEvidence)
          .filter((q): q is string => Boolean(q && q.trim().length > 0));

    // Ensure rationale reflects the exact reconciled mark
    let rationale = stripStars(
      raw.examinerRationale ||
        `Awarded ${awarded}/${question.maxMark} marks strictly against Cambridge 9708 Section A mark scheme criteria.`,
    );
    // Replace any stale mismatched fraction like "4/6" in rationale if consensus adjusted the mark
    const fractionRe = new RegExp(`\\b(\\d+)\\s*/\\s*${question.maxMark}\\b`, "g");
    rationale = rationale.replace(fractionRe, `${awarded}/${question.maxMark}`);

    const contextQualityRaw = String(raw.extractContextCheck?.contextQuality || "adequate");
    const contextQuality = (
      ["strong", "adequate", "limited", "generic_or_missing"].includes(contextQualityRaw)
        ? contextQualityRaw
        : "adequate"
    ) as QuestionEvaluationResult["extractContextCheck"]["contextQuality"];

    return cleanStars({
      questionNumber: question.number,
      questionTitle: question.title,
      maxMark: question.maxMark,
      awardedMark: awarded,
      category: question.category,
      extractContextCheck: {
        usedContext: Boolean(raw.extractContextCheck?.usedContext ?? (contextQuality !== "generic_or_missing")),
        contextQuality,
        feedback: stripStars(raw.extractContextCheck?.feedback || "Extract application assessed against question requirements."),
      },
      aoBreakdown: reconciledAo,
      rubricLevelAwarded,
      diagramEvaluation: diagramEval,
      pointBreakdown,
      specificCriteriaMet,
      examinerRationale: rationale,
      evidenceQuotes,
      creditedPoints,
      missingMarkSchemePoints,
      constructiveFeedback,
      modelAnswerSnippet: stripStars(raw.modelAnswerSnippet || "Consult the official Cambridge 9708 mark scheme points."),
      improvementTip: stripStars(
        awarded >= question.maxMark
          ? "Full marks achieved — maintain this precision, extract linkage, and concise exam pacing."
          : raw.improvementTip || "Anchor each analytical step explicitly to figures or context from the extract.",
      ),
    });
  } catch (error) {
    console.error(`Error marking question ${question.number}:`, error);
    throw error instanceof Error
      ? error
      : new Error(`Marking failed for question ${question.number}. Please retry.`);
  }
}

export function buildDataResponsePaperResult(params: {
  paper: DataResponsePaper;
  questionResults: Record<string, QuestionEvaluationResult>;
}): DataResponseSubmissionResult {
  const { paper, questionResults } = params;
  let totalAwarded = 0;
  let maxTotal = 0;

  for (const question of paper.questions) {
    maxTotal += question.maxMark;
    totalAwarded += questionResults[question.number]?.awardedMark ?? 0;
  }

  const percentage = maxTotal > 0 ? Math.round((totalAwarded / maxTotal) * 100) : 0;
  const thresholdResult = calculatePredictedGradeFromThresholds(
    percentage,
    paper.qualificationLevel === "as" ? "as_level" : "a2_level",
  );
  const cambridgeGrade = thresholdResult.projectedGrade;

  const bandLabels: Record<string, string> = {
    "A*": "Grade A* (Top Band Distinction)",
    A: "Grade A (Strong Top Band)",
    B: "Grade B (Upper Middle Band)",
    C: "Grade C (Solid Middle Band)",
    D: "Grade D (Developing Band)",
    E: "Grade E (Pass Threshold)",
    U: "Grade U (Unclassified — Needs Review)",
  };
  const overallBand = bandLabels[cambridgeGrade] || `Grade ${cambridgeGrade}`;

  const executiveSummary = stripStars(
    `Candidate scored ${totalAwarded}/${maxTotal} marks (${percentage}% · ${overallBand}) on ${paper.title}. Every sub-question was marked item-by-item against official Cambridge ${paper.subjectCode} criteria with strict AO reconciliation, Own Figure Rule (OFR) follow-through, and ${paper.qualificationLevel.toUpperCase()} threshold calibration.`,
  );

  return cleanStars({
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    paperId: paper.id,
    paperTitle: paper.title,
    subjectCode: paper.subjectCode,
    qualificationLevel: paper.qualificationLevel,
    totalMarksAwarded: totalAwarded,
    maxTotalMarks: maxTotal,
    percentage,
    cambridgeGrade,
    overallBand,
    examinerExecutiveSummary: executiveSummary,
    questionResults,
    submittedAt: new Date().toISOString(),
  });
}

export async function gradeFullDataResponsePaper(params: {
  paper: DataResponsePaper;
  answers: Record<string, string>; // questionId or questionNumber -> text
  candidateName?: string;
  userId?: string;
}): Promise<DataResponseSubmissionResult> {
  const { paper, answers, userId } = params;

  const questionResults: Record<string, QuestionEvaluationResult> = {};
  const priorSnippets: string[] = [];

  for (const question of paper.questions) {
    const studentText = (answers[question.number] ?? answers[question.id] ?? "").trim();
    const result = await markDataResponseQuestion({
      extract: paper.extract,
      question,
      studentAnswer: studentText,
      priorAnswersSummary: priorSnippets.length > 0 ? priorSnippets.join("\n") : undefined,
      userId,
    });
    questionResults[question.number] = result;
    if (studentText.length > 0) {
      priorSnippets.push(`${question.number}: ${studentText.slice(0, 180)} (awarded ${result.awardedMark}/${question.maxMark})`);
    }
  }

  return buildDataResponsePaperResult({ paper, questionResults });
}
