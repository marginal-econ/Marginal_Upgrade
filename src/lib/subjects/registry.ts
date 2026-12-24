import type { SubjectSlug, SubjectSpec } from "./types";

export const SUBJECT_ORDER: SubjectSlug[] = [
  "economics",
  "mathematics",
  "business",
  "biology",
  "chemistry",
];

export const SUBJECT_REGISTRY: Record<SubjectSlug, SubjectSpec> = {
  economics: {
    slug: "economics",
    code: "9708",
    name: "Economics",
    shortName: "Econ",
    level: "Cambridge AS & A Level",
    tagline: "Causal chains, diagrams, and evaluative judgement.",
    accentHex: "#6366f1",
    accentBgClass: "bg-indigo-500/10",
    accentTextClass: "text-indigo-600 dark:text-indigo-400",
    accentBorderClass: "border-indigo-500/30",
    engineKind: "discursive_v10",
    papers: [
      { code: "P1", title: "AS Multiple Choice", format: "30 MCQs · 1h" },
      { code: "P2", title: "AS Data Response & Essays", format: "60 marks · 2h" },
      { code: "P3", title: "A Level Multiple Choice", format: "30 MCQs · 1h 15m" },
      { code: "P4", title: "A Level Data Response & Essays", format: "60 marks · 2h" },
    ],
    markCriteria: [
      {
        key: "ao1",
        code: "AO1",
        name: "Knowledge & Understanding",
        description: "Precise syllabus definitions, concepts, and accurate theory.",
      },
      {
        key: "ao2",
        code: "AO2",
        name: "Analysis",
        description: "Explicit step-by-step causal chains, context, and labelled diagrams.",
      },
      {
        key: "ao3",
        code: "AO3",
        name: "Evaluation",
        description: "Weighing criteria (magnitude, elasticity, time lag) and justified judgement.",
      },
    ],
    gradeModes: [
      {
        id: "essay",
        label: "Essay / Question",
        description: "Full V10 multi-channel marking for 8, 12, and 20-mark essays.",
        placeholder: "Write or paste your essay here. Diagrams can be attached or described with [DIAGRAM: ...]...",
        defaultMaxMarks: 12,
        allowedMarks: [8, 12, 20],
        supportsDiagrams: true,
        supportsMarkSchemeInput: true,
      },
      {
        id: "live",
        label: "Live Draft",
        description: "Real-time sentence-by-sentence AO feedback while you write.",
        placeholder: "Draft your essay live...",
        defaultMaxMarks: 12,
        allowedMarks: [8, 12, 20],
        supportsDiagrams: true,
      },
      {
        id: "data-response",
        label: "Data Response",
        description: "Section A extracts, calculations, and curve shift analysis.",
        placeholder: "Paste your response to the data extract...",
        defaultMaxMarks: 8,
        allowedMarks: [2, 3, 4, 6, 8, 12],
        supportsDiagrams: true,
        supportsMarkSchemeInput: true,
      },
    ],
    thresholds: { aStar: 68, a: 60, b: 52, c: 46, d: 39, e: 33 },
    quickPrompts: [
      {
        label: "Minimum price on demerit goods [12m]",
        question: "Assess the effectiveness of setting a minimum price on demerit goods to correct market failure.",
        maxMarks: 12,
        topicSlug: "as-govt-intervention",
      },
      {
        label: "Monetary policy vs cost-push inflation [20m]",
        question: "Evaluate whether monetary policy is the most effective way to reduce cost-push inflation.",
        maxMarks: 20,
        topicSlug: "a2-macro-policy",
      },
    ],
  },

  mathematics: {
    slug: "mathematics",
    code: "9709",
    name: "Mathematics",
    shortName: "Maths",
    level: "Cambridge AS & A Level",
    tagline: "Step-by-step symbolic verification with M/A/B & ECF marking.",
    accentHex: "#0ea5e9",
    accentBgClass: "bg-sky-500/10",
    accentTextClass: "text-sky-600 dark:text-sky-400",
    accentBorderClass: "border-sky-500/30",
    engineKind: "symbolic_math",
    papers: [
      { code: "P1", title: "Pure Mathematics 1", format: "75 marks · 1h 50m" },
      { code: "P3", title: "Pure Mathematics 3", format: "75 marks · 1h 50m" },
      { code: "P4", title: "Mechanics", format: "50 marks · 1h 15m" },
      { code: "P5", title: "Probability & Statistics 1", format: "50 marks · 1h 15m" },
    ],
    markCriteria: [
      {
        key: "M",
        code: "M",
        name: "Method Marks",
        description: "Valid mathematical method applied cleanly (eligible for Error Carried Forward).",
      },
      {
        key: "A",
        code: "A",
        name: "Accuracy Marks",
        description: "Exact or correctly rounded numerical/algebraic result following a valid M mark.",
      },
      {
        key: "B",
        code: "B",
        name: "Independent Marks",
        description: "Correct intermediate value, sketch feature, or statement earned independently.",
      },
    ],
    gradeModes: [
      {
        id: "steps",
        label: "Step-by-Step Working",
        description: "Line-by-line algebraic & numeric equivalence checking with M/A/B & ECF.",
        placeholder:
          "Write one step per line (LaTeX or plain math), e.g.\nf(x) = 3x^2 - 12x + 5\nf'(x) = 6x - 12\n6x - 12 = 0 => x = 2\ny = 3(4) - 24 + 5 = -7",
        defaultMaxMarks: 6,
        allowedMarks: [3, 4, 5, 6, 7, 8, 10, 12],
        supportsMathPad: true,
        supportsMarkSchemeInput: true,
      },
    ],
    thresholds: { aStar: 78, a: 67, b: 57, c: 47, d: 38, e: 29 },
    quickPrompts: [
      {
        label: "Stationary point & nature [6m]",
        question: "Find the coordinates of the stationary point on the curve y = 2x^3 - 6x^2 + 5 for x > 0 and determine its nature.",
        maxMarks: 6,
        topicSlug: "p1-differentiation",
      },
      {
        label: "Definite integral area [5m]",
        question: "Evaluate the definite integral from x = 1 to x = 4 of (3*sqrt(x) - 2/x^2) dx.",
        maxMarks: 5,
        topicSlug: "p1-integration",
      },
    ],
  },

  business: {
    slug: "business",
    code: "9609",
    name: "Business",
    shortName: "Business",
    level: "Cambridge AS & A Level",
    tagline: "Case-context application, financial ratios, and strategic evaluation.",
    accentHex: "#f59e0b",
    accentBgClass: "bg-amber-500/10",
    accentTextClass: "text-amber-600 dark:text-amber-400",
    accentBorderClass: "border-amber-500/30",
    engineKind: "discursive_v10",
    papers: [
      { code: "P1", title: "Business Concepts & Essay", format: "40 marks · 1h 15m" },
      { code: "P2", title: "Data Response", format: "60 marks · 1h 30m" },
      { code: "P3", title: "Business Decision-Making", format: "100 marks · 1h 45m" },
      { code: "P4", title: "Business Strategy", format: "40 marks · 1h 15m" },
    ],
    markCriteria: [
      {
        key: "ao1",
        code: "AO1",
        name: "Knowledge & Understanding",
        description: "Accurate business concepts, models, and quantitative formulas.",
      },
      {
        key: "ao2",
        code: "AO2",
        name: "Application",
        description: "Direct grounding in the business's size, market, data, and stakeholders.",
      },
      {
        key: "ao3",
        code: "AO3",
        name: "Analysis",
        description: "Developed cause-and-effect chains showing impact on profit, cash flow, or competitiveness.",
      },
      {
        key: "ao4",
        code: "AO4",
        name: "Evaluation",
        description: "Supported strategic recommendation weighing short vs long run, risk, and cost.",
      },
    ],
    gradeModes: [
      {
        id: "essay",
        label: "Essay / Strategy",
        description: "AO1–AO4 marking with strict case-context application gating.",
        placeholder: "Write your Business answer anchored to the case study context...",
        defaultMaxMarks: 12,
        allowedMarks: [4, 6, 8, 10, 12, 20],
        supportsCaseContext: true,
        supportsMarkSchemeInput: true,
      },
      {
        id: "finance",
        label: "Calculations & Ratio Analysis",
        description: "Verifies ratio/break-even/investment calculations plus strategic commentary.",
        placeholder: "Show your formula, working, units (%, $, days), and business interpretation...",
        defaultMaxMarks: 8,
        allowedMarks: [4, 6, 8, 10, 12],
        supportsCaseContext: true,
      },
    ],
    thresholds: { aStar: 70, a: 62, b: 54, c: 46, d: 38, e: 30 },
    quickPrompts: [
      {
        label: "Just-in-time vs buffer inventory [12m]",
        question: "Evaluate whether a growing electronics manufacturer should switch from holding buffer inventory to Just-in-Time (JIT) inventory management.",
        maxMarks: 12,
        topicSlug: "as-operations",
      },
      {
        label: "ROCE & financing expansion [20m]",
        question: "Evaluate whether a profitable private limited retail chain with gearing of 45% should finance its overseas expansion using long-term bank loans or venture capital.",
        maxMarks: 20,
        topicSlug: "a2-finance-strategy",
      },
    ],
  },

  biology: {
    slug: "biology",
    code: "9700",
    name: "Biology",
    shortName: "Biology",
    level: "Cambridge AS & A Level",
    tagline: "Mark-point precision, exact terminology, and experimental rigor.",
    accentHex: "#10b981",
    accentBgClass: "bg-emerald-500/10",
    accentTextClass: "text-emerald-600 dark:text-emerald-400",
    accentBorderClass: "border-emerald-500/30",
    engineKind: "science_markpoint",
    papers: [
      { code: "P1", title: "Multiple Choice", format: "40 MCQs · 1h 15m" },
      { code: "P2", title: "AS Structured Questions", format: "60 marks · 1h 15m" },
      { code: "P4", title: "A Level Structured Questions", format: "100 marks · 2h" },
      { code: "P5", title: "Planning, Analysis & Evaluation", format: "30 marks · 1h 15m" },
    ],
    markCriteria: [
      {
        key: "mp",
        code: "MP",
        name: "Atomic Mark Points",
        description: "Exact biological mechanisms and keywords matching Cambridge Accept/Reject rules.",
      },
      {
        key: "term",
        code: "TERM",
        name: "Terminology Precision",
        description: "Avoids banned vague phrases (e.g. 'water potential gradient' over 'water concentration').",
      },
      {
        key: "data",
        code: "DATA",
        name: "Practical & Data Skills",
        description: "Accurate magnification, percentage change, IV/DV/CV controls, and statistical reasoning.",
      },
    ],
    gradeModes: [
      {
        id: "structured",
        label: "Structured Answer",
        description: "Atomic mark-point breakdown with Accept/Reject examiner precision checks.",
        placeholder: "Write your structured Biology answer clearly point-by-point...",
        defaultMaxMarks: 5,
        allowedMarks: [2, 3, 4, 5, 6, 8, 15],
        supportsMarkSchemeInput: true,
      },
    ],
    thresholds: { aStar: 71, a: 62, b: 53, c: 45, d: 37, e: 29 },
    quickPrompts: [
      {
        label: "Competitive vs non-competitive inhibition [5m]",
        question: "Explain the differences between competitive and non-competitive enzyme inhibition, including their effects on Vmax and Km.",
        maxMarks: 5,
        topicSlug: "as-enzymes",
      },
      {
        label: "Action potential propagation [6m]",
        question: "Describe how an action potential is generated and propagated along a myelinated neurone.",
        maxMarks: 6,
        topicSlug: "a2-coordination",
      },
    ],
  },

  chemistry: {
    slug: "chemistry",
    code: "9701",
    name: "Chemistry",
    shortName: "Chemistry",
    level: "Cambridge AS & A Level",
    tagline: "Mark-point precision, balanced equations, stoichiometry, and units.",
    accentHex: "#ec4899",
    accentBgClass: "bg-pink-500/10",
    accentTextClass: "text-pink-600 dark:text-pink-400",
    accentBorderClass: "border-pink-500/30",
    engineKind: "science_markpoint",
    papers: [
      { code: "P1", title: "Multiple Choice", format: "40 MCQs · 1h 15m" },
      { code: "P2", title: "AS Structured Questions", format: "60 marks · 1h 15m" },
      { code: "P4", title: "A Level Structured Questions", format: "100 marks · 2h" },
      { code: "P5", title: "Planning, Analysis & Evaluation", format: "30 marks · 1h 15m" },
    ],
    markCriteria: [
      {
        key: "mp",
        code: "MP",
        name: "Atomic Mark Points",
        description: "Exact conditions, reagents, bonding explanations, and structural deductions.",
      },
      {
        key: "stoich",
        code: "CALC",
        name: "Stoichiometry & Sig-Figs",
        description: "Verified mole steps, equation balancing, signs (ΔH), units, and ECF.",
      },
      {
        key: "mech",
        code: "MECH",
        name: "Equations & Mechanisms",
        description: "State symbols, charge conservation, curly-arrow direction, and intermediates.",
      },
    ],
    gradeModes: [
      {
        id: "structured",
        label: "Structured / Calculation",
        description: "Verifies chemical equations, stoichiometry, sig-figs, units, and mark points.",
        placeholder:
          "Write balanced equations, calculation steps with units, or structured explanations...",
        defaultMaxMarks: 5,
        allowedMarks: [2, 3, 4, 5, 6, 8],
        supportsMathPad: true,
        supportsMarkSchemeInput: true,
      },
    ],
    thresholds: { aStar: 72, a: 63, b: 54, c: 46, d: 38, e: 30 },
    quickPrompts: [
      {
        label: "Enthalpy of combustion calculation [4m]",
        question: "0.92 g of ethanol (Mr = 46.0) is burned to heat 200 g of water from 20.0 °C to 45.0 °C (c = 4.18 J g^-1 K^-1). Calculate the enthalpy change of combustion in kJ mol^-1 to 3 significant figures.",
        maxMarks: 4,
        topicSlug: "as-energetics",
      },
      {
        label: "SN1 vs SN2 mechanism [5m]",
        question: "Compare the SN1 and SN2 nucleophilic substitution mechanisms of halogenoalkanes with aqueous NaOH, explaining why tertiary halogenoalkanes react via SN1.",
        maxMarks: 5,
        topicSlug: "as-organic-mechanisms",
      },
    ],
  },
};

export function isValidSubjectSlug(val: unknown): val is SubjectSlug {
  return typeof val === "string" && val in SUBJECT_REGISTRY;
}

export function getSubjectSpec(slug?: string | null): SubjectSpec {
  if (isValidSubjectSlug(slug)) {
    return SUBJECT_REGISTRY[slug];
  }
  return SUBJECT_REGISTRY.economics;
}
