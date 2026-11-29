import { describe, expect, it } from "vitest";

import {
  auditReconstructedChains,
  verifyQuoteInEssay,
  type BlankSlateReconstruction,
  type ReconstructedChain,
} from "./blank-slate.server";
import { buildAnchorBlock, isVerifiedCambridgeAnchor, type Anchor } from "./calibration.server";
import { sumParagraphLedger } from "./credit-ledger.server";
import { classifyQuestionArchetype } from "./question-contract.server";
import { bracketMarkFromTwins, type QuestionTwin } from "./question-twins.server";
import { computeV9CalibratedMark, markToSoftLevelDist } from "./v9-calibration.server";

describe("V9 Blank-Slate Reconstruction & Triple Audit", () => {
  const sampleEssay =
    "When the central bank raises interest rates, the cost of borrowing becomes cheaper for households. " +
    "Therefore consumers take out more mortgages and aggregate demand shifts to the right, increasing inflation. " +
    "On the other hand, if demand is price elastic, a producer subsidy lowers price only slightly so producers keep most of the benefit.";

  it("verifies grounded quotes and rejects hallucinated quotes", () => {
    expect(verifyQuoteInEssay("the cost of borrowing becomes cheaper for households", sampleEssay)).toBe(true);
    expect(verifyQuoteInEssay("exchange rates appreciate via hot money inflows", sampleEssay)).toBe(false);
  });

  it("catches multi-sentence causal inversions in grounded triples", () => {
    const chains: ReconstructedChain[] = [
      {
        cause: "Central bank raises interest rates",
        mechanism: "cost of borrowing becomes cheaper",
        effect: "consumers take out more mortgages and aggregate demand shifts to the right",
        isComplete: true,
        verbatimQuote: "When the central bank raises interest rates, the cost of borrowing becomes cheaper",
        grounded: true,
      },
      {
        cause: "Higher interest rates",
        mechanism: "hot money outflow",
        effect: "currency depreciates",
        isComplete: true,
        verbatimQuote: "fabricated quote not in essay",
        grounded: false,
      },
    ];

    const violations = auditReconstructedChains(chains);
    expect(violations.some((v) => v.ruleId === "TRIPLE_IR_BORROW_INVERTED" && v.severity === "fatal")).toBe(true);
    expect(violations.some((v) => v.ruleId === "TRIPLE_IR_FX_INVERTED")).toBe(false);
  });
});

describe("V9 Question Twins Bracketing", () => {
  const twins: [QuestionTwin, QuestionTwin, QuestionTwin] = [
    { level: "L1", bandLabel: "Low", targetMark: 4, ao12Target: 3, ao3Target: 1, profile: "Flawed" },
    { level: "L2", bandLabel: "Mid", targetMark: 7, ao12Target: 5, ao3Target: 2, profile: "Descriptive" },
    { level: "L3", bandLabel: "Top", targetMark: 11, ao12Target: 7, ao3Target: 4, profile: "Developed" },
  ];

  it("brackets an essay sitting cleanly between L2 and L3 twins", () => {
    const res = bracketMarkFromTwins(
      twins,
      [
        { level: "L1", verdict: "much_better" },
        { level: "L2", verdict: "slightly_better" },
        { level: "L3", verdict: "slightly_worse" },
      ],
      9,
      12,
    );
    expect(res.estimatedMark).toBeGreaterThanOrEqual(8);
    expect(res.estimatedMark).toBeLessThanOrEqual(10);
    expect(res.plausibleLow).toBeLessThanOrEqual(res.estimatedMark);
    expect(res.plausibleHigh).toBeGreaterThanOrEqual(res.estimatedMark);
  });
});

describe("V9 Bayesian-Ordinal Calibration", () => {
  it("produces peak posterior probability in L3 for Top-Band signals", () => {
    const dist = markToSoftLevelDist(11, 12);
    expect(dist.L3).toBeGreaterThan(dist.L2);
    expect(dist.L3).toBeGreaterThan(dist.L1);
  });

  it("enforces fatal causal violation ceilings and raises review flag on wide spreads", () => {
    const bs: BlankSlateReconstruction = {
      inferredQuestion: "Monetary policy and inflation",
      inferredTopic: "Monetary policy",
      chains: [
        {
          cause: "Higher interest rates",
          mechanism: "cheaper borrowing",
          effect: "AD rises",
          isComplete: true,
          verbatimQuote: "higher interest rates make borrowing cheaper",
          grounded: true,
        },
      ],
      completeChainsCount: 1,
      evaluativeMoves: [],
      contextualEvalCount: 0,
      hasDecisiveJudgement: false,
      groundingRate: 1.0,
      tripleViolations: [],
      estimatedAo2Ratio: 0.4,
      estimatedAo3Tier: "asserted",
      model: "test",
    };

    const result = computeV9CalibratedMark({
      prosecutorMark: 4,
      defenceMark: 9,
      prosecutorAo: { ao1: 1, ao2: 2, ao3: 1 },
      defenceAo: { ao1: 2, ao2: 5, ao3: 2 },
      decomposed: null,
      rubric: null,
      comparativeMark: 5,
      blankSlate: bs,
      judgeMark: null,
      maxMark: 12,
      split: { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 },
      fatalViolations: 1,
      moderateViolations: 0,
    });

    expect(result.totalMark).toBeLessThanOrEqual(5);
    expect(result.needsHumanReview).toBe(true);
    expect(result.interFamilySpread).toBeGreaterThanOrEqual(4);
  });

  it("protects clean Top-Band scripts with tight conformal interval and no review flag", () => {
    const result = computeV9CalibratedMark({
      prosecutorMark: 16,
      defenceMark: 18,
      prosecutorAo: { ao1: 2, ao2: 10, ao3: 4 },
      defenceAo: { ao1: 2, ao2: 11, ao3: 5 },
      decomposed: {
        ao1Awarded: 2,
        ao2Awarded: 10,
        ao3Awarded: 5,
        decomposedTotal: 17,
        onFocusRatio: 1,
        wrongDirectionParagraphs: 0,
        developedFrameworkCount: 4,
        offFocusNote: "",
        ao3Level: "Level 2",
        ao3Rationale: "Strong contextual weighing",
      },
      rubric: null,
      comparativeMark: 17,
      blankSlate: null,
      judgeMark: 17,
      judgeAo: { ao1: 2, ao2: 10, ao3: 5 },
      maxMark: 20,
      split: { ao1_marks: 2, ao2_marks: 12, ao3_marks: 6 },
      fatalViolations: 0,
      moderateViolations: 0,
    });

    expect(result.winningLevel).toBe("L3");
    expect(result.totalMark).toBe(17);
    expect(result.needsHumanReview).toBe(false);
    expect(result.conformalInterval.low).toBeGreaterThanOrEqual(15);
    expect(result.conformalInterval.high).toBeLessThanOrEqual(19);
  });
});

describe("V9 Ultra Verified Full-Length Anchors, Archetypes & Credit Ledger", () => {
  it("filters out synthetic/unverified anchors and renders full-length Cambridge anchors without truncation", () => {
    const longEssay = "Economic transmission analysis. ".repeat(150);
    const anchors: Anchor[] = [
      {
        question: "Assess whether monetary policy is the best method to reduce inflation. [12]",
        essay_text: longEssay,
        mark: 11,
        max_mark: 12,
        band_label: "top",
        notes: "Official Cambridge ECR script",
      },
      {
        question: "Assess whether monetary policy is the best method to reduce inflation. [12]",
        essay_text: "Synthetic essay text ".repeat(30),
        mark: 10,
        max_mark: 12,
        band_label: "top",
        notes: "synthetic auto-generated script",
      },
    ];

    expect(isVerifiedCambridgeAnchor(anchors[0]!)).toBe(true);
    expect(isVerifiedCambridgeAnchor(anchors[1]!)).toBe(false);

    const block = buildAnchorBlock([anchors[0]!], anchors[0]!.question, 12, {
      limit: 3,
      fullLength: true,
    });
    expect(block).toContain(longEssay.trim());
    expect(block).not.toContain("[truncated]");
  });

  it("routes questions to exact Cambridge archetypes and sums paragraph credit ledger", () => {
    expect(
      classifyQuestionArchetype("Assess whether supply-side policy is the best method to cut inflation.", {
        ao1_marks: 2,
        ao2_marks: 6,
        ao3_marks: 4,
      }),
    ).toBe("best_method_comparison");

    expect(
      classifyQuestionArchetype("Explain how indirect taxes affect equilibrium price.", {
        ao1_marks: 2,
        ao2_marks: 6,
        ao3_marks: 0,
      }),
    ).toBe("explanatory_legacy");

    const ledger = sumParagraphLedger(
      [
        { index: 0, ao1Credit: 2, ao2Credit: 1, ao3Credit: 0, offFocusOrInverted: false, reason: "Defs" },
        { index: 1, ao1Credit: 0, ao2Credit: 2, ao3Credit: 1, offFocusOrInverted: false, reason: "Chain 1" },
        { index: 2, ao1Credit: 0, ao2Credit: 2, ao3Credit: 2, offFocusOrInverted: false, reason: "Chain 2 + Eval" },
      ],
      12,
      { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 },
    );
    expect(ledger.ao1).toBe(2);
    expect(ledger.ao2).toBe(5);
    expect(ledger.ao3).toBe(3);
    expect(ledger.total).toBe(10);
  });
});
