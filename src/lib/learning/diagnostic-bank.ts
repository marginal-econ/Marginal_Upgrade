import type { QualificationTrack, SkillDimension } from "./types";

export interface DiagnosticItem {
  id: string;
  topicSlug: string;
  level: "AS" | "A2";
  skillTested: "vocab" | "concept" | "relationship" | "diagram" | "application" | "analysis";
  skillDimension: SkillDimension;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const DIAGNOSTIC_ITEMS: DiagnosticItem[] = [
  {
    id: "diag-1",
    topicSlug: "as-basic-ideas",
    level: "AS",
    skillTested: "vocab",
    skillDimension: "ao1",
    prompt: "A government spends $500m on a new airport instead of a new hospital (its next best option). What is the opportunity cost?",
    options: [
      "The $500m tax revenue spent",
      "The new hospital forgone",
      "All public services not built",
      "The maintenance cost of the airport",
    ],
    correctIndex: 1,
    explanation: "Opportunity cost is strictly the single next best alternative forgone.",
  },
  {
    id: "diag-2",
    topicSlug: "as-basic-ideas",
    level: "AS",
    skillTested: "diagram",
    skillDimension: "diagram",
    prompt: "A country reduces unemployment using existing idle factories. How does this appear on a Production Possibility Curve (PPC)?",
    options: [
      "An outward shift of the entire PPC",
      "A movement from a point inside the PPC closer to the frontier",
      "An inward shift of the PPC",
      "A rotation along the Y-axis",
    ],
    correctIndex: 1,
    explanation: "Putting idle resources back to work raises actual output without expanding maximum capacity.",
  },
  {
    id: "diag-3",
    topicSlug: "as-demand-supply",
    level: "AS",
    skillTested: "concept",
    skillDimension: "ao1",
    prompt: "A coffee chain raises latte prices by 20% and sells fewer lattes. What happened on the demand diagram?",
    options: [
      "The demand curve shifted left",
      "There was an upward movement (contraction) along the demand curve",
      "The supply curve shifted right",
      "Consumer surplus increased",
    ],
    correctIndex: 1,
    explanation: "A change in a good's own price ALWAYS causes a movement along D, never a shift.",
  },
  {
    id: "diag-4",
    topicSlug: "as-demand-supply",
    level: "AS",
    skillTested: "diagram",
    skillDimension: "diagram",
    prompt: "If demand shifts RIGHT and supply shifts LEFT at the same time, what is ALWAYS certain?",
    options: [
      "Equilibrium quantity rises",
      "Equilibrium quantity falls",
      "Equilibrium price rises",
      "Price remains unchanged",
    ],
    correctIndex: 2,
    explanation: "Both shifts push price upward, so price definitely rises while quantity depends on shift magnitudes.",
  },
  {
    id: "diag-5",
    topicSlug: "as-elasticities",
    level: "AS",
    skillTested: "application",
    skillDimension: "application",
    prompt: "Price rises 10% and quantity demanded falls 3%. What is PED and what happens to total revenue?",
    options: [
      "PED = −0.3; total revenue rises",
      "PED = −3.3; total revenue falls",
      "PED = −0.3; total revenue falls",
      "PED = +0.3; total revenue rises",
    ],
    correctIndex: 0,
    explanation: "Because |PED| < 1 (inelastic), quantity falls by a smaller % than price rises, so TR increases.",
  },
  {
    id: "diag-6",
    topicSlug: "as-elasticities",
    level: "AS",
    skillTested: "relationship",
    skillDimension: "ao2",
    prompt: "A government places a specific indirect tax on cigarettes (highly inelastic demand, elastic supply). Who pays most of the tax?",
    options: [
      "Producers pay most",
      "Consumers pay most",
      "Both always pay exactly 50%",
      "Neither pays because price stays constant",
    ],
    correctIndex: 1,
    explanation: "The more price inelastic side of the market absorbs the majority of the tax burden.",
  },
  {
    id: "diag-7",
    topicSlug: "as-govt-micro",
    level: "AS",
    skillTested: "application",
    skillDimension: "application",
    prompt: "When is a government minimum price (price floor) effective in a market?",
    options: [
      "When set below equilibrium price, causing a shortage",
      "When set above equilibrium price, causing excess supply (surplus)",
      "At any price level regardless of equilibrium",
      "Only when demand is perfectly elastic",
    ],
    correctIndex: 1,
    explanation: "A minimum price only binds above equilibrium, where Qs > Qd creates a surplus.",
  },
  {
    id: "diag-8",
    topicSlug: "as-national-income",
    level: "AS",
    skillTested: "analysis",
    skillDimension: "ao2",
    prompt: "Which combination correctly represents INJECTIONS into the circular flow of income?",
    options: [
      "Savings, Taxation, Imports",
      "Investment, Government spending, Exports",
      "Consumption, Taxation, Exports",
      "Investment, Savings, Imports",
    ],
    correctIndex: 1,
    explanation: "Injections add spending: I + G + X. Leakages (withdrawals) are S + T + M.",
  },
  {
    id: "diag-9",
    topicSlug: "as-macro-indicators",
    level: "AS",
    skillTested: "concept",
    skillDimension: "ao1",
    prompt: "Inflation falls from 6% to 3% over a year. How do economists describe this?",
    options: [
      "Deflation — average prices are falling",
      "Disinflation — prices are still rising, just more slowly",
      "Stagflation — output is falling",
      "Hyperinflation",
    ],
    correctIndex: 1,
    explanation: "Disinflation is a slower rate of price increases; deflation means a negative inflation rate.",
  },
  {
    id: "diag-10",
    topicSlug: "as-international-trade",
    level: "AS",
    skillTested: "analysis",
    skillDimension: "ao3",
    prompt: "A country's currency depreciates sharply. Under what condition will its current account balance improve in the long run?",
    options: [
      "When PED for exports + PED for imports is less than 1",
      "When |PEDx| + |PEDm| > 1 (Marshall-Lerner condition)",
      "When inflation immediately doubles",
      "When domestic firms raise export prices by the full depreciation",
    ],
    correctIndex: 1,
    explanation: "Marshall-Lerner requires combined export and import demand elasticity magnitude to exceed 1.",
  },
  {
    id: "diag-11",
    topicSlug: "a2-market-structures",
    level: "A2",
    skillTested: "concept",
    skillDimension: "ao1",
    prompt: "At what output level does a profit-maximising firm ALWAYS produce?",
    options: [
      "Where AR = AC",
      "Where MC = MR",
      "Where P = AC",
      "Where TR is zero",
    ],
    correctIndex: 1,
    explanation: "Profit is maximised where marginal cost equals marginal revenue (MC = MR).",
  },
  {
    id: "diag-12",
    topicSlug: "a2-money-phillips-policy",
    level: "A2",
    skillTested: "analysis",
    skillDimension: "ao3",
    prompt: "Why does monetary policy become less effective during a liquidity trap?",
    options: [
      "Interest rates are already very high",
      "Interest rates are near zero so extra money supply is held idle rather than spent/invested",
      "Central banks cannot print currency",
      "Aggregate supply becomes completely vertical",
    ],
    correctIndex: 1,
    explanation: "At near-zero rates, bonds offer no return advantage, so money demand becomes perfectly elastic.",
  },
];

export function getDiagnosticItemsForTrack(track: QualificationTrack): DiagnosticItem[] {
  if (track === "as") return DIAGNOSTIC_ITEMS.filter((i) => i.level === "AS");
  return DIAGNOSTIC_ITEMS;
}
