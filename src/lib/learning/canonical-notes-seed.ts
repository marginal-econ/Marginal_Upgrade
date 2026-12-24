import type { CanonicalNoteRecord } from "./types";

/**
 * Gold-standard Cambridge 9708 canonical notes (0 runtime AI tokens).
 * Pilot benchmark batch: AS Unit 1 & AS Unit 2 (Basic Ideas & PPC, Demand & Supply, Elasticities).
 * All other syllabus topics compile cleanly from the RAG KB via scripts/compile-economics-notes.ts
 * into public.canonical_notes and are served from DB at $0 AI cost.
 */
export const GOLD_STANDARD_CANONICAL_NOTES: Record<string, CanonicalNoteRecord> = {
  "as-basic-ideas": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-basic-ideas",
    subtopicSlug: "overview",
    level: "AS",
    title: "Basic Economic Ideas & Production Possibility Curves",
    summary:
      "Why every society must make choices, how opportunity cost measures every trade-off, and how to read and shift a PPC without losing a single mark.",
    estimatedMinutes: 35,
    definitionTerms: [
      "Scarcity",
      "Opportunity cost",
      "Production possibility curve (PPC)",
      "Factors of production",
      "Positive statement",
      "Normative statement",
      "Ceteris paribus",
      "Division of labour",
    ],
    exampleIds: ["vietnam-ppc-growth", "bangladesh-rmg-fdi-export-led"],
    diagramIds: ["ppc"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 1)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
      { title: "Cambridge 9708 Examiner Report Guidance — PPC & Choice", docType: "examiner_report" },
    ],
    syncedDiagram: {
      preset: "ppc",
      title: "Production Possibility Curve (PPC)",
      subtitle: "See scarcity, opportunity cost, unemployment, and growth move live.",
      initialState: {
        ppcMaxX: 80,
        ppcMaxY: 80,
        ppcCurvature: 2.0,
        ppcGrowthX: 0,
        ppcGrowthY: 0,
        ppcPointT: 0.45,
        ppcEfficiency: 1,
      },
      steps: [
        {
          id: "ppc-axes",
          title: "1. Read the two axes",
          instruction:
            "A PPC compares the maximum possible output of two groups of goods. Here: Consumer goods (for today) on the X-axis and Capital goods (machines/factories for tomorrow) on the Y-axis.",
          focusPart: "axes",
          statePatch: { ppcGrowthX: 0, ppcGrowthY: 0, ppcEfficiency: 1, ppcPointT: 0.5 },
        },
        {
          id: "ppc-frontier",
          title: "2. Meet the frontier (scarcity)",
          instruction:
            "The curved boundary shows maximum productive capacity when all resources are fully and efficiently used. Any point outside the curve is unattainable right now because of scarcity.",
          focusPart: "curves",
          statePatch: { ppcEfficiency: 1.0, ppcGrowthX: 0, ppcGrowthY: 0 },
        },
        {
          id: "ppc-opp-cost",
          title: "3. Move along the curve = opportunity cost",
          instruction:
            "To make more consumer goods, the economy must move workers and machines away from capital goods. That lost output of capital goods is the exact opportunity cost.",
          focusPart: "equilibrium",
          statePatch: { ppcPointT: 0.72, ppcEfficiency: 1.0 },
          checkQuestion: {
            prompt: "Moving from one point ON the PPC to another point ON the PPC shows what?",
            options: [
              "Economic growth",
              "Reallocation of resources and opportunity cost",
              "Rising unemployment",
              "A fall in productive capacity",
            ],
            correctIndex: 1,
            explanation:
              "Total capacity has not changed; you are simply giving up one good to get more of the other.",
          },
        },
        {
          id: "ppc-inefficiency",
          title: "4. Inside the curve = wasted resources",
          instruction:
            "During a recession, unemployed workers and idle factories pull the economy inside the curve. Output can rise WITHOUT any opportunity cost simply by putting idle resources back to work.",
          focusPart: "adjustment",
          statePatch: { ppcEfficiency: 0.76, ppcPointT: 0.5 },
        },
        {
          id: "ppc-growth",
          title: "5. Outward shift = potential growth",
          instruction:
            "More or better factors of production (education, investment, new technology) push the entire frontier outward. Now the economy can produce more of BOTH goods at once.",
          focusPart: "shift",
          statePatch: { ppcEfficiency: 1.0, ppcGrowthX: 20, ppcGrowthY: 20, ppcPointT: 0.5 },
        },
        {
          id: "ppc-curved",
          title: "6. Why is it bowed outward?",
          instruction:
            "Not all workers and machines are equally good at making both goods. As you push harder to make one good, you pull in less suited resources — so opportunity cost rises (concave curve).",
          focusPart: "exam_tip",
          statePatch: { ppcCurvature: 2.2, ppcGrowthX: 0, ppcGrowthY: 0, ppcEfficiency: 1.0 },
        },
      ],
      examDrawChecklist: [
        "Label BOTH axes with two distinct goods (e.g. Capital goods and Consumer goods — never P and Q).",
        "Draw a smooth concave curve touching both axes cleanly.",
        "Mark exact letters for points (e.g. A → B for reallocation, U inside for unemployment, G outside for unattainable).",
        "Show outward arrows when illustrating potential economic growth (PPC1 → PPC2).",
      ],
      commonDiagramErrors: [
        "Drawing Price and Quantity on a PPC axis instead of two goods or services.",
        "Confusing a movement from inside the curve to the curve (actual growth) with an outward shift of the curve itself (potential growth).",
        "Calling a bowed PPC 'constant opportunity cost' — constant opportunity cost is a straight diagonal line.",
      ],
    },
    modes: {
      beginner: {
        humanStory:
          "You have 2 hours before tomorrow's exams. Every minute you spend revising Economics is a minute you cannot spend revising Maths. That single trade-off is the heart of all Economics.",
        oneSentenceIdea:
          "Because resources are limited while human wants are endless, every choice has a real cost: the next best alternative you had to give up.",
        sections: [
          {
            heading: "Why Economics exists: Scarcity",
            body: "Humans want endless things — better phones, faster healthcare, cleaner cities, longer holidays. Yet land, workers, machines, and time are strictly limited. Scarcity forces individuals, firms, and governments to decide what to make, how to make it, and who gets it.",
            analogy: "Think of a monthly pocket-money budget. Wants fit on ten pages; money fits on one note.",
          },
          {
            heading: "Opportunity Cost (the real price of every choice)",
            body: "Opportunity cost is not the money price tag. It is the single next best alternative you give up when making a choice. If a government spends $1 billion on new motorways instead of hospitals, the hospitals are the opportunity cost.",
            workedNumbers: {
              label: "Mini PPC calculation",
              steps: [
                "At Point A, an island makes 100 laptops and 40 tractors.",
                "At Point B, it moves workers to make 120 laptops and 30 tractors.",
                "Extra laptops gained = +20. Tractors given up = 10.",
                "Opportunity cost of 1 extra laptop = 10 ÷ 20 = 0.5 tractors.",
              ],
              takeaway: "Always divide what you give up by what you gain.",
            },
            mustSay: ["next best alternative forgone"],
            avoidSaying: ["all other alternatives", "the money spent"],
          },
          {
            heading: "The 4 Factors of Production",
            body: "Every good in the world is made by combining four inputs: Land (natural resources, rewarded with rent), Labour (human effort, rewarded with wages), Capital (man-made machines and factories, rewarded with interest), and Enterprise (risk-taking entrepreneurs, rewarded with profit).",
          },
          {
            heading: "Positive vs Normative (Facts vs Opinions)",
            body: "A positive statement can be tested against data and proved true or false (e.g. 'Inflation rose to 4%'). A normative statement contains a value judgement about what ought to happen (e.g. 'The government should cut taxes').",
            mustSay: ["testable against evidence", "value judgement"],
          },
        ],
        rememberThree: [
          "Scarcity forces choice, and every choice creates an opportunity cost — the single next best alternative forgone.",
          "Moving ON a PPC shows reallocation; shifting the PPC OUTWARD shows growth in productive capacity.",
          "Positive = testable fact. Normative = opinion or value judgement ('should' / 'ought').",
        ],
      },
      comprehensive: {
        whyItMatters:
          "Unit 1 gives you the entire language of Cambridge 9708. Opportunity cost, marginal thinking, ceteris paribus, and factor rewards reappear in every micro, macro, and international trade essay through Paper 4.",
        sections: [
          {
            heading: "The Basic Economic Problem & Resource Allocation",
            body: "Resources (land, labour, capital, enterprise) are finite, whereas human wants are infinite. This fundamental problem of scarcity requires every economy to answer three allocation questions: what to produce, how to produce it, and for whom to produce it.",
            mustSay: ["finite resources", "unlimited wants", "next best alternative forgone"],
          },
          {
            heading: "Concave vs Straight-Line PPC",
            body: "A concave (bowed-out) PPC reflects increasing opportunity cost because factors of production are not equally adaptable between industries. A straight-line PPC reflects constant opportunity cost, meaning resources are perfectly substitutable between both goods.",
          },
          {
            heading: "Short Run, Long Run & Very Long Run",
            body: "In the short run, at least one factor of production is fixed (usually capital). In the long run, all factors are variable. In the very long run, technology, institutions, and government policy can change — shifting the PPC outward.",
          },
          {
            heading: "Specialisation, Division of Labour & Money",
            body: "Splitting production into narrow tasks boosts labour productivity through practice, less time switching tasks, and specialist tools. However, excessive division of labour can cause boredom, higher turnover, and vulnerability to supply bottlenecks. Money makes specialisation possible by replacing inefficient barter as a medium of exchange.",
          },
          {
            heading: "Economic Systems (Market, Planned & Mixed)",
            body: "Market economies allocate resources through price signals and profit motives. Planned economies rely on state directives and quotas. Most real-world countries operate mixed economies, combining market efficiency with government intervention to correct inequities and market failures.",
          },
        ],
        chains: [
          {
            title: "Investment in Capital Goods → Future Growth",
            steps: [
              "Economy chooses a point higher up the PPC (more capital goods, fewer consumer goods today)",
              "Opportunity cost is lower current living standards",
              "New machinery and infrastructure raise the quantity and quality of productive capital",
              "Future productive capacity expands → entire PPC shifts outward",
              "Economy achieves higher living standards of BOTH goods in the long run",
            ],
            examSentence:
              "Although prioritising capital goods incurs a short-run opportunity cost in forgone consumer goods, the resulting expansion in productive capacity shifts the PPC outward from PPC1 to PPC2, enabling higher potential consumption in the long run.",
          },
          {
            title: "Division of Labour → Lower Unit Costs",
            steps: [
              "Complex production is split into specialised repetitive tasks",
              "Workers gain speed and accuracy through learning-by-doing and specialist equipment",
              "Output per worker (labour productivity) rises",
              "Average cost of production falls",
              "Firm becomes more price-competitive and can expand output",
            ],
            examSentence:
              "By breaking production into narrower tasks, firms raise labour productivity through repetition and specialist machinery, thereby lowering average costs and expanding potential output.",
          },
        ],
        evaluationPoints: [
          {
            criterion: "Time Period",
            argument: "Investing in capital goods sacrifices consumer welfare today, but delivers an outward PPC shift only in the long run.",
            dependsOn: "Whether citizens and governments can tolerate lower current consumption.",
          },
          {
            criterion: "Quality of Idle Resources",
            argument: "Moving from inside the PPC to the frontier increases output with zero opportunity cost — only if idle resources actually match the skills firms need.",
            dependsOn: "Occupational and geographical mobility of labour.",
          },
          {
            criterion: "Ceteris Paribus",
            argument: "PPC models simplify an entire economy to two goods and assume technology is fixed.",
            dependsOn: "Real economies produce millions of goods with constantly shifting productivity.",
          },
        ],
        misconceptions: [
          {
            myth: "Opportunity cost is the sum of ALL alternatives you did not pick.",
            reality: "It is strictly the SINGLE next best alternative forgone.",
            examinerNote: "Candidates frequently lose the AO1 mark by writing 'other alternatives' instead of 'the next best alternative forgone'.",
          },
          {
            myth: "Capital means money used to start a business.",
            reality: "In Economics, capital means man-made physical goods used in production (machines, factories, computers). Its reward is interest.",
            examinerNote: "Never confuse financial cash with economic capital goods.",
          },
          {
            myth: "A movement from inside the PPC to the curve is an outward shift of the PPC.",
            reality: "Moving inside → on the curve uses existing idle resources (actual growth). Shifting the curve outward increases maximum capacity (potential growth).",
            examinerNote: "Examiner reports repeatedly flag this confusion on Paper 1 MCQs and Paper 2 essays.",
          },
        ],
        rememberThree: [
          "Always tie opportunity cost to the SINGLE next best alternative forgone.",
          "Capital = physical man-made inputs (reward: interest), Enterprise = risk-taking (reward: profit).",
          "Concave PPC = increasing opportunity cost; Straight PPC = constant opportunity cost.",
        ],
      },
      revision: {
        coreSummary: [
          "Fundamental economic problem: finite resources vs unlimited wants → scarcity → choice → opportunity cost.",
          "Three allocation questions: What? How? For whom?",
          "PPC inside = inefficient/unemployed; ON = productively efficient; OUTSIDE = unattainable.",
          "Movement ON PPC = reallocation; SHIFT OUTWARD = potential growth (more/better factors or tech).",
          "Specialisation raises output via productivity, but depends on market size and money (medium of exchange).",
        ],
        mustKnowDefinitions: [
          {
            term: "Opportunity cost",
            exact: "The next best alternative forgone when making a choice.",
            trap: "Must say 'next best' (singular) and 'forgone'.",
          },
          {
            term: "Scarcity",
            exact: "Finite resources relative to unlimited human wants.",
            trap: "Do not confuse with temporary shortage (excess demand at a given price).",
          },
          {
            term: "Positive statement",
            exact: "An objective statement that can be tested against empirical evidence.",
            trap: "A positive statement can still be factually FALSE.",
          },
          {
            term: "Normative statement",
            exact: "A subjective statement containing a value judgement about what ought to happen.",
            trap: "Watch for cue words: should, ought, fairer, better, desirable.",
          },
        ],
        rapidChains: [
          "More capital investment → higher productive capacity → outward PPC shift → higher future consumption",
          "Barter → double coincidence of wants required → high transaction costs → money enables specialisation",
        ],
        keyFormulas: [
          { label: "Opportunity Cost Ratio", formula: "Units of Good Y given up ÷ Units of Good X gained" },
        ],
        examTraps: [
          "Don't label PPC axes 'Price' and 'Quantity'.",
          "Don't say capital's reward is 'profit' — it is interest; profit rewards enterprise.",
          "Don't assume a positive statement must be true — it just has to be TESTABLE.",
        ],
      },
      exam: {
        commandGuide: [
          { command: "Explain", expectation: "Define clearly + show the exact mechanism with a labelled PPC diagram.", tariff: "8m (non-eval: AO1 2 / AO2 6)" },
          { command: "Assess / Consider", expectation: "Define + analyse both sides (e.g. benefits vs risks of specialisation) + justified judgement.", tariff: "8m (AO1 2 / AO2 4 / AO3 2) or 12m (2/6/4)" },
        ],
        aoBlueprint: {
          ao1: [
            "Define the key term with syllabus wording (e.g. 'next best alternative forgone').",
            "Identify the four factors of production and exact rewards accurately.",
          ],
          ao2: [
            "Distinguish explicitly between movement along a PPC vs inward point vs outward shift.",
            "Show step-by-step why specialisation raises productivity and lowers unit costs.",
          ],
          ao3: [
            "Weigh short-run opportunity cost (less consumption) against long-run potential growth.",
            "Assess how division of labour depends on extent of the market and worker motivation.",
          ],
        },
        weakVsStrong: {
          question: "Explain the difference between a movement along a PPC and a shift of a PPC. [8]",
          weak: "Moving along a PPC changes what you make. Shifting a PPC means the economy gets bigger and better because of more money.",
          weakWhy: "Vague everyday language, omits opportunity cost, and incorrectly equates 'more money' with productive capacity.",
          strong: "A movement along a concave PPC (from point A to B) reallocates existing fully employed resources between consumer and capital goods, illustrating increasing opportunity cost — the next best alternative forgone. By contrast, an outward shift from PPC1 to PPC2 represents an increase in potential productive capacity caused by greater quantity or quality of factors of production, such as technological progress or human capital investment.",
          strongWhy: "Exact AO1 definitions, diagram notation (A, B, PPC1, PPC2), correct economic distinction, and zero fluff.",
        },
        applicationPrompts: [
          {
            level: "familiar",
            context: "A country diverts steel from car production to build wind turbines.",
            prompt: "State what happens on the PPC and identify the opportunity cost.",
            hint: "Has the total steel supply changed?",
            modelOutline: ["Movement along the PPC (no shift)", "Opportunity cost = cars forgone"],
          },
          {
            level: "unfamiliar",
            context: "A university trains 50,000 software engineers in AI infrastructure while existing factories remain half-empty.",
            prompt: "Distinguish the effect on potential vs actual output on the PPC.",
            hint: "Separate capacity from utilisation.",
            modelOutline: ["Training shifts PPC outward (higher quality labour = potential growth)", "Idle factories place current production INSIDE the PPC"],
          },
          {
            level: "exam",
            context: "Rapid industrialisation in Vietnam",
            prompt: "Assess whether an economy should always prioritise capital goods over consumer goods to achieve growth. [12]",
            hint: "Compare short-run sacrifice with long-run PPC expansion.",
            modelOutline: ["AO1: Capital goods vs consumer goods, opportunity cost", "AO2: Outward PPC shift chain", "AO3: Living standards today, diminishing returns, depends on development stage"],
          },
        ],
      },
    },
    microChecks: [
      {
        id: "basic-mc-1",
        kind: "concept",
        prompt: "A government builds a new railway instead of a new hospital (its next best alternative). What is the opportunity cost?",
        options: [
          "The tax revenue spent on steel and wages",
          "The new hospital forgone",
          "All other public projects not built",
          "The ticket prices passengers will pay",
        ],
        correctIndex: 1,
        explanation: "Opportunity cost is strictly the single next best alternative forgone — the hospital.",
        skillDimension: "ao1",
      },
      {
        id: "basic-mc-2",
        kind: "diagram",
        prompt: "An economy cuts unemployment from 9% to 4% using existing factories. How is this shown on a PPC?",
        options: [
          "Outward shift of the entire PPC",
          "Movement from a point inside the PPC closer to the boundary",
          "Inward shift of the PPC",
          "Rotation along the consumer-goods axis only",
        ],
        correctIndex: 1,
        explanation: "Using idle resources raises actual output without expanding maximum capacity.",
        skillDimension: "diagram",
      },
      {
        id: "basic-mc-3",
        kind: "trap",
        prompt: "Which statement is POSITIVE (testable) even if it happens to be wrong?",
        options: [
          "Governments should ban single-use plastics",
          "Higher taxes are unfair to young workers",
          "Cutting interest rates always reduces inflation",
          "Healthcare ought to be free at the point of use",
        ],
        correctIndex: 2,
        explanation: "It makes a testable claim about cause and effect with no value judgement — a positive statement can be false!",
        skillDimension: "application",
      },
    ],
    starterFlashcards: [
      {
        key: "as1-opp-cost",
        kind: "definition",
        front: "Define opportunity cost (exact AO1 wording).",
        back: "The next best alternative forgone when making a choice.",
        examinerTip: "Always include 'next best' (singular) and 'forgone'.",
      },
      {
        key: "as1-ppc-inside",
        kind: "diagram",
        front: "What does a point strictly INSIDE a PPC indicate?",
        back: "Productive inefficiency / unemployed or underutilised resources. Output can rise with zero opportunity cost.",
        diagramId: "ppc",
      },
      {
        key: "as1-capital-reward",
        kind: "definition",
        front: "In Economics, what is 'capital' and what is its factor reward?",
        back: "Man-made physical goods used in production (machines, factories). Its reward is interest — NOT profit (profit rewards enterprise).",
      },
      {
        key: "as1-positive-vs-normative",
        kind: "mechanism",
        front: "How do you instantly spot a normative statement in Paper 1?",
        back: "Look for a value judgement that cannot be tested against data (cue words: should, ought, fairer, better, desirable).",
      },
    ],
  },

  "as-demand-supply": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-demand-supply",
    subtopicSlug: "overview",
    level: "AS",
    title: "Demand, Supply & Market Equilibrium",
    summary:
      "How buyers and sellers meet to set prices automatically, the difference between movements and shifts, and how consumer & producer surplus measure welfare.",
    estimatedMinutes: 40,
    definitionTerms: [
      "Demand",
      "Supply",
      "Market equilibrium",
      "Consumer surplus",
      "Producer surplus",
      "Excess demand",
      "Excess supply",
      "Price mechanism",
    ],
    exampleIds: ["opec-oil-ped-pes", "africa-commodity-tot-prebisch"],
    diagramIds: ["supply_demand"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 2)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
      { title: "Cambridge 9708 Examiner Report Guidance — Shifts vs Movements", docType: "examiner_report" },
    ],
    syncedDiagram: {
      preset: "supply_demand",
      title: "Interactive Demand & Supply Market",
      subtitle: "Shift curves, watch shortages and surpluses clear, and inspect consumer/producer surplus.",
      initialState: {
        demandIntercept: 90,
        demandSlope: 0.8,
        demandShift: 0,
        supplyIntercept: 10,
        supplySlope: 0.8,
        supplyShift: 0,
      },
      steps: [
        {
          id: "sd-axes",
          title: "1. Price (Y) and Quantity (X)",
          instruction:
            "Every market diagram puts Price (P) on the vertical axis and Quantity (Q) on the horizontal axis. Always label both axes before drawing a single line.",
          focusPart: "axes",
          statePatch: { demandShift: 0, supplyShift: 0 },
        },
        {
          id: "sd-curves",
          title: "2. Downward D, Upward S",
          instruction:
            "Demand slopes down because higher prices make goods less attractive. Supply slopes up because higher prices create higher profit incentives for firms to produce more.",
          focusPart: "curves",
          statePatch: { demandShift: 0, supplyShift: 0 },
        },
        {
          id: "sd-eq",
          title: "3. Market Equilibrium (P1, Q1)",
          instruction:
            "Where D crosses S, quantity demanded equals quantity supplied. There is no shortage, no surplus, and no pressure for price to change.",
          focusPart: "equilibrium",
          statePatch: { demandShift: 0, supplyShift: 0 },
        },
        {
          id: "sd-shift-d",
          title: "4. Non-price shock shifts Demand right",
          instruction:
            "Imagine rising incomes for a normal good. At the old price P1, buyers now want more than firms supply — creating a temporary SHORTAGE (excess demand).",
          focusPart: "shift",
          statePatch: { demandShift: 18, supplyShift: 0 },
          checkQuestion: {
            prompt: "When demand shifts RIGHT at the original price P1, what appears IMMEDIATELY before price adjusts?",
            options: [
              "Excess supply (surplus)",
              "Excess demand (shortage)",
              "Nothing changes",
              "Consumer surplus drops to zero",
            ],
            correctIndex: 1,
            explanation: "Buyers bid for more units than sellers offer at P1 — creating excess demand that drives price upward.",
          },
        },
        {
          id: "sd-adjust",
          title: "5. The price mechanism clears the shortage",
          instruction:
            "Because buyers compete for scarce stock, price gets bid UP from P1 to P2. As price rises, supply EXTENDS along S and demand contracts slightly along D2 until a new equilibrium (P2, Q2) clears the market.",
          focusPart: "adjustment",
          statePatch: { demandShift: 18, supplyShift: 0 },
        },
        {
          id: "sd-shift-s",
          title: "6. Higher input costs shift Supply left",
          instruction:
            "If energy or wage costs surge, firms supply less at every price (S shifts left). Price rises further and quantity falls — rationing scarce output to those willing to pay most.",
          focusPart: "shading",
          statePatch: { demandShift: 0, supplyShift: -18 },
        },
      ],
      examDrawChecklist: [
        "Label vertical axis 'Price (P)' and horizontal axis 'Quantity (Q)' (never forget units if given).",
        "Draw D1 downward sloping and S1 upward sloping with equilibrium P1, Q1 dotted to axes.",
        "Show shift arrow (D1 → D2 or S1 → S2) and mark new equilibrium P2, Q2.",
        "Write one sentence describing the adjustment mechanism (excess demand/supply) between P1 and P2.",
      ],
      commonDiagramErrors: [
        "Saying 'higher price shifts the demand curve left' — a price change causes a MOVEMENT along D, never a shift.",
        "Forgetting to mark the arrow showing the direction of the shift.",
        "Jumping straight from D1→D2 to P2 without explaining the excess demand/supply squeeze at P1.",
      ],
    },
    modes: {
      beginner: {
        humanStory:
          "A viral jacket drops with only 100 pieces in stock, and 500 shoppers want one. Prices jump on resale apps — that instantly tells sellers to make more and tells buyers who want it least to step aside.",
        oneSentenceIdea:
          "Prices act as a traffic controller: shortages push prices up, surpluses push prices down, until buyers and sellers match.",
        sections: [
          {
            heading: "Demand vs Quantity Demanded (the #1 trap)",
            body: "Demand is the whole curve — how much people want at EVERY price (driven by income, tastes, substitutes, complements, population). Quantity demanded is one single point on the curve (changed ONLY by the good's own price).",
            analogy: "Think of a ladder: a shift moves the whole ladder sideways; a movement climbs up or down the same ladder.",
          },
          {
            heading: "How Markets Fix Themselves (3 Functions of Price)",
            body: "Prices do three jobs automatically without a planner: (1) Signalling (high prices tell firms 'make more here'), (2) Incentive (higher profit motivates firms to expand output), and (3) Rationing (scarce goods go to those willing and able to pay).",
          },
          {
            heading: "Consumer Surplus & Producer Surplus",
            body: "Consumer surplus is the bargain buyers enjoy: the extra amount they were willing to pay above the market price. Producer surplus is the extra revenue firms receive above the minimum price they would accept to supply.",
            workedNumbers: {
              label: "Quick surplus example",
              steps: [
                "You are willing to pay $8 for an iced latte.",
                "The café charges $5.",
                "Your consumer surplus = $8 − $5 = $3.",
              ],
              takeaway: "Consumer surplus sits BELOW the demand curve and ABOVE the price line.",
            },
          },
        ],
        rememberThree: [
          "Own price = MOVEMENT along the curve. Any other factor = SHIFT of the entire curve.",
          "Shortages (excess demand) push prices UP; surpluses (excess supply) push prices DOWN.",
          "Consumer surplus = willingness to pay minus price paid. Producer surplus = price received minus minimum acceptable price.",
        ],
      },
      comprehensive: {
        whyItMatters:
          "Demand & Supply is the backbone of almost every micro and international trade question. Elasticities, taxes, subsidies, price controls, tariffs, and exchange rates are all extensions of this single diagram.",
        sections: [
          {
            heading: "Non-Price Determinants of Demand (Shifts)",
            body: "Income (normal vs inferior goods), prices of related goods (substitutes and complements), tastes and fashion, advertising, population size, expectations of future prices, and credit availability all shift the entire demand curve.",
          },
          {
            heading: "Non-Price Determinants of Supply (Shifts)",
            body: "Costs of production (wages, raw materials, energy), technology, indirect taxes (shift left), subsidies (shift right), prices of goods in joint or competitive supply, number of firms, and weather shocks all shift supply.",
          },
          {
            heading: "The Adjustment Mechanism (How to Earn Full AO2)",
            body: "Never jump straight from a shift to the new equilibrium. Always state what happens at the original price P1: a rightward demand shift creates excess demand (Qd > Qs) at P1, putting upward pressure on price. Higher price rations demand (contraction along D2) and incentivises supply (extension along S1) until P2 clears the market.",
          },
        ],
        chains: [
          {
            title: "Demand Shock → New Equilibrium",
            steps: [
              "Positive non-price shock (e.g. rising incomes for a normal good) shifts demand right (D1 → D2)",
              "At the original equilibrium price P1, Qd now exceeds Qs → excess demand (shortage)",
              "Competition among buyers bids price upward from P1 toward P2",
              "Higher price signals profit incentive to firms (extension along S) and rations buyers (contraction along D2)",
              "Market reaches new equilibrium (P2, Q2) with higher price and higher quantity",
            ],
            examSentence:
              "A rise in consumer incomes shifts demand for this normal good rightward from D1 to D2, creating excess demand at P1; upward price pressure then induces an extension along S and a contraction along D2 until equilibrium clears at (P2, Q2).",
          },
        ],
        evaluationPoints: [
          {
            criterion: "Time Period",
            argument: "Prices can spike sharply in the short run when supply cannot expand quickly.",
            dependsOn: "How quickly firms can bring new capacity online (PES).",
          },
          {
            criterion: "Ceteris Paribus",
            argument: "Demand and supply rarely shift one at a time in real markets; simultaneous shifts can leave either price or quantity ambiguous.",
            dependsOn: "The relative magnitude of each shift.",
          },
        ],
        misconceptions: [
          {
            myth: "An increase in demand causes supply to shift right.",
            reality: "A rightward shift in demand causes an EXTENSION (movement along) the existing supply curve — NOT a shift of supply.",
            examinerNote: "Classic Paper 1 & Paper 2 error. Distinguish 'shift' from 'extension/contraction' every single time.",
          },
          {
            myth: "Producer surplus is what firms are willing to pay.",
            reality: "Producer surplus is the difference between the price firms actually receive and the minimum price they are willing to accept to supply.",
            examinerNote: "Misdefining producer surplus caps AO1 at 1/2.",
          },
        ],
        rememberThree: [
          "Always trace the shortage/surplus at P1 before landing on P2.",
          "D shifts right → extension ALONG S (never 'S shifts right').",
          "Consumer surplus is above P; producer surplus is below P.",
        ],
      },
      revision: {
        coreSummary: [
          "Demand: effective demand backed by willingness AND ability to pay.",
          "Movements along D/S = change in good's own price. Shifts = all non-price factors.",
          "Three price functions: signalling, incentive, rationing.",
          "Excess demand at P1 → P rises → market clears at P2, Q2.",
          "Consumer surplus = willingness to pay − P. Producer surplus = P − minimum supply price.",
        ],
        mustKnowDefinitions: [
          { term: "Effective demand", exact: "The willingness and ability to buy a good at a given price over a given period.", trap: "Must include 'willingness AND ability'." },
          { term: "Consumer surplus", exact: "The difference between the highest price consumers are willing to pay and the price they actually pay.", trap: "Area between D curve and price line." },
          { term: "Producer surplus", exact: "The difference between the price producers receive and the minimum price they are willing to accept.", trap: "Area between S curve and price line." },
        ],
        rapidChains: [
          "Higher wages → S shifts left → shortage at P1 → P rises → contraction along D → higher P2, lower Q2",
          "Substitute gets pricier → D shifts right → excess demand at P1 → P rises → extension along S → higher P2, higher Q2",
        ],
        keyFormulas: [
          { label: "Total Revenue", formula: "P × Q" },
          { label: "Linear CS Triangle", formula: "½ × Q × (Pmax − P)" },
        ],
        examTraps: [
          "Never say 'price rises so demand shifts left'.",
          "Never skip the temporary excess demand/supply step at P1.",
        ],
      },
      exam: {
        commandGuide: [
          { command: "Explain", expectation: "Define + diagram + explicit adjustment mechanism from P1 to P2.", tariff: "8m (non-eval)" },
          { command: "Assess", expectation: "Combine shifts where relevant + evaluate magnitude/elasticity.", tariff: "8m or 12m" },
        ],
        aoBlueprint: {
          ao1: ["Exact definitions of effective demand, market equilibrium, consumer & producer surplus."],
          ao2: ["Trace D1→D2 (or S1→S2), excess demand/supply at P1, extension/contraction, new (P2, Q2)."],
          ao3: ["Evaluate relative magnitude of simultaneous shifts, elasticity (PED/PES), and time lag."],
        },
        weakVsStrong: {
          question: "Explain how the price mechanism eliminates excess demand. [8]",
          weak: "If too many people want a product, the shop puts the price up and supply increases so everyone is happy.",
          weakWhy: "No economic terminology, no signalling/incentive/rationing functions, confuses movement with shift.",
          strong: "When excess demand (Qd > Qs) exists at P1, competition among buyers bids the price upward. Higher price performs three functions: rationing scarce units (a contraction along D), signalling rising scarcity to firms, and creating a profit incentive to expand output (an extension along S). Adjustment stops at equilibrium (P2, Q2) where Qd = Qs.",
          strongWhy: "Names all three functions, uses extension/contraction accurately, and clearly states equilibrium condition.",
        },
        applicationPrompts: [
          {
            level: "familiar",
            context: "Coffee bean harvests fail due to drought while demand remains constant.",
            prompt: "Trace the new price, quantity, and consumer surplus impact.",
            hint: "Supply shifts left first — then check P1.",
            modelOutline: ["S1 → S2 left", "Shortage at P1 bids P up to P2", "Q falls to Q2, consumer surplus shrinks"],
          },
          {
            level: "unfamiliar",
            context: "Train tickets double in price, while electric scooters become 30% cheaper to buy.",
            prompt: "Predict the combined demand shift for intercity coach travel.",
            hint: "Classify train vs coach (substitute) and scooter vs coach.",
            modelOutline: ["Train is substitute → D for coach shifts right", "Direction of net shift depends on relative strength"],
          },
          {
            level: "exam",
            context: "Global crude oil supply cuts",
            prompt: "Assess the likely impact of simultaneous rising demand and falling supply on oil price and quantity. [12]",
            hint: "Price effect is certain; quantity effect depends on magnitude.",
            modelOutline: ["D right + S left", "Price unambiguously rises (P1 → P2)", "Quantity is ambiguous — depends on relative size of shifts"],
          },
        ],
      },
    },
    microChecks: [
      {
        id: "sd-mc-1",
        kind: "trap",
        prompt: "A cinema doubles ticket prices and sells fewer tickets. What happened on the demand diagram?",
        options: [
          "The demand curve shifted left",
          "An upward movement (contraction) along the demand curve",
          "The supply curve shifted left",
          "A downward movement (extension) along the demand curve",
        ],
        correctIndex: 1,
        explanation: "A change in the good's own price ALWAYS causes a movement along the existing demand curve.",
        skillDimension: "ao1",
      },
      {
        id: "sd-mc-2",
        kind: "diagram",
        prompt: "When demand shifts RIGHT and supply shifts LEFT at the same time, which outcome is ALWAYS guaranteed?",
        options: [
          "Quantity definitely rises",
          "Quantity definitely falls",
          "Price definitely rises",
          "Price stays unchanged",
        ],
        correctIndex: 2,
        explanation: "Both shifts push price upward, so price definitely rises. Quantity depends on which shift is larger.",
        skillDimension: "diagram",
      },
      {
        id: "sd-mc-3",
        kind: "concept",
        prompt: "Which statement accurately defines producer surplus?",
        options: [
          "Total revenue minus total fixed costs",
          "Price received minus the minimum price producers are willing to accept",
          "Maximum price consumers pay minus market price",
          "Quantity sold multiplied by unit price",
        ],
        correctIndex: 1,
        explanation: "Producer surplus measures the extra benefit sellers gain above their minimum acceptable supply price.",
        skillDimension: "ao1",
      },
    ],
    starterFlashcards: [
      {
        key: "as2-price-functions",
        kind: "mechanism",
        front: "Name the 3 functions of the price mechanism.",
        back: "1. Signalling (shows where scarcity is), 2. Incentive (profit motivates firms), 3. Rationing (allocates scarce goods to those willing and able to pay).",
      },
      {
        key: "as2-shift-vs-movement",
        kind: "diagram",
        front: "Demand shifts right. Does Supply shift right or extend along S?",
        back: "Supply EXTENDS along the existing S curve (movement up S) because the good's own price rose.",
        diagramId: "supply_demand",
      },
      {
        key: "as2-consumer-surplus",
        kind: "definition",
        front: "Define consumer surplus.",
        back: "The difference between the maximum price a consumer is willing to pay and the market price actually paid.",
      },
    ],
  },

  "as-elasticities": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-elasticities",
    subtopicSlug: "overview",
    level: "AS",
    title: "Price, Income & Cross Elasticities (PED, PES, YED, XED)",
    summary:
      "Measure exactly how strongly buyers and sellers react to price and income changes — and connect elasticity directly to total revenue and tax incidence.",
    estimatedMinutes: 45,
    definitionTerms: [
      "Price elasticity of demand (PED)",
      "Price elasticity of supply (PES)",
      "Income elasticity of demand (YED)",
      "Cross elasticity of demand (XED)",
      "Inferior good",
      "Normal good",
    ],
    exampleIds: ["opec-oil-ped-pes", "uk-sugar-tax-sdil"],
    diagramIds: ["tax", "supply_demand"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 2)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
      { title: "Cambridge 9708 Examiner Report Guidance — Elasticity & Tax Incidence", docType: "examiner_report" },
    ],
    syncedDiagram: {
      preset: "tax",
      title: "Elasticity & Indirect Tax Incidence",
      subtitle: "Make demand steeper (inelastic) vs flatter (elastic) and watch who pays the tax.",
      initialState: {
        demandIntercept: 95,
        demandSlope: 1.5,
        supplyIntercept: 15,
        supplySlope: 0.7,
        taxAmount: 22,
      },
      steps: [
        {
          id: "el-axes",
          title: "1. Read the steepness (slope clues)",
          instruction:
            "A steeper demand curve (like fuel or tobacco) is more price inelastic: buyers barely cut back when price jumps. Remember: PED still varies along a straight line.",
          focusPart: "axes",
          statePatch: { demandSlope: 1.5, taxAmount: 0 },
        },
        {
          id: "el-tax-shift",
          title: "2. Add a specific indirect tax",
          instruction:
            "A per-unit tax shifts the supply curve vertically upward by the tax amount (S → S + tax). Notice equilibrium price rises from P1 to P2, and quantity falls from Q1 to Q2.",
          focusPart: "shift",
          statePatch: { demandSlope: 1.5, supplySlope: 0.7, taxAmount: 22 },
        },
        {
          id: "el-consumer-burden",
          title: "3. Inelastic demand = consumers pay MOST",
          instruction:
            "Because buyers have few substitutes, producers pass almost all of the tax onto shoppers via a steep jump in price (P2 − P1).",
          focusPart: "shading",
          statePatch: { demandSlope: 1.8, supplySlope: 0.6, taxAmount: 22 },
          checkQuestion: {
            prompt: "When demand is price inelastic and supply is price elastic, who bears the larger burden of an indirect tax?",
            options: ["Producers", "Consumers", "Government", "Burden is always 50/50"],
            correctIndex: 1,
            explanation: "The more inelastic side of the market cannot easily switch away, so it absorbs most of the tax.",
          },
        },
        {
          id: "el-elastic-demand",
          title: "4. Elastic demand = producers absorb MOST",
          instruction:
            "Now flatten demand (lots of substitutes). If producers raise price, buyers flee — so firms absorb most of the tax through lower net price received.",
          focusPart: "adjustment",
          statePatch: { demandSlope: 0.45, supplySlope: 1.2, taxAmount: 22 },
        },
      ],
      examDrawChecklist: [
        "Draw D visibly steep for inelastic demand, flat for elastic demand.",
        "Shift S vertically upward by the exact tax wedge to S + tax.",
        "Label consumer burden rectangle (top: P1 to P2) and producer burden rectangle (bottom: P3 to P1).",
        "Highlight deadweight loss triangle between Q2 and Q1.",
      ],
      commonDiagramErrors: [
        "Claiming 'a linear demand curve has constant PED' — slope is constant, PED changes from ∞ at top to 0 at bottom.",
        "Forgetting to drop a vertical line from the new equilibrium down to the original S curve to locate P3 (net price to producer).",
      ],
    },
    modes: {
      beginner: {
        humanStory:
          "If cinema tickets jump 50%, you just stream at home. If insulin jumps 50%, you still have to buy it. Elasticity is simply the word economists use for how easily buyers or sellers walk away.",
        oneSentenceIdea:
          "Elastic = sensitive to change (stretchy). Inelastic = insensitive to change (sticky).",
        sections: [
          {
            heading: "The 4 Elasticities in Plain English",
            body: "PED measures how quantity demanded reacts to price. PES measures how quantity supplied reacts to price. YED measures how demand reacts to income (+ normal, − inferior). XED measures how demand for Good A reacts to the price of Good B (+ substitute, − complement).",
          },
          {
            heading: "Total Revenue Rule (Guaranteed Exam Marks)",
            body: "If demand is price INELASTIC (|PED| < 1), raising price INCREASES total revenue because quantity drops by a smaller % than price rises. If demand is price ELASTIC (|PED| > 1), lowering price increases total revenue.",
            workedNumbers: {
              label: "Worked PED & Revenue check",
              steps: [
                "Price falls from $20 → $18 (−10%).",
                "Quantity demanded rises from 100 → 125 (+25%).",
                "PED = +25% ÷ (−10%) = −2.5 (price elastic).",
                "Revenue before = $20 × 100 = $2,000. After = $18 × 125 = $2,250 (+$250).",
              ],
              takeaway: "Elastic demand: lower price → higher revenue. Inelastic demand: raise price → higher revenue.",
            },
          },
        ],
        rememberThree: [
          "PED always says 'responsiveness of QUANTITY demanded' — never just 'demand'.",
          "Sign matters: YED (+) normal / (−) inferior. XED (+) substitute / (−) complement.",
          "Whoever is more inelastic pays more of an indirect tax.",
        ],
      },
      comprehensive: {
        whyItMatters:
          "Elasticity turns qualitative theory into business and policy power. Firms use PED/YED/XED for pricing and product strategy; governments use PED/PES to forecast tax revenue and policy effectiveness.",
        sections: [
          {
            heading: "Determinants of PED (SPLAT)",
            body: "Substitutes (more = more elastic), Proportion of income (higher = more elastic), Luxury vs necessity (luxury = more elastic), Addictiveness (more = more inelastic), Time period (longer = more elastic as consumers find alternatives).",
          },
          {
            heading: "Determinants of PES",
            body: "Spare capacity, stock/inventory levels, length of production period, mobility of factors of production, and time horizon (in the long run PES is far more elastic than in the momentary or short run).",
          },
          {
            heading: "Tax Incidence & Subsidy Pass-Through",
            body: "With an indirect tax, the more price inelastic side of the market bears the larger burden. Conversely, with a subsidy, the more price inelastic side captures the larger price/income benefit.",
          },
        ],
        chains: [
          {
            title: "Inelastic Demand → Pricing Power & Higher Tax Revenue",
            steps: [
              "Good has few close substitutes and is habitual (|PED| < 1)",
              "Government levies specific tax → S shifts vertically upward (S → S + tax)",
              "Producers pass on the majority of the tax via a large price jump (P1 → P2)",
              "Percentage drop in quantity demanded is smaller than percentage rise in price",
              "Tax raises strong fiscal revenue, but fails to cut consumption dramatically",
            ],
            examSentence:
              "Because demand is highly price inelastic (|PED| < 1), producers pass most of the tax onto consumers via P2 − P1, generating substantial tax revenue while achieving only a modest contraction in quantity consumed.",
          },
        ],
        evaluationPoints: [
          {
            criterion: "Ceteris Paribus",
            argument: "Elasticity estimates assume income, tastes, and rival prices remain constant — rarely true in real markets.",
            dependsOn: "Reliability and recency of empirical data.",
          },
          {
            criterion: "Time Horizon",
            argument: "Demand and supply are both more inelastic in the short run than the long run.",
            dependsOn: "Consumer adjustment speed (e.g. switching to EVs over years).",
          },
        ],
        misconceptions: [
          {
            myth: "PED is the same as the slope of a demand curve.",
            reality: "Slope is ΔP/ΔQ (constant on a line). PED uses PERCENTAGES (%ΔQd/%ΔP), so PED falls from ∞ at the y-intercept to 0 at the x-intercept.",
            examinerNote: "Guaranteed Paper 1 MCQ trap every single year.",
          },
          {
            myth: "PED = −2.5 is 'smaller' than PED = −0.4.",
            reality: "Ignore the minus sign when judging magnitude: |−2.5| = 2.5 > 1 (elastic), |−0.4| = 0.4 < 1 (inelastic).",
            examinerNote: "Always compare absolute magnitude.",
          },
        ],
        rememberThree: [
          "Compare |PED| magnitudes, never raw negative numbers.",
          "YED and XED signs MUST be kept (positive vs negative changes the meaning).",
          "Inelastic side always bears the bigger tax burden.",
        ],
      },
      revision: {
        coreSummary: [
          "PED = %ΔQd / %ΔP | PES = %ΔQs / %ΔP | YED = %ΔQd / %ΔY | XED = %ΔQd(A) / %ΔP(B).",
          "Inelastic (|PED| < 1): raise P → TR rises.",
          "Elastic (|PED| > 1): lower P → TR rises.",
          "YED: <0 inferior, 0–1 necessity, >1 luxury.",
          "XED: + substitute, − complement, 0 unrelated.",
        ],
        mustKnowDefinitions: [
          { term: "PED", exact: "The responsiveness of quantity demanded of a good to a change in its own price.", trap: "Must say 'quantity demanded'." },
          { term: "YED", exact: "The responsiveness of demand for a good to a change in real income.", trap: "Keep the sign (+/-)." },
          { term: "XED", exact: "The responsiveness of demand for Good A to a change in the price of Good B.", trap: "Keep the sign (+/-)." },
        ],
        rapidChains: [
          "Inelastic D + tax → big price rise → small fall in Q → consumers bear most of tax",
        ],
        keyFormulas: [
          { label: "PED", formula: "%ΔQd ÷ %ΔP" },
          { label: "PES", formula: "%ΔQs ÷ %ΔP" },
          { label: "YED", formula: "%ΔQd ÷ %ΔY" },
          { label: "XED", formula: "%ΔQd(A) ÷ %ΔP(B)" },
        ],
        examTraps: [
          "Don't confuse slope with elasticity on a straight-line curve.",
          "Don't forget to state 'ceteris paribus' when defining elasticities.",
        ],
      },
      exam: {
        commandGuide: [
          { command: "Explain", expectation: "Define + calculate or show diagram + link to TR or tax incidence.", tariff: "8m (non-eval)" },
          { command: "Assess", expectation: "Weigh usefulness of elasticity estimates vs limitations (data accuracy, ceteris paribus, time).", tariff: "8m or 12m" },
        ],
        aoBlueprint: {
          ao1: ["Exact elasticity formula and 'responsiveness of quantity demanded/supplied' wording."],
          ao2: ["Link PED to total revenue changes and tax incidence rectangles (P2−P1 vs P1−P3)."],
          ao3: ["Evaluate data reliability, ceteris paribus breakdown, and short-run vs long-run elasticity shifts."],
        },
        weakVsStrong: {
          question: "Assess the usefulness of PED to a firm setting prices. [12]",
          weak: "PED is useful because firms can know if raising prices makes more money. Sometimes data is wrong though.",
          weakWhy: "No total revenue rule, no formula, and generic 'sometimes data is wrong' evaluation.",
          strong: "PED enables a firm to predict total revenue outcomes: when demand is price inelastic (|PED| < 1), raising price expands TR because the % fall in Qd is smaller than the % rise in P. However, its usefulness is limited by ceteris paribus assumptions: rival retaliation, shifting consumer incomes, and inaccurate historical survey data can invalidate past PED estimates — meaning PED works best as a short-run pricing guide alongside XED and YED.",
          strongWhy: "Quantifies the TR rule, names specific real-world limitations, and concludes with a criterion.",
        },
        applicationPrompts: [
          {
            level: "familiar",
            context: "Bus fares rise 15%, passenger numbers fall 3%.",
            prompt: "Calculate PED and state what happens to bus company revenue.",
            hint: "PED = %ΔQd ÷ %ΔP.",
            modelOutline: ["PED = −0.2 (highly inelastic)", "Total revenue rises"],
          },
          {
            level: "unfamiliar",
            context: "A supermarket cuts the price of brand-name coffee; tea sales drop by 12%.",
            prompt: "What is the sign of XED between coffee and tea?",
            hint: "Price of A fell, demand for B fell.",
            modelOutline: ["Positive XED (+)", "Coffee and tea are substitutes"],
          },
          {
            level: "exam",
            context: "UK Soft Drinks Industry Levy (SDIL)",
            prompt: "Assess whether indirect taxation is the best policy to cut consumption of demerit goods. [12]",
            hint: "Connect PED magnitude to consumption drop vs tax revenue.",
            modelOutline: ["AO1: Demerit good, specific tax", "AO2: S→S+tax, incidence if |PED|<1", "AO3: Reformulation success (SDIL −46% sugar) vs regressive impact & inelastic addiction"],
          },
        ],
      },
    },
    microChecks: [
      {
        id: "el-mc-1",
        kind: "application",
        prompt: "Price rises 10%, quantity demanded falls 4%. What is PED and what happens to total revenue?",
        options: [
          "PED = −0.4; total revenue rises",
          "PED = −2.5; total revenue falls",
          "PED = −0.4; total revenue falls",
          "PED = +0.4; total revenue rises",
        ],
        correctIndex: 0,
        explanation: "−4% ÷ 10% = −0.4 (inelastic). Because |PED| < 1, raising price raises total revenue.",
        skillDimension: "application",
      },
      {
        id: "el-mc-2",
        kind: "concept",
        prompt: "Two goods have XED = −1.6. What is their relationship?",
        options: ["Strong substitutes", "Strong complements", "Unrelated goods", "Inferior goods"],
        correctIndex: 1,
        explanation: "Negative XED means complements (joint demand), and |−1.6| > 1 means strongly related.",
        skillDimension: "ao1",
      },
      {
        id: "el-mc-3",
        kind: "diagram",
        prompt: "Along a straight-line downward-sloping demand curve, how does PED behave as price falls from top to bottom?",
        options: [
          "Stays constant everywhere",
          "Falls from ∞ at the y-intercept to 0 at the x-intercept",
          "Rises from 0 to ∞",
          "Equals −1 everywhere",
        ],
        correctIndex: 1,
        explanation: "Slope is constant, NOT elasticity. At high P/low Q, % changes in Q are huge relative to P.",
        skillDimension: "diagram",
      },
    ],
    starterFlashcards: [
      {
        key: "as3-ped-tr",
        kind: "mechanism",
        front: "When demand is price inelastic (|PED| < 1), what should a firm do to price to raise TR?",
        back: "Raise price. Quantity demanded falls by a smaller % than the % rise in price, so total revenue increases.",
      },
      {
        key: "as3-tax-incidence",
        kind: "diagram",
        front: "Who bears the larger burden of an indirect tax?",
        back: "Whichever side of the market is MORE price inelastic (steeper curve).",
        diagramId: "tax",
      },
      {
        key: "as3-yed-signs",
        kind: "definition",
        front: "What do YED < 0, 0 < YED < 1, and YED > 1 each mean?",
        back: "YED < 0: inferior good. 0 < YED < 1: normal necessity. YED > 1: normal luxury.",
      },
    ],
  },
};
