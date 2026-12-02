import { describe, expect, it } from "vitest";
import {
  checkTariffMismatch,
  detectQuestionTariff,
  stripMarkTagsFromQuestion,
} from "./tariff-detector";

describe("Cambridge 9708 3-Layer Question Tariff Detector", () => {
  it("detects explicit [8], [12], and [20] mark tags with high confidence", () => {
    const q8 = detectQuestionTariff(
      "Explain how a subsidy affects equilibrium price and consider whether consumers always benefit more than producers. [8]",
    );
    expect(q8?.category).toBe("8_eval");
    expect(q8?.maxMark).toBe(8);
    expect(q8?.source).toBe("explicit_tag");

    const q8Legacy = detectQuestionTariff(
      "Explain, with the help of a diagram, the difference between demand-pull and cost-push inflation. [8]",
    );
    expect(q8Legacy?.category).toBe("8_legacy");
    expect(q8Legacy?.maxMark).toBe(8);

    const q12 = detectQuestionTariff(
      "Assess whether contractionary monetary policy is the best method to reduce inflation. (12 marks)",
    );
    expect(q12?.category).toBe("12");
    expect(q12?.maxMark).toBe(12);

    const q20 = detectQuestionTariff(
      "Evaluate whether a floating exchange rate is the best way to fix a current account deficit. [20]",
    );
    expect(q20?.category).toBe("20");
    expect(q20?.maxMark).toBe(20);
  });

  it("auto-detects untagged 'Explain ... and consider ...' prompts as 8_eval", () => {
    const res = detectQuestionTariff(
      "Explain the possible causes of frictional unemployment and technological unemployment and consider whether some element of frictional unemployment is inevitable in an economy.",
    );
    expect(res?.category).toBe("8_eval");
    expect(res?.maxMark).toBe(8);
    expect(res?.allowPre2023TwelveMark).toBe(true);

    const asRes = detectQuestionTariff(
      "Explain the functions of price in resource allocation and consider whether the price mechanism always allocates merit goods efficiently.",
    );
    expect(asRes?.category).toBe("8_eval");
    expect(asRes?.allowPre2023TwelveMark).toBe(false);
    expect(checkTariffMismatch("12", asRes)?.hasMismatch).toBe(true);
  });

  it("auto-detects untagged Assess (12m), Evaluate (20m), and pure Explain (8_legacy) prompts", () => {
    expect(
      detectQuestionTariff(
        "Assess whether an indirect tax is the most effective government policy to reduce the consumption of demerit goods.",
      )?.category,
    ).toBe("12");

    expect(
      detectQuestionTariff(
        "Evaluate whether a monopoly market structure is always less desirable for consumers than perfect competition.",
      )?.category,
    ).toBe("20");

    expect(
      detectQuestionTariff(
        "Explain the factors that determine the price elasticity of demand for a product.",
      )?.category,
    ).toBe("8_legacy");

    expect(stripMarkTagsFromQuestion("Assess fiscal policy. [12 marks]")).toBe("Assess fiscal policy.");
  });
});
