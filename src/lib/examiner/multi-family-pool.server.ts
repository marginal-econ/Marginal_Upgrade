/**
 * Marginal Engine V9 — Dual-Cloud Orthogonal Pool (NVIDIA NIM + Groq Only, 0% Gemini)
 *
 * Strictly uses ONLY NVIDIA NIM + Groq free/pool keys across genuinely distinct model families:
 *   Cloud 1 — NVIDIA NIM (integrate.api.nvidia.com/v1, full uncompressed context):
 *     - "nvidia_ultra_550b":    `nvidia/nemotron-3-ultra-550b-a55b`    (550B MoE Principal Judge & Comparative Judge)
 *     - "nvidia_super_vl_120b": `nvidia/nemotron-3.5-super-vl-120b-a12b` (120B Multimodal VL + Defence Attorney)
 *     - "nvidia_lightning_30b": `nvidia/nemotron-3.5-lightning-30b-a3b`  (30B Ultra-Fast Blind Reconstruction & Twin Generator)
 *   Cloud 2 — Groq (api.groq.com/openai/v1, ultra-fast reasoning & specialists):
 *     - "openai_120b":          `openai/gpt-oss-120b`  (Prosecutor & AO1+AO2 Mechanism Auditor)
 *     - "qwen_27b":             `qwen/qwen3.8-27b`     (Alibaba Qwen 3.8 27B AO3 Specialist)
 *     - "openai_20b":           `openai/gpt-oss-20b`   (Fast Fallback & Long-Essay Mapper)
 *
 * Built-in reliability:
 *   - Per-essay key offset (`allocateEssayKeyOffset`) spreads parallel calls across distinct keys.
 *   - In-memory `(key, model)` circuit-breaker cooldowns skip exhausted/429 pairs in 0ms.
 *   - Rolling 60s NVIDIA RPM tracker (`getNvidiaLoadStatus`) enables graceful surge shedding.
 *   - Automatic TPM budgeting (`fitMessagesToTpm`) protects Groq from 413 Request Too Large.
 *   - Automatic cross-cloud failover (NVIDIA <-> Groq) guarantees grading never stalls.
 */

import { readEnv } from "@/server/env";
import { getActiveProvider, getChatProviderChain } from "../ai/active.server";
import type { ChatMessage } from "../ai.server";

export type NvidiaFamily =
  | "nvidia_ultra_550b"
  | "nvidia_super_vl_120b"
  | "nvidia_lightning_30b";

export type GroqFamily = "openai_120b" | "qwen_27b" | "openai_20b";

export type OpenRouterFamily = "openrouter_qwen" | "openrouter_fast";

export type OrthogonalFamily = NvidiaFamily | GroqFamily | OpenRouterFamily;

export type FamilyCallOptions = {
  family: OrthogonalFamily;
  messages: ChatMessage[];
  temperature?: number;
  maxCompletionTokens?: number;
  json?: boolean;
  userId?: string;
  feature?: string;
  timeoutMs?: number;
  enableThinking?: boolean;
  reasoningEffort?: "none" | "low" | "medium" | "high";
  imageDataUrls?: string[];
  keyOffset?: number;
};

export type FamilyCallResult = {
  text: string;
  model: string;
  family: OrthogonalFamily;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
  keyRotated: boolean;
};

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const NVIDIA_FAMILY_CONFIG: Record<
  NvidiaFamily,
  {
    model: string;
    envKey: string;
    defaultMaxOut: number;
    maxOutCap: number;
    supportsJsonMode: boolean;
    defaultTimeoutMs: number;
  }
> = {
  nvidia_ultra_550b: {
    model: "nvidia/nemotron-3-ultra-550b-a55b",
    envKey: "NVIDIA_MODEL_ULTRA",
    defaultMaxOut: 4096,
    maxOutCap: 8192,
    supportsJsonMode: true,
    defaultTimeoutMs: 22000,
  },
  nvidia_super_vl_120b: {
    model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    envKey: "NVIDIA_MODEL_SUPER_VL",
    defaultMaxOut: 3200,
    maxOutCap: 6144,
    supportsJsonMode: true,
    defaultTimeoutMs: 22000,
  },
  nvidia_lightning_30b: {
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    envKey: "NVIDIA_MODEL_LIGHTNING",
    defaultMaxOut: 2400,
    maxOutCap: 4096,
    supportsJsonMode: true,
    defaultTimeoutMs: 16000,
  },
};

const GROQ_FAMILY_CONFIG: Record<
  GroqFamily,
  { model: string; envKey: string; tpmLimit: number; defaultMaxOut: number; maxOutCap: number }
> = {
  openai_120b: {
    model: "openai/gpt-oss-120b",
    envKey: "GROQ_MODEL_PRIMARY",
    tpmLimit: 7600,
    defaultMaxOut: 1900,
    maxOutCap: 2200,
  },
  qwen_27b: {
    model: "qwen/qwen3.8-27b",
    envKey: "GROQ_MODEL_SECONDARY",
    tpmLimit: 7600,
    defaultMaxOut: 1800,
    maxOutCap: 2400,
  },
  openai_20b: {
    model: "openai/gpt-oss-20b",
    envKey: "GROQ_MODEL_FAST",
    tpmLimit: 7600,
    defaultMaxOut: 1800,
    maxOutCap: 2200,
  },
};

export function isNvidiaFamily(fam: OrthogonalFamily): fam is NvidiaFamily {
  return fam in NVIDIA_FAMILY_CONFIG;
}

export function isOpenRouterFamily(fam: OrthogonalFamily): fam is OpenRouterFamily {
  return fam === "openrouter_qwen" || fam === "openrouter_fast";
}

const OPENROUTER_FAMILY_CONFIG: Record<
  OpenRouterFamily,
  { model: string; envKey: string; defaultMaxOut: number; maxOutCap: number; defaultTimeoutMs: number }
> = {
  openrouter_qwen: {
    model: "qwen/qwen3-32b",
    envKey: "OPENROUTER_MODEL_QWEN",
    defaultMaxOut: 2800,
    maxOutCap: 4096,
    defaultTimeoutMs: 35000,
  },
  openrouter_fast: {
    model: "openrouter/free",
    envKey: "OPENROUTER_MODEL_FAST",
    defaultMaxOut: 2800,
    maxOutCap: 4096,
    defaultTimeoutMs: 35000,
  },
};

export function resolveOpenRouterModel(fam: OpenRouterFamily): string {
  const cfg = OPENROUTER_FAMILY_CONFIG[fam];
  const override = readEnv(cfg.envKey)?.trim();
  return override || cfg.model;
}

export function resolveNvidiaModel(fam: NvidiaFamily): string {
  const cfg = NVIDIA_FAMILY_CONFIG[fam];
  const override = readEnv(cfg.envKey)?.trim();
  return override || cfg.model;
}

export function resolveGroqModel(fam: GroqFamily): string {
  const cfg = GROQ_FAMILY_CONFIG[fam];
  const override = readEnv(cfg.envKey)?.trim();
  return override || cfg.model;
}

export function isNvidiaEnabled(): boolean {
  const raw = (readEnv("NVIDIA_ENABLED") || "").trim().toLowerCase();
  if (raw === "false" || raw === "0" || raw === "off" || raw === "no") return false;
  return true;
}

const rrCursor: Record<OrthogonalFamily, number> = {
  nvidia_ultra_550b: 0,
  nvidia_super_vl_120b: 0,
  nvidia_lightning_30b: 0,
  openai_120b: 0,
  qwen_27b: 0,
  openai_20b: 0,
  openrouter_qwen: 0,
  openrouter_fast: 0,
};

const nvidiaCooldownUntil = new Map<string, number>();
const groqCooldownUntil = new Map<string, number>();
const openRouterCooldownUntil = new Map<string, number>();

export function resetNvidiaCooldownsForTests(): void {
  nvidiaCooldownUntil.clear();
}

export function resetGroqCooldownsForTests(): void {
  groqCooldownUntil.clear();
}

export function isNvidiaPairCoolingDown(key: string, model: string, now = Date.now()): boolean {
  const tail = key.slice(-8);
  if ((nvidiaCooldownUntil.get(`${tail}:*`) ?? 0) > now) return true;
  if ((nvidiaCooldownUntil.get(`*:${model}`) ?? 0) > now) return true;
  return (nvidiaCooldownUntil.get(`${tail}:${model}`) ?? 0) > now;
}

export function markNvidiaCooldown(
  key: string,
  model: string,
  status: number,
  _errText: string,
  retryAfterSec?: number | null,
  now = Date.now(),
): "rpm" | "dead" | "transient" {
  const tail = key.slice(-8);
  if (status === 401 || status === 402 || status === 403) {
    nvidiaCooldownUntil.set(`${tail}:*`, now + 24 * 60 * 60 * 1000);
    return "dead";
  }
  if (status === 404 || status === 410) {
    nvidiaCooldownUntil.set(`*:${model}`, now + 24 * 60 * 60 * 1000);
    return "dead";
  }
  if (status === 429) {
    const waitMs =
      retryAfterSec && Number.isFinite(retryAfterSec)
        ? Math.min(15_000, Math.max(3_000, retryAfterSec * 1000))
        : 5_000;
    nvidiaCooldownUntil.set(`${tail}:${model}`, now + waitMs);
    return "rpm";
  }
  if (status === 408) {
    // Endpoint-wide timeout circuit breaker: skip this stalled NVIDIA model across ALL keys
    // for 3 minutes so Frontier fails over in 0ms to healthy 120B/30B/Groq models instead of hanging.
    nvidiaCooldownUntil.set(`*:${model}`, now + 180_000);
    nvidiaCooldownUntil.set(`${tail}:${model}`, now + 180_000);
    return "transient";
  }
  if (status >= 500) {
    nvidiaCooldownUntil.set(`${tail}:${model}`, now + 12_000);
  }
  return "transient";
}

export function isGroqPairCoolingDown(key: string, model: string, now = Date.now()): boolean {
  const tail = key.slice(-8);
  if ((groqCooldownUntil.get(`${tail}:*`) ?? 0) > now) return true;
  return (groqCooldownUntil.get(`${tail}:${model}`) ?? 0) > now;
}

export function markGroqCooldown(
  key: string,
  model: string,
  status: number,
  errText: string,
  retryAfterSec?: number | null,
  now = Date.now(),
): "tpd" | "tpm" | "otpm" | "dead" | "transient" {
  const tail = key.slice(-8);
  if (status === 401 || status === 402 || status === 403) {
    groqCooldownUntil.set(`${tail}:*`, now + 24 * 60 * 60 * 1000);
    return "dead";
  }
  if (status === 404) {
    groqCooldownUntil.set(`${tail}:${model}`, now + 24 * 60 * 60 * 1000);
    return "dead";
  }
  if (status === 429) {
    if (/request too large[\s\S]*?(?:output tokens per minute|otpm)/i.test(errText)) {
      return "otpm";
    }
    const isDaily = /tokens per day|\btpd\b|requests per day|\brpd\b/i.test(errText);
    if (isDaily) {
      const waitMs =
        retryAfterSec && Number.isFinite(retryAfterSec)
          ? Math.min(60 * 60_000, Math.max(5 * 60_000, retryAfterSec * 1000))
          : 15 * 60_000;
      groqCooldownUntil.set(`${tail}:${model}`, now + waitMs);
      return "tpd";
    }
    const waitMs =
      retryAfterSec && Number.isFinite(retryAfterSec)
        ? Math.min(8_000, Math.max(3_000, retryAfterSec * 1000))
        : 5_000;
    groqCooldownUntil.set(`${tail}:${model}`, now + waitMs);
    return "tpm";
  }
  if (status >= 500 || status === 408) {
    groqCooldownUntil.set(`${tail}:${model}`, now + 60_000);
  }
  return "transient";
}

let cachedGroqKeys: { keys: string[]; ts: number } | null = null;
let cachedNvidiaKeys: { keys: string[]; ts: number } | null = null;
let cachedOpenRouterKeys: { keys: string[]; ts: number } | null = null;
const POOL_TTL_MS = 5 * 60 * 1000;

function parseEnvKeyList(name: string, prefix: string): string[] {
  const raw = readEnv(name) || "";
  return raw
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter((k) => (!prefix || k.startsWith(prefix)) && k.length >= 20);
}

async function resolveNvidiaKeys(): Promise<string[]> {
  const now = Date.now();
  const envKeys = parseEnvKeyList("NVIDIA_API_KEYS", "nvapi-");
  if (envKeys.length >= 2) {
    cachedNvidiaKeys = { keys: envKeys, ts: now };
    return envKeys;
  }
  if (cachedNvidiaKeys && now - cachedNvidiaKeys.ts < POOL_TTL_MS && cachedNvidiaKeys.keys.length > 0) {
    return Array.from(new Set([...envKeys, ...cachedNvidiaKeys.keys]));
  }

  const keySet = new Set<string>(envKeys);
  try {
    const chain = await getChatProviderChain().catch(() => []);
    const activeProv = await getActiveProvider().catch(() => null);
    const providers = activeProv ? [activeProv, ...chain] : chain;
    for (const chatProv of providers) {
      if (!chatProv || chatProv.provider !== "nvidia") continue;
      const candidates = [
        ...(chatProv.freeKeys ?? []),
        ...(chatProv.budgetPoolKeys ?? []),
        ...(chatProv.apiKeys ?? []),
        chatProv.apiKey,
      ];
      for (const k of candidates) {
        if (typeof k === "string" && k.trim().startsWith("nvapi-") && k.trim().length >= 20) {
          keySet.add(k.trim());
        }
      }
    }
  } catch {
    // Env keys remain available
  }

  const keys = Array.from(keySet);
  if (keys.length > 0) {
    cachedNvidiaKeys = { keys, ts: now };
  }
  return keys;
}

async function resolveFreeGroqKeys(): Promise<string[]> {
  const now = Date.now();
  const envKeys = parseEnvKeyList("GROQ_API_KEYS", "gsk_");
  if (envKeys.length >= 2) {
    cachedGroqKeys = { keys: envKeys, ts: now };
    return envKeys;
  }
  if (cachedGroqKeys && now - cachedGroqKeys.ts < POOL_TTL_MS && cachedGroqKeys.keys.length > 0) {
    return Array.from(new Set([...envKeys, ...cachedGroqKeys.keys]));
  }

  const groqSet = new Set<string>(envKeys);
  try {
    const chain = await getChatProviderChain().catch(() => []);
    const activeProv = await getActiveProvider().catch(() => null);
    const providers = activeProv ? [activeProv, ...chain] : chain;
    for (const chatProv of providers) {
      if (!chatProv || chatProv.provider !== "groq") continue;
      const candidates = [
        ...(chatProv.freeKeys ?? []),
        ...(chatProv.budgetPoolKeys ?? []),
        ...(chatProv.apiKeys ?? []),
        chatProv.apiKey,
      ];
      for (const k of candidates) {
        if (typeof k === "string" && k.trim().startsWith("gsk_") && k.trim().length >= 20) {
          groqSet.add(k.trim());
        }
      }
    }
  } catch (err) {
    console.warn("[multi-family-pool] Warning reading Groq free pool:", err);
  }

  const keys = Array.from(groqSet);
  if (keys.length > 0) {
    cachedGroqKeys = { keys, ts: now };
  }
  return keys;
}

const nvidiaRequestTimestamps: number[] = [];
let essayKeySeq = 0;

export function allocateEssayKeyOffset(): number {
  const slot = essayKeySeq;
  essayKeySeq = (essayKeySeq + 1) % 100000;
  return slot;
}

function recordNvidiaRequest(now = Date.now()): void {
  nvidiaRequestTimestamps.push(now);
  const cutoff = now - 60_000;
  while (nvidiaRequestTimestamps.length > 0 && nvidiaRequestTimestamps[0]! < cutoff) {
    nvidiaRequestTimestamps.shift();
  }
}

export async function getNvidiaLoadStatus(now = Date.now()): Promise<{
  rpm: number;
  capacityRpm: number;
  utilization: number;
  loadLevel: "normal" | "burst" | "surge";
}> {
  const cutoff = now - 60_000;
  while (nvidiaRequestTimestamps.length > 0 && nvidiaRequestTimestamps[0]! < cutoff) {
    nvidiaRequestTimestamps.shift();
  }
  const keys = await resolveNvidiaKeys();
  const capacityRpm = Math.max(40, keys.length * 40);
  const rpm = nvidiaRequestTimestamps.length;
  const utilization = rpm / capacityRpm;
  const loadLevel = utilization >= 0.9 ? "surge" : utilization >= 0.75 ? "burst" : "normal";
  return { rpm, capacityRpm, utilization, loadLevel };
}

export async function hasHealthyNvidiaKey(
  fam: NvidiaFamily = "nvidia_ultra_550b",
  now = Date.now(),
): Promise<boolean> {
  if (!isNvidiaEnabled()) return false;
  const keys = await resolveNvidiaKeys();
  if (keys.length === 0) return false;
  const model = resolveNvidiaModel(fam);
  return keys.some((k) => !isNvidiaPairCoolingDown(k, model, now));
}

export async function hasHealthyGroqKey(fam: GroqFamily = "openai_120b", now = Date.now()): Promise<boolean> {
  const keys = await resolveFreeGroqKeys();
  if (keys.length === 0) return false;
  const model = resolveGroqModel(fam);
  return keys.some((k) => !isGroqPairCoolingDown(k, model, now));
}

async function resolveOpenRouterKeys(): Promise<string[]> {
  const now = Date.now();
  const envKeys = [
    ...parseEnvKeyList("OPENROUTER_API_KEYS", "sk-or-"),
    ...parseEnvKeyList("OPENROUTER_API_KEY", "sk-or-"),
  ];
  if (cachedOpenRouterKeys && now - cachedOpenRouterKeys.ts < POOL_TTL_MS && cachedOpenRouterKeys.keys.length > 0) {
    return Array.from(new Set([...envKeys, ...cachedOpenRouterKeys.keys]));
  }

  const keySet = new Set<string>(envKeys);
  try {
    const chain = await getChatProviderChain().catch(() => []);
    for (const prov of chain) {
      if (prov.provider !== "openrouter") continue;
      const candidates = [
        ...(prov.freeKeys ?? []),
        ...(prov.budgetPoolKeys ?? []),
        ...(prov.apiKeys ?? []),
        prov.apiKey,
      ];
      for (const k of candidates) {
        if (typeof k === "string" && k.trim().length >= 20) {
          keySet.add(k.trim());
        }
      }
    }
  } catch {
    // Env keys remain available
  }

  const keys = Array.from(keySet);
  if (keys.length > 0) {
    cachedOpenRouterKeys = { keys, ts: now };
  }
  return keys;
}

export async function hasHealthyOpenRouterKey(
  fam: OpenRouterFamily = "openrouter_qwen",
  now = Date.now(),
): Promise<boolean> {
  const keys = await resolveOpenRouterKeys();
  if (keys.length === 0) return false;
  const model = resolveOpenRouterModel(fam);
  return keys.some((k) => (openRouterCooldownUntil.get(`${k.slice(-8)}:${model}`) ?? 0) <= now);
}

function stripThinkingTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function estimateTokens(text: string): number {
  return Math.ceil((text?.length ?? 0) / 3.4);
}

/**
 * Trims overly verbose system prompt sections gracefully so requests NEVER hit
 * Groq 413 (Request Too Large for on-demand TPM ceiling), while ALWAYS keeping
 * the Neuro-Symbolic audit, top KB mark-scheme grounding, student essay, and
 * response JSON contract intact.
 */
function trimSectionAwareSystemPrompt(sys: string, targetLen: number): string {
  if (sys.length <= targetLen) return sys;

  const nsMatch = sys.match(/NEURO-SYMBOLIC CAUSAL-GRAPH AUDIT[\s\S]*?(?=\n\n(?:AUTHORITATIVE|Return ONLY|CRITICAL KNOWLEDGE BASE)|$)/);
  const nsBlock = nsMatch ? nsMatch[0].trim() : "";

  const kbMatch = sys.match(/RETRIEVED CAMBRIDGE 9708 SYLLABUS & MARK SCHEME GROUNDING MATERIAL:[\s\S]*?(?=\n\n(?:CALIBRATION|NEURO-SYMBOLIC|AUTHORITATIVE|Return ONLY|CRITICAL KNOWLEDGE BASE)|$)/);
  const kbCompact = kbMatch ? kbMatch[0].trim().slice(0, 1100) : "";

  let reduced = sys;
  if (kbMatch && kbMatch[0].length > 1100) {
    reduced = reduced.replace(kbMatch[0], `${kbCompact}\n[...extra KB snippets compacted for TPM...]`);
  }
  if (reduced.length <= targetLen) return reduced;

  reduced = reduced.replace(
    /(CALIBRATION ANCHOR[\s\S]{0,600})[\s\S]*?(?=\n\n(?:NEURO-SYMBOLIC|AUTHORITATIVE|Return ONLY))/,
    "$1\n[...anchor body compacted for TPM...]\n",
  );
  if (reduced.length <= targetLen) return reduced;

  const reserved = [kbCompact, nsBlock].filter(Boolean).join("\n\n");
  const remainingBudget = Math.max(2000, targetLen - reserved.length - 80);
  const headLen = Math.floor(remainingBudget * 0.45);
  const tailLen = Math.floor(remainingBudget * 0.55);
  const head = reduced.slice(0, headLen);
  const tail = reduced.slice(-tailLen);

  const extraReserved = [
    kbCompact && !head.includes(kbCompact.slice(0, 60)) && !tail.includes(kbCompact.slice(0, 60)) ? kbCompact : "",
    nsBlock && !head.includes("NEURO-SYMBOLIC CAUSAL-GRAPH AUDIT") && !tail.includes("NEURO-SYMBOLIC CAUSAL-GRAPH AUDIT")
      ? nsBlock
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return extraReserved
    ? `${head}\n[...trimmed for TPM budget...]\n${extraReserved}\n\n${tail}`
    : `${head}\n[...trimmed for TPM budget...]\n${tail}`;
}

function fitMessagesToTpm(
  messages: ChatMessage[],
  tpmLimit: number,
  desiredMaxOut: number,
  maxOutCap: number,
): { messages: ChatMessage[]; maxTokens: number } {
  const maxOut = Math.min(maxOutCap, desiredMaxOut, Math.floor(tpmLimit * 0.34));
  const maxInTokens = tpmLimit - maxOut - 200;

  let totalIn = messages.reduce((sum, m) => sum + estimateTokens(m.content) + 12, 0);
  if (totalIn <= maxInTokens) {
    return { messages, maxTokens: maxOut };
  }

  const cloned = messages.map((m) => ({ ...m }));
  const sysIdx = cloned.findIndex((m) => m.role === "system");
  if (sysIdx >= 0) {
    const excessTokens = totalIn - maxInTokens;
    const excessChars = excessTokens * 3.5;
    const sys = cloned[sysIdx].content;
    const targetLen = Math.max(2600, Math.floor(sys.length - excessChars - 200));
    cloned[sysIdx].content = trimSectionAwareSystemPrompt(sys, targetLen);
    if (!/json/i.test(cloned[sysIdx].content)) {
      cloned[sysIdx].content += "\nRespond ONLY with a valid JSON object.";
    }
  }

  totalIn = cloned.reduce((sum, m) => sum + estimateTokens(m.content) + 12, 0);
  if (totalIn > maxInTokens) {
    const userIdx = cloned.findIndex((m) => m.role === "user");
    if (userIdx >= 0 && cloned[userIdx].content.length > 3500) {
      const excessChars = Math.ceil((totalIn - maxInTokens) * 3.6);
      const userContent = cloned[userIdx].content;
      const targetUserLen = Math.max(3000, userContent.length - excessChars - 200);
      const headLen = Math.floor(targetUserLen * 0.62);
      const tailLen = Math.floor(targetUserLen * 0.38);
      cloned[userIdx].content = `${userContent.slice(0, headLen)}\n[...middle trimmed for TPM budget...]\n${userContent.slice(-tailLen)}`;
      totalIn = cloned.reduce((sum, m) => sum + estimateTokens(m.content) + 12, 0);
    }
  }

  const minFloor = Math.min(maxOut, 750);
  const safeMaxOut = Math.min(maxOut, Math.max(minFloor, tpmLimit - totalIn - 100));
  return { messages: cloned, maxTokens: safeMaxOut };
}

function buildNvidiaFallbackOrder(primary: NvidiaFamily): NvidiaFamily[] {
  switch (primary) {
    case "nvidia_ultra_550b":
      return ["nvidia_ultra_550b", "nvidia_super_vl_120b"];
    case "nvidia_super_vl_120b":
      return ["nvidia_super_vl_120b", "nvidia_lightning_30b"];
    case "nvidia_lightning_30b":
      return ["nvidia_lightning_30b", "nvidia_super_vl_120b"];
  }
}

async function callNvidiaFamily(
  primaryFam: NvidiaFamily,
  options: FamilyCallOptions,
  startedAt: number,
): Promise<FamilyCallResult | null> {
  if (!isNvidiaEnabled()) return null;
  const keys = await resolveNvidiaKeys();
  if (keys.length === 0) return null;

  const tryFamilies: NvidiaFamily[] =
    options.imageDataUrls && options.imageDataUrls.length > 0
      ? ["nvidia_super_vl_120b"]
      : buildNvidiaFallbackOrder(primaryFam);

  for (const fam of tryFamilies) {
    const cfg = NVIDIA_FAMILY_CONFIG[fam];
    const resolvedModel = resolveNvidiaModel(fam);
    const maxTokens = Math.min(
      cfg.maxOutCap,
      Math.max(300, options.maxCompletionTokens ?? cfg.defaultMaxOut),
    );
    const timeoutMs = options.timeoutMs ?? cfg.defaultTimeoutMs;
    const startIdx =
      typeof options.keyOffset === "number"
        ? ((options.keyOffset % keys.length) + keys.length) % keys.length
        : rrCursor[fam] % keys.length;
    rrCursor[fam] = (rrCursor[fam] + 1) % keys.length;

    const formattedMessages: Array<Record<string, unknown>> = options.messages.map((m, idx) => {
      const isLastUser =
        m.role === "user" &&
        idx === options.messages.map((x) => x.role).lastIndexOf("user") &&
        options.imageDataUrls &&
        options.imageDataUrls.length > 0;
      if (isLastUser) {
        return {
          role: "user",
          content: [
            { type: "text", text: m.content },
            ...options.imageDataUrls!.map((url) => ({
              type: "image_url",
              image_url: { url },
            })),
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

    let keyRotated = false;
    let timeoutRetries = 0;

    for (let sweep = 0; sweep < 2; sweep++) {
      let retryWithoutStrictJson = false;
      let skippedCoolingCount = 0;
      for (let attempt = 0; attempt < keys.length; attempt++) {
        const key = keys[(startIdx + attempt) % keys.length]!;
        if (isNvidiaPairCoolingDown(key, resolvedModel)) {
          skippedCoolingCount++;
          continue;
        }
        if (attempt > 0 || sweep > 0) keyRotated = true;
        recordNvidiaRequest();

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const body: Record<string, unknown> = {
            model: resolvedModel,
            messages: formattedMessages,
            temperature: options.temperature ?? 0.0,
            max_tokens: maxTokens,
          };
          if (!options.enableThinking) {
            body.chat_template_kwargs = { enable_thinking: false };
          }
          if (options.json && cfg.supportsJsonMode && sweep === 0) {
            body.response_format = { type: "json_object" };
          }

          const res = await fetch(NVIDIA_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          if (res.ok) {
            const data = (await res.json()) as any;
            const rawContent = data?.choices?.[0]?.message?.content ?? "";
            const text = stripThinkingTags(typeof rawContent === "string" ? rawContent : "");
            if (text.trim().length > 0) {
              return {
                text,
                model: resolvedModel,
                family: fam,
                promptTokens: data?.usage?.prompt_tokens ?? null,
                completionTokens: data?.usage?.completion_tokens ?? null,
                latencyMs: Date.now() - startedAt,
                keyRotated,
              };
            }
            markNvidiaCooldown(key, resolvedModel, 500, "empty_content");
            continue;
          }

          const retryHeader = Number(res.headers.get("retry-after"));
          const retryAfterSec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : null;
          const errSnippet = (await res.text().catch(() => "")).slice(0, 220);

          if (res.status === 400 && /json|response_format/i.test(errSnippet) && sweep === 0) {
            retryWithoutStrictJson = true;
            break;
          }

          markNvidiaCooldown(key, resolvedModel, res.status, errSnippet, retryAfterSec);
          if (res.status === 429 || res.status >= 500) {
            continue;
          }
          break;
        } catch (err: any) {
          clearTimeout(timeoutId);
          markNvidiaCooldown(key, resolvedModel, 408, String(err?.message || err));
          break;
        }
      }
      if (retryWithoutStrictJson) continue;
      if ((nvidiaCooldownUntil.get(`*:${resolvedModel}`) ?? 0) > Date.now()) {
        break;
      }
      if (sweep === 0 && skippedCoolingCount === keys.length) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      break;
    }
  }

  return null;
}

async function callOpenRouterFamily(
  primaryFam: OpenRouterFamily,
  options: FamilyCallOptions,
  startedAt: number,
): Promise<FamilyCallResult | null> {
  const keys = await resolveOpenRouterKeys();
  if (keys.length === 0) return null;

  const tryFamilies: OpenRouterFamily[] =
    primaryFam === "openrouter_qwen"
      ? ["openrouter_qwen", "openrouter_fast"]
      : ["openrouter_fast", "openrouter_qwen"];

  for (const fam of tryFamilies) {
    const cfg = OPENROUTER_FAMILY_CONFIG[fam];
    const resolvedModel = resolveOpenRouterModel(fam);
    const maxTokens = Math.min(
      cfg.maxOutCap,
      Math.max(300, options.maxCompletionTokens ?? cfg.defaultMaxOut),
    );
    const timeoutMs = options.timeoutMs ?? cfg.defaultTimeoutMs;
    const startIdx =
      typeof options.keyOffset === "number"
        ? ((options.keyOffset % keys.length) + keys.length) % keys.length
        : rrCursor[fam] % keys.length;
    rrCursor[fam] = (rrCursor[fam] + 1) % keys.length;

    let keyRotated = false;
    for (let sweep = 0; sweep < 2; sweep++) {
      let retryWithoutStrictJson = false;
      for (let attempt = 0; attempt < keys.length; attempt++) {
        const key = keys[(startIdx + attempt) % keys.length]!;
        const tail = key.slice(-8);
        const coolKey = `${tail}:${resolvedModel}`;
        if ((openRouterCooldownUntil.get(coolKey) ?? 0) > Date.now()) continue;
        if (attempt > 0 || sweep > 0) keyRotated = true;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const body: Record<string, unknown> = {
            model: resolvedModel,
            messages: options.messages.map((m) => ({ role: m.role, content: m.content })),
            temperature: options.temperature ?? 0.0,
            max_tokens: maxTokens,
          };
          if (options.json && sweep === 0) {
            body.response_format = { type: "json_object" };
          }

          const res = await fetch(OPENROUTER_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
              "HTTP-Referer": "https://marginal.app",
              "X-Title": "Marginal Cambridge 9708",
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          if (res.ok) {
            const data = (await res.json()) as any;
            const rawContent = data?.choices?.[0]?.message?.content ?? "";
            const text = stripThinkingTags(typeof rawContent === "string" ? rawContent : "");
            if (text.trim().length > 0) {
              return {
                text,
                model: data?.model || resolvedModel,
                family: fam,
                promptTokens: data?.usage?.prompt_tokens ?? null,
                completionTokens: data?.usage?.completion_tokens ?? null,
                latencyMs: Date.now() - startedAt,
                keyRotated,
              };
            }
          }

          const errSnippet = (await res.text().catch(() => "")).slice(0, 220);
          if (res.status === 400 && /json|response_format/i.test(errSnippet) && sweep === 0) {
            retryWithoutStrictJson = true;
            break;
          }
          if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 404) {
            openRouterCooldownUntil.set(coolKey, Date.now() + 60 * 60_000);
            continue;
          }
          if (res.status === 429 || res.status >= 500) {
            openRouterCooldownUntil.set(coolKey, Date.now() + 8_000);
            continue;
          }
          break;
        } catch {
          clearTimeout(timeoutId);
          openRouterCooldownUntil.set(coolKey, Date.now() + 6_000);
        }
      }
      if (!retryWithoutStrictJson) break;
    }
  }
  return null;
}

/**
 * Calls the requested orthogonal frontier model family across NVIDIA NIM + Groq + OpenRouter
 * with automatic key rotation, circuit-breaker cooldowns, and cross-cloud failover.
 * Google Gemini is completely excluded from the grading pool.
 */
export async function callOrthogonalFamily(
  options: FamilyCallOptions,
): Promise<FamilyCallResult> {
  const startedAt = Date.now();

  // 0. Direct OpenRouter Cloud if requested
  if (isOpenRouterFamily(options.family)) {
    const orRes = await callOpenRouterFamily(options.family, options, startedAt);
    if (orRes) return orRes;
    console.warn(`[multi-family-pool] OpenRouter family (${options.family}) unavailable; failing over to Groq/NVIDIA pool.`);
  }

  // 1. Direct NVIDIA NIM Cloud if requested
  if (isNvidiaFamily(options.family)) {
    const nvidiaRes = await callNvidiaFamily(options.family, options, startedAt);
    if (nvidiaRes) return nvidiaRes;
    console.warn(`[multi-family-pool] NVIDIA family (${options.family}) unavailable; failing over to Groq/OpenRouter pool.`);
  }

  const keys = await resolveFreeGroqKeys();
  if (keys.length === 0) {
    if (!isNvidiaFamily(options.family)) {
      const nvidiaFallback = await callNvidiaFamily("nvidia_super_vl_120b", options, startedAt);
      if (nvidiaFallback) return nvidiaFallback;
    }
    if (!isOpenRouterFamily(options.family)) {
      const orFallback = await callOpenRouterFamily("openrouter_qwen", options, startedAt);
      if (orFallback) return orFallback;
    }
    throw new Error("No NVIDIA NIM, free Groq, or OpenRouter API keys available in pool.");
  }

  const tryOrder: GroqFamily[] =
    options.family === "openai_120b" ||
    options.family === "nvidia_ultra_550b" ||
    options.family === "nvidia_super_vl_120b"
      ? ["openai_120b", "qwen_27b", "openai_20b"]
      : options.family === "qwen_27b"
        ? ["qwen_27b", "openai_120b", "openai_20b"]
        : ["openai_20b", "openai_120b", "qwen_27b"];

  let lastError = "Unknown Groq pool error";

  for (const fam of tryOrder) {
    const cfg = GROQ_FAMILY_CONFIG[fam];
    const resolvedModel = resolveGroqModel(fam);
    let fitted = fitMessagesToTpm(
      options.messages,
      cfg.tpmLimit,
      options.maxCompletionTokens ?? cfg.defaultMaxOut,
      cfg.maxOutCap,
    );

    const startIdx =
      typeof options.keyOffset === "number"
        ? ((options.keyOffset % keys.length) + keys.length) % keys.length
        : rrCursor[fam] % keys.length;
    rrCursor[fam] = (rrCursor[fam] + 1) % keys.length;

    let keyRotated = false;
    let otpmAdjusted = false;

    for (let sweep = 0; sweep < 2; sweep++) {
      let sawShortTpm429 = false;
      let sawJson400 = false;
      let attemptedAnyKey = false;

      for (let attempt = 0; attempt < keys.length; attempt++) {
        const key = keys[(startIdx + attempt) % keys.length]!;
        if (isGroqPairCoolingDown(key, resolvedModel)) {
          lastError = `${fam} (${resolvedModel}) key cooling down`;
          continue;
        }

        if (attemptedAnyKey || sweep > 0) keyRotated = true;
        attemptedAnyKey = true;

        const controller = new AbortController();
        const timeoutId = setTimeout(
          () => controller.abort(),
          options.timeoutMs ?? 25000,
        );

        try {
          const body: Record<string, unknown> = {
            model: resolvedModel,
            messages: fitted.messages,
            temperature: options.temperature ?? 0.0,
            max_tokens: fitted.maxTokens,
          };
          if (resolvedModel.startsWith("openai/gpt-oss")) {
            body.reasoning_effort = options.reasoningEffort ?? "low";
          } else if (resolvedModel.startsWith("qwen/") && options.json) {
            body.reasoning_effort = "none";
          }
          if (options.json && sweep === 0) {
            body.response_format = { type: "json_object" };
          }

          const res = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          if (res.ok) {
            const data = (await res.json()) as any;
            const rawContent = data?.choices?.[0]?.message?.content ?? "";
            const text = stripThinkingTags(typeof rawContent === "string" ? rawContent : "");
            if (text.trim().length > 0) {
              return {
                text,
                model: resolvedModel,
                family: fam,
                promptTokens: data?.usage?.prompt_tokens ?? null,
                completionTokens: data?.usage?.completion_tokens ?? null,
                latencyMs: Date.now() - startedAt,
                keyRotated,
              };
            }
          }

          const retryHeader = Number(res.headers.get("retry-after"));
          const retryAfterSec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : null;
          const errSnippet = (await res.text().catch(() => "")).slice(0, 220);
          lastError = `${fam} (${res.status}): ${errSnippet}`;

          if (res.status === 413) {
            break;
          }

          if (res.status === 429) {
            const kind = markGroqCooldown(key, resolvedModel, 429, errSnippet, retryAfterSec);
            if (kind === "otpm" && !otpmAdjusted) {
              otpmAdjusted = true;
              fitted = { ...fitted, maxTokens: Math.max(400, Math.min(fitted.maxTokens, 700)) };
              sawShortTpm429 = true;
              break;
            }
            if (kind === "tpm") sawShortTpm429 = true;
            continue;
          }

          if (res.status >= 500) {
            markGroqCooldown(key, resolvedModel, res.status, errSnippet);
            await new Promise((r) => setTimeout(r, 300));
            continue;
          }

          if (res.status === 400 && /json/i.test(errSnippet) && sweep === 0) {
            sawJson400 = true;
            break;
          }

          markGroqCooldown(key, resolvedModel, res.status, errSnippet);
          break;
        } catch (err: any) {
          clearTimeout(timeoutId);
          lastError = `${fam} timeout/network: ${err?.message || err}`;
          markGroqCooldown(key, resolvedModel, 408, lastError);
        }
      }

      if (sweep === 0 && (sawShortTpm429 || sawJson400 || !attemptedAnyKey)) {
        if (sawShortTpm429 || !attemptedAnyKey) {
          await new Promise((r) => setTimeout(r, 3200));
        }
      } else {
        break;
      }
    }
  }

  // Final cross-cloud emergency fallback: try NVIDIA Super-VL 120B, then OpenRouter
  if (!isNvidiaFamily(options.family)) {
    const nvidiaEmergency = await callNvidiaFamily("nvidia_super_vl_120b", options, startedAt);
    if (nvidiaEmergency) return nvidiaEmergency;
  }
  if (!isOpenRouterFamily(options.family)) {
    const orEmergency = await callOpenRouterFamily("openrouter_qwen", options, startedAt);
    if (orEmergency) return orEmergency;
  }

  throw new Error(`[multi-family-pool] All NVIDIA + Groq + OpenRouter families failed: ${lastError}`);
}
