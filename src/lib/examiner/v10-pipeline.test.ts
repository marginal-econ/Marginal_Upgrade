import { describe, expect, it } from "vitest";

import { runNeuroSymbolicAudit } from "./causal-graph.server";
import { hasMajorDirectionalError, normaliseGrading } from "./types";
import { computeV10CalibratedMark } from "./v9-calibration.server";
import { analyzeEssayQuality, applyWritingQualityGuardrail } from "./writing-quality";

describe("Marginal Engine V10 — Guardrails, Neuro-Symbolic Audit & Calibration", () => {
  it("preserves mechanism_validation verbatim error quotes inside normaliseGrading", () => {
    const raw = {
      mechanism_validation: {
        core_mechanisms_sound: false,
        fatal_misconceptions_found: true,
        error_evidence_quotes: [
          "Higher interest rates depreciate the exchange rate and boost exports.",
        ],
      },
      ao_breakdown: {
        knowledge: { awarded: 1, out_of: 2, comment: "Basic definitions." },
        analysis: { awarded: 2, out_of: 6, comment: "Contains an exchange-rate sign flip." },
        evaluation: { awarded: 1, out_of: 4, comment: "Brief closing sentence." },
      },
      total_mark: 4,
      band: "Bottom Band",
      examiner_summary: "Contains a major directional error in monetary transmission.",
      strengths: ["Defines inflation accurately."],
      weaknesses: ["Inverts the interest rate to exchange rate transmission mechanism."],
      actionable_feedback: ["Show that higher interest rates cause hot money inflows and appreciation."],
      confidence: 0.9,
    };

    const g = normaliseGrading(
      raw,
      12,
      { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 },
      "Inflation is a sustained rise in the general price level. Higher interest rates depreciate the exchange rate and boost exports.",
      "Assess whether contractionary monetary policy is the best method to reduce inflation. [12]",
    );

    expect(g.mechanism_validation).toBeDefined();
    expect(g.mechanism_validation?.fatal_misconceptions_found).toBe(true);
    expect(g.mechanism_validation?.core_mechanisms_sound).toBe(false);
    expect(g.mechanism_validation?.error_evidence_quotes).toContain(
      "Higher interest rates depreciate the exchange rate and boost exports.",
    );
  });

  it("is negation-safe in hasMajorDirectionalError and writing-quality mechanics guardrail", () => {
    const cleanComment =
      "The script is completely free of inverted mechanisms, with no fundamental misconception and no directional error throughout.";
    expect(hasMajorDirectionalError(cleanComment)).toBe(false);

    const actualErrorComment =
      "The candidate commits a fundamental misconception by claiming higher interest rates cause currency depreciation.";
    expect(hasMajorDirectionalError(actualErrorComment)).toBe(true);

    const essay = [
      "A specific government subsidy is a financial grant paid per unit of output to producers to lower their costs of production and encourage supply. Consumer surplus is the difference between the maximum price consumers are willing to pay and the market price they actually pay, while producer surplus is the difference between the market price producers receive and the minimum price they are willing to accept to supply the good.",
      "When the government grants a per-unit subsidy on solar panels, firms' marginal cost of production falls by the vertical amount of the subsidy. Consequently, the market supply curve shifts downward and to the right from S1 to S2. At the original equilibrium price P1, an excess supply emerges, driving equilibrium price down from P1 to P2 while equilibrium quantity expands from Q1 to Q2 along the demand curve. Because consumers pay a lower price P2 and purchase more units Q2, consumer surplus expands substantially. Simultaneously, although market price drops to P2, producers receive P2 plus the per-unit subsidy, raising their effective price above P1 and expanding producer surplus as well.",
      "However, the exact division of surplus gains between consumers and producers depends critically on relative price elasticity of demand and supply. If demand for solar panels is relatively price inelastic, price falls sharply so consumers capture the greater share of the subsidy incidence; if demand is relatively price elastic, consumers capture a smaller price cut while producers retain a larger share of the subsidy benefit. On balance, both groups gain surplus, though the fiscal opportunity cost to taxpayers and elasticity conditions determine the overall net welfare impact in the long run.",
    ].join("\n\n");
    const question =
      "Explain how a government subsidy affects consumer and producer surplus. [8]";
    const split = { ao1_marks: 2, ao2_marks: 4, ao3_marks: 2 };
    const draft = normaliseGrading(
      {
        ao_breakdown: {
          knowledge: { awarded: 2, out_of: 2, comment: "Precise definitions with no fundamental misconception." },
          analysis: {
            awarded: 4,
            out_of: 4,
            comment: "Clear causal mechanism, free of inverted mechanisms and directional errors.",
          },
          evaluation: {
            awarded: 2,
            out_of: 2,
            comment: "Strong elasticity-conditioned evaluation that could be further enriched with empirical figures.",
          },
        },
        total_mark: 8,
        band: "Top Band",
        examiner_summary: "Accurate and rigorous answer with zero directional errors.",
        strengths: ["Clear supply shift and elasticity analysis."],
        weaknesses: ["Could be further supported with a numerical example."],
        actionable_feedback: ["Add a real-world country figure if time permits."],
        confidence: 0.94,
      },
      8,
      split,
      essay,
      question,
    );

    const quality = analyzeEssayQuality(essay, 8, split);
    const guarded = applyWritingQualityGuardrail(draft, quality, 8, split, essay, question);
    expect(guarded.total_mark).toBe(8);
    expect(guarded.ao_breakdown.evaluation.awarded).toBe(2);
  });

  it("detects new V10 deterministic Cambridge 9708 economic law inversions", () => {
    const flawedEssay =
      "In negative externalities of production, marginal private cost is greater than marginal social cost, causing overproduction. " +
      "Similarly, for demerit goods, marginal social benefit exceeds marginal private benefit. " +
      "Substitutes always have a negative cross elasticity of demand (XED). " +
      "Deflation means inflation is falling while the general price level is still rising. " +
      "Supply-side policies such as deregulation shift long-run aggregate supply to the left.";

    const dossier = runNeuroSymbolicAudit(
      flawedEssay,
      "Discuss the causes of market failure and policy responses. [20]",
    );
    const ids = dossier.violations.map((v) => v.ruleId);

    expect(ids).toContain("NEG_EXT_PROD_MSC_INVERTED");
    expect(ids).toContain("DEMERIT_MSB_MPB_INVERTED");
    expect(ids).toContain("XED_SUBSTITUTE_COMPLEMENT_INVERTED");
    expect(ids).toContain("DEFLATION_DISINFLATION_CONFLATION");
    expect(ids).toContain("SUPPLY_SIDE_LRAS_INVERTED");
  });

  it("calibrates 20m essays with credit ledger + anti-fluency while protecting unanimous Top-Band scripts", () => {
    const split = { ao1_marks: 2, ao2_marks: 12, ao3_marks: 6 };
    const topResult = computeV10CalibratedMark({
      prosecutorMark: 17,
      defenceMark: 18,
      prosecutorAo: { ao1: 2, ao2: 10, ao3: 5 },
      defenceAo: { ao1: 2, ao2: 11, ao3: 5 },
      extraPanelSignals: [
        { name: "g3", mark: 17, weight: 0.9, ao: { ao1: 2, ao2: 10, ao3: 5 } },
      ],
      decomposed: {
        ao1Awarded: 2,
        ao2Awarded: 9,
        ao3Awarded: 4,
        decomposedTotal: 15,
        onFocusRatio: 1,
        wrongDirectionParagraphs: 0,
        developedFrameworkCount: 4,
        offFocusNote: "",
        ao3Level: "Level 2",
        ao3Rationale: "Sustained weighing.",
      },
      rubric: {
        requiredComponentsCount: 4,
        coveredComponentsCount: 4,
        developedComponentsCount: 4,
        chainQuality: "developed_models",
        ao3Verdict: "prioritised_judgement",
        unreferencedDiagram: false,
        offFocusParagraphs: 0,
        rubricEstimatedMark: 18,
        rationale: "Full multi-model development.",
      },
      comparativeMark: 16,
      blankSlate: null,
      creditLedger: {
        entries: [],
        ledgerAo1: 2,
        ledgerAo2: 11,
        ledgerAo3: 5,
        ledgerTotal: 18,
        offFocusParagraphs: 0,
        developedParagraphs: 4,
        model: "test",
      },
      antiFluency: {
        strippedMark: 17,
        topBandJustified: true,
        missingCoreBarrier: "none",
        gapNote: "",
        model: "test",
      },
      judgeMark: 18,
      judgeAo: { ao1: 2, ao2: 11, ao3: 5 },
      maxMark: 20,
      split,
      fatalViolations: 0,
      moderateViolations: 0,
    });

    expect(topResult.winningLevel).toBe("L3");
    expect(topResult.totalMark).toBeGreaterThanOrEqual(17);
    expect(topResult.totalMark).toBeLessThanOrEqual(19);
  });
});
