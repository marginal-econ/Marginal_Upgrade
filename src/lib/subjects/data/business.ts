import type { SubjectCurriculum } from "../types";

export const BUSINESS_CURRICULUM: SubjectCurriculum = {
  subject: "business",
  units: [
    {
      slug: "bus-as-env",
      code: "AS 1–2",
      title: "Business Environment & People",
      level: "AS",
      description: "Enterprise, objectives, stakeholders, motivation, and leadership.",
    },
    {
      slug: "bus-as-ops-mkt",
      code: "AS 3–4",
      title: "Marketing & Operations Management",
      level: "AS",
      description: "Market research, 4Ps, elasticity, JIT, inventory, and capacity.",
    },
    {
      slug: "bus-as-fin",
      code: "AS 5",
      title: "Finance & Accounting Foundations",
      level: "AS",
      description: "Cash flow, break-even, income statements, and working capital.",
    },
    {
      slug: "bus-a2-strat",
      code: "A2 6–10",
      title: "A Level Finance, Ratios & Corporate Strategy",
      level: "A2",
      description: "ROCE, gearing, investment appraisal (NPV/ARR), Ansoff, and decision trees.",
    },
  ],
  topics: [
    {
      slug: "as-operations",
      unitSlug: "bus-as-ops-mkt",
      code: "4.3",
      title: "Inventory Management & JIT",
      level: "AS",
      summary: "Buffer inventory, reorder levels, lead time, and Just-in-Time vs Just-in-Case.",
      learningOutcomes: [
        "Explain buffer inventory, lead time, and reorder level.",
        "Analyse the operational and financial impacts of JIT.",
        "Evaluate JIT suitability using context (supplier reliability, demand volatility).",
      ],
      coreNotes: [
        "Holding buffer inventory ties up working capital (opportunity cost + storage/obsolescence cost) but protects against demand spikes or supply delays.",
        "JIT slashes warehousing costs and frees cash flow, improving liquidity and reducing waste.",
        "AO2 Application: Always tie JIT pros/cons to the specific business in the case (e.g., perishable food vs bespoke machinery vs global supply chain).",
      ],
      commonTraps: [
        "Writing generic textbook advantages of JIT without referencing the company's product, supplier proximity, or cash flow position.",
      ],
      keyFormulasOrTerms: [
        { label: "Capacity Utilisation", value: "(Current Output ÷ Maximum Output) × 100%" },
        { label: "Total Cost", value: "Fixed Costs + (Variable Cost per unit × Output)" },
      ],
      flashcards: [
        {
          key: "bus-jit-prereq",
          kind: "definition",
          front: "What are three essential prerequisites for Just-in-Time (JIT) to succeed?",
          back: "Reliable local/fast suppliers, accurate demand forecasting/IT systems, and multi-skilled flexible workers with zero-defect quality.",
        },
      ],
      workedExamples: [
        {
          id: "bus-ex-jit",
          question: "Evaluate whether a fast-growing electronics assembler with tight cash flow should adopt JIT. [12]",
          maxMarks: 12,
          steps: [
            {
              label: "AO1 + AO2 Application",
              content: "JIT means receiving components only as needed on the assembly line, directly addressing the firm's tight cash flow by freeing working capital currently locked in component inventory.",
              examinerNote: "Links JIT directly to the case fact: 'tight cash flow' and 'electronics components'.",
            },
            {
              label: "AO3 Analysis",
              content: "Lower warehousing and obsolescence costs reduce unit costs and improve gross/operating profit margins, enabling competitive pricing during rapid growth.",
              examinerNote: "Builds a chain to unit cost, margins, and growth.",
            },
            {
              label: "AO4 Evaluation",
              content: "However, electronics chips often face long international lead times; a single late shipment halts the entire assembly line and risks losing fast-growing customer orders. A hybrid JIT on bulky casings + small buffer stock on critical chips is optimal.",
              examinerNote: "Justified hybrid recommendation weighed against supply risk.",
            },
          ],
          finalTakeaway: "In Business 9609, AO2 application must appear in EVERY paragraph—not just one mention of the company name.",
        },
      ],
      drillQuestions: [
        {
          id: "bus-q-bep-1",
          type: "mcq",
          prompt: "Fixed costs are $60,000, selling price is $25, and variable cost is $13 per unit. What is the break-even output?",
          options: ["2,400 units", "5,000 units", "4,615 units", "7,500 units"],
          correctOptionIndex: 1,
          explanation: "Contribution per unit = $25 − $13 = $12. Break-even = $60,000 ÷ $12 = 5,000 units.",
        },
      ],
    },
    {
      slug: "a2-finance-strategy",
      unitSlug: "bus-a2-strat",
      code: "10.2",
      title: "Financial Ratios & Investment Appraisal",
      level: "A2",
      summary: "Profitability, liquidity, gearing ratios, plus Payback, ARR, and NPV evaluation.",
      learningOutcomes: [
        "Calculate and interpret GPM, OPM, ROCE, Current Ratio, Acid Test, and Gearing.",
        "Calculate Payback Period, Accounting Rate of Return (ARR), and Net Present Value (NPV).",
        "Evaluate strategic investments balancing quantitative returns with qualitative risk.",
      ],
      coreNotes: [
        "ROCE = (Operating Profit ÷ Capital Employed) × 100%, where Capital Employed = Non-current liabilities + Total equity.",
        "Gearing Ratio = (Non-current liabilities ÷ Capital Employed) × 100%. Above 50% is considered highly geared.",
        "NPV accounts for the time value of money via discount factors; positive NPV > 0 indicates the project beats the discount rate.",
      ],
      commonTraps: [
        "Using Gross Profit instead of Operating Profit in ROCE.",
        "Forgetting to subtract initial capital cost when computing NPV or total net profit in ARR.",
      ],
      keyFormulasOrTerms: [
        { label: "ROCE", value: "(Operating Profit ÷ Capital Employed) × 100" },
        { label: "Current Ratio", value: "Current Assets ÷ Current Liabilities" },
        { label: "ARR (%)", value: "(Average Annual Profit ÷ Initial Investment) × 100" },
      ],
      flashcards: [
        {
          key: "bus-roce-def",
          kind: "formula",
          front: "Write the exact Cambridge 9609 formula for ROCE.",
          back: "(Operating Profit ÷ Capital Employed) × 100%, where Capital Employed = Issued shares + Reserves + Non-current liabilities.",
        },
      ],
      workedExamples: [],
      drillQuestions: [],
    },
  ],
};
