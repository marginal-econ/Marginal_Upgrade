import type { SubjectCurriculum } from "../types";

export const ECONOMICS_CURRICULUM: SubjectCurriculum = {
  subject: "economics",
  units: [
    {
      slug: "econ-as-1",
      code: "AS 1–2",
      title: "Basic Economic Ideas & Price System",
      level: "AS",
      description: "Scarcity, opportunity cost, PPC, demand, supply, and elasticities.",
    },
    {
      slug: "econ-as-3",
      code: "AS 3",
      title: "Government Micro Intervention",
      level: "AS",
      description: "Taxes, subsidies, price controls, externalities, and public goods.",
    },
    {
      slug: "econ-as-4-6",
      code: "AS 4–6",
      title: "Macroeconomy & International Trade",
      level: "AS",
      description: "AD/AS, inflation, unemployment, BoP, exchange rates, and protectionism.",
    },
    {
      slug: "econ-a2-7-11",
      code: "A2 7–11",
      title: "Market Structures, Efficiency & Macro Policy",
      level: "A2",
      description: "Utility, costs, monopoly/oligopoly, labour markets, and Phillips curve.",
    },
  ],
  topics: [
    {
      slug: "as-price-elasticity",
      unitSlug: "econ-as-1",
      code: "2.2",
      title: "Price, Income & Cross Elasticities",
      level: "AS",
      summary: "Measuring responsiveness of quantity demanded and supplied to prices and incomes.",
      learningOutcomes: [
        "Define and calculate PED, PES, YED, and XED.",
        "Link PED to total revenue changes and indirect tax incidence.",
        "Evaluate elasticity limitations (ceteris paribus, time horizon).",
      ],
      coreNotes: [
        "PED = %ΔQd / %ΔP. Because demand slopes downwards, PED is negative; compare magnitudes (|PED| > 1 elastic, |PED| < 1 inelastic).",
        "When demand is price inelastic (|PED| < 1), a price rise increases total revenue (TR = P × Q) because the % fall in Q is smaller than the % rise in P.",
        "For indirect taxes, the more inelastic side of the market bears the larger share of the tax burden (incidence).",
      ],
      commonTraps: [
        "Confusing the slope of a linear demand curve with constant PED (PED varies from ∞ at the y-intercept to 0 at the x-intercept).",
        "Calling a positive YED a 'normal good' without distinguishing necessity (0 < YED < 1) vs luxury (YED > 1).",
      ],
      keyFormulasOrTerms: [
        { label: "PED", value: "%ΔQd ÷ %ΔP" },
        { label: "YED", value: "%ΔQd ÷ %ΔY (negative = inferior good)" },
        { label: "XED", value: "%ΔQd(A) ÷ %ΔP(B) (+ substitute, − complement)" },
      ],
      flashcards: [
        {
          key: "econ-ped-def",
          kind: "definition",
          front: "Define Price Elasticity of Demand (PED).",
          back: "The responsiveness of quantity demanded of a good to a change in its own price, ceteris paribus: %ΔQd / %ΔP.",
          examinerTip: "Always state 'responsiveness of quantity demanded' — never 'demand'.",
        },
        {
          key: "econ-xed-sign",
          kind: "trap",
          front: "What does a negative Cross Elasticity of Demand (XED < 0) indicate?",
          back: "The two goods are complements (joint demand) — a rise in the price of Good B reduces demand for Good A.",
        },
      ],
      workedExamples: [
        {
          id: "econ-ex-ped-tax",
          question: "Explain who bears the greater burden of an indirect tax when demand is price inelastic and supply is price elastic. [8]",
          maxMarks: 8,
          steps: [
            {
              label: "AO1 Definition",
              content: "Tax incidence measures how the burden of an indirect tax is shared between consumers and producers.",
              examinerNote: "Precise opening definition anchors AO1 without waffle.",
            },
            {
              label: "AO2 Diagram & Chain",
              content: "A specific tax shifts supply vertically upwards from S to S+tax, raising equilibrium price from P1 to P2 and reducing quantity from Q1 to Q2.",
              examinerNote: "Explicitly trace P1→P2 and Q1→Q2 using diagram notation.",
            },
            {
              label: "AO2 Incidence Proof",
              content: "Because demand is price inelastic (|PED| < 1), consumers are unresponsive to price rises, so producers can pass on most of the tax via (P2 − P1) while absorbing only a small share (P1 − P3).",
              examinerNote: "Connects elasticity directly to the consumer vs producer price rectangles.",
            },
          ],
          finalTakeaway: "Non-evaluative 8-mark questions do not require AO3 evaluation—focus 100% on deep causal chains and exact diagram notation.",
        },
      ],
      drillQuestions: [
        {
          id: "econ-q-ped-1",
          type: "mcq",
          prompt: "A firm lowers price from $20 to $18 and quantity demanded rises from 100 to 125. What is PED and the effect on total revenue?",
          options: [
            "PED = −2.5; total revenue rises",
            "PED = −0.4; total revenue falls",
            "PED = −2.5; total revenue falls",
            "PED = −1.25; total revenue rises",
          ],
          correctOptionIndex: 0,
          explanation: "%ΔP = −10%, %ΔQd = +25% → PED = −2.5 (elastic). TR changes from $2,000 to $2,250 (rises).",
        },
      ],
    },
    {
      slug: "as-govt-intervention",
      unitSlug: "econ-as-3",
      code: "3.3",
      title: "Price Controls, Taxes & Subsidies",
      level: "AS",
      summary: "Correcting market failure and unintended consequences like shortages, surpluses, and government failure.",
      learningOutcomes: [
        "Analyse maximum and minimum prices using supply & demand diagrams.",
        "Evaluate indirect taxes and subsidies on demerit and merit goods.",
        "Assess government failure (informal markets, administrative cost, information failure).",
      ],
      coreNotes: [
        "A minimum price (price floor) is only effective if set ABOVE equilibrium price, creating excess supply (surplus) = Qs − Qd.",
        "A maximum price (price ceiling) is only effective if set BELOW equilibrium price, creating excess demand (shortage) = Qd − Qs.",
        "Evaluation hinges on PED/PES magnitude, government budget opportunity cost, and parallel/black market emergence.",
      ],
      commonTraps: [
        "Drawing a minimum price below equilibrium (ineffective floor).",
        "Saying 'however, there may be government failure' without specifying *why* (e.g., black markets, smuggling, regressive burden).",
      ],
      keyFormulasOrTerms: [
        { label: "Tax Revenue", value: "Per-unit tax × New quantity (Q2)" },
        { label: "Subsidy Cost", value: "Per-unit subsidy × New quantity (Q2)" },
      ],
      flashcards: [
        {
          key: "econ-min-price",
          kind: "definition",
          front: "When is a minimum price effective, and what market imbalance does it cause?",
          back: "Effective only when set ABOVE market equilibrium price; it causes excess supply (surplus) as Qs > Qd.",
        },
      ],
      workedExamples: [
        {
          id: "econ-ex-minprice",
          question: "Assess the effectiveness of a minimum price on demerit goods. [12]",
          maxMarks: 12,
          steps: [
            {
              label: "AO1 Knowledge",
              content: "A demerit good (e.g. tobacco/alcohol) is overconsumed due to information failure and negative consumption externalities (MSB < MPB). A minimum price sets a legal price floor Pmin above Pe.",
              examinerNote: "Links demerit goods specifically to information failure + external costs.",
            },
            {
              label: "AO2 Analysis",
              content: "Raising price from Pe to Pmin causes a contraction along the demand curve from Qe to Qd, reducing consumption and moving closer to the socially optimal output Q*.",
              examinerNote: "Must explicitly contrast movement along demand vs shift.",
            },
            {
              label: "AO3 Evaluation",
              content: "Effectiveness depends heavily on PED: addictive goods have highly inelastic demand, so Qd falls little while producer revenue rises. Moreover, high Pmin incentivises unregulated black markets unless enforcement is strong.",
              examinerNote: "Uses 2 clear criteria (PED + enforcement/black market) and concludes.",
            },
          ],
          finalTakeaway: "Strong AO3 weighs *which factor dominates* and compares with an alternative like indirect taxation or education.",
        },
      ],
      drillQuestions: [
        {
          id: "econ-q-floor-1",
          type: "mcq",
          prompt: "A government imposes an effective minimum price above equilibrium on a demerit good with |PED| = 0.2. What is the most likely outcome?",
          options: [
            "A large drop in consumption and falling producer revenue",
            "A small drop in consumption and rising producer expenditure by consumers",
            "Excess demand and rationing",
            "No change in quantity supplied",
          ],
          correctOptionIndex: 1,
          explanation: "Since demand is inelastic (0.2 < 1), quantity falls by a smaller % than the price rise, so total consumer spending rises while a surplus emerges.",
        },
      ],
    },
    {
      slug: "a2-macro-policy",
      unitSlug: "econ-a2-7-11",
      code: "9.4",
      title: "Macroeconomic Policy Conflicts & Inflation",
      level: "A2",
      summary: "Monetary, fiscal, and supply-side policy trade-offs under demand-pull vs cost-push shocks.",
      learningOutcomes: [
        "Distinguish demand-pull vs cost-push inflation in AD/AS frameworks.",
        "Trace the monetary transmission mechanism.",
        "Evaluate policy conflicts (Phillips curve, output gap, time lags).",
      ],
      coreNotes: [
        "Monetary policy (interest rate hikes) reduces AD via higher borrowing costs, higher mortgage repayments, stronger exchange rate (net exports fall), and lower asset prices.",
        "Against cost-push inflation (SRAS shifting left), tightening AD lowers inflation only by creating a recessionary output gap and cyclical unemployment.",
        "Supply-side policies shift LRAS right over the long run, resolving the inflation-unemployment trade-off, but suffer long time lags and high fiscal cost.",
      ],
      commonTraps: [
        "Treating interest rate hikes as shifting SRAS right (they primarily shift AD left, though exchange rate appreciation can marginally lower imported input costs).",
      ],
      keyFormulasOrTerms: [
        { label: "Fisher Equation", value: "Real Interest Rate ≈ Nominal Rate − Inflation Rate" },
        { label: "Multiplier (k)", value: "1 / (MPS + MPT + MPM)" },
      ],
      flashcards: [
        {
          key: "econ-cost-push-trap",
          kind: "trap",
          front: "Why is contractionary monetary policy weak against pure cost-push inflation?",
          back: "Higher interest rates shift AD left, forcing a trade-off: lower price level only at the cost of falling real GDP and higher cyclical unemployment.",
        },
      ],
      workedExamples: [],
      drillQuestions: [],
    },
  ],
};
