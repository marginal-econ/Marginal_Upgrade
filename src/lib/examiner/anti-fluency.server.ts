/**
 * Marginal Engine V9 Ultra — De-Styled Anti-Fluency & Next-Band Gap Verifier
 *
 * Defeats eloquence bias ("fluent fluff sounding like Level 3") and self-contradiction:
 *   1. De-Styled Check: Strips away all rhetorical transitions, vocabulary polish,
 *      and essay padding into bare economic propositions, then scores ONLY the
 *      surviving substance (`stripped_mark`).
 *   2. Next-Band Gap Check: Identifies the single biggest missing barrier keeping
 *      the script from full marks (`missing_core_barrier`). If a script lacks
 *      developed models or real AO3 weighing, `top_band_justified` is false.
 */

import type { AoSplit } from "./config";
import { extractFirstJsonObject } from "./json";
import { callOrthogonalFamily, type OrthogonalFamily } from "./multi-family-pool.server";

export type CoreBarrier =
  | "none"
  | "minor_polish"
  | "descriptive_only_chains"
  | "missing_ao3_weighing"
  | "one_sided_policy"
  | "missing_synthesis"
  | "off_focus_or_inverted";

export type AntiFluencyAudit = {
  strippedMark: number;
  topBandJustified: boolean;
  missingCoreBarrier: CoreBarrier;
  gapNote: string;
  model: string;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export async function runAntiFluencyAndGapAudit(options: {
  question: string;
  essayText: string;
  maxMark: number;
  split: AoSplit;
  family?: OrthogonalFamily;
  keyOffset?: number;
  userId?: string;
}): Promise<AntiFluencyAudit | null> {
  const {
    question,
    essayText,
    maxMark,
    split,
    family = "nvidia_lightning_30b",
    keyOffset,
    userId,
  } = options;

  const systemPrompt = `You are a Cambridge 9708 Senior Examiner performing TWO strict checks on this ${maxMark}-mark essay (AO1=${split.ao1_marks}, AO2=${split.ao2_marks}, AO3=${split.ao3_marks}):

1. DE-STYLED SUBSTANCE AUDIT ("stripped_mark"):
   Ignore all eloquent transitions, academic phrasing, and length. Mentally reduce every paragraph to bare factual bullets (Cause -> Intermediate Step -> Outcome; Evaluation Condition -> Verdict). Score ONLY the surviving economic substance out of ${maxMark}.
   - Note: Concise, plain-English or ESL timed scripts with complete mechanisms MUST score high! Ignore minor ESL verb slips ("actively finding jobs but cannot seek one" = cannot find one) or OCR typos ("causal" = casual unemployment). In Cambridge 9708, search, casual, and seasonal unemployment ARE official syllabus sub-types of frictional unemployment.
   - Multi-part check: If the prompt asks for causes of TWO concepts ("X and Y") and one part is only 1–2 bare sentences without mechanism (e.g. no capital-labour replacement or occupational immobility), cap stripped_mark at ${maxMark === 8 ? "5" : maxMark === 12 ? "7" : "12"} whereas a script developing both parts with mechanisms and sub-types earns ${maxMark === 8 ? "6–7" : maxMark === 12 ? "9–11" : "15–18"}.

2. NEXT-BAND GAP CHECK ("missing_core_barrier" & "top_band_justified"):
   What is the SINGLE biggest gap keeping this essay from full marks?
   - "none" or "minor_polish" -> top_band_justified = true
   - "descriptive_only_chains" -> breadth-listing / 1-step assertions without developed models -> top_band_justified = false
   - "missing_ao3_weighing" -> generic "depends on / uncertain" ending with no contextual weighing -> top_band_justified = false
   - "one_sided_policy" -> "best/only way" question analysing only 1 policy -> top_band_justified = false
   - "missing_synthesis" -> two shifts explained separately without net-effect synthesis -> top_band_justified = false
   - "off_focus_or_inverted" -> wrong policy direction or causal sign-flip -> top_band_justified = false

Return ONLY valid JSON:
{
  "stripped_mark": <int 0..${maxMark}>,
  "missing_core_barrier": "<none|minor_polish|descriptive_only_chains|missing_ao3_weighing|one_sided_policy|missing_synthesis|off_focus_or_inverted>",
  "top_band_justified": <boolean>,
  "gap_note": "<1 concise sentence>"
}`;

  try {
    const res = await callOrthogonalFamily({
      family,
      temperature: 0.0,
      json: true,
      maxCompletionTokens: 350,
      timeoutMs: 18000,
      keyOffset,
      userId,
      feature: "v9_ultra_anti_fluency",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Question (${maxMark}m):\n${question}\n\nStudent Essay:\n"""\n${essayText}\n"""` },
      ],
    });

    const parsed = extractFirstJsonObject(res.text) as Record<string, unknown> | null;
    if (!parsed || typeof parsed.stripped_mark !== "number") return null;

    const validBarriers = new Set<CoreBarrier>([
      "none",
      "minor_polish",
      "descriptive_only_chains",
      "missing_ao3_weighing",
      "one_sided_policy",
      "missing_synthesis",
      "off_focus_or_inverted",
    ]);
    const rawBarrier = String(parsed.missing_core_barrier || "minor_polish") as CoreBarrier;
    const missingCoreBarrier: CoreBarrier = validBarriers.has(rawBarrier) ? rawBarrier : "minor_polish";
    const topBandJustified =
      Boolean(parsed.top_band_justified) &&
      (missingCoreBarrier === "none" || missingCoreBarrier === "minor_polish");

    return {
      strippedMark: clamp(Math.round(Number(parsed.stripped_mark)), 0, maxMark),
      topBandJustified,
      missingCoreBarrier,
      gapNote: String(parsed.gap_note || "").slice(0, 220),
      model: res.model,
    };
  } catch (err) {
    console.warn("[anti-fluency] Audit failed gracefully:", err);
    return null;
  }
}
