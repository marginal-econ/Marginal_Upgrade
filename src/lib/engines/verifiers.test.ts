import { describe, expect, it } from "vitest";

import {
  analyzeMathWorking,
  areExpressionsEquivalent,
  evaluateExpression,
  verifyDerivative,
} from "./math-verifier.server";
import {
  auditScienceResponseText,
  countSignificantFigures,
  verifyChemicalEquation,
} from "./science-verifier.server";

describe("Maths symbolic verifier", () => {
  it("evaluates algebraic & LaTeX expressions cleanly", () => {
    expect(evaluateExpression("2x^3 - 6x^2 + 5", { x: 2 })).toBe(-3);
    expect(evaluateExpression("\\frac{x^2 - 1}{x - 1}", { x: 4 })).toBe(5);
  });

  it("detects algebraic equivalence and catches sign/expansion slips", () => {
    expect(areExpressionsEquivalent("(x - 2)(x + 5)", "x^2 + 3x - 10").equivalent).toBe(true);
    expect(areExpressionsEquivalent("(x - 2)^2", "x^2 - 4").equivalent).toBe(false);
  });

  it("verifies derivatives via finite difference", () => {
    expect(verifyDerivative("2x^3 - 6x^2 + 5", "6x^2 - 12x").valid).toBe(true);
    expect(verifyDerivative("(3x - 5)^4", "4(3x - 5)^3").valid).toBe(false);
    expect(verifyDerivative("(3x - 5)^4", "12(3x - 5)^3").valid).toBe(true);
  });

  it("flags the exact broken step in multi-line student working", () => {
    const working = [
      "(x - 2)(x + 3) = x^2 + x - 6",
      "(x - 4)^2 = x^2 - 16",
    ].join("\n");
    const audit = analyzeMathWorking(working);
    expect(audit.checkedEquations).toBe(2);
    expect(audit.validEquations).toBe(1);
    expect(audit.brokenEquations).toHaveLength(1);
    expect(audit.brokenEquations[0]?.lineNumber).toBe(2);
  });
});

describe("Chemistry & Science deterministic verifier", () => {
  it("verifies balanced equations with state symbols and charges", () => {
    const ok = verifyChemicalEquation("CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)");
    expect(ok.balanced).toBe(true);
    expect(ok.chargeBalanced).toBe(true);

    const bad = verifyChemicalEquation("Fe^2+(aq) + Cl2(g) -> Fe^3+(aq) + 2Cl^-(aq)");
    expect(bad.balanced).toBe(false);
    expect(bad.chargeBalanced).toBe(false);
  });

  it("counts significant figures accurately", () => {
    expect(countSignificantFigures("0.0200")).toBe(3);
    expect(countSignificantFigures("1050")).toBe(3);
    expect(countSignificantFigures("-1.05e3")).toBe(3);
  });

  it("audits chemical equations embedded in multi-line answers", () => {
    const audit = auditScienceResponseText(
      "Step 1: C2H5OH(l) + 3O2(g) -> 2CO2(g) + 3H2O(l)\nTherefore n = 0.0200 mol.",
    );
    expect(audit.equationsFound).toBe(1);
    expect(audit.unbalancedEquations).toHaveLength(0);
  });
});
