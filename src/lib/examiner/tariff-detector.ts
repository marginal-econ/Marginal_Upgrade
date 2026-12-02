import { isEvaluativeQuestion } from "./config";

export type EssayCategory = "8_legacy" | "8_eval" | "12" | "20";

export type TariffDetectionResult = {
  category: EssayCategory;
  maxMark: 8 | 12 | 20;
  confidence: "high" | "medium" | "low";
  source: "explicit_tag" | "past_paper_db" | "command_grammar";
  label: string;
  reason: string;
  /**
   * Pre-2023 Paper 4 Part (a) used "Explain ... and consider ..." for 12 marks on A-Level topics,
   * whereas 2023+ Paper 2 uses "Explain ... and consider ..." for 8 marks.
   */
  allowPre2023TwelveMark?: boolean;
};

export type GroundingTariffHint = {
  matchedMaxMark?: number | null;
  matchedSnippet?: string | null;
  matchedDocTitle?: string | null;
};

/**
 * Strictly A-Level (Paper 4) syllabus concepts that never appear on AS Paper 2.
 */
const A2_EXCLUSIVE_TOPIC_RE =
  /\b(indifference\s+curve|budget\s+line|marginal\s+utility|equi[- ]marginal|diminishing\s+marginal\s+utility|marginal\s+revenue\s+product|\bmrp\b|monopson(?:y|ist)|imperfectly\s+competitive\s+labour|kinked\s+demand|prisoner'?s\s+dilemma|pay[- ]?off\s+matrix|nash\s+equilibrium|collusi(?:on|ve)|cartel|contestab(?:le|ility)|sunk\s+costs?\s+and\s+contestab|limit\s+pricing|predatory\s+pricing|price\s+discrimination|third[- ]degree|deadweight\s+loss\s+of\s+monopoly|dynamic\s+efficiency|x[- ]inefficiency|pareto\s+optim|social\s+welfare|lorenz\s+curve|gini\s+coefficient|kuznets\s+curve|phillips\s+curve|nairu|liquidity\s+preference|speculative\s+demand\s+for\s+money|loanable\s+funds|quantitative\s+easing|credit\s+multiplier|money\s+multiplier|purchasing\s+power\s+parity|\bppp\b|harrod[- ]domar|solow|frictional\s+unemployment\s+and\s+technological\s+unemployment|seasonal[,/\s]+casual|search\s+unemployment)\b/i;

function categoryLabel(cat: EssayCategory): string {
  switch (cat) {
    case "8_eval":
      return "8 Marks · Paper 2 (2 AO1 · 4 AO2 · 2 AO3)";
    case "8_legacy":
      return "8 Marks · Non-Evaluative (2 AO1 · 6 AO2 · 0 AO3)";
    case "12":
      return "12 Marks · Paper 2 Part (b) (2 AO1 · 6 AO2 · 4 AO3)";
    case "20":
      return "20 Marks · Paper 4 A-Level (2 AO1 · 12 AO2 · 6 AO3)";
  }
}

function toCategoryForMark(mark: 8 | 12 | 20, cleanQuestion: string): EssayCategory {
  if (mark === 20) return "20";
  if (mark === 12) return "12";
  return isEvaluativeQuestion(cleanQuestion) ? "8_eval" : "8_legacy";
}

/**
 * Strips trailing mark tags like `[8]`, `(12 marks)`, `[20 marks]` so command-word checks inspect pure text.
 */
export function stripMarkTagsFromQuestion(question: string): string {
  return (question || "")
    .replace(/[\[(]\s*(?:8|12|13|20|25)\s*(?:marks?|m)?\s*[\])]\s*\.?\s*$/i, "")
    .trim();
}

/**
 * 3-Layer Cambridge 9708 Question Tariff Auto-Detector:
 *   1. Explicit bracket/parenthesis mark tag in prompt (`[8]`, `(12 marks)`, `[20]`, legacy `[13]`/`[25]`).
 *   2. Exact/high-confidence match in `bank_essay_questions` or official Cambridge MS snippet.
 *   3. Deterministic Cambridge 9708 command-word & syllabus grammar.
 */
export function detectQuestionTariff(
  rawQuestion: string,
  dbHint?: GroundingTariffHint | null,
): TariffDetectionResult | null {
  const trimmed = (rawQuestion || "").trim();
  if (trimmed.length < 15) return null;

  const cleanQ = stripMarkTagsFromQuestion(trimmed);

  // --- LAYER 1: Explicit Mark Tag in Question Text ---
  const explicitMatch = trimmed.match(
    /(?:[\[(]\s*(8|12|13|20|25)\s*(?:marks?|m)?\s*[\])]|(?:\b(8|12|13|20|25)\s+marks?\b))\s*\.?\s*$/i,
  );
  if (explicitMatch) {
    const rawNum = Number(explicitMatch[1] || explicitMatch[2]);
    const mappedMark: 8 | 12 | 20 = rawNum === 8 ? 8 : rawNum === 12 || rawNum === 13 ? 12 : 20;
    const category = toCategoryForMark(mappedMark, cleanQ);
    const legacyNote =
      rawNum === 13
        ? " (mapped from legacy 13-mark Paper 4 prompt to 12-mark rubric)"
        : rawNum === 25
          ? " (mapped from legacy 25-mark Paper 4 prompt to 20-mark rubric)"
          : "";
    return {
      category,
      maxMark: mappedMark,
      confidence: "high",
      source: "explicit_tag",
      label: categoryLabel(category),
      reason: `Detected explicit [${rawNum}] mark allocation in question prompt${legacyNote}.`,
    };
  }

  // --- LAYER 2: Verified Past-Paper Bank / Mark Scheme Match ---
  if (dbHint?.matchedMaxMark === 8 || dbHint?.matchedMaxMark === 12 || dbHint?.matchedMaxMark === 20) {
    const category = toCategoryForMark(dbHint.matchedMaxMark, cleanQ);
    return {
      category,
      maxMark: dbHint.matchedMaxMark,
      confidence: "high",
      source: "past_paper_db",
      label: categoryLabel(category),
      reason: `Matched official Cambridge 9708 question bank (${dbHint.matchedMaxMark} marks).`,
    };
  }

  // --- LAYER 3: Official Cambridge 9708 Command-Word & Syllabus Grammar ---
  const hasA2ExclusiveTopic = A2_EXCLUSIVE_TOPIC_RE.test(cleanQ);
  const startsWithPartA = /^\s*(?:\d+\s*)?\(\s*a\s*\)/i.test(cleanQ);
  const startsWithPartB = /^\s*(?:\d+\s*)?\(\s*b\s*\)/i.test(cleanQ);
  const withoutPartPrefix = cleanQ.replace(/^\s*(?:\d+\s*)?\(\s*[ab]\s*\)\s*/i, "").trim();

  // Rule 3A: "Explain ... and consider ..." -> Signature 2023+ Paper 2 Part (a) 8-mark evaluative prompt
  // (Also used in pre-2023 Paper 4 Part (a) 12-mark prompts when testing A2-only topics)
  const isExplainAndConsider =
    /\bexplain\b[\s\S]{8,260}\band\s+consider\b/i.test(withoutPartPrefix) ||
    /\bexplain\b[^.?!]{8,220}[.?!]\s*consider\b/i.test(withoutPartPrefix);

  if (isExplainAndConsider) {
    return {
      category: "8_eval",
      maxMark: 8,
      confidence: "high",
      source: "command_grammar",
      label: categoryLabel("8_eval"),
      reason: hasA2ExclusiveTopic
        ? 'Matches "Explain ... and consider ..." structure (8 marks in 2023+ syllabus; 12 marks if sitting a pre-2023 Paper 4).'
        : 'Matches Cambridge Paper 2 Part (a) "Explain ... and consider ..." 8-mark structure.',
      allowPre2023TwelveMark: hasA2ExclusiveTopic,
    };
  }

  // Rule 3B: Pure non-evaluative "Explain ..." / "Analyse ..." -> 8_legacy (2 AO1 + 6 AO2 + 0 AO3)
  if (!isEvaluativeQuestion(withoutPartPrefix) && /\b(explain|analyse|analyze|describe|outline)\b/i.test(withoutPartPrefix)) {
    return {
      category: "8_legacy",
      maxMark: 8,
      confidence: "high",
      source: "command_grammar",
      label: categoryLabel("8_legacy"),
      reason: "Non-evaluative Explain/Analyse prompt without an evaluation clause (8 marks: 2 AO1 + 6 AO2).",
    };
  }

  // Rule 3C: Leading "(a)" with evaluative wording -> 8_eval
  if (startsWithPartA && !hasA2ExclusiveTopic) {
    return {
      category: "8_eval",
      maxMark: 8,
      confidence: "high",
      source: "command_grammar",
      label: categoryLabel("8_eval"),
      reason: "Part (a) evaluative sub-question matches Cambridge Paper 2 8-mark tariff.",
    };
  }

  // Rule 3D: "Evaluate ..." OR A2-exclusive evaluative question -> Paper 4 20-mark essay
  const startsWithEvaluate = /^evaluate\b/i.test(withoutPartPrefix) || /\.\s*evaluate\s+(?:whether|the\s+view|the\s+extent|how\s+far)\b/i.test(withoutPartPrefix);
  if (startsWithEvaluate || (hasA2ExclusiveTopic && !startsWithPartA && !startsWithPartB)) {
    return {
      category: "20",
      maxMark: 20,
      confidence: startsWithEvaluate && hasA2ExclusiveTopic ? "high" : startsWithEvaluate ? "high" : "medium",
      source: "command_grammar",
      label: categoryLabel("20"),
      reason: startsWithEvaluate
        ? 'Starts with "Evaluate", the official Cambridge Paper 4 (A-Level) 20-mark command word.'
        : "Tests A-Level Paper 4 syllabus theory under an evaluative command word (20 marks).",
    };
  }

  // Rule 3E: "Assess ..." / "Discuss ..." / "(b)" on AS topics -> Paper 2 Part (b) 12-mark essay
  if (
    startsWithPartB ||
    /^(?:assess|discuss|to\s+what\s+extent)\b/i.test(withoutPartPrefix) ||
    /\b(?:assess|discuss)\s+(?:whether|the\s+view|the\s+effectiveness|the\s+extent|how\s+far)\b/i.test(withoutPartPrefix)
  ) {
    return {
      category: "12",
      maxMark: 12,
      confidence: /^assess\b/i.test(withoutPartPrefix) || startsWithPartB ? "high" : "medium",
      source: "command_grammar",
      label: categoryLabel("12"),
      reason: 'Matches Cambridge Paper 2 Part (b) "Assess / Discuss" 12-mark structure.',
    };
  }

  // Rule 3F: Standalone "Consider whether..." without "Explain..." -> 8_eval
  if (/^consider\s+(?:whether|the\s+extent|how\s+far)\b/i.test(withoutPartPrefix)) {
    return {
      category: "8_eval",
      maxMark: 8,
      confidence: "medium",
      source: "command_grammar",
      label: categoryLabel("8_eval"),
      reason: 'Uses "Consider whether", matching Cambridge 8-mark evaluative tariff.',
    };
  }

  return null;
}

/**
 * Checks whether the student's currently selected tariff conflicts with the detected question tariff.
 */
export function checkTariffMismatch(
  selectedCategory: EssayCategory,
  detection: TariffDetectionResult | null,
): {
  hasMismatch: boolean;
  message: string;
  suggestedCategory: EssayCategory;
  suggestedLabel: string;
} | null {
  if (!detection) return null;
  if (selectedCategory === detection.category) return null;

  // Allow intentional 12m selection on pre-2023 A-Level "Explain ... and consider ..." prompts
  if (detection.allowPre2023TwelveMark && selectedCategory === "12") {
    return null;
  }

  const selectedMark = selectedCategory === "20" ? 20 : selectedCategory === "12" ? 12 : 8;
  const isStrongMismatch =
    detection.confidence === "high" ||
    selectedMark !== detection.maxMark ||
    (selectedCategory === "8_legacy" && detection.category === "8_eval") ||
    (selectedCategory === "8_eval" && detection.category === "8_legacy");

  if (!isStrongMismatch) return null;

  const selectedName =
    selectedCategory === "8_legacy"
      ? "8 Marks (Non-Evaluative)"
      : selectedCategory === "8_eval"
        ? "8 Marks (Evaluative)"
        : `${selectedMark} Marks`;

  return {
    hasMismatch: true,
    message: `You selected ${selectedName}, but this prompt matches ${detection.label}. ${detection.reason}`,
    suggestedCategory: detection.category,
    suggestedLabel: detection.label,
  };
}
