/**
 * Marginal Engine V9 Ultra — Paragraph-by-Paragraph Credit Ledger (Bottom-Up Marking)
 *
 * Eliminates attention dilution on 12m/20m essays: instead of guessing a single
 * holistic mark from 700 words at once, splits the essay into paragraphs and
 * scores each paragraph's atomic credit events independently in parallel:
 *   - AO1 Knowledge definitions / terminology (0..2)
 *   - AO2 Causal chain depth & diagram integration (0..2)
 *   - AO3 Contextual evaluation / prioritized verdict (0..2)
 *   - Off-focus / inverted mechanism flag
 *
 * Pure deterministic code then sums and caps the ledger per Cambridge rules.
 */

import type { AoSplit } from "./config";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";

export type ParagraphCreditEntry = {
  index: number;
  ao1Credit: number;
  ao2Credit: number;
  ao3Credit: number;
  offFocusOrInverted: boolean;
  reason: string;
};

export type CreditLedgerResult = {
  entries: ParagraphCreditEntry[];
  ledgerAo1: number;
  ledgerAo2: number;
  ledgerAo3: number;
  ledgerTotal: number;
  offFocusParagraphs: number;
  developedParagraphs: number;
  model: string;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Splits an essay into substantive paragraphs (max 8) without fragmenting
 * short OCR lines into tiny noise chunks.
 */
export function splitEssayParagraphs(essayText: string): string[] {
  const rawBlocks = (essayText || "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const baseBlocks =
    rawBlocks.length >= 2
      ? rawBlocks
      : (essayText || "")
          .split(/\r?\n/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0);

  if (baseBlocks.length <= 1) return baseBlocks;

  const merged: string[] = [];
  for (const block of baseBlocks) {
    const words = block.split(/\s+/).filter(Boolean).length;
    if (merged.length > 0 && words < 18 && !/^\[DIAGRAM:/i.test(block)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n${block}`;
    } else {
      merged.push(block);
    }
  }

  // Cap at 8 chunks by merging trailing small paragraphs if needed
  while (merged.length > 8) {
    const last = merged.pop()!;
    merged[merged.length - 1] = `${merged[merged.length - 1]}\n\n${last}`;
  }
  return merged;
}

export function sumParagraphLedger(
  entries: ParagraphCreditEntry[],
  maxMark: number,
  split: AoSplit,
): { ao1: number; ao2: number; ao3: number; total: number; offFocusParagraphs: number; developedParagraphs: number } {
  const rawAo1 = entries.reduce((s, e) => s + e.ao1Credit, 0);
  const rawAo2 = entries.reduce((s, e) => s + e.ao2Credit, 0);
  const rawAo3 = entries.reduce((s, e) => s + e.ao3Credit, 0);
  const offFocusParagraphs = entries.filter((e) => e.offFocusOrInverted).length;
  const developedParagraphs = entries.filter((e) => e.ao2Credit >= 2).length;

  // Map raw paragraph credits onto exact tariff ceilings
  const ao1 = clamp(rawAo1, 0, split.ao1_marks);
  const ao2Scale = maxMark >= 20 ? 1.5 : 1.0;
  let ao2 = clamp(Math.round(rawAo2 * ao2Scale), 0, split.ao2_marks);
  let ao3 = split.ao3_marks === 0 ? 0 : clamp(rawAo3, 0, split.ao3_marks);

  if (offFocusParagraphs >= 1 && offFocusParagraphs >= Math.ceil(entries.length * 0.34)) {
    ao2 = Math.min(ao2, maxMark >= 20 ? 5 : maxMark === 12 ? 3 : 2);
    ao3 = Math.min(ao3, maxMark >= 20 ? 2 : 1);
  }

  return {
    ao1,
    ao2,
    ao3,
    total: clamp(ao1 + ao2 + ao3, 0, maxMark),
    offFocusParagraphs,
    developedParagraphs,
  };
}

export async function runParagraphCreditLedger(options: {
  question: string;
  essayText: string;
  maxMark: number;
  split: AoSplit;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<CreditLedgerResult | null> {
  const {
    question,
    essayText,
    maxMark,
    split,
    family = "nvidia_lightning_30b",
    keyOffset = 0,
    userId,
  } = options;

  const paragraphs = splitEssayParagraphs(essayText);
  if (paragraphs.length === 0) return null;

  const numberedParas = paragraphs
    .map((p, i) => `--- PARAGRAPH ${i + 1} ---\n${p}`)
    .join("\n\n");

  const systemPrompt = `You are a Cambridge 9708 Examiner building an atomic PARAGRAPH-BY-PARAGRAPH CREDIT LEDGER (${maxMark}m question, AO3 required=${split.ao3_marks > 0}).

Score EACH paragraph independently on what is proved inside THAT paragraph alone (never inflate superficial prose):
- "ao1_credit" (0..2): 2 = precise syllabus definition(s)/terminology; 1 = basic term; 0 = none or misdefined.
- "ao2_credit" (0..2): 2 = ONLY for a fully developed 3-step causal chain (Cause->Mechanism->Outcome) or well-integrated diagram; 1 = partial/descriptive point; 0 = off-focus, inverted, or filler.
- "ao3_credit" (0..2): ${split.ao3_marks === 0 ? "always 0 (no AO3)" : "2 = ONLY for developed contextual weighing (elasticity/lags/magnitude/trade-offs) or prioritized verdict; 1 = brief caveat; 0 = none or generic 'depends on' assertion."}
- "off_focus_or_inverted": true if the paragraph argues the OPPOSITE policy direction or contains a causal sign-flip.

Return ONLY valid JSON:
{
  "paragraphs": [
    {
      "index": 0,
      "ao1_credit": <0|1|2>,
      "ao2_credit": <0|1|2>,
      "ao3_credit": <0|1|2>,
      "off_focus_or_inverted": <boolean>,
      "reason": "<8 words max>"
    }
  ]
}`;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 900,
      timeoutMs: 22000,
      keyOffset,
      userId,
      feature: "v9_ultra_credit_ledger",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Question (${maxMark}m):\n${question}\n\n${numberedParas}`,
        },
      ],
    });
    const parsed = extractFirstJsonObject(res.text) as { paragraphs?: any[] } | null;
    const rawArr = Array.isArray(parsed?.paragraphs) ? parsed!.paragraphs : [];
    if (rawArr.length === 0) return null;

    const entries: ParagraphCreditEntry[] = paragraphs.map((_, idx) => {
      const p = rawArr.find((x) => Number(x?.index) === idx) ?? rawArr[idx];
      return {
        index: idx,
        ao1Credit: clamp(Math.round(Number(p?.ao1_credit) || 0), 0, 2),
        ao2Credit: clamp(Math.round(Number(p?.ao2_credit) || 0), 0, 2),
        ao3Credit: split.ao3_marks === 0 ? 0 : clamp(Math.round(Number(p?.ao3_credit) || 0), 0, 2),
        offFocusOrInverted: Boolean(p?.off_focus_or_inverted),
        reason: String(p?.reason || "").slice(0, 120),
      };
    });

    const summed = sumParagraphLedger(entries, maxMark, split);
    return {
      entries,
      ledgerAo1: summed.ao1,
      ledgerAo2: summed.ao2,
      ledgerAo3: summed.ao3,
      ledgerTotal: summed.total,
      offFocusParagraphs: summed.offFocusParagraphs,
      developedParagraphs: summed.developedParagraphs,
      model: res.model,
    };
  } catch (err) {
    console.warn("[credit-ledger] Paragraph ledger failed gracefully:", err);
    return null;
  }
}
