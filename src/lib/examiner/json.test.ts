import { describe, it, expect } from "vitest";
import { extractFirstJsonObject } from "./json";

describe("extractFirstJsonObject", () => {
  it("parses pure JSON directly", () => {
    const raw = '{"total_mark": 2, "confidence": 0.95}';
    expect(extractFirstJsonObject(raw)).toEqual({ total_mark: 2, confidence: 0.95 });
  });

  it("extracts JSON surrounded by markdown fences", () => {
    const raw = 'Here is the response:\n```json\n{"status": "ok", "items": [1, 2]}\n```\nDone.';
    expect(extractFirstJsonObject(raw)).toEqual({ status: "ok", items: [1, 2] });
  });

  it("extracts JSON surrounded by conversational prose", () => {
    const raw = 'Certainly! The evaluation is:\n{"issues": [{"original": "bad"}]}\nHope that helps!';
    expect(extractFirstJsonObject(raw)).toEqual({ issues: [{ original: "bad" }] });
  });

  it("recovers truncated JSON when string was cut off mid-sentence", () => {
    const truncated = '{"issues": [{"original": "demerit goods", "explanation": "In Cambridge 9708';
    const parsed = extractFirstJsonObject(truncated);
    expect(parsed).toBeDefined();
    expect(Array.isArray(parsed.issues)).toBe(true);
    expect((parsed.issues as any)[0].original).toBe("demerit goods");
  });

  it("recovers truncated JSON when array was cut off after a comma", () => {
    const truncated = '{"issues": [{"original": "demerit goods"}], "classifications": [';
    const parsed = extractFirstJsonObject(truncated);
    expect(parsed).toBeDefined();
    expect(parsed.issues).toEqual([{ original: "demerit goods" }]);
  });

  it("recovers root object from real-world candidate truncated response", () => {
    const truncated = `{
  "issues": [
    {
      "sentence_index": 2,
      "original": "demerit goods",
      "suggestion": "Demerit goods",
      "category": "grammar",
      "severity": "low",
      "explanation": "Sentences should begin with a capital letter.",
      "evidence": "Standard academic writing conventions.",
      "confidence": 0.98
    },
    {
      "sentence_index": 2,
      "original": "because consumers are not aware of its negative externalities due to information failure.",
      "suggestion": "because consumers underestimate the private harm to themselves due to information failure, and their consumption generates negative externalities.",
      "category": "economics_accuracy",
      "severity": "medium",
      "explanation": "In Cambridge 9708 Economics,`;
    const parsed = extractFirstJsonObject(truncated);
    expect(parsed).toBeDefined();
    expect(Array.isArray(parsed.issues)).toBe(true);
    expect((parsed.issues as any).length).toBeGreaterThanOrEqual(1);
    expect((parsed.issues as any)[0].original).toBe("demerit goods");
  });

  it("strips DeepSeek-R1 <think> tags before extracting JSON", () => {
    const raw = `<think>
I need to evaluate this essay. Let's think about {knowledge, analysis, evaluation}.
The candidate scored well on AO1.
</think>
{"total_mark": 11, "band": "top", "confidence": 0.9}`;
    expect(extractFirstJsonObject(raw)).toEqual({ total_mark: 11, band: "top", confidence: 0.9 });
  });

  it("prioritizes Cambridge schema root object over preamble metadata JSON", () => {
    const raw = `Examiner Note: {"status": "ok"}\n\n{"total_mark": 10, "ao_breakdown": {}}`;
    const parsed = extractFirstJsonObject(raw);
    expect(parsed.total_mark).toBe(10);
  });

  it("throws on completely non-JSON content", () => {
    expect(() => extractFirstJsonObject("Just some text without any JSON at all")).toThrow(
      "The examiner returned a response that could not be read as valid JSON.",
    );
  });

  it("strips conflicting score fractions from comments and explanations", async () => {
    const { stripScoreFractionsFromText } = await import("./types");

    // The exact string from the user's screenshot
    const text1 = "The missing intermediate steps (e.g., multiplier effect, transmission to AD) restrict the mark to Level 2 (3/4).";
    expect(stripScoreFractionsFromText(text1)).toBe(
      "The missing intermediate steps (e.g., multiplier effect, transmission to AD) restrict the mark to Level 2.",
    );

    // The other exact string from the user's screenshot
    const text2 = "Since the question is purely descriptive, the absence of evaluation is not penalized beyond the standard AO3 expectation. The single mark is awarded for the direct, accurate response to the question without errors.";
    expect(stripScoreFractionsFromText(text2)).toBe(
      "Since the question is purely descriptive, the absence of evaluation is not penalized beyond the standard AO3 expectation. Credit is awarded for the direct, accurate response to the question without errors.",
    );

    // Score fractions like (1/4), (0/2), (2/2)
    expect(stripScoreFractionsFromText("Analysis is sound (3/4) but could be deeper.")).toBe(
      "Analysis is sound but could be deeper.",
    );
  });

  it("normalises legacy 8-mark question with 0 evaluation marks and no evaluation penalty", async () => {
    const { normaliseGrading } = await import("./types");
    const raw = {
      total_mark: 6,
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate definitions." },
        analysis: { awarded: 4, out_of: 4, comment: "Developed mechanism restrict the mark to Level 2 (3/4)." },
        evaluation: { awarded: 1, out_of: 2, comment: "The single mark is awarded for accurate response." },
      },
      missing_elements: {
        definitions: [],
        analysis: [],
        evaluation: ["Needs evaluation of alternatives"],
      },
      weaknesses: ["Missing evaluation weakens the overall conclusion."],
    };

    const split = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 0 };
    const result = normaliseGrading(raw, 8, split);

    expect(result.ao_breakdown.evaluation.out_of).toBe(0);
    expect(result.ao_breakdown.evaluation.awarded).toBe(0);
    expect(result.ao_breakdown.evaluation.comment).toContain("Evaluation is not required");
    expect(result.missing_elements.evaluation).toEqual([]);
    // Comments must have score fractions stripped
    expect(result.ao_breakdown.analysis.comment).not.toContain("(3/4)");
    // Weaknesses mentioning missing evaluation must be filtered out for non-evaluative essays
    expect(result.weaknesses.some((w) => w.toLowerCase().includes("missing evaluation"))).toBe(false);
  });
  it("normalises 8-mark evaluative essay, stripping false 'not required' claims and crediting conclusion", async () => {
    const { normaliseGrading } = await import("./types");
    const raw = {
      total_mark: 6,
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate definitions of public goods and merit goods." },
        analysis: { awarded: 4, out_of: 4, comment: "Clear analysis of non-rivalry, non-excludability, and positive externalities." },
        evaluation: {
          awarded: 0,
          out_of: 2,
          comment: "Evaluation is not required for this question as it is a non-evaluative 'Explain' question. However, the candidate does not directly address the evaluative component of the question ('consider whether healthcare should be classified as a public good or a merit good'). The conclusion merely restates the classification without weighing the arguments or considering alternative perspectives.",
        },
      },
      missing_elements: {
        definitions: [],
        analysis: [],
        evaluation: ["Deeper comparative evaluation"],
      },
      weaknesses: [
        "The response lacks a structured evaluative paragraph, although this is not required for this question type.",
      ],
      examiner_summary: "The essay demonstrates strong knowledge and analysis, although this is not required for this question type.",
    };

    const split = { ao1_marks: 2, ao2_marks: 4, ao3_marks: 2 };
    const result = normaliseGrading(raw, 8, split);

    // AO3 is out of 2 marks
    expect(result.ao_breakdown.evaluation.out_of).toBe(2);
    // Because a conclusion / classification was present and acknowledged alongside developed knowledge (2/2) and analysis (4/4),
    // the toned-down 8-mark standard awards full Level 2 evaluation (2/2)
    expect(result.ao_breakdown.evaluation.awarded).toBe(2);
    // The false claim that evaluation is not required must be stripped
    expect(result.ao_breakdown.evaluation.comment).not.toContain("Evaluation is not required for this question as it is a non-evaluative");
    expect(result.ao_breakdown.evaluation.comment).not.toContain("although this is not required");
    // Weaknesses and summary must not contain contradictory claims
    expect(result.weaknesses.some((w) => w.includes("although this is not required"))).toBe(false);
    expect(result.examiner_summary).not.toContain("although this is not required");
    // Total mark must exactly equal AO1 + AO2 + AO3: 2 + 4 + 2 = 8 (8/8 Top Band)
    expect(result.total_mark).toBe(8);
    expect(result.band).toBe("Top Band");
    expect(result.ao_breakdown.knowledge.awarded + result.ao_breakdown.analysis.awarded + result.ao_breakdown.evaluation.awarded).toBe(result.total_mark);
  });

  it("sanitizes A-Level concepts and definitional pedantry out of AS Level (8m & 12m) examiner reports", async () => {
    const { normaliseGrading, sanitizeAsLevelText } = await import("./types");

    // 1. Direct test of sanitizeAsLevelText
    const hallucinatedSummary =
      "The student also incorrectly states 'Scarcity takes place when the resources are limited but the wants are unlimited'—this is a tautology and does not fully capture the economic concept of opportunity cost (the next best alternative forgone). The phrase 'limited resources' is vague and does not explicitly reference the fundamental economic problem of finite resources (as per [S1] and [S6]). Missing critical economic mechanisms like marginal utility, diminishing returns, or resource allocation trade-offs.";

    const sanitizedSummary = sanitizeAsLevelText(hallucinatedSummary);
    expect(sanitizedSummary).not.toContain("this is a tautology");
    expect(sanitizedSummary).not.toContain("incorrectly states 'Scarcity takes place");
    expect(sanitizedSummary).not.toContain("marginal utility");
    expect(sanitizedSummary).not.toContain("diminishing returns");

    // 2. Normalisation of 8-mark essay containing A-Level concepts and definitional hallucinations
    const raw8 = {
      total_mark: 3,
      ao_breakdown: {
        knowledge: {
          awarded: 1,
          out_of: 2,
          comment:
            "The student also incorrectly states 'Scarcity takes place when the resources are limited but the wants are unlimited'—this is a tautology and does not fully capture the economic concept of opportunity cost (the next best alternative forgone).",
        },
        analysis: {
          awarded: 2,
          out_of: 6,
          comment:
            "The analysis is descriptive rather than analytical. Missing critical economic mechanisms like marginal utility, diminishing returns, or resource allocation trade-offs.",
        },
        evaluation: {
          awarded: 0,
          out_of: 0,
          comment: "Evaluation is not required for this question.",
        },
      },
      examiner_summary:
        "The response is missing key economic mechanisms such as opportunity cost, marginal utility, or resource allocation trade-offs.",
      weaknesses: [
        "The definition of scarcity is vague and colloquial ('resources are limited but wants are unlimited') and does not explicitly reference opportunity cost or the fundamental economic problem (as required by [S3] and [S6]).",
        "The analysis is descriptive rather than analytical, missing critical economic mechanisms like marginal utility, diminishing returns, or resource allocation trade-offs.",
      ],
      missing_elements: {
        definitions: [
          "Explanation of how unlimited wants are economically defined (e.g., through marginal utility theory or diminishing returns).",
        ],
        analysis: [
          "A step-by-step explanation of how high income levels in rich countries lead to persistent scarcity (e.g., through increased marginal wants, diminishing returns, or resource allocation trade-offs).",
        ],
        evaluation: [],
        examples: ["Real world example in rich country."],
        diagrams: [],
      },
      actionable_feedback: [
        "Revise your definition of scarcity and integrate resource constraints without relying on diminishing returns.",
      ],
      suggested_resources: ["Cambridge 9708 Chapter 1: Scarcity, choice"],
      suggested_practice: ["Practice scarcity questions"],
    };

    const split8 = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 0 };
    const result8 = normaliseGrading(raw8, 8, split8);

    // Verify all A-level topics are purged
    expect(result8.examiner_summary).not.toContain("marginal utility");
    expect(result8.examiner_summary).not.toContain("diminishing returns");
    expect(result8.weaknesses.some((w) => /marginal utility|diminishing returns/i.test(w))).toBe(false);
    expect(result8.weaknesses.some((w) => /vague and colloquial/i.test(w))).toBe(false);
    expect(result8.missing_elements.definitions.some((d) => /marginal utility|diminishing returns/i.test(d))).toBe(false);
    expect(result8.missing_elements.analysis.some((a) => /marginal utility|diminishing returns/i.test(a))).toBe(false);
    expect(result8.ao_breakdown.knowledge.comment).not.toContain("this is a tautology");
    expect(result8.ao_breakdown.analysis.comment).not.toContain("marginal utility");

    // 3. For 20-mark A Level essays, A-Level terms are legitimately preserved
    const raw20 = {
      total_mark: 16,
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Sound knowledge of utility theory." },
        analysis: { awarded: 9, out_of: 12, comment: "Detailed explanation using diminishing returns and marginal utility." },
        evaluation: { awarded: 5, out_of: 6, comment: "Thorough evaluation." },
      },
      examiner_summary: "Strong essay analyzing oligopoly and dynamic efficiency.",
      weaknesses: ["Could deepen the analysis of marginal utility."],
      missing_elements: {
        definitions: ["Equi-marginal principle"],
        analysis: ["Diminishing returns mechanism"],
        evaluation: [],
        examples: [],
        diagrams: [],
      },
    };
    const split20 = { ao1_marks: 2, ao2_marks: 12, ao3_marks: 6 };
    const result20 = normaliseGrading(raw20, 20, split20);
    expect(result20.examiner_summary).toContain("oligopoly");
    expect(result20.ao_breakdown.analysis.comment).toContain("diminishing returns");
  });

  it("strips all internal knowledge base chunk markers [S#] and (S#) from student feedback", async () => {
    const { stripInternalSnippetCitations } = await import("./types");

    expect(
      stripInternalSnippetCitations(
        "explicitly reference the fundamental economic problem of finite resources (as per [S1] and [S6]).",
      ),
    ).toBe("explicitly reference the fundamental economic problem of finite resources.");

    expect(
      stripInternalSnippetCitations(
        "structured paragraphing, which is a core requirement for Cambridge essays (see [S2], [S4]).",
      ),
    ).toBe("structured paragraphing, which is a core requirement for Cambridge essays.");

    expect(
      stripInternalSnippetCitations(
        "foundational economic concept (S1, S3).",
      ),
    ).toBe("foundational economic concept.");

    expect(
      stripInternalSnippetCitations(
        "opportunity cost (S6), which are core to answering the question.",
      ),
    ).toBe("opportunity cost, which are core to answering the question.");

    expect(
      stripInternalSnippetCitations(
        "Chapter 1: Scarcity, Choice, and Opportunity Cost ([S1], [S3], [S6]) — Focus on syllabus definitions.",
      ),
    ).toBe("Chapter 1: Scarcity, Choice, and Opportunity Cost — Focus on syllabus definitions.");

    expect(
      stripInternalSnippetCitations(
        "Chapter 5: Production Possibility Curves ([S7], [S8]) — Use PPC diagrams to illustrate.",
      ),
    ).toBe("Chapter 5: Production Possibility Curves — Use PPC diagrams to illustrate.");
  });

  it("deduplicates semantically repetitive feedback points using Jaccard similarity", async () => {
    const { deduplicateFeedbackPoints } = await import("./types");

    const repetitiveWeaknesses = [
      "The definition of scarcity is vague and lacks syllabus precision. The student does not explicitly reference the fundamental economic problem or opportunity cost, which are core to answering the question.",
      "The analysis is descriptive rather than analytical. The student does not explain how or why high income leads to persistent scarcity, missing critical economic mechanisms like resource allocation trade-offs.",
      "The essay lacks structured paragraphing and coherent prose, which is a requirement for Cambridge essays. The response reads more like a list of observations than a developed economic argument.",
      "The definition of scarcity is vague and colloquial ('resources are limited but wants are unlimited') and does not explicitly reference opportunity cost or the fundamental economic problem.",
    ];

    const deduped = deduplicateFeedbackPoints(repetitiveWeaknesses, 4);
    // Point 4 is semantically identical to point 1 and must be pruned
    expect(deduped.length).toBe(3);
    expect(deduped[0]).toContain("The definition of scarcity is vague and lacks syllabus precision");
    expect(deduped[1]).toContain("The analysis is descriptive rather than analytical");
    expect(deduped[2]).toContain("The essay lacks structured paragraphing");

    const repetitiveStrengths = [
      "The student correctly identifies the core idea of scarcity as the mismatch between unlimited wants and limited resources, which is the foundational concept for the question.",
      "The essay acknowledges that income levels and cultural factors influence wants, which is a relevant observation.",
      "The student attempts to link high income to unlimited wants, which is a starting point for discussing why scarcity persists.",
      "The student correctly identifies that scarcity arises from the gap between limited resources and unlimited wants, which is a foundational economic concept.",
    ];

    const dedupedStrengths = deduplicateFeedbackPoints(repetitiveStrengths, 4);
    expect(dedupedStrengths.length).toBe(3);
  });

  it("verifies quotes against student essay and unwraps hallucinated/phantom quotations", async () => {
    const { verifyVerbatimQuotes } = await import("./types");

    const essay =
      "ScArcity tAkes plAce when The resources Are limited But The wAnts Are unlimited. Rich countries usuAlly HAve high Income per An IndividuAl or household. When There is A high Income Level The wAnts of A person Are expensive or unlimited. This forces The government to produce goods rigorously With The use of resources And oTher fActors of production.";

    // Genuine quote: exists verbatim in the student essay
    const realQuote = "The candidate correctly states 'The resources Are limited But The wAnts Are unlimited' in their opening.";
    expect(verifyVerbatimQuotes(realQuote, essay)).toBe(realQuote);

    // Phantom quote: AI fabricated words and wrapped in quotes that do not exist in the essay
    const phantomQuote = "The candidate's phrasing ('high income level leads to unlimited wants') is colloquial.";
    const unwrapped = verifyVerbatimQuotes(phantomQuote, essay);
    expect(unwrapped).not.toContain("'high income level leads to unlimited wants'");
    expect(unwrapped).toContain("high income level leads to unlimited wants");
  });

  it("purges contradictions between strengths and weaknesses / missing elements", async () => {
    const { purgeContradictions } = await import("./types");

    const contradictoryGrading: any = {
      total_mark: 7,
      max_mark: 8,
      band: "Top Band",
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate definitions." },
        analysis: { awarded: 3, out_of: 4, comment: "Sound mechanisms." },
        evaluation: { awarded: 2, out_of: 2, comment: "Sound conclusion." },
      },
      examiner_summary: "Good essay.",
      strengths: [
        "The candidate provides a good real-world example of healthcare in the UK.",
        "Accurately defines the core concepts.",
      ],
      weaknesses: [
        "The essay lacks real-world examples to support the theoretical points.",
        "Analysis could be developed further with intermediate steps.",
      ],
      missing_elements: {
        definitions: ["Opportunity cost"],
        analysis: [],
        evaluation: [],
        examples: ["Real-world application in healthcare"],
        diagrams: [],
      },
      actionable_feedback: ["Extend transmission links."],
      suggested_resources: [],
      suggested_practice: [],
    };

    const resolved = purgeContradictions(contradictoryGrading);

    // Contradictory weakness claiming examples are lacking must be pruned because strengths praised UK healthcare example
    expect(resolved.weaknesses.some((w) => w.toLowerCase().includes("lacks real-world examples"))).toBe(false);
    // Non-contradictory weakness must remain
    expect(resolved.weaknesses.some((w) => w.toLowerCase().includes("intermediate steps"))).toBe(true);
    // Missing examples list must be cleared
    expect(resolved.missing_elements.examples).toEqual([]);
  });

  it("selects at most 2 calibration anchors even when database contains 18", async () => {
    const { selectBestAnchors } = await import("./calibration.server");

    // Mock 18 database anchors
    const mockAnchors: any[] = Array.from({ length: 18 }, (_, i) => ({
      question: `Question ${i + 1}: Discuss the economic effects of fiscal policy and taxation`,
      essay_text: `Essay ${i + 1} content...`,
      mark: 10,
      max_mark: 12,
      band_label: i % 2 === 0 ? "top" : "sound",
      notes: null,
    }));

    const selected = selectBestAnchors(mockAnchors, "Explain how indirect taxes affect market equilibrium", 12, 2);
    expect(selected.length).toBeLessThanOrEqual(2);
    expect(selected.length).toBeGreaterThanOrEqual(1);
    expect(selected.length).not.toBe(18);
  });

  it("normaliseGrading generates topic-specific Cambridge chapters instead of generic placeholders", async () => {
    const { normaliseGrading } = await import("./types");
    const split = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 };

    // Case 1: Elasticity essay with empty or generic resources
    const elasticityRaw: any = {
      total_mark: 10,
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate XED definition" },
        analysis: { awarded: 5, out_of: 6, comment: "Sound substitutes and complements analysis" },
        evaluation: { awarded: 3, out_of: 4, comment: "Evaluates pricing decisions" },
      },
      examiner_summary: "The candidate provides a detailed discussion of cross elasticity of demand (XED) and pricing strategy.",
      strengths: ["Clear calculation of XED."],
      weaknesses: ["Minor slip in discussion."],
      suggested_resources: [
        "Cambridge 9708 Economics Coursebook — Relevant Chapter on Core Theory & Policy Instruments"
      ],
      suggested_practice: [
        "Construct a step-by-step transmission mechanism connecting policy implementation to consumer and producer surplus changes."
      ],
    };

    const result = normaliseGrading(elasticityRaw, 12, split, "Cross elasticity of demand XED explains close substitutes and complementary goods.");

    // Must NOT contain generic placeholder
    expect(result.suggested_resources.some((r) => r.includes("Relevant Chapter"))).toBe(false);
    // Must contain specific Chapter 8 or 9 for elasticity
    expect(result.suggested_resources.some((r) => r.includes("Price elasticity") || r.includes("cross elasticities"))).toBe(true);

    // Practice must NOT contain policy surplus drift
    expect(result.suggested_practice.some((p) => p.includes("consumer and producer surplus"))).toBe(false);
    // Practice must stay strictly on elasticity/pricing
    expect(result.suggested_practice.some((p) => /elasticity|pricing|substitute|xed/i.test(p))).toBe(true);
  });

  it("purges contradictory claims of sound AO3 evaluation when AO3 is 0", async () => {
    const { normaliseGrading } = await import("./types");
    const split = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 };

    const rawWithZeroAo3: any = {
      total_mark: 6,
      ao_breakdown: {
        knowledge: {
          awarded: 2,
          out_of: 2,
          comment: "Good knowledge."
        },
        analysis: {
          awarded: 4,
          out_of: 6,
          comment: "Sound analysis."
        },
        evaluation: {
          awarded: 0,
          out_of: 4,
          comment: "No evaluation provided."
        },
      },
      examiner_summary: "The candidate demonstrates sound economic understanding across AO1 Knowledge, AO2 Analysis, and AO3 Evaluation.",
      strengths: [
        "Presents balanced perspectives addressing multiple dimensions of the prompt.",
        "Accurate economic terminology."
      ],
      weaknesses: [
        "No evaluation present."
      ],
    };

    const result = normaliseGrading(rawWithZeroAo3, 12, split, "Essay text...");

    // AO3 must remain 0
    expect(result.ao_breakdown.evaluation.awarded).toBe(0);

    // Examiner summary must NOT claim sound AO3 Evaluation when AO3 is 0
    expect(result.examiner_summary).not.toContain("AO1 Knowledge, AO2 Analysis, and AO3 Evaluation");

    // Strengths must NOT praise balanced perspectives when AO3 is 0
    expect(result.strengths.some((s) => s.includes("balanced perspectives"))).toBe(false);
  });

  it("does not clamp or affect high mark top band essays", async () => {
    const { normaliseGrading } = await import("./types");
    const split = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 };

    const topRaw: any = {
      total_mark: 12,
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Precise definitions." },
        analysis: { awarded: 6, out_of: 6, comment: "Exemplary multi-step causal chains." },
        evaluation: { awarded: 4, out_of: 4, comment: "Substantiated contextual weighing." },
      },
      examiner_summary: "Outstanding Cambridge performance demonstrating deep understanding.",
      strengths: ["Flawless analysis.", "Balanced evaluation."],
      weaknesses: ["Minor polish."],
    };

    const result = normaliseGrading(topRaw, 12, split, "High quality essay text...");
    expect(result.total_mark).toBe(12);
    expect(result.band).toBe("Top Band");
    expect(result.ao_breakdown.knowledge.awarded).toBe(2);
    expect(result.ao_breakdown.analysis.awarded).toBe(6);
    expect(result.ao_breakdown.evaluation.awarded).toBe(4);
  });

  it("does not penalize or clamp well-drafted 8-mark XED essays containing 'no inverted mechanisms' praise", async () => {
    const { normaliseGrading } = await import("./types");
    const { applyWritingQualityGuardrail, analyzeEssayQuality } = await import("./writing-quality.server");
    const split = { ao1_marks: 2, ao2_marks: 4, ao3_marks: 2 };

    const xedCandidateReport: any = {
      total_mark: 8,
      band: "Top Band",
      ao_breakdown: {
        knowledge: {
          awarded: 2,
          out_of: 2,
          comment: "The candidate provides a clear and accurate definition of cross elasticity of demand (XED), correctly distinguishing between positive values (substitute goods) and negative values (complementary goods). The definitions align perfectly with the syllabus requirements."
        },
        analysis: {
          awarded: 4,
          out_of: 4,
          comment: "The candidate demonstrates a strong understanding of the three key factors affecting XED: closeness of substitutes, brand loyalty, and time period. Each factor is logically explained with relevant examples (e.g., Netflix vs. Prime for substitutes, brand loyalty reducing responsiveness). The diagram is correctly applied to illustrate XED > 0 for substitutes, reinforcing the analysis. The causal chains are complete and coherent, with no inverted mechanisms or reversed curve shifts."
        },
        evaluation: {
          awarded: 2,
          out_of: 2,
          comment: "The candidate discusses the usefulness of XED for firms (e.g., pricing strategies, merger due diligence) and its limitations (temporal validity, reliance on exogenous data). The conclusion reaches a reasoned judgement directly addressing the evaluative demand."
        }
      },
      examiner_summary: "This is a well-structured response that thoroughly addresses the question’s two parts: factors affecting XED and its usefulness to firms. The candidate demonstrates excellent knowledge and analysis, with clear definitions, well-explained factors, and a relevant diagram.",
      strengths: [
        "The candidate provides a syllabus-accurate definition of XED, correctly distinguishing between substitute goods (XED > 0) and complementary goods (XED < 0).",
        "The analysis of the three key factors affecting XED is thorough and logically structured, supported by relevant examples.",
        "The diagram is correctly applied to illustrate XED > 0 for substitutes, reinforcing the written analysis."
      ],
      weaknesses: [
        "Minor refinement: To elevate evaluation further in extended essays, explicit weighing of short-run versus long-run manipulability can be integrated."
      ]
    };

    const essay498Words = "Cross elasticity of demand (XED) measures the responsiveness of the quantity demanded of Good A to a change in the price of Good B (%ΔQd of A / %ΔP of B). When goods are substitutes, XED is positive (XED > 0), meaning an increase in the price of one good leads to higher demand for the alternative. For complementary goods, XED is negative (XED < 0).\n\nThe magnitude of XED depends primarily on three factors. First, the closeness of substitutes determines consumer responsiveness; very close substitutes exhibit high cross elasticity because consumers easily switch if prices vary (for example, Netflix and Amazon Prime). Second, brand loyalty and switching costs reduce responsiveness; strong brand allegiance shields a firm from rival price changes. Third, the time period under consideration affects elasticity, as consumers require time to identify alternative suppliers and alter purchasing habits. The attached diagram illustrates a positive relationship between the price of Good B and the quantity demanded of Good A for close substitutes.\n\nIn assessing the usefulness of XED for firms, knowledge of cross elasticity is valuable when devising competitive pricing strategies. If a firm operates in a market with high positive XED, raising prices without competitor alignment risks severe demand loss. In addition, XED informs merger and acquisition due diligence by revealing market concentration and substitution risk under competition law.\n\nHowever, the usefulness of XED is subject to significant practical constraints. Primarily, XED calculations rely on exogenous competitor data and historical market surveys, which suffer from temporal invalidity during economic volatility. Furthermore, price elasticity of demand (PED) may be more directly actionable for short-term revenue management because own-price adjustments are entirely within the firm's administrative control. In conclusion, while XED is a crucial diagnostic indicator for strategic market positioning, firms must synthesize it with PED and broader qualitative insights rather than relying solely upon static cross-elasticity figures.";

    const normalized = normaliseGrading(xedCandidateReport, 8, split, essay498Words);
    const quality = analyzeEssayQuality(essay498Words, 8, split);
    const finalResult = applyWritingQualityGuardrail(normalized, quality, 8, split, essay498Words);

    // MUST NOT be slashed to 3/8 Grade E!
    expect(finalResult.ao_breakdown.knowledge.awarded).toBe(2);
    expect(finalResult.ao_breakdown.analysis.awarded).toBe(4);
    expect(finalResult.ao_breakdown.evaluation.awarded).toBeGreaterThanOrEqual(1);
    expect(finalResult.total_mark).toBeGreaterThanOrEqual(7);
    expect(finalResult.band).toBe("Top Band");
  });

  it("does not clamp or affect legitimate middle-performing essays (e.g. 6/8 and 8/12)", async () => {
    const { normaliseGrading } = await import("./types");
    const { applyWritingQualityGuardrail, analyzeEssayQuality } = await import("./writing-quality.server");

    // 1. Middle-performing 8m essay (6/8)
    const split8 = { ao1_marks: 2, ao2_marks: 4, ao3_marks: 2 };
    const mid8Raw: any = {
      total_mark: 6,
      band: "Upper Middle Band",
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate definitions of exchange rate depreciation." },
        analysis: { awarded: 3, out_of: 4, comment: "Sound analysis of export price changes and current account adjustments." },
        evaluation: { awarded: 1, out_of: 2, comment: "Evaluates short-run inelasticity and time lags." },
      },
      examiner_summary: "Sound Upper Middle Band essay.",
      strengths: ["Clear analysis of depreciation.", "Sound knowledge."],
      weaknesses: ["Deepen discussion of long-run Marshall-Lerner conditions."],
    };
    const essay8 = `An exchange rate is the price of one currency in terms of another currency. A depreciation occurs when the value of a currency falls under a floating exchange rate system due to market forces of demand and supply. The current account of the balance of payments records trade in goods, trade in services, primary income, and secondary transfers.

When a currency depreciates, domestic exports become cheaper when converted into foreign currencies, which leads to an expansion in foreign demand for exports and increases total export revenue, assuming demand is price elastic. Simultaneously, foreign imports become more expensive in terms of the domestic currency, which encourages domestic households and firms to switch expenditure away from foreign imports towards locally produced import substitutes. Consequently, the volume of imports contracts, reducing total import spending and improving the trade balance.

However, a currency depreciation might not always improve the current account balance. In the short run, the Marshall-Lerner condition may not be satisfied if the sum of price elasticities of demand for exports and imports is less than one (|PEDx + PEDm| < 1). This is especially true for countries that depend on imports of essential raw materials, crude oil, and specialized capital equipment, where demand is price inelastic. In such cases, total import expenditure will initially rise before consumers and firms can adjust, causing the current account deficit to deteriorate before it improves—a phenomenon known as the J-curve effect.

In conclusion, while a depreciating exchange rate usually improves the current account balance in the long run, its success is not guaranteed because it depends crucially on trade price elasticities, the absence of retaliatory foreign tariffs, and domestic spare capacity.`;
    const norm8 = normaliseGrading(mid8Raw, 8, split8, essay8);
    const qual8 = analyzeEssayQuality(essay8, 8, split8);
    const res8 = applyWritingQualityGuardrail(norm8, qual8, 8, split8, essay8);

    expect(res8.total_mark).toBe(6);
    expect(res8.band).toBe("Upper Middle Band");

    // 2. Middle-performing 12m essay (8/12)
    const split12 = { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 };
    const mid12Raw: any = {
      total_mark: 8,
      band: "Upper Middle Band",
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Accurate definitions of infrastructure and economic growth." },
        analysis: { awarded: 4, out_of: 6, comment: "Sound causal transmission from capital spending to AD and LRAS." },
        evaluation: { awarded: 2, out_of: 4, comment: "Evaluates time lags and opportunity costs of government debt." },
      },
      examiner_summary: "Competent Upper Middle Band response.",
      strengths: ["Sound transmission mechanisms.", "Relevant policy comparison."],
      weaknesses: ["Further prioritize criteria in the conclusion."],
    };
    const essay12 = `Government spending (G) is a major autonomous component of aggregate demand (AD), which consists of C + I + G + (X - M). Economic growth refers to an increase in a country's productive potential and real gross domestic product (GDP) over time, which can be categorized into short-run actual growth and long-run potential growth.

Infrastructure spending by the government on major capital projects—such as high-speed rail networks, modern container ports, telecommunications, and highway expansion—can stimulate economic growth through both demand-side and supply-side channels. In the short run, the initial capital expenditure acts as an injection into the circular flow of income, directly increasing aggregate demand from AD1 to AD2. Through the Keynesian multiplier effect, this initial expenditure creates employment for construction workers, engineers, and suppliers, who subsequently spend their wages in the wider economy, generating secondary rounds of consumption and driving actual real output growth.

In the long run, completed infrastructure projects enhance the productive capacity and efficiency of the entire economy. Modern transport networks reduce freight times, lower business logistics costs, and improve geographical labour mobility. These supply-side improvements lower average costs of production across industrial sectors, shifting the Long-Run Aggregate Supply (LRAS) curve outward to the right. This allows the economy to achieve higher sustainable real GDP growth without triggering demand-pull inflationary pressures.

However, infrastructure expenditure may not be the most effective way to stimulate growth under all macroeconomic conditions. Firstly, infrastructure projects suffer from substantial implementation time lags; planning approvals, environmental assessments, and construction often take years, meaning they cannot quickly alleviate a short-term recession. Secondly, financing large-scale capital projects requires substantial government borrowing, which can expand the fiscal deficit and cause financial crowding out of private sector investment.

In conclusion, while infrastructure expenditure is exceptionally effective in driving long-run supply-side productive capacity and potential growth, it is not the most effective tool for counteracting short-term cyclical downturns due to protracted time lags.`;
    const norm12 = normaliseGrading(mid12Raw, 12, split12, essay12);
    const qual12 = analyzeEssayQuality(essay12, 12, split12);
    const res12 = applyWritingQualityGuardrail(norm12, qual12, 12, split12, essay12);

    expect(res12.total_mark).toBe(8);
    expect(res12.band).toBe("Upper Middle Band");
  });

  it("sanitizes 20-mark essay feedback to ensure Chapter 7 is labelled as A Level Economic Efficiency and Paper 21 maps to Paper 41", async () => {
    const { sanitizeALevelFeedbackText, normaliseGrading } = await import("./types");

    // Direct unit test of sanitizeALevelFeedbackText
    const rawChapter7 =
      "Chapter 7: The Price System and the Microeconomy (Syllabus 9708, AS Level). Review allocative and productive efficiency, deadweight loss, and the conditions for market equilibrium.";
    const cleanedChapter7 = sanitizeALevelFeedbackText(rawChapter7);
    expect(cleanedChapter7).toContain("Chapter 7: Economic Efficiency and Utility Theory (Syllabus 9708, A Level)");
    expect(cleanedChapter7).not.toContain("AS Level");

    const rawPaper21 = "Verified against Cambridge 9708 May/June 2023 Paper 21 Essay Question Compendium";
    const cleanedPaper41 = sanitizeALevelFeedbackText(rawPaper21);
    expect(cleanedPaper41).toBe("Verified against Cambridge 9708 May/June 2023 Paper 41 Essay Question Compendium");

    // Test through normaliseGrading for a 20-mark essay
    const raw20 = {
      total_mark: 12,
      max_mark: 20,
      band: "Upper Middle Band",
      ao_breakdown: {
        knowledge: { awarded: 2, out_of: 2, comment: "Thorough knowledge of economic efficiency under Paper 21 syllabus." },
        analysis: { awarded: 8, out_of: 12, comment: "Sound theoretical analysis under Chapter 7 (AS Level)." },
        evaluation: { awarded: 2, out_of: 6, comment: "Basic evaluation." },
      },
      examiner_summary: "Submission covers economic efficiency under Cambridge 9708 AS Level.",
      strengths: ["Clear definitions under Paper 2."],
      weaknesses: ["Review Chapter 7: The Price System and the Microeconomy (Syllabus 9708, AS Level)."],
      suggested_resources: [
        "Chapter 7: The Price System and the Microeconomy (Syllabus 9708, AS Level). Review allocative and productive efficiency, deadweight loss, and the conditions for market equilibrium.",
        "Chapter 5: Market Failure and Government Intervention (Syllabus 9708, AS Level, Cambridge International Economics). Focus on negative and positive externalities.",
      ],
      suggested_practice: ["Revise Chapter 7 (AS Level) concepts."],
      missing_elements: {
        definitions: [],
        analysis: [],
        evaluation: [],
        examples: [],
        diagrams: [],
      },
    };

    const split20 = { ao1_marks: 2, ao2_marks: 12, ao3_marks: 6 };
    const norm20 = normaliseGrading(raw20, 20, split20, "Economic efficiency essay text...", "With the help of a diagram, consider whether economic efficiency can be achieved without government intervention in a market economy. [20]");

    expect(norm20.ao_breakdown.knowledge.comment).toContain("Paper 41");
    expect(norm20.ao_breakdown.analysis.comment).toContain("Chapter 7: Economic Efficiency and Utility Theory");
    expect(norm20.weaknesses[0]).toContain("Chapter 7: Economic Efficiency and Utility Theory (Syllabus 9708, A Level)");
    expect(norm20.suggested_resources[0]).toContain("Chapter 7: Economic Efficiency and Utility Theory (Syllabus 9708, A Level)");
    expect(norm20.suggested_resources[1]).toContain("Chapter 8: Market Failure and Government Failure (Syllabus 9708, A Level");
    expect(norm20.suggested_practice[0]).toContain("A Level");
    expect(norm20.suggested_resources.join(" ")).not.toContain("AS Level");
  });

  it("strips ', earning 11/12.' without leaving dangling ', earning.', preserves '...' ellipses, and filters false diagram-label critiques", async () => {
    const { stripScoreFractionsFromText, deduplicateAcrossSections, normaliseGrading } = await import("./types");

    const cleanedSummary = stripScoreFractionsFromText(
      "The response meets top-band standards and prioritises the most relevant factors, earning 11/12.",
    );
    expect(cleanedSummary).toBe(
      "The response meets top-band standards and prioritises the most relevant factors.",
    );
    expect(cleanedSummary).not.toMatch(/\bearning\./i);

    const cleanedQuote = stripScoreFractionsFromText(
      "'A current account deficit occurs when...' – precise definition.",
    );
    expect(cleanedQuote).toContain("occurs when...");

    const essayWithDiagram = `Imposing a tariff raises price from Pw to Pw+T.
[DIAGRAM: Tariff diagram | axes: Price, Quantity | curves: Sd, Dd, Sw, Sw+T | labels: Pw, Pw+T, Q1, Q2, Q3, Q4, deadweight loss triangles, tax revenue rectangle | accuracy: accurate]`;
    const norm = normaliseGrading(
      {
        total_mark: 11,
        max_mark: 12,
        band: "Top Band",
        ao_breakdown: {
          knowledge: { awarded: 2, out_of: 2, comment: "Clear definitions." },
          analysis: { awarded: 6, out_of: 6, comment: "Complete causal chain." },
          evaluation: { awarded: 3, out_of: 4, comment: "Reasoned evaluation." },
        },
        examiner_summary: "The response meets top-band standards and prioritises key factors, earning 11/12.",
        strengths: ["Clear tariff diagram."],
        weaknesses: ["Absence of a concrete real-world example."],
        missing_elements: { definitions: [], analysis: [], evaluation: [], examples: [], diagrams: [] },
        actionable_feedback: [
          "Add labels to the dead-weight loss triangles in the diagram description to demonstrate full welfare analysis.",
          "Insert a brief real-world illustration such as the US steel tariff.",
        ],
        suggested_resources: [],
        suggested_practice: [],
      },
      12,
      { ao1_marks: 2, ao2_marks: 6, ao3_marks: 4 },
      essayWithDiagram,
      "Assess whether tariffs are always the most effective form of protectionism for an economy.",
    );
    const deduped = deduplicateAcrossSections(
      norm,
      "Assess whether tariffs are always the most effective form of protectionism for an economy.",
      essayWithDiagram,
    );
    expect(deduped.examiner_summary).toBe("The response meets top-band standards and prioritises key factors.");
    expect(deduped.actionable_feedback.join(" ")).not.toContain("dead-weight loss triangles");
    expect(deduped.actionable_feedback.join(" ")).toContain("US steel tariff");
  });
});
