import type { CanonicalNoteRecord } from "./types";

export const AS_REST_CANONICAL_NOTES: Record<string, CanonicalNoteRecord> = {
  "as-govt-micro": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-govt-micro",
    subtopicSlug: "overview",
    level: "AS",
    title: "Government Microeconomic Intervention",
    summary:
      "How indirect taxes, subsidies, price floors, price ceilings, merit/demerit goods, and public goods reshape market outcomes — and why government failure happens.",
    estimatedMinutes: 45,
    definitionTerms: [
      "Indirect tax",
      "Subsidy",
      "Maximum price",
      "Minimum price",
      "Merit good",
      "Demerit good",
      "Public good",
      "Free rider problem",
    ],
    exampleIds: [
      "uk-sugar-tax-sdil",
      "berlin-rent-cap-ceiling",
      "scotland-alcohol-mup-floor",
      "china-ev-subsidies",
      "nhs-education-merit-goods",
    ],
    diagramIds: ["tax", "subsidy", "price_ceiling", "price_floor", "externality"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 3)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
      { title: "Cambridge 9708 Examiner Report Guidance — Price Controls & Taxes", docType: "examiner_report" },
    ],
    syncedDiagram: {
      preset: "price_ceiling",
      title: "Maximum Price (Price Ceiling) & Shortage",
      subtitle: "Set a legal price cap below equilibrium and watch excess demand emerge.",
      initialState: {
        demandIntercept: 90,
        demandSlope: 0.8,
        supplyIntercept: 10,
        supplySlope: 0.8,
        priceControl: null,
      },
      steps: [
        {
          id: "gm-eq",
          title: "1. Free-market equilibrium",
          instruction:
            "Without government intervention, rent settles at equilibrium (P1, Q1) where quantity demanded equals quantity supplied.",
          focusPart: "equilibrium",
          statePatch: { priceControl: null },
        },
        {
          id: "gm-cap",
          title: "2. Impose an effective maximum price",
          instruction:
            "To make housing affordable, the government sets a legal ceiling BELOW equilibrium (Pmax < P1). Above equilibrium it would have zero effect.",
          focusPart: "shift",
          statePatch: { priceControl: 34 },
          checkQuestion: {
            prompt: "When is a maximum price (price ceiling) effective?",
            options: [
              "Only when set BELOW equilibrium price",
              "Only when set ABOVE equilibrium price",
              "At any price equal to equilibrium",
              "Only when supply is perfectly inelastic",
            ],
            correctIndex: 0,
            explanation: "A ceiling above equilibrium leaves the market free to trade at P1; it only binds when set below P1.",
          },
        },
        {
          id: "gm-shortage",
          title: "3. Persistent excess demand (shortage)",
          instruction:
            "At Pmax, buyers want far more units (Qd) than landlords supply (Qs). The horizontal gap (Qd − Qs) is a chronic shortage — encouraging queues and parallel black markets.",
          focusPart: "shading",
          statePatch: { priceControl: 34 },
        },
      ],
      examDrawChecklist: [
        "Draw standard D and S with initial equilibrium P1, Q1.",
        "Draw horizontal line Pmax strictly BELOW P1.",
        "Mark Qs on supply and Qd on demand at Pmax, and label the gap 'Shortage (Qd − Qs)'.",
      ],
      commonDiagramErrors: [
        "Drawing a maximum price above equilibrium or a minimum price below equilibrium.",
        "Forgetting to label both Qs and Qd on the horizontal axis to show the shortage/surplus.",
      ],
    },
    modes: {
      beginner: {
        humanStory:
          "Cities cap apartment rents to help tenants afford homes. Rents drop for lucky current tenants, but landlords stop renting out flats — suddenly 200 applicants chase every single room.",
        oneSentenceIdea:
          "Every government market fix solves one problem (affordability or overconsumption) while creating a trade-off (shortages, surpluses, budget cost, or black markets).",
        sections: [
          {
            heading: "Maximum vs Minimum Prices (Easy Memory Trick)",
            body: "A MAXIMUM price (ceiling) is a cap BELOW equilibrium to help buyers — it causes a SHORTAGE (Qd > Qs). A MINIMUM price (floor) is a support ABOVE equilibrium to protect sellers or deter demerit goods — it causes a SURPLUS (Qs > Qd).",
            analogy: "Think of a house: a ceiling holds prices down from above; a floor holds prices up from below.",
          },
          {
            heading: "Public, Merit & Demerit Goods",
            body: "Public goods (streetlights, defence) are non-rival and non-excludable, so free riders stop private firms from supplying them. Merit goods (education, vaccines) are underconsumed due to information failure. Demerit goods (tobacco, alcohol) are overconsumed because people underestimate harm.",
            mustSay: ["non-rival", "non-excludable", "free-rider problem", "information failure"],
          },
        ],
        rememberThree: [
          "Effective ceiling = BELOW equilibrium → shortage. Effective floor = ABOVE equilibrium → surplus.",
          "Public goods fail because they are both non-rival AND non-excludable (free riders).",
          "Indirect tax shifts S left; subsidy shifts S right.",
        ],
      },
      comprehensive: {
        whyItMatters:
          "Government intervention appears in almost every Paper 1 MCQ set and Paper 2 essay. Examiners love asking you to compare taxes, subsidies, regulation, and information provision.",
        sections: [
          {
            heading: "Specific vs Ad Valorem Indirect Taxes",
            body: "A specific tax adds a fixed dollar amount per unit (parallel upward shift of S). An ad valorem tax adds a percentage of price (pivotal upward shift, widening as price rises). Both reduce equilibrium quantity and generate tax revenue equal to per-unit tax × Q2.",
          },
          {
            heading: "Subsidies & Government Failure",
            body: "A subsidy lowers production costs, shifting S right to encourage merit good output. Yet government failure arises when intervention worsens allocation via administrative costs, imperfect information, rent-seeking, black markets, or opportunity cost of public funds.",
          },
        ],
        chains: [
          {
            title: "Maximum Price → Black Market Risk",
            steps: [
              "Government imposes binding Pmax below equilibrium P1",
              "Quantity demanded extends along D while quantity supplied contracts along S",
              "Persistent excess demand (Qd − Qs) emerges",
              "Some buyers willing to pay above Pmax seek illegal parallel markets",
              "Price ceilings may reduce welfare unless paired with public supply or rationing",
            ],
            examSentence:
              "A binding maximum price below P1 causes excess demand (Qd − Qs), creating strong incentives for unregulated black markets where goods trade above the legal cap.",
          },
        ],
        evaluationPoints: [
          {
            criterion: "Elasticity (PED)",
            argument: "Taxes and minimum prices cut demerit consumption little when demand is addictive and price inelastic.",
            dependsOn: "Availability of close healthier substitutes.",
          },
          {
            criterion: "Policy Combination",
            argument: "Taxing sugar works far better alongside education campaigns and subsidies for healthy alternatives.",
            dependsOn: "Enforcement capacity and government budget opportunity cost.",
          },
        ],
        misconceptions: [
          {
            myth: "A minimum price is set low because 'minimum' means small.",
            reality: "An effective minimum price is set ABOVE equilibrium — it is the lowest price legally allowed.",
            examinerNote: "Reversing ceilings and floors is one of the most expensive Paper 2 mistakes.",
          },
        ],
        rememberThree: [
          "Public good = non-rival + non-excludable (not simply 'government-provided').",
          "Always compute tax/subsidy cost using the NEW quantity Q2.",
          "Name concrete government failure mechanisms (black markets, fiscal cost, admin lag).",
        ],
      },
      revision: {
        coreSummary: [
          "Specific tax = parallel left shift of S; Subsidy = right shift of S.",
          "Binding price ceiling < P1 → shortage (Qd − Qs).",
          "Binding price floor > P1 → surplus (Qs − Qd).",
          "Public goods: non-rival + non-excludable → free-rider problem → missing market.",
        ],
        mustKnowDefinitions: [
          { term: "Public good", exact: "A good that is non-rivalrous and non-excludable, leading to the free-rider problem.", trap: "Healthcare and education are merit goods, NOT pure public goods." },
          { term: "Merit good", exact: "A good judged socially desirable that is underconsumed due to information failure.", trap: "Link directly to information failure." },
        ],
        rapidChains: [
          "Subsidy → lower unit cost → S right → lower P2, higher Q2 → fiscal opportunity cost",
        ],
        keyFormulas: [
          { label: "Total Tax Revenue", formula: "Per-unit tax × Q2" },
          { label: "Total Subsidy Cost", formula: "Per-unit subsidy × Q2" },
        ],
        examTraps: [
          "Don't call public schools 'public goods' — they are excludable and rival (merit goods).",
        ],
      },
      exam: {
        commandGuide: [
          { command: "Assess", expectation: "Compare intervention effect on P, Q, stakeholders & unintended consequences.", tariff: "8m or 12m" },
        ],
        aoBlueprint: {
          ao1: ["Exact definitions of price controls, tax/subsidy, merit/demerit/public goods."],
          ao2: ["Labelled diagrams showing P1→P2, Qs vs Qd, incidence or surplus triangles."],
          ao3: ["PED magnitude, black markets, regressive burden, opportunity cost, policy mix."],
        },
        weakVsStrong: {
          question: "Assess the effectiveness of a rent cap (maximum price) on housing affordability. [12]",
          weak: "Rent caps help poor people pay less rent. However, some landlords might not like it.",
          weakWhy: "No diagram mechanism, omits shortage (Qd − Qs), weak generic evaluation.",
          strong: "A binding maximum price set below equilibrium lowers rent for existing tenants from P1 to Pmax. However, it reduces quantity supplied to Qs while extending quantity demanded to Qd, creating excess demand (Qd − Qs). Over time, landlord maintenance falls and informal key-money markets emerge, meaning rent caps should be paired with expanded housing supply to remain effective.",
          strongWhy: "Traces Qs/Qd gap, evaluates short-run vs long-run supply, and recommends a balanced policy mix.",
        },
        applicationPrompts: [
          {
            level: "familiar",
            context: "Minimum unit pricing on alcohol in Scotland",
            prompt: "Explain why consumption falls less than expected for heavy drinkers.",
            hint: "Think about addiction and |PED|.",
            modelOutline: ["Price floor above equilibrium", "Highly inelastic demand → small Q contraction", "Higher revenue retained by retailers"],
          },
          {
            level: "unfamiliar",
            context: "Subsidising electric bicycles in a congested city",
            prompt: "Analyse who gains more if bike supply is inelastic in the short run.",
            hint: "Compare price drop vs producer gain.",
            modelOutline: ["S shifts right", "Inelastic PES → small Q expansion, larger producer share"],
          },
          {
            level: "exam",
            context: "UK Soft Drinks Industry Levy (SDIL)",
            prompt: "Assess whether indirect taxation is better than regulation for reducing demerit good consumption. [12]",
            hint: "Weigh reformulation incentives vs regressive burden.",
            modelOutline: ["Tax S→S+tax + diagram", "Tiered levy incentivised −46% sugar reformulation", "Compare certainty of bans vs black-market risk"],
          },
        ],
      },
    },
    microChecks: [
      {
        id: "gm-mc-1",
        kind: "concept",
        prompt: "Which two characteristics define a pure public good?",
        options: [
          "Free and provided by government",
          "Non-rival and non-excludable",
          "Rival and excludable",
          "Overconsumed and taxed",
        ],
        correctIndex: 1,
        explanation: "Non-rivalry and non-excludability create the free-rider problem so private markets fail to supply them.",
        skillDimension: "ao1",
      },
      {
        id: "gm-mc-2",
        kind: "diagram",
        prompt: "A government imposes an effective minimum price above equilibrium. What appears?",
        options: ["Excess demand (shortage)", "Excess supply (surplus)", "Zero deadweight loss", "Rightward demand shift"],
        correctIndex: 1,
        explanation: "At a high binding floor, Qs exceeds Qd, leaving an unsold surplus.",
        skillDimension: "diagram",
      },
    ],
    starterFlashcards: [
      { key: "as4-ceiling", kind: "diagram", front: "Where must a maximum price sit to be effective, and what does it create?", back: "Strictly BELOW equilibrium price; creates persistent excess demand (shortage = Qd − Qs).", diagramId: "price_ceiling" },
      { key: "as4-public-good", kind: "definition", front: "Define a pure public good.", back: "Non-rivalrous (one person's use doesn't reduce availability) and non-excludable (cannot stop non-payers), causing the free-rider problem." },
      { key: "as4-merit-good", kind: "definition", front: "Why are merit goods underconsumed in a free market?", back: "Due to information failure (consumers underestimate private benefits) and positive externalities." },
    ],
  },

  "as-national-income": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-national-income",
    subtopicSlug: "overview",
    level: "AS",
    title: "Aggregate Demand, Aggregate Supply & Circular Flow",
    summary:
      "How an entire economy's spending and productive capacity meet to set the price level and real GDP.",
    estimatedMinutes: 40,
    definitionTerms: [
      "Aggregate demand",
      "Aggregate supply",
      "Circular flow of income",
      "Injections",
      "Leakages",
      "Macroeconomic equilibrium",
    ],
    exampleIds: ["us-2021-demand-pull-stimulus", "eurozone-2022-cost-push"],
    diagramIds: ["macro_ad_as"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 4)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
    ],
    syncedDiagram: {
      preset: "macro_ad_as",
      title: "AD / AS Macroeconomic Equilibrium",
      subtitle: "Shift AD or SRAS and watch Real GDP and Price Level respond together.",
      initialState: { demandShift: 0, supplyShift: 0, lrasMode: "classical", lrasOutput: 52 },
      steps: [
        {
          id: "ni-axes",
          title: "1. Price Level (Y) and Real GDP (X)",
          instruction: "Macro diagrams replace single-market P and Q with the economy-wide Price Level (PL) and Real GDP / Output (Y).",
          focusPart: "axes",
          statePatch: { demandShift: 0, supplyShift: 0 },
        },
        {
          id: "ni-ad",
          title: "2. Demand shock shifts AD right",
          instruction: "Rising C, I, G, or (X − M) shifts AD right — boosting real GDP and pulling the price level higher (demand-pull inflation).",
          focusPart: "shift",
          statePatch: { demandShift: 18, supplyShift: 0 },
          checkQuestion: {
            prompt: "Which component is NOT part of Aggregate Demand (AD)?",
            options: ["Consumption (C)", "Investment (I)", "Savings (S)", "Net Exports (X − M)"],
            correctIndex: 2,
            explanation: "Savings is a leakage (withdrawal) from the circular flow, not an expenditure component of AD.",
          },
        },
        {
          id: "ni-sras",
          title: "3. Energy shock shifts SRAS left",
          instruction: "A surge in oil or wage costs pushes SRAS left — causing stagflation: higher price level AND lower real GDP at the same time.",
          focusPart: "adjustment",
          statePatch: { demandShift: 0, supplyShift: -18 },
        },
      ],
      examDrawChecklist: [
        "Label axes 'Price Level (PL)' and 'Real GDP (Y)' — never P and Q.",
        "Draw AD downward sloping, SRAS upward sloping, and mark Y1, PL1.",
        "Show shift arrow and new macroeconomic equilibrium (PL2, Y2).",
      ],
      commonDiagramErrors: [
        "Writing 'Demand' and 'Supply' instead of 'AD' and 'SRAS'/'LRAS'.",
        "Drawing single-market Quantity instead of Real GDP / Real Output on the X-axis.",
      ],
    },
    modes: {
      beginner: {
        humanStory:
          "Think of a country's economy as one giant shopping mall: your spending becomes the shop's income, which pays workers' wages, which pays for their groceries.",
        oneSentenceIdea:
          "An economy grows when money injected (I + G + X) exceeds money leaking out (S + T + M) — and AD meets AS to set prices and output.",
        sections: [
          {
            heading: "AD = C + I + G + (X − M)",
            body: "Aggregate demand is total planned spending on domestic goods and services at each price level. Consumption (C) is household spending, Investment (I) is firm spending on capital goods, G is government spending, and (X − M) is net exports.",
          },
          {
            heading: "Injections vs Leakages",
            body: "Circular flow equilibrium holds when total injections (I + G + X) equal total leakages (S + T + M). When injections exceed leakages, national income expands.",
          },
        ],
        rememberThree: [
          "AD = C + I + G + (X − M).",
          "Injections = I + G + X. Leakages = S + T + M.",
          "Always label macro axes Price Level (PL) and Real GDP (Y).",
        ],
      },
      comprehensive: {
        whyItMatters:
          "Every AS and A2 macro essay builds directly on AD/AS shifts and distinguishing short-run demand shocks from supply shocks.",
        sections: [
          {
            heading: "Why AD Slopes Downward",
            body: "Three effects explain the negative slope: the wealth effect (higher prices erode real purchasing power), the interest-rate effect (higher prices raise demand for money and push up interest rates), and the international competitiveness effect (domestic exports become pricier).",
          },
          {
            heading: "SRAS vs LRAS",
            body: "SRAS shifts when input costs change (wages, energy, raw materials, indirect taxes). LRAS shifts only when the quantity or quality of factors of production or technology improves.",
          },
        ],
        chains: [
          {
            title: "Rising Interest Rates → Lower AD",
            steps: [
              "Central bank raises interest rates",
              "Cost of borrowing rises and reward to saving rises",
              "Households cut consumption (C) and firms delay investment (I)",
              "AD shifts left (AD1 → AD2)",
              "Price level eases and real GDP growth slows",
            ],
            examSentence:
              "Higher interest rates increase borrowing costs and the incentive to save, contracting C and I and shifting AD leftward from AD1 to AD2.",
          },
        ],
        evaluationPoints: [
          {
            criterion: "Spare Capacity",
            argument: "An outward AD shift raises real GDP strongly if the economy has high unemployment, but mainly causes inflation near full capacity.",
            dependsOn: "Shape of the AS curve and size of the output gap.",
          },
        ],
        misconceptions: [
          {
            myth: "Buying shares on the stock market counts as 'Investment (I)' in AD.",
            reality: "In macroeconomics, Investment (I) means spending by firms on new physical capital goods (machinery, factories, software).",
            examinerNote: "Always keep financial assets separate from real capital investment.",
          },
        ],
        rememberThree: [
          "AD shifts = C, I, G, or (X − M) change.",
          "SRAS shifts = short-run production costs change.",
          "LRAS shifts = productive capacity changes.",
        ],
      },
      revision: {
        coreSummary: [
          "AD = C + I + G + (X − M).",
          "Equilibrium in circular flow: I + G + X = S + T + M.",
          "SRAS left = cost-push inflation + falling output (stagflation).",
        ],
        mustKnowDefinitions: [
          { term: "Aggregate demand", exact: "Total planned expenditure on domestic goods and services at a given price level over a period.", trap: "Do not confuse with single-market demand." },
        ],
        rapidChains: ["Energy spike → SRAS left → higher PL, lower Y → stagflation"],
        keyFormulas: [{ label: "Aggregate Demand", formula: "AD = C + I + G + (X − M)" }],
        examTraps: ["Never label AD/AS axes 'P' and 'Q' — use PL and Real GDP (Y)."],
      },
      exam: {
        commandGuide: [{ command: "Explain", expectation: "Define AD/SRAS + labelled diagram + component chain.", tariff: "8m (non-eval)" }],
        aoBlueprint: {
          ao1: ["Exact AD formula and distinction between SRAS vs LRAS."],
          ao2: ["Trace shock → C/I/G/(X−M) or cost → AD/SRAS shift → PL & Real GDP."],
          ao3: ["Spare capacity, time lag, and relative size of shock."],
        },
        weakVsStrong: {
          question: "Explain how an energy price spike affects macroeconomic equilibrium. [8]",
          weak: "Oil gets expensive so things cost more and the economy drops.",
          weakWhy: "No SRAS shift, no diagram notation, no mention of stagflation.",
          strong: "Higher energy prices raise firms' unit production costs, shifting SRAS leftward from SRAS1 to SRAS2. Real GDP contracts from Y1 to Y2 while the general price level rises from PL1 to PL2 — resulting in cost-push inflation alongside weaker growth (stagflation).",
          strongWhy: "Precise curve shift, exact PL/Y notation, names cost-push inflation.",
        },
        applicationPrompts: [
          { level: "familiar", context: "Government cuts income taxes during a recession.", prompt: "Trace the AD shift and impact on Y and PL.", hint: "Disposable income rises → C rises.", modelOutline: ["AD right", "Real GDP rises strongly if spare capacity exists"] },
          { level: "unfamiliar", context: "A sudden global microchip shortage hits factories.", prompt: "Which curve shifts and what happens to PL and Y?", hint: "Input cost shock.", modelOutline: ["SRAS left", "Higher PL, lower Y"] },
          { level: "exam", context: "Eurozone 2022 energy shock", prompt: "Assess the macroeconomic impact of a sharp rise in imported energy prices. [12]", hint: "Compare short-run cost-push pain vs long-run adjustment.", modelOutline: ["SRAS left", "PL↑ Y↓", "Depends on wage-price spiral & policy response"] },
        ],
      },
    },
    microChecks: [
      { id: "ni-mc-1", kind: "concept", prompt: "Which set lists ONLY leakages from the circular flow?", options: ["S, T, M", "I, G, X", "C, I, G", "S, I, T"], correctIndex: 0, explanation: "Savings, Taxation, and Imports withdraw spending from domestic circulation.", skillDimension: "ao1" },
      { id: "ni-mc-2", kind: "diagram", prompt: "A sudden fall in global oil prices shifts which macro curve?", options: ["AD left", "SRAS right", "SRAS left", "AD right only"], correctIndex: 1, explanation: "Lower energy costs reduce firms' production costs, shifting SRAS right.", skillDimension: "diagram" },
    ],
    starterFlashcards: [
      { key: "as5-ad-formula", kind: "definition", front: "State the Aggregate Demand formula.", back: "AD = C + I + G + (X − M): Consumption + Investment + Government spending + Net exports." },
      { key: "as5-injections", kind: "definition", front: "What are the 3 injections and 3 leakages in the circular flow?", back: "Injections: Investment (I), Government spending (G), Exports (X). Leakages: Savings (S), Taxation (T), Imports (M)." },
      { key: "as5-sras-left", kind: "diagram", front: "What does a leftward shift of SRAS cause?", back: "Cost-push inflation (higher PL) AND lower real GDP (Y) — stagflation.", diagramId: "macro_ad_as" },
    ],
  },

  "as-macro-indicators": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-macro-indicators",
    subtopicSlug: "overview",
    level: "AS",
    title: "Economic Growth, Inflation & Unemployment",
    summary:
      "How economists measure living standards, price stability, and joblessness — and the hidden traps inside headline numbers.",
    estimatedMinutes: 40,
    definitionTerms: ["Inflation", "Deflation", "Disinflation", "Economic growth", "Unemployment", "Consumer price index (CPI)"],
    exampleIds: ["eurozone-2022-cost-push", "us-2021-demand-pull-stimulus"],
    diagramIds: ["macro_ad_as", "ppc"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 4)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
    ],
    syncedDiagram: {
      preset: "macro_ad_as",
      title: "Demand-Pull vs Cost-Push Inflation",
      subtitle: "Compare AD shifting right against SRAS shifting left on the same graph.",
      initialState: { demandShift: 16, supplyShift: 0, lrasMode: "classical", lrasOutput: 52 },
      steps: [
        { id: "mi-axes", title: "1. Read Price Level & Real GDP", instruction: "Macro inflation graphs always track economy-wide Price Level (PL) against Real GDP (Y).", focusPart: "axes", statePatch: { demandShift: 0, supplyShift: 0 } },
        { id: "mi-dp", title: "2. Demand-pull inflation", instruction: "Too much spending chasing too few goods shifts AD right — raising PL and pushing Y above full capacity.", focusPart: "shift", statePatch: { demandShift: 18, supplyShift: 0 } },
        { id: "mi-cp", title: "3. Cost-push inflation", instruction: "Rising wages or imported oil costs push SRAS left — raising PL while shrinking real GDP (Y).", focusPart: "adjustment", statePatch: { demandShift: 0, supplyShift: -18 }, checkQuestion: { prompt: "If annual inflation drops from 7% to 3%, what is happening to average prices?", options: ["Prices are falling", "Prices are still rising, just more slowly (disinflation)", "Prices are frozen", "Deflation has started"], correctIndex: 1, explanation: "A positive but smaller inflation rate is disinflation, NOT deflation." } },
      ],
      examDrawChecklist: ["Label PL and Real GDP clearly.", "Distinguish AD right (demand-pull) from SRAS left (cost-push)."],
      commonDiagramErrors: ["Confusing falling inflation (disinflation) with falling price level (deflation)."],
    },
    modes: {
      beginner: {
        humanStory: "Imagine your salary rises 4% this year, but groceries and rent jump 8%. On paper you earned more — in real life you got poorer.",
        oneSentenceIdea: "Real figures strip out inflation so we see what households can genuinely buy, not just bigger numbers on banknotes.",
        sections: [
          { heading: "Inflation vs Disinflation vs Deflation", body: "Inflation is a sustained rise in the general price level. Disinflation means prices are still rising, just slower (e.g. 6% → 3%). Deflation is a sustained FALL in the general price level (negative %)." },
          { heading: "The 3 Core Types of Unemployment", body: "Frictional (short-term between jobs), Structural (skills mismatch from changing industries), and Cyclical/Demand-deficient (recessionary downturn lowering AD)." },
        ],
        rememberThree: ["Real GDP adjusts for inflation; Nominal GDP does not.", "Disinflation = slower rising prices; Deflation = falling prices.", "Cyclical unemployment rises in recessions when AD falls."],
      },
      comprehensive: {
        whyItMatters: "Macro policy questions depend on diagnosing the exact cause of inflation or unemployment before choosing a remedy.",
        sections: [
          { heading: "Measuring Inflation via CPI", body: "CPI tracks a weighted basket of typical household goods. Limitations include changing tastes, quality improvements, and unrepresentative weights for low- vs high-income families." },
          { heading: "Causes & Consequences of Unemployment", body: "Beyond lost output (operating inside the PPC), unemployment erodes human capital (hysteresis), lowers tax receipts, and raises welfare spending." },
        ],
        chains: [
          { title: "Cost-Push Shock → Lower Real Wages", steps: ["Imported energy rises sharply", "SRAS shifts left", "General price level climbs faster than nominal wages", "Purchasing power of wages falls", "Households cut real consumption"], examSentence: "When inflation outpaces nominal wage growth, real disposable incomes contract, dampening household consumption." },
        ],
        evaluationPoints: [{ criterion: "Measurement Limits", argument: "Headline GDP ignores income inequality, shadow economy, and environmental degradation.", dependsOn: "Use of complementary indicators like real GDP per capita and inequality metrics." }],
        misconceptions: [{ myth: "Deflation is always good because goods get cheaper.", reality: "Prolonged deflation encourages consumers to delay spending, increases real debt burdens, and deepens recessions.", examinerNote: "Distinguish benign supply-side deflation from demand-deficient deflation." }],
        rememberThree: ["Nominal vs Real GDP is tested every year.", "CPI measures weighted basket changes, not individual prices.", "Policy depends on the cause (demand-pull vs cost-push)."],
      },
      revision: {
        coreSummary: ["Real GDP = Nominal GDP stripped of inflation.", "Inflation: sustained rise in PL. Disinflation: slower rise. Deflation: negative rise.", "Unemployment types: frictional, structural, cyclical."],
        mustKnowDefinitions: [{ term: "Inflation", exact: "A sustained increase in the general price level over a period of time.", trap: "A one-off price rise in one good is NOT inflation." }],
        rapidChains: ["Recession → lower AD → cyclical unemployment → inside PPC"],
        keyFormulas: [{ label: "Inflation Rate", formula: "(CPI₂ − CPI₁) ÷ CPI₁ × 100" }],
        examTraps: ["Do not say 'unemployment is everyone without a job' — they must be willing, able, and actively seeking work."],
      },
      exam: {
        commandGuide: [{ command: "Assess", expectation: "Weigh costs of inflation/unemployment by severity, cause, and who bears the burden.", tariff: "8m or 12m" }],
        aoBlueprint: { ao1: ["Accurate definitions of inflation, CPI, real GDP, unemployment."], ao2: ["Link AD/SRAS shifts to real wages, output gaps, and PPC."], ao3: ["Expected vs unexpected inflation, mild vs hyperinflation, duration of unemployment."] },
        weakVsStrong: { question: "Assess whether inflation is always harmful to an economy. [12]", weak: "Inflation is bad because prices go up and people cannot afford anything.", weakWhy: "Assumes nominal incomes never adjust and ignores low stable inflation benefits.", strong: "High, unanticipated inflation erodes purchasing power, distorts price signals, and reduces export competitiveness. However, low stable inflation (~2%) can support growth by preventing deflationary expectations and helping firms adjust real wages smoothly.", strongWhy: "Separates rate/expectation criteria and gives a nuanced conclusion." },
        applicationPrompts: [
          { level: "familiar", context: "CPI rises from 100 to 104, nominal wages rise 6%.", prompt: "Did real wages rise or fall?", hint: "Compare nominal % vs inflation %.", modelOutline: ["Real wages rose ~2%"] },
          { level: "unfamiliar", context: "Coal miners lose jobs as solar farms expand.", prompt: "Classify this unemployment type.", hint: "Skills mismatch.", modelOutline: ["Structural unemployment"] },
          { level: "exam", context: "US 2021 stimulus boom", prompt: "Assess whether demand-pull inflation is easier to control than cost-push inflation. [12]", hint: "Compare policy conflicts on PL and Y.", modelOutline: ["Contractionary policy fixes AD-pull cleanly", "Cost-push creates PL vs Y trade-off"] },
        ],
      },
    },
    microChecks: [
      { id: "mi-mc-1", kind: "concept", prompt: "To be counted as officially unemployed, a person must be:", options: ["Any adult not working", "Without work, able, willing, and actively seeking employment", "Only people receiving welfare", "Retired workers"], correctIndex: 1, explanation: "Students, retirees, and discouraged workers outside the labour force are not counted.", skillDimension: "ao1" },
      { id: "mi-mc-2", kind: "trap", prompt: "Which type of inflation also lowers real GDP in the short run?", options: ["Demand-pull inflation", "Cost-push inflation", "Disinflation", "Mild inflation"], correctIndex: 1, explanation: "SRAS shifting left pushes PL up while pulling real GDP down.", skillDimension: "diagram" },
    ],
    starterFlashcards: [
      { key: "as6-disinflation", kind: "definition", front: "Distinguish disinflation from deflation.", back: "Disinflation = a slower positive rate of price rises (e.g. 6% → 3%). Deflation = a sustained fall in the general price level (negative %)." },
      { key: "as6-unemp-types", kind: "mechanism", front: "Name the 3 main types of unemployment in AS 9708.", back: "Frictional (between jobs), Structural (skills/industry mismatch), Cyclical (insufficient AD during downturns)." },
      { key: "as6-real-gdp", kind: "definition", front: "How does Real GDP differ from Nominal GDP?", back: "Real GDP is adjusted for inflation (constant prices) to show actual volume of output." },
    ],
  },

  "as-macro-policy": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-macro-policy",
    subtopicSlug: "overview",
    level: "AS",
    title: "AS Macroeconomic Policy (Fiscal, Monetary & Supply-Side)",
    summary:
      "How governments and central banks steer the economy using taxes, spending, interest rates, and productivity reforms — and the conflicts between them.",
    estimatedMinutes: 45,
    definitionTerms: ["Fiscal policy", "Monetary policy", "Supply-side policy", "Budget deficit", "Interest rate"],
    exampleIds: ["fed-boe-rate-hikes-monetary", "singapore-supply-side-lras", "uk-2022-mini-budget-crowding-out"],
    diagramIds: ["macro_ad_as"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 5)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
    ],
    syncedDiagram: {
      preset: "macro_ad_as",
      title: "Demand-Side vs Supply-Side Policy Shifts",
      subtitle: "See why supply-side growth eases inflation while demand-side growth can raise prices.",
      initialState: { demandShift: 15, supplyShift: 0, lrasMode: "classical", lrasOutput: 52, lrasShift: 0 },
      steps: [
        { id: "mp-base", title: "1. Baseline equilibrium", instruction: "Start at (PL1, Y1) before applying demand-side or supply-side instruments.", focusPart: "equilibrium", statePatch: { demandShift: 0, lrasShift: 0 } },
        { id: "mp-exp", title: "2. Expansionary Fiscal/Monetary Policy", instruction: "Lower taxes or interest rates shift AD right — raising real GDP quickly, but risking higher inflation.", focusPart: "shift", statePatch: { demandShift: 18, lrasShift: 0 } },
        { id: "mp-ss", title: "3. Supply-side policy shifts LRAS right", instruction: "Education, infrastructure, and deregulation expand productive capacity — raising potential output WITHOUT driving up the price level.", focusPart: "adjustment", statePatch: { demandShift: 0, lrasShift: 16 }, checkQuestion: { prompt: "What is the biggest disadvantage of supply-side policies?", options: ["They always cause hyperinflation", "Long time lags before productive capacity expands", "They eliminate exports", "They lower potential GDP"], correctIndex: 1, explanation: "Education and infrastructure take years to shift LRAS right." } },
      ],
      examDrawChecklist: ["Show AD1→AD2 for demand-side policy.", "Show LRAS1→LRAS2 for supply-side policy."],
      commonDiagramErrors: ["Using supply-side policies to claim an instant fix for a sudden recession."],
    },
    modes: {
      beginner: {
        humanStory: "When a car slows on a hill, you can press the gas pedal (fiscal/monetary demand) or upgrade the engine (supply-side policy).",
        oneSentenceIdea: "Fiscal uses taxes/spending, monetary uses interest rates/money supply, and supply-side expands long-run capacity.",
        sections: [
          { heading: "Demand-Side vs Supply-Side", body: "Demand-side policies (fiscal and monetary) move AD right or left quickly. Supply-side policies (training, R&D, deregulation, infrastructure) raise productivity and shift LRAS right over the long run." },
        ],
        rememberThree: ["Fiscal = government taxes & spending (G, T).", "Monetary = central bank interest rates & money supply.", "Supply-side = productivity & LRAS (long time lags)."],
      },
      comprehensive: {
        whyItMatters: "Policy comparison essays are a staple of Paper 2 Section C.",
        sections: [
          { heading: "Fiscal & Monetary Trade-offs", body: "Expansionary fiscal policy may widen the budget deficit and push up borrowing costs. Monetary policy acts faster without legislative delays, yet faces transmission lags of 12–18 months." },
          { heading: "Market-Based vs Interventionist Supply-Side", body: "Market-based policies cut taxes and deregulate to boost incentives. Interventionist policies fund public education, transport, and R&D directly." },
        ],
        chains: [
          { title: "Monetary Tightening → Lower Inflation", steps: ["Central bank lifts interest rates", "Borrowing costs climb; saving rewards rise", "C and I fall, currency appreciates reducing (X − M)", "AD shifts left", "Demand-pull inflation cools"], examSentence: "Higher interest rates dampen C, I, and net exports (via exchange rate appreciation), shifting AD left to relieve demand-pull inflation." },
        ],
        evaluationPoints: [{ criterion: "Time Lags", argument: "Supply-side policies avoid inflation trade-offs but take years to deliver results.", dependsOn: "Urgency of the macro shock." }],
        misconceptions: [{ myth: "Higher government spending always boosts real GDP proportionally.", reality: "Near full capacity, extra AD mainly raises the price level instead of real output.", examinerNote: "Check the position on the AS curve." }],
        rememberThree: ["Always separate who controls fiscal (government) vs monetary (central bank).", "Supply-side fixes capacity, not sudden downturns.", "Name policy conflicts (inflation vs unemployment, growth vs BoP)."],
      },
      revision: {
        coreSummary: ["Fiscal: G and T. Monetary: interest rates. Supply-side: LRAS.", "Macro conflict: boosting AD cuts cyclical unemployment but risks demand-pull inflation & import surge."],
        mustKnowDefinitions: [{ term: "Fiscal policy", exact: "Use of government spending and taxation to influence aggregate demand and the macroeconomy.", trap: "Do not confuse with interest rates (monetary)." }],
        rapidChains: ["Higher interest rate → lower C & I + stronger currency → AD left → lower inflation"],
        keyFormulas: [{ label: "Budget Balance", formula: "Government Revenue (T) − Government Spending (G)" }],
        examTraps: ["Never assign interest-rate decisions to 'the government' if the central bank is independent."],
      },
      exam: {
        commandGuide: [{ command: "Assess", expectation: "Compare two policies directly using time lag, inflation risk, fiscal cost & equity.", tariff: "12m" }],
        aoBlueprint: { ao1: ["Accurate definition of each policy instrument."], ao2: ["Full transmission mechanism → AD/LRAS diagram."], ao3: ["Time lags, policy conflicts, debt sustainability, spare capacity."] },
        weakVsStrong: { question: "Assess whether monetary policy is better than fiscal policy to reduce inflation. [12]", weak: "Monetary policy uses interest rates which is good. Fiscal policy uses taxes.", weakWhy: "Zero transmission mechanism or comparative judgement.", strong: "Monetary tightening raises interest rates to curb C, I, and (X−M) via appreciation, acting swiftly without budget politics. However, transmission lags take 12–18 months and hit mortgage borrowers unevenly, so targeted fiscal restraint may complement rate hikes during severe demand-pull surges.", strongWhy: "Compares speed, distributional impact, and complementary policy mix." },
        applicationPrompts: [
          { level: "familiar", context: "Central bank hikes rates from 1% to 5%.", prompt: "Trace 2 channels that reduce AD.", hint: "Borrowing + exchange rate.", modelOutline: ["Higher borrowing cost → lower C & I", "Hot money inflow → stronger currency → lower X−M"] },
          { level: "unfamiliar", context: "Singapore invests heavily in port automation & skills grants.", prompt: "Which curve shifts and what happens to PL & Y?", hint: "Long-run capacity.", modelOutline: ["LRAS shifts right", "Higher potential GDP with non-inflationary growth"] },
          { level: "exam", context: "UK 2022 mini-budget", prompt: "Assess the risks of debt-funded tax cuts when an economy is near full capacity. [12]", hint: "AD right + vertical LRAS + borrowing costs.", modelOutline: ["Minimal Y gain, high PL spike", "Rising gilt yields crowd out private investment"] },
        ],
      },
    },
    microChecks: [
      { id: "mp-mc-1", kind: "concept", prompt: "Which policy is controlled by a central bank to manage inflation?", options: ["Income tax rates", "Interest rates", "Public school funding", "Import tariffs"], correctIndex: 1, explanation: "Interest rates are the primary monetary policy instrument.", skillDimension: "ao1" },
      { id: "mp-mc-2", kind: "application", prompt: "Which policy aims specifically to shift LRAS rightward?", options: ["Cutting VAT temporarily", "Investing in STEM education & broadband infrastructure", "Raising interest rates", "Increasing unemployment benefits"], correctIndex: 1, explanation: "Improving human capital and infrastructure expands long-run productive capacity.", skillDimension: "application" },
    ],
    starterFlashcards: [
      { key: "as7-fiscal-vs-monetary", kind: "definition", front: "Distinguish fiscal policy from monetary policy.", back: "Fiscal = government spending (G) and taxation (T). Monetary = central bank interest rates and money supply." },
      { key: "as7-supply-lag", kind: "mechanism", front: "Why do supply-side policies fail to solve a sudden recession alone?", back: "They suffer long time lags (years for training/infrastructure to shift LRAS right)." },
      { key: "as7-rate-transmission", kind: "mechanism", front: "Give 3 channels through which higher interest rates reduce AD.", back: "1. Lower consumption (higher saving/mortgage cost), 2. Lower investment (costlier loans), 3. Lower net exports (currency appreciates)." },
    ],
  },

  "as-international-trade": {
    syllabusVersion: "9708-2026-2028",
    topicSlug: "as-international-trade",
    subtopicSlug: "overview",
    level: "AS",
    title: "International Trade, Protectionism, BoP & Exchange Rates",
    summary:
      "Why countries trade, how tariffs shift welfare, how exchange rates move in forex markets, and how current account deficits occur.",
    estimatedMinutes: 45,
    definitionTerms: ["Comparative advantage", "Terms of trade", "Tariff", "Quota", "Balance of payments", "Current account", "Exchange rate"],
    exampleIds: ["us-china-steel-ev-tariffs", "swiss-franc-appreciation-forex", "uk-brexit-gbp-depreciation-jcurve"],
    diagramIds: ["tariff", "forex", "j_curve"],
    sourceCitations: [
      { title: "Cambridge 9708 Official Syllabus (AS Unit 6)", docType: "syllabus" },
      { title: "Cambridge 9708 Master Definition Catalogue", docType: "notes" },
    ],
    syncedDiagram: {
      preset: "tariff",
      title: "Import Tariff & Welfare Loss",
      subtitle: "Raise a tariff above world price and see domestic producers gain while society loses efficiency.",
      initialState: { worldPrice: 28, tariffAmount: 14, tradeMode: "tariff" },
      steps: [
        { id: "it-world", title: "1. Free trade at world price Pw", instruction: "Consumers enjoy low world price Pw and import the entire gap between domestic Qd and Qs.", focusPart: "equilibrium", statePatch: { worldPrice: 28, tariffAmount: 0 } },
        { id: "it-tariff", title: "2. Impose an import tariff", instruction: "The tariff lifts price to Pw + tariff. Domestic production expands and imports shrink.", focusPart: "shift", statePatch: { worldPrice: 28, tariffAmount: 14 } },
        { id: "it-dwl", title: "3. Compare tariff revenue vs welfare loss", instruction: "Government collects tariff revenue, but two deadweight loss triangles appear — leaving net society welfare lower.", focusPart: "shading", statePatch: { worldPrice: 28, tariffAmount: 14 }, checkQuestion: { prompt: "Who loses directly when a government imposes an import tariff?", options: ["Domestic consumers (higher price & lower consumption)", "Domestic producers", "Government tariff revenue", "Foreign governments only"], correctIndex: 0, explanation: "Domestic consumers lose consumer surplus due to higher price and reduced quantity consumed." } },
      ],
      examDrawChecklist: ["Label domestic D & S, horizontal Pw, and shifted Pw + tariff.", "Shade tariff revenue rectangle and the two deadweight loss triangles."],
      commonDiagramErrors: ["Showing tariff as a shift of domestic supply rather than an upward shift of the horizontal world supply curve."],
    },
    modes: {
      beginner: {
        humanStory: "Even if a surgeon is the fastest typist in the hospital, they still hire an assistant to type — because doing surgery earns way more per hour. Countries do the exact same thing with trade.",
        oneSentenceIdea: "Countries gain from trading when each specialises in what it makes at the lowest opportunity cost.",
        sections: [
          { heading: "Tariffs vs Quotas", body: "A tariff is a tax on imports (raises government revenue). A quota is a physical limit on import volume (no direct government tax revenue unless licences are sold). Both raise domestic price and protect local jobs at consumers' expense." },
          { heading: "Exchange Rates & Trade", body: "A depreciation (weaker currency) makes exports cheaper for foreigners and imports pricier for locals — boosting (X − M) over time if demand is elastic." },
        ],
        rememberThree: ["Comparative advantage = lowest opportunity cost (not just highest output).", "Tariffs raise price AND government revenue; quotas cap volume.", "Current account = goods + services + primary income + secondary income."],
      },
      comprehensive: {
        whyItMatters: "Unit 6 closes AS Level and links straight into A2 globalisation, J-curve, and Marshall-Lerner essays.",
        sections: [
          { heading: "Terms of Trade", body: "Terms of trade index = (Index of export prices ÷ Index of import prices) × 100. An improvement means each unit of exports buys more imports." },
          { heading: "Protectionism Arguments vs Costs", body: "Justifications include infant industries, strategic defence goods, and preventing dumping. Costs include retaliation, higher input costs for domestic firms, consumer surplus loss, and deadweight loss." },
        ],
        chains: [
          { title: "Tariff → Welfare Loss", steps: ["Tariff raises import price from Pw to Pw + tariff", "Domestic Qs rises; Qd falls; imports shrink", "Government collects tariff revenue rectangle", "Inefficient domestic production replaces cheaper imports + consumer surplus shrinks", "Net society welfare falls by the two deadweight loss triangles"], examSentence: "Although a tariff raises domestic producer surplus and government revenue, the loss in consumer surplus exceeds both gains, creating net deadweight welfare loss." },
        ],
        evaluationPoints: [{ criterion: "Retaliation Risk", argument: "Tariffs protect jobs only if trading partners do not impose matching tariffs on exports.", dependsOn: "Trade agreements (WTO) and relative bargaining power." }],
        misconceptions: [{ myth: "An improving terms of trade always improves the current account.", reality: "Higher export prices can reduce export volume if export demand is price elastic.", examinerNote: "Separate price ratio (ToT) from total trade value (current account)." }],
        rememberThree: ["Distinguish absolute vs comparative advantage using opportunity cost ratios.", "Always shade the TWO deadweight loss triangles on a tariff diagram.", "Keep current account separate from exchange rate appreciation."],
      },
      revision: {
        coreSummary: ["Comparative advantage = lower opportunity cost.", "ToT = (Export Price Index ÷ Import Price Index) × 100.", "Tariff raises P, cuts imports, creates tax revenue + 2 DWL triangles."],
        mustKnowDefinitions: [{ term: "Comparative advantage", exact: "The ability of a country to produce a good at a lower opportunity cost than another country.", trap: "Always mention opportunity cost." }],
        rapidChains: ["Depreciation → cheaper exports, pricier imports → higher (X − M) if elastic"],
        keyFormulas: [{ label: "Terms of Trade", formula: "(Px ÷ Pm) × 100" }],
        examTraps: ["Never confuse a balance of payments deficit with a government budget deficit."],
      },
      exam: {
        commandGuide: [{ command: "Assess", expectation: "Weigh tariff/protectionism gains vs consumer welfare loss & retaliation.", tariff: "12m" }],
        aoBlueprint: { ao1: ["Accurate definition of tariff, quota, comparative advantage, current account."], ao2: ["Labelled tariff or forex diagram with welfare areas."], ao3: ["Retaliation, infant-industry exit risk, PED magnitude."] },
        weakVsStrong: { question: "Assess whether tariffs are an effective policy to correct a current account deficit. [12]", weak: "Tariffs stop imports so the deficit goes away.", weakWhy: "Ignores retaliation, higher input costs, and welfare loss.", strong: "Tariffs raise import prices from Pw to Pw+t, reducing import volume and generating revenue. Yet domestic consumers suffer deadweight welfare loss, domestic exporters face costlier imported inputs, and foreign retaliation can cut exports — leaving the current account improvement temporary or negative.", strongWhy: "Integrates tariff welfare analysis with real-world retaliation." },
        applicationPrompts: [
          { level: "familiar", context: "Country raises tariff on imported steel.", prompt: "Name 2 winners and 2 losers.", hint: "Check producer/govt vs consumers/car makers.", modelOutline: ["Winners: domestic steel firms & govt revenue", "Losers: consumers & firms using steel as input"] },
          { level: "unfamiliar", context: "Currency appreciates 15% due to safe-haven inflows.", prompt: "Predict impact on exporters and inflation.", hint: "Exports pricier, imports cheaper.", modelOutline: ["Export demand falls", "Imported inflation eases"] },
          { level: "exam", context: "US–China steel & EV tariffs", prompt: "Assess whether protectionism delivers net economic benefits. [12]", hint: "Compare infant/strategic arguments vs DWL & retaliation.", modelOutline: ["Tariff diagram + DWL", "Retaliation & higher input costs"] },
        ],
      },
    },
    microChecks: [
      { id: "it-mc-1", kind: "concept", prompt: "A country has a comparative advantage in textiles when it can produce them at:", options: ["Higher total output", "Lower opportunity cost than another country", "Lower absolute wages only", "Zero capital cost"], correctIndex: 1, explanation: "Comparative advantage is strictly defined by lower opportunity cost.", skillDimension: "ao1" },
      { id: "it-mc-2", kind: "diagram", prompt: "On an import tariff diagram, which stakeholders GAIN directly?", options: ["Domestic consumers only", "Domestic producers and government", "Foreign exporters", "Everyone equally"], correctIndex: 1, explanation: "Domestic producers gain surplus and government collects tariff revenue.", skillDimension: "diagram" },
    ],
    starterFlashcards: [
      { key: "as8-comp-adv", kind: "definition", front: "Define comparative advantage.", back: "When a country can produce a good at a lower opportunity cost than another country." },
      { key: "as8-tot", kind: "definition", front: "Write the Terms of Trade formula.", back: "(Index of export prices ÷ Index of import prices) × 100." },
      { key: "as8-tariff", kind: "diagram", front: "State the 2 deadweight loss effects of an import tariff.", back: "Production inefficiency (high-cost domestic firms replace cheaper imports) + consumption loss (buyers priced out).", diagramId: "tariff" },
    ],
  },
};
