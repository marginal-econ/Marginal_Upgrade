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
import type { BlankSlateReconstruction } from "./blank-slate.server";
import { formatBlankSlateSummary } from "./blank-slate.server";
import type { DecomposedAoAudit } from "./decomposed-ao.server";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";
import {
  normaliseGrading,
  type ComparativeJudgementResult,
  type Grading,
} from "./types";

export const PROSECUTOR_DIRECTIVE = `ADVERSARIAL TRIAL ROLE — CAMBRIDGE PROSECUTOR (Temperature 0.0 — Burden of Proof for Deductions):
- Do NOT give the benefit of the doubt to vague, compressed, or buzzword-heavy prose.
- Hunt ruthlessly for:
  1. Skipped intermediate causal steps ("AD rises -> growth" without unpacking C/I/G/X-M or AD/AS).
  2. Off-focus paragraphs arguing the wrong policy direction or missing a core variable interaction.
  3. One-sided answers on "best/most effective method" questions (a 3-word mention in the conclusion does NOT count).
  4. Generic or asserted AO3 ("it depends", "short run vs long run" with no contextual weighing).
  5. Verbatim inverted mechanisms, misdefined terms (e.g. producer surplus = "willing to pay"), or unreferenced diagrams.
- Every weakness MUST quote exact verbatim text from the essay. Still respect Cambridge rules: never penalise missing unrequested diagrams or "government uses monetary policy" shorthand.
- Return the strictest defensible Cambridge AO1/AO2/AO3 marks backed by your verbatim brief.`;

export const DEFENCE_DIRECTIVE = `ADVERSARIAL TRIAL ROLE — CAMBRIDGE DEFENCE ATTORNEY (Temperature 0.12 — Burden of Proof for Positive Marking):
- Practice authentic Cambridge positive marking under realistic timed exam conditions (~15m for 8m, ~25-30m for 12m, ~40-45m for 20m).
- Defend every genuine economic credit earned by the student:
  1. Protect concise, well-reasoned timed scripts from unfair word-count penalties when core chains are sound.
  2. Credit valid theoretical models, diagrams, pay-off matrices, and implicit intermediate reasoning that clearly follows.
  3. Overturn pedantry (never deduct for writing "government" instead of "central bank", or for omitting peripheral topics not needed for full marks).
  4. Credit genuine two-sided evaluation, trade-offs, and conditional judgements under AO3.
- Do NOT invent credit for explicit verbatim directional inversions or absent evaluation, and quote exact verbatim phrases proving every awarded strength.`;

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
  blankSlate: BlankSlateReconstruction | null;
  decomposed: DecomposedAoAudit | null;
  comparative: ComparativeJudgementResult | null;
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
    blankSlate,
    decomposed,
    comparative,
    markSchemeContext,
    neuroSymbolicSummary,
    family = "nvidia_ultra_550b",
    keyOffset,
    userId,
  } = options;

  const trimmedEssay =
    essayText.length > 13000
      ? `${essayText.slice(0, 8200)}\n[...middle...]\n${essayText.slice(-4300)}`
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

  const systemPrompt = `You are the Senior Principal Judge for Cambridge International 9708 Economics (${maxMark}m: AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}).

You have just heard an adversarial trial between the **Prosecutor** (strictest deductions) and the **Defence Attorney** (strongest positive marking), plus a **Blank-Slate Blind Reconstruction** (extracted WITHOUT seeing the question so unstated logic is exposed).

${buildPaperScopeDirective(maxMark)}

${buildAoEvaluationDirective(maxMark, split)}

${renderAo3Descriptors(maxMark, split.ao3_marks)}

YOUR JUDICIAL MANDATE:
1. Verify EVERY Prosecutor allegation and EVERY Defence claim directly against the verbatim student essay below. NEVER claim "the student argued X" or overturn a Prosecutor inverted-mechanism allegation unless you quote the exact verbatim sentence from STUDENT ESSAY proving the student actually wrote X.
2. RULE ON THE BLANK-SLATE TEST: Look at what the blind extractor reconstructed WITHOUT seeing the question. If the blind extractor could not reconstruct the required causal chain or reconstructed the wrong policy direction, the Prosecutor wins on AO2 — do NOT auto-complete missing student logic!
3. OVERTURN FALSE PEDANTRY: If the Prosecutor deducted for essay length on a concise accurate timed script, for "government uses monetary policy", or for an unrequested diagram, rule for the Defence and restore full Level 3 marks.
4. ENFORCE CAMBRIDGE DISCRIMINATION:
   - Substantial opposite-policy off-focus pages or systematic directional inversions -> Level 1 AO2.
   - Descriptive assertions / breadth-listing without step-by-step models (especially if Blank-Slate found <= 2 complete chains), missing simultaneous-shift synthesis, or one-sided "best method" essays -> Level 2 (<= 12/20, <= 8/12), NEVER Level 3.
   - Genuine step-by-step mechanisms + contextual weighing + justified verdict -> Level 3 Top Band.
5. CLEAN CAMBRIDGE PROSE: Zero asterisks (*), zero [S#] codes, zero score fractions in prose, zero LaTeX/dollar signs. Quotes must be verbatim from the essay.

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
    "knowledge":  { "awarded": <int 0..${split.ao1_marks}>, "out_of": ${split.ao1_marks}, "comment": "<1-2 sentences>" },
    "analysis":   { "awarded": <int 0..${split.ao2_marks}>, "out_of": ${split.ao2_marks}, "comment": "<1-2 sentences>" },
    "evaluation": { "awarded": <int 0..${split.ao3_marks}>, "out_of": ${split.ao3_marks}, "comment": "<1-2 sentences>" }
  },
  "total_mark": <int 0..${maxMark}>,
  "band": "<Top Band | Upper Middle Band | Lower Middle Band | Bottom Band>",
  "examiner_summary": "<2-3 concise sentences explaining the judicial verdict>",
  "strengths": ["<distinct strength 1>", "<distinct strength 2>"],
  "weaknesses": ["<distinct weakness 1>", "<distinct weakness 2>"],
  "missing_elements": {
    "definitions": [],
    "analysis": [],
    "evaluation": [],
    "examples": [],
    "diagrams": []
  },
  "actionable_feedback": ["<concrete rewrite step 1>", "<concrete rewrite step 2>"],
  "suggested_resources": ["<exact Cambridge 9708 chapter 1>", "<exact Cambridge 9708 chapter 2>"],
  "suggested_practice": ["<topic practice task 1>", "<topic practice task 2>"],
  "confidence": <number 0.5..0.98>
}`;

  const userPrompt = [
    `EXAM QUESTION (${maxMark} marks):\n"""\n${question}\n"""`,
    `STUDENT ESSAY:\n"""\n${trimmedEssay}\n"""`,
    blankSlateBlock,
    `PROSECUTOR BRIEF (${prosecutorGrading.total_mark}/${maxMark} · AO1=${prosecutorGrading.ao_breakdown.knowledge.awarded}, AO2=${prosecutorGrading.ao_breakdown.analysis.awarded}, AO3=${prosecutorGrading.ao_breakdown.evaluation.awarded}):\n- Summary: ${prosecutorGrading.examiner_summary}\n- Alleged Weaknesses: ${prosecutorGrading.weaknesses.join(" | ") || "none"}\n- Error Quotes: ${(prosecutorGrading as any).mechanism_validation?.error_evidence_quotes?.join(" ; ") || "none"}`,
    `DEFENCE BRIEF (${defenceGrading.total_mark}/${maxMark} · AO1=${defenceGrading.ao_breakdown.knowledge.awarded}, AO2=${defenceGrading.ao_breakdown.analysis.awarded}, AO3=${defenceGrading.ao_breakdown.evaluation.awarded}):\n- Summary: ${defenceGrading.examiner_summary}\n- Defended Strengths: ${defenceGrading.strengths.join(" | ") || "none"}`,
    decompBlock,
    compBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 2800,
      timeoutMs: 22000,
      keyOffset,
      userId,
      feature: "v9_principal_judge",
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
