/**
 * Marginal Engine V9 — Adversarial Legal Trial (Prosecutor vs. Defence Attorney + Principal Judge)
 *
 * Replaces cooperative/sycophantic multi-pass averaging (where two polite LLMs cluster around
 * the same biased mark) with a structured adversarial burden-of-proof protocol:
 *
 *   1. Prosecutor (`openai_120b` @ temp 0.0): Builds the strictest Cambridge Level 1 / Level 2
 *      case — exposes skipped intermediate links, off-focus paragraphs, one-sidedness,
 *      generic AO3 conclusions, and verbatim theoretical errors.
 *   2. Defence Attorney (`nvidia_super_vl_120b` @ temp 0.12): Builds the strongest Cambridge
 *      positive-marking case — defends valid mechanisms, concise timed scripts, diagrams,
 *      matrices, and contextual evaluation with verbatim quotes.
 *   3. Principal Judge (`nvidia_ultra_550b` @ temp 0.0): Weighs BOTH opposing briefs alongside
 *      the Blank-Slate Blind Reconstruction and Question Twins / Comparative ruler to deliver
 *      an evidence-verified verdict.
 */

import {
  buildAoEvaluationDirective,
  buildPaperScopeDirective,
  renderAo3Descriptors,
  type AoSplit,
} from "./config";
import type { AntiFluencyAudit } from "./anti-fluency.server";
import type { BlankSlateReconstruction } from "./blank-slate.server";
import { formatBlankSlateSummary } from "./blank-slate.server";
import type { CreditLedgerResult } from "./credit-ledger.server";
import type { DecomposedAoAudit } from "./decomposed-ao.server";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";
import type { RubricAuditResult } from "./rubric-auditor.server";
import {
  normaliseGrading,
  type ComparativeJudgementResult,
  type Grading,
} from "./types";

export const PROSECUTOR_DIRECTIVE = `ADVERSARIAL TRIAL ROLE — CAMBRIDGE PROSECUTOR (Temperature 0.0 — Burden of Proof for Deductions):
- Do NOT give the benefit of the doubt to vague, compressed, or buzzword-heavy prose.
- Hunt ruthlessly for:
  1. Skipped intermediate causal steps ("AD rises -> growth" without unpacking C/I/G/X-M or AD/AS).
  2. Lopsided multi-part answers: when a prompt asks for causes/effects of TWO concepts ("X and Y") and one part is only 1–2 thin sentences without mechanism, cap AO2 at 2/4 (8m) or 3–4/6 (12m).
  3. Off-focus paragraphs arguing the wrong policy direction or missing a core variable interaction.
  4. One-sided answers on "best/most effective method" questions (a 3-word mention in the conclusion does NOT count).
  5. Generic or asserted AO3 ("it depends", "short run vs long run" with no contextual weighing).
  6. Verbatim inverted mechanisms, genuinely misdefined economic terms (e.g. producer surplus = "willing to pay"), or unreferenced diagrams (ONLY when a real [DIAGRAM: ...] block is present).
- Every weakness MUST quote exact verbatim text from the essay. Strictly obey Cambridge fairness: NEVER penalise missing unrequested diagrams, "government uses monetary policy" shorthand, clumsy ESL everyday verbs (e.g. "actively finding jobs but cannot seek one" = cannot find one), or phonetic/OCR spelling slips ("causal" for "casual" when examples prove intent).
- Return the strictest defensible Cambridge AO1/AO2/AO3 marks backed by your verbatim brief.`;

export const DEFENCE_DIRECTIVE = `ADVERSARIAL TRIAL ROLE — CAMBRIDGE DEFENCE ATTORNEY (Temperature 0.12 — Burden of Proof for Positive Marking):
- Practice authentic Cambridge positive marking under realistic timed exam conditions (~15m for 8m, ~25-30m for 12m, ~40-45m for 20m).
- Defend every genuine economic credit earned by the student:
  1. Award full AO1 whenever the specific syllabus concepts named in the question stem are accurately defined, overturning ESL grammar/verb pedantry (e.g. "cannot seek one" meaning "cannot find one") or OCR/phonetic spelling slips ("causal" for "casual" when examples prove understanding).
  2. Protect concise, well-balanced timed scripts that cover ALL parts of the prompt with clear mechanisms and concrete sub-types/examples.
  3. Credit valid theoretical models, diagrams, pay-off matrices, and implicit intermediate reasoning that clearly follows.
  4. Overturn pedantry (never deduct for writing "government" instead of "central bank", or for omitting unrequested diagrams).
  5. Credit genuine two-sided evaluation, reducible-vs-inevitable distinctions, trade-offs, and conditional judgements under AO3.
- Do NOT inflate lopsided scripts that neglect half of a two-part prompt, and quote exact verbatim phrases proving every awarded strength.`;

export type PrincipalJudgeResult = {
  grading: Grading;
  prosecutionOverturned: boolean;
  defenceOverturned: boolean;
  judgeModel: string;
};

export async function runPrincipalJudge(options: {
  question: string;
  essayText: string;
  maxMark: number;
  split: AoSplit;
  prosecutorGrading: Grading;
  defenceGrading: Grading;
  thirdPanelGrading?: Grading | null;
  blankSlate: BlankSlateReconstruction | null;
  decomposed: DecomposedAoAudit | null;
  rubric?: RubricAuditResult | null;
  creditLedger?: CreditLedgerResult | null;
  antiFluency?: AntiFluencyAudit | null;
  comparative: ComparativeJudgementResult | null;
  questionContractBlock?: string;
  markSchemeContext?: string;
  neuroSymbolicSummary?: string;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<PrincipalJudgeResult | null> {
  const {
    question,
    essayText,
    maxMark,
    split,
    prosecutorGrading,
    defenceGrading,
    thirdPanelGrading = null,
    blankSlate,
    decomposed,
    rubric = null,
    creditLedger = null,
    antiFluency = null,
    comparative,
    questionContractBlock,
    markSchemeContext,
    neuroSymbolicSummary,
    family = "nvidia_ultra_550b",
    keyOffset,
    userId,
  } = options;

  const trimmedEssay =
    essayText.length > 14000
      ? `${essayText.slice(0, 8800)}\n[...middle...]\n${essayText.slice(-4600)}`
      : essayText;

  const blankSlateBlock = formatBlankSlateSummary(blankSlate, question);
  const compBlock = comparative
    ? `COMPARATIVE / QUESTION-TWIN PLACEMENT (${comparative.judgeModel}): ${comparative.estimatedMark}/${maxMark} (range ${comparative.plausibleLow}-${comparative.plausibleHigh})\n` +
      comparative.comparisons
        .slice(0, 3)
        .map((c) => `  - vs ${c.anchorMark}/${c.anchorMaxMark} (${c.anchorBand}): ${c.verdict} — ${c.reason}`)
        .join("\n")
    : "";
  const decompBlock = decomposed
    ? `DECOMPOSED BLIND MICRO-EXAMINERS: ${decomposed.decomposedTotal}/${maxMark} (AO1=${decomposed.ao1Awarded}, AO2=${decomposed.ao2Awarded}, AO3=${decomposed.ao3Awarded}; onFocus=${Math.round(decomposed.onFocusRatio * 100)}%, wrongDirParas=${decomposed.wrongDirectionParagraphs}, developedFrameworks=${decomposed.developedFrameworkCount}) | Note: ${decomposed.offFocusNote || "none"} | AO3: ${decomposed.ao3Rationale}`
    : "";
  const rubricBlock = rubric
    ? `DYNAMIC RUBRIC COVERAGE AUDITOR: ${rubric.rubricEstimatedMark}/${maxMark} | Covered ${rubric.coveredComponentsCount}/${rubric.requiredComponentsCount} components (developed: ${rubric.developedComponentsCount}) | Chains=${rubric.chainQuality} | AO3=${rubric.ao3Verdict} | UnreferencedDiagram=${rubric.unreferencedDiagram} | OffFocusParas=${rubric.offFocusParagraphs} | Note: ${rubric.rationale}`
    : "";
  const ledgerBlock = creditLedger
    ? `PARAGRAPH-BY-PARAGRAPH CREDIT LEDGER (${creditLedger.ledgerTotal}/${maxMark} · AO1=${creditLedger.ledgerAo1}, AO2=${creditLedger.ledgerAo2}, AO3=${creditLedger.ledgerAo3}; offFocus=${creditLedger.offFocusParagraphs}, developed=${creditLedger.developedParagraphs}):\n` +
      creditLedger.entries
        .map(
          (e) =>
            `  - P${e.index + 1}: AO1=${e.ao1Credit}, AO2=${e.ao2Credit}, AO3=${e.ao3Credit}${e.offFocusOrInverted ? " [OFF-FOCUS/INVERTED]" : ""} — ${e.reason}`,
        )
        .join("\n")
    : "";
  const antiFluencyBlock = antiFluency
    ? `DE-STYLED ANTI-FLUENCY & GAP AUDIT: Stripped substance=${antiFluency.strippedMark}/${maxMark} | TopBandJustified=${antiFluency.topBandJustified} | CoreBarrier=${antiFluency.missingCoreBarrier} | Note: ${antiFluency.gapNote}`
    : "";
  const thirdPanelBlock = thirdPanelGrading
    ? `INDEPENDENT 3RD PANEL BRIEF (${thirdPanelGrading.total_mark}/${maxMark} · AO1=${thirdPanelGrading.ao_breakdown.knowledge.awarded}, AO2=${thirdPanelGrading.ao_breakdown.analysis.awarded}, AO3=${thirdPanelGrading.ao_breakdown.evaluation.awarded}): ${thirdPanelGrading.examiner_summary}`
    : "";

  const systemPrompt = `You are the Senior Principal Judge for Cambridge International 9708 Economics (${maxMark}m: AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}).

You have just heard an adversarial trial between the **Prosecutor** (strictest deductions) and the **Defence Attorney** (strongest positive marking), supported by a **Blank-Slate Blind Reconstruction**, **Decomposed AO Micro-Examiners**, **Dynamic Rubric Auditor**, **Paragraph Credit Ledger**, **Anti-Fluency Substance Verifier**, and **Comparative / Question-Twin Ruler**.

${buildPaperScopeDirective(maxMark)}

${buildAoEvaluationDirective(maxMark, split)}

${renderAo3Descriptors(maxMark, split.ao3_marks)}

${questionContractBlock ? `${questionContractBlock}\n` : ""}
YOUR JUDICIAL MANDATE:
1. Verify EVERY Prosecutor allegation and EVERY Defence claim directly against the verbatim student essay below. NEVER claim "the student argued X" or overturn a Prosecutor inverted-mechanism allegation unless you quote the exact verbatim sentence from STUDENT ESSAY proving the student actually wrote X.
2. RULE ON THE BLANK-SLATE & ANTI-FLUENCY EVIDENCE: Look at what the blind extractor reconstructed WITHOUT seeing the question and what survived de-styling. If the essay has fluent-sounding prose that skips causal links or uses the wrong policy direction, the Prosecutor wins on AO2 — do NOT auto-complete missing student logic!
3. OVERTURN FALSE PEDANTRY & US AP-MACRO CONFUSION:
   - If the Prosecutor deducted for essay length on a concise accurate timed script, for "government uses monetary policy", for an unrequested/non-existent diagram, for clumsy ESL everyday verbs (e.g. writing "able and willing to work, actively finding jobs but cannot seek one" = cannot find/secure one — "actively finding jobs" ALREADY proves active search!), or for phonetic/OCR spelling slips ("causal unemployment" for "casual unemployment" alongside examples like actors/construction workers), RULE FOR THE DEFENCE, OVERTURN THE DEDUCTION, and award FULL AO1 (${split.ao1_marks}/${split.ao1_marks}) whenever the prompt's target concepts are defined!
   - Official Cambridge 9708 syllabus explicitly classifies search, casual, and seasonal unemployment (plus voluntary benefit-disincentive unemployment) as sub-types/causes of FRICTIONAL unemployment — NEVER penalise classifying seasonal or casual unemployment under frictional unemployment!
4. ENFORCE CAMBRIDGE DISCRIMINATION & MULTI-PART BALANCE:
   - Substantial opposite-policy off-focus pages or systematic directional inversions -> Level 1 AO2.
   - Lopsided two-part essays (where a prompt asks for causes/effects of TWO concepts "X and Y" and one concept gets only 1–2 brief sentences without mechanism), descriptive assertions without step-by-step models, missing simultaneous-shift synthesis, or one-sided "best method" essays -> Level 2 (<= 4–5/8, <= 8/12, <= 12/20), NEVER Level 3.
   - Balanced multi-part mechanisms + contextual weighing + justified verdict -> Upper Level 2 / Level 3 Top Band (6–8/8, 10–12/12, 15–19/20).
5. HIGH-PRECISION DIAGNOSTIC FEEDBACK:
   - Quote exact verbatim phrases from the student essay in "strengths" AND "weaknesses".
   - Diagnose EVERY verified economic error, missing link, one-sidedness gap, or weak evaluation move explicitly in "weaknesses" and give a concrete rewrite instruction in "actionable_feedback" (what exact mechanism, diagram label, or weighing criterion to write next).
   - Zero repetition across sections. Zero asterisks (*), zero [S#] codes, zero score fractions in prose, zero LaTeX/dollar signs.

${markSchemeContext ? `MARK SCHEME GROUNDING:\n${markSchemeContext.slice(0, 1400)}\n` : ""}
${neuroSymbolicSummary ? `${neuroSymbolicSummary}\n` : ""}
Return ONLY valid JSON:
{
  "prosecution_overturned": <boolean>,
  "defence_overturned": <boolean>,
  "mechanism_validation": {
    "core_mechanisms_sound": <boolean>,
    "fatal_misconceptions_found": <boolean>,
    "error_evidence_quotes": ["<verbatim quote if error proven, else []>"]
  },
  "ao_breakdown": {
    "knowledge":  { "awarded": <int 0..${split.ao1_marks}>, "out_of": ${split.ao1_marks}, "comment": "<1-2 concrete sentences referencing essay>" },
    "analysis":   { "awarded": <int 0..${split.ao2_marks}>, "out_of": ${split.ao2_marks}, "comment": "<1-2 concrete sentences referencing essay>" },
    "evaluation": { "awarded": <int 0..${split.ao3_marks}>, "out_of": ${split.ao3_marks}, "comment": "<1-2 concrete sentences referencing essay>" }
  },
  "total_mark": <int 0..${maxMark}>,
  "band": "<Top Band | Upper Middle Band | Lower Middle Band | Bottom Band>",
  "examiner_summary": "<2-3 concise sentences explaining the judicial verdict and band>",
  "strengths": ["<distinct verbatim-grounded strength 1>", "<distinct strength 2>", "<strength 3 if earned>"],
  "weaknesses": ["<distinct verbatim-grounded weakness 1>", "<distinct weakness 2>", "<weakness 3 if present>"],
  "missing_elements": {
    "definitions": [],
    "analysis": [],
    "evaluation": [],
    "examples": [],
    "diagrams": []
  },
  "actionable_feedback": ["<concrete rewrite step 1>", "<concrete rewrite step 2>", "<concrete rewrite step 3>"],
  "suggested_resources": ["<exact Cambridge 9708 chapter 1>", "<exact Cambridge 9708 chapter 2>"],
  "suggested_practice": ["<topic practice task 1>", "<topic practice task 2>"],
  "confidence": <number 0.5..0.98>
}`;

  const prosecutorErrorQuotes =
    prosecutorGrading.mechanism_validation?.error_evidence_quotes?.join(" ; ") || "none";

  const userPrompt = [
    `EXAM QUESTION (${maxMark} marks):\n"""\n${question}\n"""`,
    `STUDENT ESSAY:\n"""\n${trimmedEssay}\n"""`,
    blankSlateBlock,
    `PROSECUTOR BRIEF (${prosecutorGrading.total_mark}/${maxMark} · AO1=${prosecutorGrading.ao_breakdown.knowledge.awarded}, AO2=${prosecutorGrading.ao_breakdown.analysis.awarded}, AO3=${prosecutorGrading.ao_breakdown.evaluation.awarded}):\n- Summary: ${prosecutorGrading.examiner_summary}\n- Alleged Weaknesses: ${prosecutorGrading.weaknesses.join(" | ") || "none"}\n- Verbatim Error Quotes: ${prosecutorErrorQuotes}`,
    `DEFENCE BRIEF (${defenceGrading.total_mark}/${maxMark} · AO1=${defenceGrading.ao_breakdown.knowledge.awarded}, AO2=${defenceGrading.ao_breakdown.analysis.awarded}, AO3=${defenceGrading.ao_breakdown.evaluation.awarded}):\n- Summary: ${defenceGrading.examiner_summary}\n- Defended Strengths: ${defenceGrading.strengths.join(" | ") || "none"}`,
    thirdPanelBlock,
    decompBlock,
    rubricBlock,
    ledgerBlock,
    antiFluencyBlock,
    compBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  const judgeTimeoutMs = family === "nvidia_ultra_550b" ? 48000 : 32000;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 3200,
      timeoutMs: judgeTimeoutMs,
      keyOffset,
      userId,
      feature: "v10_principal_judge",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed || !("ao_breakdown" in parsed)) return null;

    const grading = normaliseGrading(parsed, maxMark, split, essayText, question);
    grading.arbitrated = true;
    return {
      grading,
      prosecutionOverturned: Boolean(parsed.prosecution_overturned),
      defenceOverturned: Boolean(parsed.defence_overturned),
      judgeModel: res.model,
    };
  } catch (err) {
    console.warn("[adversarial-trial] Principal Judge failed gracefully:", err);
    return null;
  }
}
