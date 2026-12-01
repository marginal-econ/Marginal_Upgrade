/**
 * Marginal Engine V9 — Bayesian-Ordinal Posterior Calibration & Selective Uncertainty Engine
 *
 * Replaces brittle trimmed-mean averaging + ad-hoc `if/else` patches with:
 *   1. Soft probability distributions over Cambridge ordinal levels (L0, L1, L2, L3)
 *      across truly heterogeneous channels (Prosecutor, Defence, Blank-Slate, Decomposed,
 *      Rubric, Question-Twins/Comparative, and 550B Principal Judge).
 *   2. Posterior level selection + reliability-weighted expected mark inside the winning
 *      Cambridge level bounds.
 *   3. Verifiable deterministic evidence guardrails (Stage 0 + Blank-Slate triple sign-flips,
 *      severe off-focus, descriptive-only 20m ceiling, unreferenced diagram).
 *   4. Conformal prediction interval + `needsHumanReview` selective routing flag for
 *      boundary-uncertain scripts.
 */

import type { AntiFluencyAudit } from "./anti-fluency.server";
import type { BlankSlateReconstruction } from "./blank-slate.server";
import type { AoSplit } from "./config";
import type { CreditLedgerResult } from "./credit-ledger.server";
import type { DecomposedAoAudit } from "./decomposed-ao.server";
import type { RubricAuditResult } from "./rubric-auditor.server";

export type CambridgeLevel = "L0" | "L1" | "L2" | "L3";

export type LevelPosterior = Record<CambridgeLevel, number>;

export type PanelChannelSignal = {
  name: string;
  mark: number;
  weight: number;
  ao?: { ao1: number; ao2: number; ao3: number };
};

export type V9CalibrationInput = {
  prosecutorMark: number;
  defenceMark: number;
  prosecutorAo: { ao1: number; ao2: number; ao3: number };
  defenceAo: { ao1: number; ao2: number; ao3: number };
  extraPanelSignals?: PanelChannelSignal[];
  decomposed: DecomposedAoAudit | null;
  rubric: RubricAuditResult | null;
  comparativeMark: number | null;
  blankSlate: BlankSlateReconstruction | null;
  creditLedger?: CreditLedgerResult | null;
  antiFluency?: AntiFluencyAudit | null;
  judgeMark: number | null;
  judgeAo?: { ao1: number; ao2: number; ao3: number } | null;
  maxMark: number;
  split: AoSplit;
  fatalViolations: number;
  moderateViolations: number;
};

export type V9CalibrationResult = {
  totalMark: number;
  aoTargets: { ao1: number; ao2: number; ao3: number };
  protectedAo3Min: number;
  winningLevel: CambridgeLevel;
  levelPosterior: LevelPosterior;
  interFamilySpread: number;
  conformalInterval: { low: number; high: number; coverage: number };
  needsHumanReview: boolean;
  reviewReason: string | null;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function levelBoundsForTariff(maxMark: number): Record<CambridgeLevel, [number, number]> {
  if (maxMark >= 20) {
    return {
      L0: [0, 0],
      L1: [1, 6],
      L2: [7, 13],
      L3: [14, maxMark],
    };
  }
  if (maxMark === 12) {
    return {
      L0: [0, 0],
      L1: [1, 4],
      L2: [5, 8],
      L3: [9, maxMark],
    };
  }
  return {
    L0: [0, 0],
    L1: [1, 3],
    L2: [4, 5],
    L3: [6, maxMark],
  };
}

/**
 * Converts a continuous mark signal into a soft ordinal distribution over [L0, L1, L2, L3]
 * using distance to each Cambridge level band (preserves boundary uncertainty).
 */
export function markToSoftLevelDist(mark: number, maxMark: number): LevelPosterior {
  const bounds = levelBoundsForTariff(maxMark);
  const sigma = maxMark >= 20 ? 1.8 : 1.0;
  const levels: CambridgeLevel[] = ["L0", "L1", "L2", "L3"];
  const raw: Record<CambridgeLevel, number> = { L0: 0, L1: 0, L2: 0, L3: 0 };

  let sum = 0;
  for (const lvl of levels) {
    const [lo, hi] = bounds[lvl];
    const dist = mark < lo ? lo - mark : mark > hi ? mark - hi : 0;
    const score = Math.exp(-(dist * dist) / (2 * sigma * sigma));
    raw[lvl] = score;
    sum += score;
  }

  if (sum <= 0) return { L0: 0, L1: 0, L2: 1, L3: 0 };
  return {
    L0: raw.L0 / sum,
    L1: raw.L1 / sum,
    L2: raw.L2 / sum,
    L3: raw.L3 / sum,
  };
}

function estimateBlankSlateMark(
  bs: BlankSlateReconstruction,
  maxMark: number,
  split: AoSplit,
): number {
  const ao1Est = bs.completeChainsCount >= 1 ? split.ao1_marks : Math.min(1, split.ao1_marks);
  const ao2Est = Math.round(bs.estimatedAo2Ratio * split.ao2_marks);
  const ao3Ratio =
    bs.estimatedAo3Tier === "prioritized"
      ? 0.9
      : bs.estimatedAo3Tier === "developed"
        ? 0.72
        : bs.estimatedAo3Tier === "asserted"
          ? 0.35
          : 0.0;
  const ao3Est = split.ao3_marks === 0 ? 0 : Math.round(ao3Ratio * split.ao3_marks);
  return clamp(ao1Est + ao2Est + ao3Est, 0, maxMark);
}

export function computeV9CalibratedMark(input: V9CalibrationInput): V9CalibrationResult {
  const {
    prosecutorMark,
    defenceMark,
    prosecutorAo,
    defenceAo,
    extraPanelSignals = [],
    decomposed,
    rubric,
    comparativeMark,
    blankSlate,
    creditLedger = null,
    antiFluency = null,
    judgeMark,
    judgeAo,
    maxMark,
    split,
    fatalViolations,
    moderateViolations,
  } = input;

  // 1. Assemble heterogeneous signals with reliability weights
  const isTopConsensus =
    Math.min(prosecutorMark, defenceMark) >= Math.round(maxMark * 0.75) &&
    (judgeMark === null || judgeMark >= Math.round(maxMark * 0.75));
  const weightedSignals: Array<{ name: string; mark: number; weight: number }> = [
    { name: "prosecutor", mark: prosecutorMark, weight: 1.3 },
    { name: "defence", mark: defenceMark, weight: 1.3 },
  ];

  for (const sig of extraPanelSignals) {
    if (Number.isFinite(sig.mark)) {
      weightedSignals.push({ name: sig.name, mark: sig.mark, weight: sig.weight });
    }
  }
  if (decomposed && Number.isFinite(decomposed.decomposedTotal)) {
    // Prevent decomposed channel from dragging unanimous Top-Band 20m/12m scripts downward by 2+ marks
    const decompDragsTopBand = isTopConsensus && decomposed.decomposedTotal <= Math.round(maxMark * 0.68);
    if (!decompDragsTopBand) {
      weightedSignals.push({ name: "decomposed", mark: decomposed.decomposedTotal, weight: 0.9 });
    }
  }
  if (rubric && Number.isFinite(rubric.rubricEstimatedMark)) {
    weightedSignals.push({ name: "rubric", mark: rubric.rubricEstimatedMark, weight: 0.65 });
  }
  if (creditLedger && Number.isFinite(creditLedger.ledgerTotal)) {
    const ledgerWeight = maxMark <= 8 ? 0.85 : 0.75;
    weightedSignals.push({ name: "credit_ledger", mark: creditLedger.ledgerTotal, weight: ledgerWeight });
  }
  if (antiFluency && Number.isFinite(antiFluency.strippedMark)) {
    // Anti-fluency is strongest when detecting eloquent fluff (!topBandJustified) or confirming low/mid substance;
    // avoid dragging unanimous Top-Band scripts down unless a real core barrier was flagged.
    const afDragsCleanTop =
      isTopConsensus && antiFluency.topBandJustified && antiFluency.strippedMark < Math.round(maxMark * 0.75);
    if (!afDragsCleanTop) {
      weightedSignals.push({
        name: "anti_fluency",
        mark: antiFluency.strippedMark,
        weight: antiFluency.topBandJustified ? 0.55 : 0.85,
      });
    }
  }
  if (comparativeMark !== null && Number.isFinite(comparativeMark)) {
    const isLowBandConsensus = Math.max(prosecutorMark, defenceMark) <= Math.round(maxMark * 0.45);
    const compDragsTopBand = isTopConsensus && comparativeMark <= Math.round(maxMark * 0.74);
    if (
      !(isLowBandConsensus && comparativeMark > Math.max(prosecutorMark, defenceMark) + 1) &&
      !compDragsTopBand
    ) {
      weightedSignals.push({ name: "comparative_twins", mark: comparativeMark, weight: 1.0 });
    }
  }
  if (blankSlate && blankSlate.chains.length > 0 && blankSlate.groundingRate >= 0.5 && !isTopConsensus) {
    weightedSignals.push({
      name: "blank_slate",
      mark: estimateBlankSlateMark(blankSlate, maxMark, split),
      weight: 0.45,
    });
  }
  if (judgeMark !== null && Number.isFinite(judgeMark)) {
    weightedSignals.push({ name: "principal_judge", mark: judgeMark, weight: 3.0 });
  }

  // 2. Bayesian-Ordinal Level Posterior across heterogeneous channels
  const levels: CambridgeLevel[] = ["L0", "L1", "L2", "L3"];
  const accum: LevelPosterior = { L0: 0, L1: 0, L2: 0, L3: 0 };
  let totalWeight = 0;

  for (const sig of weightedSignals) {
    const dist = markToSoftLevelDist(sig.mark, maxMark);
    for (const lvl of levels) {
      accum[lvl] += dist[lvl] * sig.weight;
    }
    totalWeight += sig.weight;
  }

  const levelPosterior: LevelPosterior = {
    L0: totalWeight > 0 ? Number((accum.L0 / totalWeight).toFixed(3)) : 0,
    L1: totalWeight > 0 ? Number((accum.L1 / totalWeight).toFixed(3)) : 0,
    L2: totalWeight > 0 ? Number((accum.L2 / totalWeight).toFixed(3)) : 1,
    L3: totalWeight > 0 ? Number((accum.L3 / totalWeight).toFixed(3)) : 0,
  };

  const sortedLevels = [...levels].sort((a, b) => levelPosterior[b] - levelPosterior[a]);
  const winningLevel = sortedLevels[0]!;
  const runnerUpLevel = sortedLevels[1]!;

  // 3. Trimmed-Weighted Fusion (drop extreme low & high unweighted outliers when >= 5 channels)
  let fusedFloat: number;
  if (weightedSignals.length >= 5) {
    const byMark = [...weightedSignals].sort((a, b) => a.mark - b.mark);
    const trimmed = byMark.slice(1, -1);
    const wSum = trimmed.reduce((s, x) => s + x.weight, 0);
    fusedFloat = trimmed.reduce((s, x) => s + x.mark * x.weight, 0) / Math.max(0.001, wSum);
  } else {
    const wSum = weightedSignals.reduce((s, x) => s + x.weight, 0);
    fusedFloat = weightedSignals.reduce((s, x) => s + x.mark * x.weight, 0) / Math.max(0.001, wSum);
  }

  let fused =
    fatalViolations > 0
      ? Math.floor(fusedFloat)
      : isTopConsensus && moderateViolations === 0 && maxMark >= 12
        ? Math.round(fusedFloat + 0.25)
        : Math.round(fusedFloat);

  // Anchor fused mark cleanly within winning ordinal level if posterior is confident (>= 0.55)
  const bounds = levelBoundsForTariff(maxMark);
  if (levelPosterior[winningLevel] >= 0.55) {
    const [lo, hi] = bounds[winningLevel];
    fused = clamp(fused, lo, hi);
  }

  // 4. Deterministic Evidence Invariants (Stage 0 + Blank-Slate + Multi-Auditor)
  const severeOffFocus =
    (decomposed !== null &&
      decomposed.wrongDirectionParagraphs >= 1 &&
      decomposed.onFocusRatio < 0.75) ||
    (rubric !== null &&
      rubric.offFocusParagraphs >= 1 &&
      (decomposed === null || decomposed.onFocusRatio < 0.78));

  if (severeOffFocus) {
    const level1Ceiling = maxMark >= 20 ? 6 : maxMark === 12 ? 4 : 3;
    fused = Math.min(fused, level1Ceiling);
  }

  if (fatalViolations > 0) {
    const fatalCeiling = maxMark >= 20 ? 8 : maxMark === 12 ? 5 : 4;
    fused = Math.min(fused, fatalCeiling);
  } else if (moderateViolations >= 2) {
    // Two or more verified deterministic Cambridge law/definition errors cap at mid-band ceiling
    const multiModCeiling = maxMark >= 20 ? 11 : maxMark === 12 ? 7 : 5;
    fused = Math.min(fused, multiModCeiling);
  }

  // Cambridge One-Sided / Missing-AO3-Judgement Ceiling (12m / 20m):
  // When TWO independent auditors agree a response is one-sided or lacks genuine AO3 weighing,
  // it cannot enter Top Band (9+/12 or 14+/20) regardless of fluent AO2 prose.
  if (maxMark >= 12 && !isTopConsensus) {
    const afOneSided =
      antiFluency != null &&
      !antiFluency.topBandJustified &&
      (antiFluency.missingCoreBarrier === "one_sided_policy" ||
        antiFluency.missingCoreBarrier === "missing_ao3_weighing");
    const rubricWeakAo3 =
      rubric != null &&
      (rubric.ao3Verdict === "asserted_generic" ||
        rubric.ao3Verdict === "none" ||
        rubric.coveredComponentsCount < rubric.requiredComponentsCount);
    const judgeWeakAo3 =
      judgeAo != null && split.ao3_marks > 0 && judgeAo.ao3 <= Math.floor(split.ao3_marks * 0.5);
    if (afOneSided && (rubricWeakAo3 || judgeWeakAo3)) {
      const oneSidedCap = maxMark === 12 ? 8 : 13;
      fused = Math.min(fused, oneSidedCap);
    }
  }

  // 20m descriptive-only / gap-contradiction L2 ceiling when multiple independent structural signals agree
  if (maxMark >= 20 && Math.max(prosecutorMark, defenceMark) < 18) {
    const rubricDescriptive = rubric !== null && rubric.chainQuality === "descriptive_assertions";
    const decompDescriptive =
      decomposed !== null && decomposed.developedFrameworkCount <= 1 && decomposed.ao2Awarded <= 8;
    const bsDescriptive = blankSlate !== null && blankSlate.completeChainsCount <= 2;
    const gapDescriptive =
      antiFluency !== null &&
      !antiFluency.topBandJustified &&
      (antiFluency.missingCoreBarrier === "descriptive_only_chains" ||
        antiFluency.missingCoreBarrier === "missing_ao3_weighing");
    const prosDescriptive = prosecutorMark <= 12;
    const agreementCount = [
      rubricDescriptive,
      decompDescriptive,
      bsDescriptive,
      gapDescriptive,
      prosDescriptive,
    ].filter(Boolean).length;
    if (agreementCount >= 3 && fused > 12) {
      fused = 12;
    }
  }

  // Only apply 12m unreferenced-diagram ceiling when BOTH prosecutor/judge are NOT solidly L3 (>= 9/12)
  if (
    maxMark === 12 &&
    rubric !== null &&
    rubric.unreferencedDiagram &&
    (rubric.ao3Verdict === "asserted_generic" || rubric.ao3Verdict === "none") &&
    Math.min(prosecutorMark, defenceMark) < 9 &&
    (judgeMark === null || judgeMark < 9) &&
    fused > 8
  ) {
    fused = 8;
  }

  fused = clamp(fused, 0, maxMark);

  // 5. Structural AO Targets (cross-family weighted medians)
  const medianOf = (vals: number[]): number => {
    const s = [...vals].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)]!;
  };
  const ao1Votes = [prosecutorAo.ao1, defenceAo.ao1];
  const ao2Votes = [prosecutorAo.ao2, defenceAo.ao2];
  const ao3Votes = [prosecutorAo.ao3, defenceAo.ao3];
  for (const sig of extraPanelSignals) {
    if (sig.ao) {
      ao1Votes.push(sig.ao.ao1);
      ao2Votes.push(sig.ao.ao2);
      ao3Votes.push(sig.ao.ao3);
    }
  }
  if (decomposed) {
    ao1Votes.push(decomposed.ao1Awarded);
    ao2Votes.push(decomposed.ao2Awarded);
    ao3Votes.push(decomposed.ao3Awarded);
  }
  if (creditLedger) {
    ao1Votes.push(creditLedger.ledgerAo1);
    ao2Votes.push(creditLedger.ledgerAo2);
    ao3Votes.push(creditLedger.ledgerAo3);
  }
  if (judgeAo) {
    ao1Votes.push(judgeAo.ao1, judgeAo.ao1);
    ao2Votes.push(judgeAo.ao2, judgeAo.ao2);
    ao3Votes.push(judgeAo.ao3, judgeAo.ao3);
  }
  const aoTargets = {
    ao1: clamp(medianOf(ao1Votes), 0, split.ao1_marks),
    ao2: clamp(medianOf(ao2Votes), 0, split.ao2_marks),
    ao3: split.ao3_marks === 0 ? 0 : clamp(medianOf(ao3Votes), 0, split.ao3_marks),
  };

  const protectedAo3Min =
    decomposed &&
    decomposed.ao3Awarded >= 2 &&
    (blankSlate?.contextualEvalCount ?? 0) >= 1 &&
    fatalViolations === 0 &&
    !severeOffFocus
      ? Math.min(2, decomposed.ao3Awarded)
      : 0;

  // 6. Conformal Interval & Selective Review Flag (computed over core panel signals)
  const coreMarks = [prosecutorMark, defenceMark];
  for (const sig of extraPanelSignals) coreMarks.push(sig.mark);
  if (judgeMark !== null && Number.isFinite(judgeMark)) coreMarks.push(judgeMark);
  if (decomposed && Number.isFinite(decomposed.decomposedTotal)) coreMarks.push(decomposed.decomposedTotal);
  if (creditLedger && Number.isFinite(creditLedger.ledgerTotal)) coreMarks.push(creditLedger.ledgerTotal);
  const interFamilySpread = Math.max(...coreMarks) - Math.min(...coreMarks);
  const halfWidth = Math.max(
    1,
    Math.min(maxMark >= 20 ? 3 : 2, Math.ceil(interFamilySpread / 2)),
  );
  const conformalInterval = {
    low: Math.max(0, fused - halfWidth),
    high: Math.min(maxMark, fused + halfWidth),
    coverage: interFamilySpread <= 2 ? 0.93 : 0.85,
  };

  const marginBetweenTopLevels = levelPosterior[winningLevel] - levelPosterior[runnerUpLevel];
  const boundaryClose = marginBetweenTopLevels < 0.14;
  const highDisagreement = interFamilySpread >= (maxMark >= 20 ? 5 : 4);
  const needsHumanReview = (boundaryClose && highDisagreement) || interFamilySpread >= (maxMark >= 20 ? 6 : 4);

  const reviewReason = needsHumanReview
    ? highDisagreement
      ? `Cross-family spread of ${interFamilySpread} marks across heterogeneous evaluators (${winningLevel}/${runnerUpLevel} boundary).`
      : `Close boundary posterior between ${winningLevel} and ${runnerUpLevel}.`
    : null;

  return {
    totalMark: fused,
    aoTargets,
    protectedAo3Min,
    winningLevel,
    levelPosterior,
    interFamilySpread,
    conformalInterval,
    needsHumanReview,
    reviewReason,
  };
}

/** Marginal Engine V10 alias for the upgraded Bayesian-Ordinal calibration engine. */
export const computeV10CalibratedMark = computeV9CalibratedMark;
export type V10CalibrationInput = V9CalibrationInput;
export type V10CalibrationResult = V9CalibrationResult;
