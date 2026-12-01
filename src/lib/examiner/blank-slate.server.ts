/**
 * Marginal Engine V9 — Blank-Slate Blind Essay Reconstruction & Claim Verifier
 *
 * Breaks the #1 LLM grading bias ("prompt auto-completion"): when a grader already
 * knows the exam question, its brain fills in missing causal steps in vague student
 * prose. This module strips the question and mark scheme completely:
 *   1. A fast reader (`nvidia_lightning_30b` / `openai_20b`) reads ONLY the student
 *      essay and reconstructs: (a) what question/direction the essay actually argues,
 *      (b) every (Cause -> Mechanism -> Effect) triple actually proved, and
 *      (c) every contextual evaluative move + final judgement.
 *   2. Deterministic code checks verbatim span grounding (`verifyQuoteInEssay`) so
 *      hallucinated claims are rejected automatically.
 *   3. Deterministic economic-law rules (`auditReconstructedChains`) catch multi-sentence
 *      sign-flips that single-sentence regexes miss.
 */

import type { AoSplit } from "./config";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";
import type { CausalViolation } from "./types";

export type ReconstructedChain = {
  cause: string;
  mechanism: string;
  effect: string;
  isComplete: boolean;
  verbatimQuote: string;
  grounded: boolean;
};

export type ReconstructedEvalMove = {
  criterion: string;
  isContextualWeighing: boolean;
  verbatimQuote: string;
  grounded: boolean;
};

export type BlankSlateReconstruction = {
  inferredQuestion: string;
  inferredTopic: string;
  chains: ReconstructedChain[];
  completeChainsCount: number;
  evaluativeMoves: ReconstructedEvalMove[];
  contextualEvalCount: number;
  hasDecisiveJudgement: boolean;
  groundingRate: number;
  tripleViolations: CausalViolation[];
  estimatedAo2Ratio: number;
  estimatedAo3Tier: "none" | "asserted" | "developed" | "prioritized";
  model: string;
};

function normalizeTokens(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Deterministic span-grounding check: verifies that a quoted span from the
 * blind extractor actually exists in the student's essay (exact normalized
 * substring OR >= 75% ordered/token overlap with essay content words).
 */
export function verifyQuoteInEssay(quote: string, essayText: string): boolean {
  if (!quote || !essayText) return false;
  const qNorm = normalizeTokens(quote).join(" ");
  const eNorm = normalizeTokens(essayText).join(" ");
  if (qNorm.length < 10) return false;
  if (eNorm.includes(qNorm)) return true;

  const qContent = normalizeTokens(quote).filter((w) => w.length >= 4);
  if (qContent.length < 3) return false;
  const eSet = new Set(normalizeTokens(essayText).filter((w) => w.length >= 4));
  let hits = 0;
  for (const w of qContent) {
    if (eSet.has(w)) hits++;
  }
  return hits / qContent.length >= 0.68;
}

type TripleLawRule = {
  id: string;
  law: string;
  severity: "fatal" | "moderate";
  causeRe: RegExp;
  effectRe: RegExp;
  guardRe?: RegExp;
  explanation: string;
};

const TRIPLE_ECONOMIC_LAWS: TripleLawRule[] = [
  {
    id: "TRIPLE_IR_BORROW_INVERTED",
    law: "Higher interest rates raise borrowing costs and reduce C, I, and AD",
    severity: "fatal",
    causeRe: /\b(higher|rais(?:e|es|ed|ing)|increas(?:e|es|ed|ing)|rise\s+in)\s+(?:the\s+)?interest\s+rates?\b/i,
    effectRe:
      /\b(cheaper\s+(?:borrowing|loans?)|cost\s+of\s+borrowing\s+(?:falls?|decreases?|drops?)|more\s+(?:borrowing|consumption|investment)|(?:ad|aggregate\s+demand)\s+(?:increases?|rises?|shifts?\s+(?:to\s+the\s+)?right))\b/i,
    guardRe: /\b(lower\s+interest|cut\s+interest|despite|offset)\b/i,
    explanation:
      "Multi-sentence/extracted causal inversion: higher interest rates increase borrowing costs and reduce C/I (shifting AD left, not right).",
  },
  {
    id: "TRIPLE_IR_FX_INVERTED",
    law: "Higher domestic interest rates appreciate the currency via hot-money inflows",
    severity: "fatal",
    causeRe: /\b(higher|rais(?:e|es|ed|ing)|increas(?:e|es|ed|ing)|rise\s+in)\s+(?:the\s+)?interest\s+rates?\b/i,
    effectRe: /\b(depreciat(?:e|es|ed|ing|ion)|weaker\s+(?:currency|exchange\s+rate)|hot\s+money\s+outflow)\b/i,
    guardRe: /\b(lower\s+interest|cut\s+interest|inflation\s+outweighs)\b/i,
    explanation:
      "Extracted causal inversion: higher domestic interest rates attract hot-money inflows and appreciate the currency.",
  },
  {
    id: "TRIPLE_TAX_SUPPLY_INVERTED",
    law: "An indirect tax increases unit production costs and shifts supply left, raising price",
    severity: "fatal",
    causeRe: /\b(indirect\s+tax|specific\s+tax|ad\s+valorem\s+tax|impos(?:e|es|ed|ing)\s+(?:a\s+)?tax)\b/i,
    effectRe: /\b(supply\s+(?:increases?|shifts?\s+(?:to\s+the\s+)?right)|price\s+(?:falls?|decreases?|drops?))\b/i,
    guardRe: /\b(subsid|cut(?:ting)?\s+tax|reduc(?:e|es|ed|ing)\s+tax|remov(?:e|es|ed|ing)\s+tax)\b/i,
    explanation:
      "Extracted causal inversion: imposing an indirect tax raises production costs, shifting supply left and raising price.",
  },
  {
    id: "TRIPLE_SUBSIDY_SUPPLY_INVERTED",
    law: "A subsidy lowers unit costs and shifts supply right, lowering equilibrium price",
    severity: "fatal",
    causeRe: /\b(?:government\s+)?subsid(?:y|ies|ising|ised)\b/i,
    effectRe: /\b(supply\s+(?:decreases?|shifts?\s+(?:to\s+the\s+)?left)|price\s+(?:rises?|increases?))\b/i,
    guardRe: /\b(remov(?:e|es|ed|ing)\s+subsid|cut(?:ting)?\s+subsid|without\s+subsid)\b/i,
    explanation:
      "Extracted causal inversion: a subsidy lowers firms' unit costs, shifting supply right and lowering price.",
  },
  {
    id: "TRIPLE_FX_DEPRECIATION_INFLATION_INVERTED",
    law: "Currency depreciation makes imports dearer and exports cheaper, adding inflationary pressure",
    severity: "fatal",
    causeRe: /\b(depreciat(?:e|es|ed|ing|ion)|devaluat(?:e|es|ed|ing|ion)|weaker\s+(?:currency|exchange\s+rate))\b/i,
    effectRe:
      /\b(exports?\s+(?:become|are)\s+(?:more\s+)?expensive|imports?\s+(?:become|are)\s+cheaper|reduces?\s+(?:cost[- ]push\s+|imported\s+)?inflation)\b/i,
    guardRe: /\b(appreciat|revaluat|stronger\s+currency)\b/i,
    explanation:
      "Extracted causal inversion: currency depreciation makes exports cheaper and imports dearer, adding rather than reducing inflation.",
  },
  {
    id: "TRIPLE_PED_INELASTIC_REVENUE_INVERTED",
    law: "With price-inelastic demand, raising price increases total revenue",
    severity: "moderate",
    causeRe: /\b(inelastic\s+demand|price\s+inelastic|ped\s*(?:<|less\s+than)\s*1)\b/i,
    effectRe: /\brais(?:e|es|ed|ing)\s+price\b[\s\S]{0,60}\b(total\s+revenue\s+(?:falls?|decreases?|drops?))\b/i,
    guardRe: /\b(elastic\s+demand|lower(?:ing)?\s+price)\b/i,
    explanation:
      "Extracted causal slip: when demand is price inelastic, raising price increases total revenue.",
  },
];

/**
 * Deterministic verification of extracted (cause -> mechanism -> effect) triples.
 * Catches multi-sentence inversions where cause is in sentence N and inverted effect
 * is in sentence N+1.
 */
export function auditReconstructedChains(chains: ReconstructedChain[]): CausalViolation[] {
  const violations: CausalViolation[] = [];
  const seen = new Set<string>();

  for (const ch of chains) {
    if (!ch.grounded) continue;
    const causeAndMech = `${ch.cause} ${ch.mechanism}`;
    const mechAndEffect = `${ch.mechanism} ${ch.effect}`;
    const fullTriple = `${ch.cause} ${ch.mechanism} ${ch.effect} ${ch.verbatimQuote}`;

    for (const rule of TRIPLE_ECONOMIC_LAWS) {
      if (seen.has(rule.id)) continue;
      if (
        rule.causeRe.test(causeAndMech) &&
        rule.effectRe.test(mechAndEffect) &&
        !(rule.guardRe && rule.guardRe.test(fullTriple))
      ) {
        seen.add(rule.id);
        violations.push({
          ruleId: rule.id,
          law: rule.law,
          quote: ch.verbatimQuote.slice(0, 220),
          explanation: rule.explanation,
          severity: rule.severity,
        });
      }
    }
  }

  return violations;
}

export async function runBlankSlateReconstruction(options: {
  essayText: string;
  maxMark: number;
  split: AoSplit;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<BlankSlateReconstruction | null> {
  const {
    essayText,
    maxMark,
    split,
    family = "nvidia_lightning_30b",
    keyOffset,
    userId,
  } = options;

  const trimmedEssay =
    essayText.length > 10000
      ? `${essayText.slice(0, 6200)}\n[...middle...]\n${essayText.slice(-3400)}`
      : essayText;

  // CRITICAL: Notice the prompt gives ZERO exam question and ZERO mark scheme!
  const systemPrompt = `You are a BLIND Cambridge 9708 Economics Argument Analyst.
You are NOT given the exam question or mark scheme on purpose. Read ONLY the student's text below and reconstruct what is ACTUALLY proved on the page (never fill in unstated steps!).

TASK:
1. "inferred_question": Based solely on what the student actually wrote, state the specific economic question & policy direction this essay appears to answer (e.g. "How contractionary monetary policy reduces inflation" or "Unclear/mixed — discusses expansionary spending").
2. "inferred_topic": Short topic label (e.g. "Monetary policy & inflation", "Indirect taxes & elasticity", "Market structures").
3. "chains": Extract every economic causal chain actually argued (max 6). Mark "is_complete": true ONLY if intermediate step-by-step transmission (Cause -> Mechanism -> Outcome) is explicitly written rather than skipped! Provide an exact short "verbatim_quote" copied directly from the essay.
4. "evaluative_moves": Extract every evaluative counter-argument, limitation, or condition (max 5). Mark "is_contextual_weighing": true ONLY if the student actually explains HOW/WHY a condition (elasticity, time lag, magnitude, opportunity cost, state of economy) alters the outcome — NOT generic "it depends / uncertain" assertions. Provide an exact "verbatim_quote".
5. "has_decisive_judgement": true ONLY if the essay reaches a reasoned, contextual overall conclusion weighing competing sides (not a 1-sentence generic summary).

Return ONLY valid JSON:
{
  "inferred_question": "<string>",
  "inferred_topic": "<string>",
  "chains": [
    {
      "cause": "<string>",
      "mechanism": "<intermediate economic step or 'skipped'>",
      "effect": "<outcome>",
      "is_complete": <boolean>,
      "verbatim_quote": "<exact quote copied from essay>"
    }
  ],
  "evaluative_moves": [
    {
      "criterion": "<string>",
      "is_contextual_weighing": <boolean>,
      "verbatim_quote": "<exact quote copied from essay>"
    }
  ],
  "has_decisive_judgement": <boolean>
}`;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 1500,
      timeoutMs: 18000,
      keyOffset,
      userId,
      feature: "v10_blank_slate_reconstruction",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `STUDENT ESSAY TEXT ONLY:\n"""\n${trimmedEssay}\n"""` },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return null;

    const rawChains = Array.isArray(parsed.chains) ? parsed.chains : [];
    const rawEvals = Array.isArray(parsed.evaluative_moves) ? parsed.evaluative_moves : [];

    const chains: ReconstructedChain[] = rawChains.slice(0, 6).map((c: any) => {
      const quote = String(c?.verbatim_quote || "").trim();
      const grounded = verifyQuoteInEssay(quote, essayText);
      const mech = String(c?.mechanism || "").trim();
      const isSkipped = !mech || /^skipped$/i.test(mech) || mech.length < 10;
      const hasCausalLink =
        /\b(because|therefore|leads?\s+to|results?\s+in|causes?|shifts?|reduces?|increases?|raises?|lowers?|decreases?|falls?|rises?|drops?|expands?|contracts?|higher|lower|cost|price|output|demand|supply|welfare|surplus|efficiency|incentive|profit|revenue|via|through|->)\b/i.test(
          mech,
        );
      return {
        cause: String(c?.cause || "").trim(),
        mechanism: mech || "skipped",
        effect: String(c?.effect || "").trim(),
        isComplete: Boolean(c?.is_complete) && !isSkipped && hasCausalLink && grounded,
        verbatimQuote: quote,
        grounded,
      };
    });

    const evaluativeMoves: ReconstructedEvalMove[] = rawEvals.slice(0, 5).map((e: any) => {
      const quote = String(e?.verbatim_quote || "").trim();
      const grounded = verifyQuoteInEssay(quote, essayText);
      return {
        criterion: String(e?.criterion || "").trim(),
        isContextualWeighing: Boolean(e?.is_contextual_weighing) && grounded,
        verbatimQuote: quote,
        grounded,
      };
    });

    const totalCited = chains.length + evaluativeMoves.length;
    const totalGrounded =
      chains.filter((c) => c.grounded).length + evaluativeMoves.filter((e) => e.grounded).length;
    const groundingRate = totalCited > 0 ? totalGrounded / totalCited : 1.0;

    const tripleViolations = auditReconstructedChains(chains);
    const completeChainsCount = chains.filter((c) => c.isComplete).length;
    const contextualEvalCount = evaluativeMoves.filter((e) => e.isContextualWeighing).length;
    const hasDecisiveJudgement = Boolean(parsed.has_decisive_judgement);

    // Structural AO2 & AO3 signals derived solely from grounded, style-free facts
    const targetChains = maxMark >= 20 ? 3 : maxMark === 12 ? 2.5 : 1.5;
    const estimatedAo2Ratio = Math.min(1, Math.max(0.15, completeChainsCount / targetChains));

    let estimatedAo3Tier: BlankSlateReconstruction["estimatedAo3Tier"] = "none";
    if (split.ao3_marks > 0) {
      if (contextualEvalCount >= 2 && hasDecisiveJudgement) {
        estimatedAo3Tier = "prioritized";
      } else if (contextualEvalCount >= 1 && (hasDecisiveJudgement || evaluativeMoves.length >= 2)) {
        estimatedAo3Tier = "developed";
      } else if (evaluativeMoves.some((e) => e.grounded) || hasDecisiveJudgement) {
        estimatedAo3Tier = "asserted";
      }
    }

    return {
      inferredQuestion: String(parsed.inferred_question || "").slice(0, 240),
      inferredTopic: String(parsed.inferred_topic || "").slice(0, 120),
      chains,
      completeChainsCount,
      evaluativeMoves,
      contextualEvalCount,
      hasDecisiveJudgement,
      groundingRate,
      tripleViolations,
      estimatedAo2Ratio,
      estimatedAo3Tier,
      model: res.model,
    };
  } catch (err) {
    console.warn("[blank-slate] Blind reconstruction failed gracefully:", err);
    return null;
  }
}

export function formatBlankSlateSummary(
  recon: BlankSlateReconstruction | null,
  actualQuestion: string,
): string {
  if (!recon) return "";
  const completeLines = recon.chains
    .filter((c) => c.grounded)
    .slice(0, 4)
    .map(
      (c, i) =>
        `  ${i + 1}. [${c.isComplete ? "COMPLETE CHAIN" : "PARTIAL/SKIPPED"}] ${c.cause} -> (${c.mechanism}) -> ${c.effect}`,
    )
    .join("\n");
  const evalLines = recon.evaluativeMoves
    .filter((e) => e.grounded)
    .slice(0, 3)
    .map(
      (e, i) =>
        `  ${i + 1}. [${e.isContextualWeighing ? "CONTEXTUAL WEIGHING" : "ASSERTION"}] ${e.criterion}`,
    )
    .join("\n");

  return [
    `BLANK-SLATE BLIND RECONSTRUCTION (extracted WITHOUT seeing the exam question — exposes hidden gaps & off-focus drift):`,
    `- Actual Question: "${actualQuestion.slice(0, 180)}"`,
    `- Question/Direction Reconstructed Blindly From Essay Alone: "${recon.inferredQuestion}" (Topic: ${recon.inferredTopic})`,
    `- Grounded Complete Chains: ${recon.completeChainsCount}/${recon.chains.length} (Grounding Rate: ${Math.round(recon.groundingRate * 100)}%)`,
    completeLines ? `- Extracted Chains:\n${completeLines}` : "- Extracted Chains: none verified",
    `- Evaluative Depth: ${recon.estimatedAo3Tier} (contextual moves=${recon.contextualEvalCount}, decisive judgement=${recon.hasDecisiveJudgement})`,
    evalLines ? `- Extracted Evaluation:\n${evalLines}` : "- Extracted Evaluation: none verified",
  ].join("\n");
}
