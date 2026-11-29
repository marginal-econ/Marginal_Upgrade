/**
 * Marginal Engine V9 Ultra — Question Archetype Router & "Question Contract First"
 *
 * 1. Deterministic Archetype Router (`classifyQuestionArchetype`):
 *    Classifies any Cambridge 9708 question into its exact structural archetype and
 *    attaches a laser-focused 10–15 line rubric so models never lose key rules inside
 *    a giant generic prompt.
 * 2. Question Contract First (`getOrCreateQuestionContract`):
 *    Runs BEFORE any grader reads the student's essay (cached 24h LRU per question).
 *    Freezes the exact mandatory definitions, causal mechanisms, synthesis requirements,
 *    AO3 evaluation axes, and failure traps from `Question + Knowledge Base`.
 */

import type { AoSplit } from "./config";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";

export type QuestionArchetype =
  | "best_method_comparison"
  | "simultaneous_shift_diagram"
  | "elasticity_incidence"
  | "market_structure_theory"
  | "macro_policy_tradeoff"
  | "explanatory_legacy"
  | "general_evaluative";

export type QuestionContract = {
  questionKey: string;
  archetype: QuestionArchetype;
  archetypeDirective: string;
  mandatoryDefinitions: string[];
  mandatoryMechanisms: string[];
  mandatorySynthesis: string | null;
  mandatoryAo3Axes: string[];
  fatalTraps: string[];
};

const CONTRACT_CACHE = new Map<string, { contract: QuestionContract; ts: number }>();
const MAX_CONTRACT_CACHE = 400;
const CONTRACT_TTL_MS = 24 * 60 * 60 * 1000;

export function classifyQuestionArchetype(question: string, split: AoSplit): QuestionArchetype {
  const q = (question || "").toLowerCase();
  if (split.ao3_marks === 0) return "explanatory_legacy";
  if (/\b(best\s+(?:method|way|policy)|only\s+way|most\s+effective\s+(?:method|way|policy)|more\s+effective\s+than|single\s+best)\b/i.test(q)) {
    return "best_method_comparison";
  }
  if (/\b(simultaneous|both\s+demand\s+and\s+supply|two\s+shifts|wage\s+rises?\s+across|interaction\s+between)\b/i.test(q)) {
    return "simultaneous_shift_diagram";
  }
  if (/\b(elasticit|ped|pes|yed|xed|incidence|tax\s+burden|subsidy\s+benefit|total\s+revenue)\b/i.test(q)) {
    return "elasticity_incidence";
  }
  if (/\b(monopol|oligopol|perfect\s+competition|monopolistic|contestable|price\s+discrimination|mr\s*=\s*mc|minimum\s+efficient\s+scale|mes)\b/i.test(q)) {
    return "market_structure_theory";
  }
  if (/\b(inflation|deflation|interest\s+rate|monetary|fiscal|supply[- ]side|exchange\s+rate|depreciat|current\s+account|unemployment|gdp|ad\/as)\b/i.test(q)) {
    return "macro_policy_tradeoff";
  }
  return "general_evaluative";
}

export function getArchetypeDirective(archetype: QuestionArchetype, maxMark: number): string {
  switch (archetype) {
    case "best_method_comparison":
      return `ARCHETYPE FOCUS (BEST/MOST EFFECTIVE POLICY):
- Candidate MUST analyse the named policy AND at least ONE concrete alternative policy with its own causal mechanism.
- A passing 3-word mention in the conclusion ("along with demand-side policies") does NOT count: one-sided essays cap at Level 2 low AO2 and Level 1 AO3.
- Top-band AO3 requires explicit comparative criteria (time lags, root cause of problem, fiscal cost, side-effects) + prioritized verdict.`;
    case "simultaneous_shift_diagram":
      return `ARCHETYPE FOCUS (SIMULTANEOUS SHIFTS / INTERACTION):
- Candidate MUST analyse BOTH shifts/variables AND explicitly synthesise the combined net outcome (which variable moves with certainty vs which is indeterminate/depends on relative magnitude).
- Explaining each shift separately without net-outcome synthesis caps AO2 in Level 2.`;
    case "elasticity_incidence":
      return `ARCHETYPE FOCUS (ELASTICITY & TAX/SUBSIDY INCIDENCE):
- Verify exact PED/PES direction: the LESS price-elastic side bears more tax or captures less subsidy price fall (for a subsidy, inelastic D -> large price fall -> consumers gain more; elastic D -> small price fall -> producers retain more).
- Verify PED & Total Revenue direction (inelastic + higher price -> higher TR).`;
    case "market_structure_theory":
      return `ARCHETYPE FOCUS (MARKET STRUCTURE & EFFICIENCY):
- Pure A-Level micro models (diagrams, MR=MC, AC/AR, pay-off matrices, N=Market Demand/MES) qualify for full Level 3 AO2 without requiring real-world country examples.
- Profit-maximising firms with market power RESTRICT output (MR=MC, P>MC) — NEVER praise claims that they "overproduce".`;
    case "macro_policy_tradeoff":
      return `ARCHETYPE FOCUS (MACRO POLICY & TRANSMISSION):
- Verify exact transmission direction: higher interest rates -> higher borrowing cost -> lower C & I -> AD shifts left AND currency appreciates via hot-money inflows. Depreciation makes imports dearer and adds inflation.
- Check for off-focus paragraphs arguing the opposite policy direction (e.g. expansionary policy when asked to cut inflation -> Level 1).
- Writing "the government uses monetary policy" is valid Cambridge shorthand — NEVER deduct for it.`;
    case "explanatory_legacy":
      return `ARCHETYPE FOCUS (NON-EVALUATIVE EXPLANATORY, ${maxMark}m):
- Evaluation is NOT required (AO3 = 0/0). Focus strictly on accurate AO1 definitions and complete step-by-step AO2 causal chains.`;
    default:
      return `ARCHETYPE FOCUS (GENERAL EVALUATIVE, ${maxMark}m):
- Distinguish developed step-by-step economic models from surface assertions, and reward contextual AO3 weighing + justified verdict.`;
  }
}

export async function getOrCreateQuestionContract(options: {
  question: string;
  maxMark: number;
  split: AoSplit;
  markSchemeContext?: string;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<QuestionContract> {
  const {
    question,
    maxMark,
    split,
    markSchemeContext,
    family = "nvidia_lightning_30b",
    keyOffset,
    userId,
  } = options;

  const archetype = classifyQuestionArchetype(question, split);
  const archetypeDirective = getArchetypeDirective(archetype, maxMark);
  const qKey = `${maxMark}::${question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 150)}`;

  const now = Date.now();
  const cached = CONTRACT_CACHE.get(qKey);
  if (cached && now - cached.ts < CONTRACT_TTL_MS) {
    return cached.contract;
  }

  const fallback: QuestionContract = {
    questionKey: qKey,
    archetype,
    archetypeDirective,
    mandatoryDefinitions: [],
    mandatoryMechanisms: [],
    mandatorySynthesis: null,
    mandatoryAo3Axes: [],
    fatalTraps: [],
  };

  const systemPrompt = `You are a Cambridge 9708 Principal Examiner locking the official QUESTION CONTRACT BEFORE reading any student script.
Given the ${maxMark}-mark question (AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}) and retrieved mark scheme excerpts, freeze the exact marking requirements:
${markSchemeContext ? `\nMARK SCHEME EXCERPTS:\n${markSchemeContext.slice(0, 1800)}` : ""}

Return ONLY valid JSON:
{
  "mandatory_definitions": ["<key term 1>", "<key term 2>"],
  "mandatory_mechanisms": ["<core mechanism 1>", "<core mechanism 2>", "<alternative/second side if evaluative>"],
  "mandatory_synthesis": "<single sentence if two shifts/variables must be combined, else null>",
  "mandatory_ao3_axes": ["<contextual criterion 1>", "<criterion 2>", "<verdict requirement>"],
  "fatal_traps": ["<classic misconception or off-focus trap 1>", "<trap 2>"]
}`;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 700,
      timeoutMs: 15000,
      keyOffset,
      userId,
      feature: "v9_ultra_question_contract",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Question (${maxMark}m):\n${question}` },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed) return fallback;

    const toStrArr = (v: unknown, max: number) =>
      Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [];

    const contract: QuestionContract = {
      questionKey: qKey,
      archetype,
      archetypeDirective,
      mandatoryDefinitions: toStrArr(parsed.mandatory_definitions, 4),
      mandatoryMechanisms: toStrArr(parsed.mandatory_mechanisms, 5),
      mandatorySynthesis:
        typeof parsed.mandatory_synthesis === "string" && parsed.mandatory_synthesis.trim()
          ? parsed.mandatory_synthesis.trim()
          : null,
      mandatoryAo3Axes: split.ao3_marks === 0 ? [] : toStrArr(parsed.mandatory_ao3_axes, 4),
      fatalTraps: toStrArr(parsed.fatal_traps, 4),
    };

    if (CONTRACT_CACHE.size >= MAX_CONTRACT_CACHE) {
      const oldest = CONTRACT_CACHE.keys().next().value;
      if (oldest) CONTRACT_CACHE.delete(oldest);
    }
    CONTRACT_CACHE.set(qKey, { contract, ts: now });
    return contract;
  } catch (err) {
    console.warn("[question-contract] Contract generation failed gracefully:", err);
    return fallback;
  }
}

export function formatQuestionContractBlock(contract: QuestionContract): string {
  const lines = [contract.archetypeDirective];
  if (contract.mandatoryDefinitions.length > 0) {
    lines.push(`LOCKED QUESTION CONTRACT — REQUIRED DEFINITIONS: ${contract.mandatoryDefinitions.join(" ; ")}`);
  }
  if (contract.mandatoryMechanisms.length > 0) {
    lines.push(`LOCKED QUESTION CONTRACT — REQUIRED MECHANISMS: ${contract.mandatoryMechanisms.join(" ; ")}`);
  }
  if (contract.mandatorySynthesis) {
    lines.push(`LOCKED QUESTION CONTRACT — REQUIRED SYNTHESIS: ${contract.mandatorySynthesis}`);
  }
  if (contract.mandatoryAo3Axes.length > 0) {
    lines.push(`LOCKED QUESTION CONTRACT — AO3 WEIGHING AXES: ${contract.mandatoryAo3Axes.join(" ; ")}`);
  }
  if (contract.fatalTraps.length > 0) {
    lines.push(`LOCKED QUESTION CONTRACT — KNOWN TRAPS TO CHECK: ${contract.fatalTraps.join(" ; ")}`);
  }
  return lines.join("\n");
}
