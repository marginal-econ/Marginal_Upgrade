/**
 * Marginal Engine V9 — Self-Play "Question Twins" Dynamic Calibration Ruler
 *
 * Solves the unanchored-question problem: human `calibration_anchors` only cover a
 * small subset of Cambridge 9708 questions. When a question lacks >= 2 stratified
 * human anchors, this module generates 3 compact, question-specific canonical
 * reference profiles (L1 Flawed, L2 Descriptive, L3 Developed) directly from the
 * question + retrieved Cambridge mark scheme, caches them in memory (24h LRU),
 * and places the candidate essay relative to those 3 twins on AO1+AO2 and AO3.
 *
 * Never ask an LLM "what mark out of 20?" in a vacuum — always position the essay
 * between concrete L1 / L2 / L3 rulers for that exact question.
 */

import type { AoSplit } from "./config";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";
import type { ComparativeAnchorMatch, ComparativeJudgementResult } from "./types";

export type QuestionTwin = {
  level: "L1" | "L2" | "L3";
  bandLabel: string;
  targetMark: number;
  ao12Target: number;
  ao3Target: number;
  profile: string;
};

export type QuestionTwinSet = {
  questionKey: string;
  maxMark: number;
  twins: [QuestionTwin, QuestionTwin, QuestionTwin];
  createdAt: number;
};

const TWIN_CACHE = new Map<string, QuestionTwinSet>();
const MAX_TWIN_CACHE = 400;
const TWIN_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function normalizeQuestionKey(question: string, maxMark: number): string {
  const clean = (question || "")
    .toLowerCase()
    .replace(/\[\s*\d+\s*(?:marks?)?\s*\]/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 160);
  return `${maxMark}::${clean}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function defaultTwinTargets(maxMark: number, split: AoSplit): {
  l1: { total: number; ao12: number; ao3: number };
  l2: { total: number; ao12: number; ao3: number };
  l3: { total: number; ao12: number; ao3: number };
} {
  if (maxMark >= 20) {
    return {
      l1: { total: 5, ao12: 4, ao3: 1 },
      l2: { total: 11, ao12: 8, ao3: 3 },
      l3: { total: 17, ao12: 12, ao3: 5 },
    };
  }
  if (maxMark === 12) {
    return {
      l1: { total: 4, ao12: 3, ao3: 1 },
      l2: { total: 7, ao12: 5, ao3: 2 },
      l3: { total: 11, ao12: 7, ao3: 4 },
    };
  }
  const hasEval = split.ao3_marks > 0;
  return {
    l1: { total: 3, ao12: hasEval ? 2 : 3, ao3: hasEval ? 1 : 0 },
    l2: { total: 5, ao12: hasEval ? 4 : 5, ao3: hasEval ? 1 : 0 },
    l3: { total: 7, ao12: hasEval ? 5 : 7, ao3: hasEval ? 2 : 0 },
  };
}

export async function getOrCreateQuestionTwins(options: {
  question: string;
  maxMark: number;
  split: AoSplit;
  markSchemeContext?: string;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<QuestionTwinSet | null> {
  const {
    question,
    maxMark,
    split,
    markSchemeContext,
    family = "nvidia_lightning_30b",
    keyOffset,
    userId,
  } = options;

  const qKey = normalizeQuestionKey(question, maxMark);
  const now = Date.now();
  const cached = TWIN_CACHE.get(qKey);
  if (cached && now - cached.createdAt < TWIN_CACHE_TTL_MS) {
    return cached;
  }

  const targets = defaultTwinTargets(maxMark, split);
  const msSnippet = markSchemeContext
    ? `\nRETRIEVED MARK SCHEME CONTEXT:\n${markSchemeContext.slice(0, 1200)}`
    : "";

  const systemPrompt = `You are a Cambridge International 9708 Economics Principal Examiner creating 3 concise calibration reference profiles for this ${maxMark}-mark question (AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}).
${msSnippet}

Create 3 exact question-specific reference benchmarks (70–100 words each) showing what an authentic candidate writes at:
1. L1 (${targets.l1.total}/${maxMark}): Basic/flawed response — e.g. wrong/opposite policy focus, inverted transmission link, or vague everyday assertions with ${split.ao3_marks > 0 ? "only a 1-sentence asserted conclusion" : "no causal chain"}.
2. L2 (${targets.l2.total}/${maxMark}): Middle response — accurate definitions and valid direction, but compressed/descriptive chains, breadth-listing without deep models, or missing synthesis, paired with ${split.ao3_marks > 0 ? "brief unweighted 'depends on' caveats" : "partial explanation"}.
3. L3 (${targets.l3.total}/${maxMark}): Top-Band response — precise definitions, 2–3+ fully developed step-by-step causal chains/models/diagrams directly answering every clause, plus ${split.ao3_marks > 0 ? "contextual evaluative weighing (elasticity, time lags, trade-offs) and a prioritized final verdict" : "complete causal synthesis"}.

Return ONLY valid JSON:
{
  "l1_profile": "<70-100 word benchmark description + sample faulty claim>",
  "l2_profile": "<70-100 word benchmark description + sample compressed chain>",
  "l3_profile": "<70-100 word benchmark description + sample developed chain + AO3>"
}`;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.1,
      json: true,
      maxCompletionTokens: 900,
      timeoutMs: 12000,
      keyOffset,
      userId,
      feature: "v9_question_twins_generate",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Exam Question (${maxMark}m):\n"""\n${question}\n"""` },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed || typeof parsed.l2_profile !== "string") return null;

    const twinSet: QuestionTwinSet = {
      questionKey: qKey,
      maxMark,
      createdAt: now,
      twins: [
        {
          level: "L1",
          bandLabel: "Bottom / Lower Middle",
          targetMark: targets.l1.total,
          ao12Target: targets.l1.ao12,
          ao3Target: targets.l1.ao3,
          profile: String(parsed.l1_profile || "").slice(0, 600),
        },
        {
          level: "L2",
          bandLabel: "Upper Middle",
          targetMark: targets.l2.total,
          ao12Target: targets.l2.ao12,
          ao3Target: targets.l2.ao3,
          profile: String(parsed.l2_profile || "").slice(0, 600),
        },
        {
          level: "L3",
          bandLabel: "Top Band",
          targetMark: targets.l3.total,
          ao12Target: targets.l3.ao12,
          ao3Target: targets.l3.ao3,
          profile: String(parsed.l3_profile || "").slice(0, 600),
        },
      ],
    };

    if (TWIN_CACHE.size >= MAX_TWIN_CACHE) {
      const oldestKey = TWIN_CACHE.keys().next().value;
      if (oldestKey) TWIN_CACHE.delete(oldestKey);
    }
    TWIN_CACHE.set(qKey, twinSet);
    return twinSet;
  } catch (err) {
    console.warn("[question-twins] Twin generation failed gracefully:", err);
    return null;
  }
}

/**
 * Computes a bracketed mark from pairwise verdicts against [L1, L2, L3] Twins.
 */
export function bracketMarkFromTwins(
  twins: [QuestionTwin, QuestionTwin, QuestionTwin],
  verdicts: Array<{ level: "L1" | "L2" | "L3"; verdict: ComparativeAnchorMatch["verdict"] }>,
  judgeEstimate: number,
  maxMark: number,
): { estimatedMark: number; plausibleLow: number; plausibleHigh: number } {
  const slightStep = maxMark >= 20 ? 2 : 1;
  const muchStep = maxMark >= 20 ? 3 : 2;
  let lower = 0;
  let upper = maxMark;
  const pointVotes: number[] = [];

  for (const v of verdicts) {
    const twin = twins.find((t) => t.level === v.level);
    if (!twin) continue;
    const m = twin.targetMark;
    switch (v.verdict) {
      case "equal":
        pointVotes.push(m);
        break;
      case "slightly_better":
        pointVotes.push(clamp(m + slightStep, 0, maxMark));
        lower = Math.max(lower, m);
        break;
      case "slightly_worse":
        pointVotes.push(clamp(m - slightStep, 0, maxMark));
        upper = Math.min(upper, m);
        break;
      case "much_better":
        lower = Math.max(lower, clamp(m + muchStep, 0, maxMark));
        break;
      case "much_worse":
        upper = Math.min(upper, clamp(m - muchStep, 0, maxMark));
        break;
    }
  }

  if (lower > upper) {
    lower = clamp(judgeEstimate - slightStep, 0, maxMark);
    upper = clamp(judgeEstimate + slightStep, 0, maxMark);
  }

  const avgPoint =
    pointVotes.length > 0
      ? pointVotes.reduce((s, n) => s + n, 0) / pointVotes.length
      : judgeEstimate;
  const estimatedMark = clamp(Math.round(avgPoint * 0.55 + judgeEstimate * 0.45), lower, upper);
  const spread = maxMark >= 20 ? 2 : 1;
  return {
    estimatedMark,
    plausibleLow: clamp(Math.max(lower, estimatedMark - spread), 0, estimatedMark),
    plausibleHigh: clamp(Math.min(upper, estimatedMark + spread), estimatedMark, maxMark),
  };
}

/**
 * Places a candidate essay directly against the 3 question-specific Twins.
 * Returns the exact same `ComparativeJudgementResult` shape as human comparative judgement.
 */
export async function runQuestionTwinsPlacement(options: {
  question: string;
  essayText: string;
  maxMark: number;
  split: AoSplit;
  markSchemeContext?: string;
  twinGenFamily?: OrthogonalFamily;
  judgeFamily?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<ComparativeJudgementResult | null> {
  const {
    question,
    essayText,
    maxMark,
    split,
    markSchemeContext,
    twinGenFamily = "nvidia_lightning_30b",
    judgeFamily = "nvidia_ultra_550b",
    keyOffset,
    userId,
  } = options;

  const twinSet = await getOrCreateQuestionTwins({
    question,
    maxMark,
    split,
    markSchemeContext,
    family: twinGenFamily,
    keyOffset,
    userId,
  });
  if (!twinSet) return null;

  const trimmedEssay =
    essayText.length > 9000
      ? `${essayText.slice(0, 5600)}\n[...middle...]\n${essayText.slice(-3000)}`
      : essayText;

  const twinBlock = twinSet.twins
    .map(
      (t) =>
        `=== TWIN ${t.level} (${t.targetMark}/${maxMark} · ${t.bandLabel} · AO1+2=${t.ao12Target}, AO3=${t.ao3Target}) ===\n${t.profile}`,
    )
    .join("\n\n");

  const systemPrompt = `You are a Senior Cambridge 9708 Comparative Examiner.
Instead of guessing a mark from scratch, position the CANDIDATE ESSAY directly against the 3 question-specific Reference Twins below (${maxMark}m: AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}).

${twinBlock}

Compare the candidate's ACTUAL written causal chains, accuracy, diagrams, and AO3 evaluation against EACH Twin (L1, L2, L3) using:
- "much_worse" | "slightly_worse" | "equal" | "slightly_better" | "much_better"

Return ONLY valid JSON:
{
  "comparisons": [
    { "level": "L1", "verdict": "<verdict>", "reason": "<1 concise sentence>" },
    { "level": "L2", "verdict": "<verdict>", "reason": "<1 concise sentence>" },
    { "level": "L3", "verdict": "<verdict>", "reason": "<1 concise sentence>" }
  ],
  "estimated_mark": <int 0..${maxMark}>
}`;

  try {
    const res = await callOrthogonalFamily({
      family: judgeFamily,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 650,
      timeoutMs: 18000,
      keyOffset: typeof keyOffset === "number" ? keyOffset + 1 : undefined,
      userId,
      feature: "v9_question_twins_place",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Question (${maxMark}m):\n"""\n${question}\n"""\n\nCandidate Essay:\n"""\n${trimmedEssay}\n"""`,
        },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed || !Array.isArray(parsed.comparisons)) return null;

    const validVerdicts = new Set(["much_worse", "slightly_worse", "equal", "slightly_better", "much_better"]);
    const mappedVerdicts: Array<{ level: "L1" | "L2" | "L3"; verdict: ComparativeAnchorMatch["verdict"] }> = [];
    const comparisons: ComparativeAnchorMatch[] = [];

    for (const item of parsed.comparisons as any[]) {
      const lvl = String(item?.level || "").toUpperCase();
      if (lvl !== "L1" && lvl !== "L2" && lvl !== "L3") continue;
      const verdictRaw = String(item?.verdict || "equal");
      const verdict = (validVerdicts.has(verdictRaw) ? verdictRaw : "equal") as ComparativeAnchorMatch["verdict"];
      const twin = twinSet.twins.find((t) => t.level === lvl)!;
      mappedVerdicts.push({ level: lvl, verdict });
      comparisons.push({
        anchorMark: twin.targetMark,
        anchorMaxMark: maxMark,
        anchorBand: `Twin ${twin.level} (${twin.bandLabel})`,
        verdict,
        ao12Delta: 0,
        ao3Delta: 0,
        reason: String(item?.reason || "").slice(0, 200),
      });
    }

    if (comparisons.length === 0) return null;
    const judgeEst = clamp(Math.round(Number(parsed.estimated_mark) || twinSet.twins[1].targetMark), 0, maxMark);
    const bracketed = bracketMarkFromTwins(twinSet.twins, mappedVerdicts, judgeEst, maxMark);

    return {
      estimatedMark: bracketed.estimatedMark,
      plausibleLow: bracketed.plausibleLow,
      plausibleHigh: bracketed.plausibleHigh,
      anchorsCompared: comparisons.length,
      comparisons,
      judgeModel: `${res.model} (twins)`,
    };
  } catch (err) {
    console.warn("[question-twins] Twin placement failed gracefully:", err);
    return null;
  }
}
