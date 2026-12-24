import { CAMBRIDGE_9708_TOPICS } from "@/lib/mcq-domain";
import type { DiagramPreset } from "@/lib/diagram-lab/types";
import type { QualificationTrack, SyllabusNode } from "./types";

const SYLLABUS_METADATA: Record<
  string,
  Omit<SyllabusNode, "slug" | "unitLabel" | "level" | "domain" | "title" | "subtopics" | "revisionTip">
> = {
  "as-basic-ideas": {
    shortTitle: "Basic Ideas & PPC",
    order: 1,
    estimatedMinutes: 45,
    examWeight: "high",
    prerequisiteSlugs: [],
    diagramPresets: ["ppc"],
    exampleIds: ["vietnam-ppc-growth", "bangladesh-rmg-fdi-export-led"],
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
    sprint30DayRange: [1, 2],
    sprint60DayRange: [1, 3],
  },
  "as-demand-supply": {
    shortTitle: "Demand & Supply",
    order: 2,
    estimatedMinutes: 55,
    examWeight: "high",
    prerequisiteSlugs: ["as-basic-ideas"],
    diagramPresets: ["supply_demand"],
    exampleIds: ["opec-oil-ped-pes", "africa-commodity-tot-prebisch"],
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
    sprint30DayRange: [3, 4],
    sprint60DayRange: [4, 7],
  },
  "as-elasticities": {
    shortTitle: "Elasticities",
    order: 3,
    estimatedMinutes: 60,
    examWeight: "high",
    prerequisiteSlugs: ["as-demand-supply"],
    diagramPresets: ["supply_demand", "tax"],
    exampleIds: ["opec-oil-ped-pes", "uk-sugar-tax-sdil"],
    definitionTerms: [
      "Price elasticity of demand (PED)",
      "Price elasticity of supply (PES)",
      "Income elasticity of demand (YED)",
      "Cross elasticity of demand (XED)",
      "Inferior good",
      "Normal good",
    ],
    sprint30DayRange: [5, 7],
    sprint60DayRange: [8, 11],
  },
  "as-govt-micro": {
    shortTitle: "Govt Micro Intervention",
    order: 4,
    estimatedMinutes: 65,
    examWeight: "high",
    prerequisiteSlugs: ["as-demand-supply", "as-elasticities"],
    diagramPresets: ["tax", "subsidy", "price_ceiling", "price_floor", "externality"],
    exampleIds: [
      "uk-sugar-tax-sdil",
      "berlin-rent-cap-ceiling",
      "scotland-alcohol-mup-floor",
      "china-ev-subsidies",
      "nhs-education-merit-goods",
    ],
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
    sprint30DayRange: [8, 10],
    sprint60DayRange: [12, 16],
  },
  "as-national-income": {
    shortTitle: "AD/AS & Circular Flow",
    order: 5,
    estimatedMinutes: 55,
    examWeight: "high",
    prerequisiteSlugs: ["as-demand-supply"],
    diagramPresets: ["macro_ad_as"],
    exampleIds: ["us-2021-demand-pull-stimulus", "eurozone-2022-cost-push"],
    definitionTerms: [
      "Aggregate demand",
      "Aggregate supply",
      "Circular flow of income",
      "Injections",
      "Leakages",
      "Macroeconomic equilibrium",
    ],
    sprint30DayRange: [11, 12],
    sprint60DayRange: [17, 19],
  },
  "as-macro-indicators": {
    shortTitle: "Growth, Inflation & Jobs",
    order: 6,
    estimatedMinutes: 55,
    examWeight: "high",
    prerequisiteSlugs: ["as-national-income"],
    diagramPresets: ["macro_ad_as", "ppc"],
    exampleIds: ["eurozone-2022-cost-push", "us-2021-demand-pull-stimulus"],
    definitionTerms: [
      "Inflation",
      "Deflation",
      "Disinflation",
      "Economic growth",
      "Unemployment",
      "Consumer price index (CPI)",
    ],
    sprint30DayRange: [13, 14],
    sprint60DayRange: [20, 22],
  },
  "as-macro-policy": {
    shortTitle: "AS Macro Policy",
    order: 7,
    estimatedMinutes: 60,
    examWeight: "high",
    prerequisiteSlugs: ["as-national-income", "as-macro-indicators"],
    diagramPresets: ["macro_ad_as"],
    exampleIds: ["fed-boe-rate-hikes-monetary", "singapore-supply-side-lras", "uk-2022-mini-budget-crowding-out"],
    definitionTerms: [
      "Fiscal policy",
      "Monetary policy",
      "Supply-side policy",
      "Budget deficit",
      "Interest rate",
    ],
    sprint30DayRange: [15, 16],
    sprint60DayRange: [23, 25],
  },
  "as-international-trade": {
    shortTitle: "Trade, BoP & Forex",
    order: 8,
    estimatedMinutes: 65,
    examWeight: "high",
    prerequisiteSlugs: ["as-demand-supply", "as-macro-indicators"],
    diagramPresets: ["tariff", "forex", "j_curve"],
    exampleIds: ["us-china-steel-ev-tariffs", "swiss-franc-appreciation-forex", "uk-brexit-gbp-depreciation-jcurve"],
    definitionTerms: [
      "Comparative advantage",
      "Terms of trade",
      "Tariff",
      "Quota",
      "Balance of payments",
      "Current account",
      "Exchange rate",
    ],
    sprint30DayRange: [17, 19],
    sprint60DayRange: [26, 29],
  },
  "a2-utility-efficiency": {
    shortTitle: "Utility & Efficiency",
    order: 9,
    estimatedMinutes: 55,
    examWeight: "medium",
    prerequisiteSlugs: ["as-demand-supply"],
    diagramPresets: ["supply_demand"],
    exampleIds: ["opec-oil-ped-pes"],
    definitionTerms: [
      "Marginal utility",
      "Diminishing marginal utility",
      "Equi-marginal principle",
      "Indifference curve",
      "Budget line",
      "Pareto optimality",
    ],
    sprint30DayRange: [1, 3],
    sprint60DayRange: [30, 32],
  },
  "a2-externalities-market-failure": {
    shortTitle: "Externalities & Welfare",
    order: 10,
    estimatedMinutes: 60,
    examWeight: "high",
    prerequisiteSlugs: ["as-govt-micro", "a2-utility-efficiency"],
    diagramPresets: ["externality", "tax", "subsidy"],
    exampleIds: ["eu-ets-carbon-pricing", "nhs-education-merit-goods"],
    definitionTerms: [
      "Negative externality",
      "Positive externality",
      "Marginal social benefit (MSB)",
      "Marginal social cost (MSC)",
      "Deadweight loss",
      "Tradable permits",
    ],
    sprint30DayRange: [4, 6],
    sprint60DayRange: [33, 36],
  },
  "a2-costs-revenue-firms": {
    shortTitle: "Costs, Revenue & Profit",
    order: 11,
    estimatedMinutes: 60,
    examWeight: "high",
    prerequisiteSlugs: ["as-demand-supply"],
    diagramPresets: ["monopoly", "perfect_competition"],
    exampleIds: ["global-wheat-perfect-comp", "uk-water-natural-monopoly"],
    definitionTerms: [
      "Law of diminishing returns",
      "Marginal cost",
      "Average cost",
      "Economies of scale",
      "Normal profit",
      "Abnormal profit",
    ],
    sprint30DayRange: [7, 9],
    sprint60DayRange: [37, 40],
  },
  "a2-market-structures": {
    shortTitle: "Market Structures",
    order: 12,
    estimatedMinutes: 75,
    examWeight: "high",
    prerequisiteSlugs: ["a2-costs-revenue-firms", "a2-utility-efficiency"],
    diagramPresets: ["perfect_competition", "monopoly", "monopolistic_comp", "kinked_demand"],
    exampleIds: [
      "global-wheat-perfect-comp",
      "uk-water-natural-monopoly",
      "google-search-tech-monopoly",
      "uk-supermarkets-oligopoly",
      "coffee-shops-monopolistic-comp",
    ],
    definitionTerms: [
      "Perfect competition",
      "Monopoly",
      "Oligopoly",
      "Monopolistic competition",
      "Contestable market",
      "Price discrimination",
      "Kinked demand curve",
    ],
    sprint30DayRange: [10, 13],
    sprint60DayRange: [41, 45],
  },
  "a2-labour-markets": {
    shortTitle: "Labour Markets",
    order: 13,
    estimatedMinutes: 60,
    examWeight: "high",
    prerequisiteSlugs: ["a2-costs-revenue-firms"],
    diagramPresets: ["labour_market"],
    exampleIds: ["uk-nlw-minimum-wage-monopsony"],
    definitionTerms: [
      "Marginal revenue product of labour (MRPL)",
      "Monopsony",
      "Economic rent",
      "Transfer earnings",
      "Trade union",
    ],
    sprint30DayRange: [14, 15],
    sprint60DayRange: [46, 48],
  },
  "a2-multiplier-accelerator": {
    shortTitle: "Multiplier & Growth",
    order: 14,
    estimatedMinutes: 55,
    examWeight: "high",
    prerequisiteSlugs: ["as-national-income", "as-macro-indicators"],
    diagramPresets: ["macro_ad_as"],
    exampleIds: ["us-2021-demand-pull-stimulus", "singapore-supply-side-lras"],
    definitionTerms: [
      "Multiplier",
      "Marginal propensity to consume (MPC)",
      "Accelerator theory",
      "Output gap",
    ],
    sprint30DayRange: [16, 17],
    sprint60DayRange: [49, 51],
  },
  "a2-money-phillips-policy": {
    shortTitle: "Money, Phillips & Policy",
    order: 15,
    estimatedMinutes: 70,
    examWeight: "high",
    prerequisiteSlugs: ["as-macro-policy", "a2-multiplier-accelerator"],
    diagramPresets: ["money_market", "phillips_curve", "macro_ad_as"],
    exampleIds: [
      "japan-qe-liquidity-trap",
      "fed-boe-rate-hikes-monetary",
      "us-1970s-2023-phillips-curve",
      "uk-2022-mini-budget-crowding-out",
    ],
    definitionTerms: [
      "Liquidity preference",
      "Liquidity trap",
      "Quantitative easing",
      "Phillips curve",
      "Natural rate of unemployment",
      "Crowding out",
    ],
    sprint30DayRange: [18, 20],
    sprint60DayRange: [52, 54],
  },
  "a2-development-globalisation": {
    shortTitle: "Development & Globalisation",
    order: 16,
    estimatedMinutes: 55,
    examWeight: "medium",
    prerequisiteSlugs: ["as-international-trade", "a2-multiplier-accelerator"],
    diagramPresets: ["lorenz_curve", "j_curve", "tariff"],
    exampleIds: [
      "nordic-vs-south-africa-lorenz-gini",
      "microfinance-kenya-mpesa-dev",
      "bangladesh-rmg-fdi-export-led",
    ],
    definitionTerms: [
      "Gini coefficient",
      "Lorenz curve",
      "Human Development Index (HDI)",
      "Marshall-Lerner condition",
      "J-curve effect",
      "Foreign direct investment (FDI)",
    ],
    sprint30DayRange: [21, 22],
    sprint60DayRange: [55, 56],
  },
};

export const SYLLABUS_GRAPH: SyllabusNode[] = CAMBRIDGE_9708_TOPICS.map((rule, idx) => {
  const meta = SYLLABUS_METADATA[rule.id];
  const level: "AS" | "A2" = rule.level === "A2" ? "A2" : "AS";
  return {
    slug: rule.id,
    unitLabel: rule.unit,
    level,
    domain: rule.domain,
    title: rule.topic,
    shortTitle: meta?.shortTitle ?? rule.topic,
    order: meta?.order ?? idx + 1,
    estimatedMinutes: meta?.estimatedMinutes ?? 50,
    examWeight: meta?.examWeight ?? "medium",
    prerequisiteSlugs: meta?.prerequisiteSlugs ?? [],
    diagramPresets: (meta?.diagramPresets ?? ["supply_demand"]) as DiagramPreset[],
    exampleIds: meta?.exampleIds ?? [],
    definitionTerms: meta?.definitionTerms ?? [],
    subtopics: rule.subtopics.map((s) => ({
      slug: s.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
      label: s.label,
    })),
    revisionTip: rule.revisionTip,
    sprint30DayRange: meta?.sprint30DayRange ?? [1, 2],
    sprint60DayRange: meta?.sprint60DayRange ?? [1, 2],
  };
}).sort((a, b) => a.order - b.order);

export const SYLLABUS_NODE_BY_SLUG: Record<string, SyllabusNode> = Object.fromEntries(
  SYLLABUS_GRAPH.map((node) => [node.slug, node]),
);

export function getSyllabusNode(slug: string | null | undefined): SyllabusNode | undefined {
  if (!slug) return undefined;
  return SYLLABUS_NODE_BY_SLUG[slug];
}

export function getSyllabusForQualification(track: QualificationTrack): SyllabusNode[] {
  if (track === "as") return SYLLABUS_GRAPH.filter((n) => n.level === "AS");
  if (track === "a2") return SYLLABUS_GRAPH.filter((n) => n.level === "A2");
  return SYLLABUS_GRAPH;
}

export function getUnlockedTopicSlugs(
  track: QualificationTrack,
  masteryScores: Record<string, number>,
): Set<string> {
  const nodes = getSyllabusForQualification(track);
  const unlocked = new Set<string>();
  for (const node of nodes) {
    const reqs = node.prerequisiteSlugs.filter((p) =>
      nodes.some((candidate) => candidate.slug === p),
    );
    if (reqs.length === 0) {
      unlocked.add(node.slug);
      continue;
    }
    const allMet = reqs.every((slug) => (masteryScores[slug] ?? 0) >= 40);
    if (allMet) unlocked.add(node.slug);
  }
  return unlocked;
}
