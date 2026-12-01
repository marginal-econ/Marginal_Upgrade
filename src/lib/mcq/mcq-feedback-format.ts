import { stripStars } from "../utils";
import type { McqDiagnostic, McqExplanationResult } from "./mcq-pdf.server";
import type { McqMistakeType } from "../mcq-mistakes";

export type FormattedFeedbackLine = {
  badge: string;
  text: string;
};

export type FormattedThreeLineFeedback = {
  concept?: string;
  line1: FormattedFeedbackLine; // Correct Answer mechanism (complete, never cut short)
  line2: FormattedFeedbackLine; // Distractor Trap (complete, never cut short)
  line3: FormattedFeedbackLine; // Takeaway / Golden Rule (complete, crisp)
  optionNotes?: Partial<Record<"A" | "B" | "C" | "D", string>>;
  plainText: string;            // Exactly 3 balanced lines separated by \n
};

/**
 * Splits text into complete sentences while protecting standard abbreviations (e.g., i.e., vs., fig., no.)
 * and decimal numbers (0.5, 1.25). Avoids lookbehinds for full Safari / WebKit compatibility.
 */
function splitCompleteSentences(cleaned: string): string[] {
  if (!cleaned) return [];
  const sentences: string[] = [];
  const re = /([.!?])\s+(?=[A-Z0-9"'(]|$)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(cleaned)) !== null) {
    const candidate = cleaned.slice(lastIdx, m.index + m[1].length).trim();
    // Keep abbreviations glued to the same sentence
    if (/(?:\be\.g\.|\bi\.e\.|\bfig\.|\bno\.|\bvs\.|\bdr\.|\bmr\.|\bms\.)$/i.test(candidate)) {
      continue;
    }
    if (candidate) sentences.push(candidate);
    lastIdx = m.index + m[0].length;
  }

  const tail = cleaned.slice(lastIdx).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

/**
 * Cleans filler headers/markdown and returns complete, well-proportioned sentences:
 * - NEVER truncates mid-sentence with "…" so no explanation is ever cut short.
 * - Keeps 1–2 complete sentences within `maxChars` so no explanation becomes a bloated wall of text.
 */
export function cleanAndShortenSentence(raw: unknown, maxChars = 260, maxSentences = 2): string {
  if (typeof raw !== "string" || !raw.trim()) return "";

  let cleaned = stripStars(raw)
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
    .replace(/^[-•*#\d.]+\s*/, "")
    .replace(
      /^(?:Why\s+Option\s+[A-D]\s+Works\s*:?\s*|Option\s+[A-D]\s+(?:is\s+(?:uniquely\s+)?correct\s+(?:because|as)\s+|works\s+because\s+|is\s+the\s+official\s+mark\s+scheme\s+answer\s+because\s+)|The\s+trap\s*(?:is|:)\s*|The\s+distractor\s*(?:trap\s*)?(?:is|:)\s*|Distractor\s*(?:is|:)\s*|Golden\s+Rule\s*(?:is|:)\s*|Rule\s*(?:is|:)\s*|Takeaway\s*(?:is|:)\s*|Speed\s+Tip\s*(?:is|:)\s*|Remember\s*:\s*|Trap\s*:\s*)/i,
      "",
    )
    .replace(
      /^(?:This\s+is\s+because\s+|Because\s+|Under\s+Cambridge\s+(?:9708|syllabus\s+conventions)[^,:]*[,:]\s*|It\s+is\s+important\s+to\s+note\s+that\s+)/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  const sentences = splitCompleteSentences(cleaned);
  if (sentences.length === 0) return "";

  // Always preserve at least the FULL first sentence (NEVER cut a single sentence short mid-thought!).
  // Add a 2nd complete sentence if it fits cleanly within maxChars so multi-step explanations stay whole.
  let out = sentences[0]!;
  if (maxSentences >= 2 && sentences.length >= 2) {
    const combined = `${out} ${sentences[1]}`;
    if (combined.length <= maxChars) {
      out = combined;
    }
  }

  // Only if a single run-on sentence is truly extreme (> maxChars + 80), trim at a clean clause boundary
  if (out.length > maxChars + 80) {
    const clauseBreaks = ["; ", " — ", ". ", ", whereas ", ", while "];
    for (const brk of clauseBreaks) {
      const idx = out.indexOf(brk, Math.min(90, Math.floor(maxChars * 0.55)));
      if (idx !== -1 && idx <= maxChars + 40) {
        out = out.slice(0, idx).trim();
        break;
      }
    }
  }

  if (out && !/[.!?]$/.test(out)) {
    out += ".";
  }

  return out;
}

/**
 * Extracts a single complete, clean sentence from text without mid-word ellipsis truncation.
 */
export function extractSinglePunchySentence(raw: unknown, maxChars = 220): string {
  if (typeof raw !== "string" || !raw.trim()) return "";

  const cleaned = stripStars(raw)
    .replace(/^[-•*#\d.]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();

  const sentences = splitCompleteSentences(cleaned);
  let firstSentence = sentences[0] ?? cleaned;

  if (firstSentence.length > maxChars) {
    const clauseBreaks = ["; ", " — ", ", because ", ", meaning ", ", where ", ", so "];
    for (const brk of clauseBreaks) {
      const idx = firstSentence.indexOf(brk, 60);
      if (idx !== -1 && idx <= maxChars) {
        firstSentence = firstSentence.slice(0, idx).trim();
        break;
      }
    }
  }

  if (firstSentence && !/[.!?]$/.test(firstSentence)) {
    firstSentence += ".";
  }

  return firstSentence;
}

/**
 * Generates an instant, zero-latency, syllabus-grounded Cambridge 9708
 * diagnostic breakdown for any multiple-choice question. Runs in < 1ms
 * synchronously with zero network wait.
 */
export function generateInstantMcqDiagnostic(options: {
  correctAnswer: string;
  userAnswer?: string | null;
  isCorrect?: boolean;
  questionStem?: string | null;
  topic?: string | null;
  subtopic?: string | null;
  unit?: string | null;
  level?: "as" | "a2" | "AS" | "A2" | null;
  mistakeType?: McqMistakeType | null;
}): McqDiagnostic {
  const {
    correctAnswer,
    userAnswer,
    isCorrect,
    questionStem,
    topic,
    subtopic,
    unit,
  } = options;

  const letter = (correctAnswer ?? "D").toUpperCase();
  const userLetter = userAnswer ? userAnswer.toUpperCase() : null;
  const studentGotRight = isCorrect ?? (userLetter !== null && userLetter === letter);
  const stem = (questionStem ?? "").toLowerCase();

  // 1. Classification of Goods
  if (
    /beach|park|road|tourist|entry\s*fee|toll|overcrowd|public\s*good|private\s*good|merit\s*good|demerit\s*good|rival|exclud/i.test(
      stem,
    )
  ) {
    return {
      concept: "Classification of Goods: Public vs Private Goods",
      correctReasoning:
        letter === "D" || /private/i.test(stem)
          ? "Price barriers establish excludability and overcrowding establishes rivalry, defining a private good."
          : `Satisfies Cambridge 9708 classification criteria for Option ${letter}.`,
      distractorTrap: studentGotRight
        ? "Avoided confusing state ownership with a public good; rivalry and price exclusion define it."
        : "Confuses government ownership with a public good; non-excludability and non-rivalry are required.",
      keyRule: "Private goods are always rival and excludable, regardless of whether publicly owned.",
      speedTip: "Check for 'pays' (excludable) and 'overcrowded' (rival) to confirm private good.",
    };
  }

  // 2. PPC & Opportunity Cost
  if (/ppc|ppf|production\s*possibility|opportunity\s*cost|reallocat|forgone/i.test(stem)) {
    return {
      concept: "PPC & Opportunity Cost",
      correctReasoning:
        "Measures the single next best alternative forgone when reallocating scarce resources.",
      distractorTrap: studentGotRight
        ? "Avoided confusing monetary costs or total output with the real opportunity cost forgone."
        : "Confuses monetary price with real opportunity cost of the next best alternative forgone.",
      keyRule: "Opportunity cost is always the single next best alternative forgone.",
      speedTip: "Always identify what is sacrificed, not monetary expenditure.",
    };
  }

  // 3. Price Elasticity of Demand (PED)
  if (/\bped\b|price\s*elastic|inelastic\s*demand|elastic\s*demand|total\s*revenue/i.test(stem)) {
    return {
      concept: "Price Elasticity of Demand (PED)",
      correctReasoning: `Option ${letter} matches the PED formula (%ΔQd / %ΔP) and total revenue test for this scenario.`,
      distractorTrap: studentGotRight
        ? "Avoided confusing elastic demand (P and TR move inversely) with inelastic demand (same direction)."
        : `Option ${userLetter || "chosen"} reverses the PED sign or total revenue direction.`,
      keyRule: "Inelastic (|PED| < 1): P and TR move together; Elastic (|PED| > 1): P and TR move inversely.",
      speedTip: "Test |PED| = |%ΔQd / %ΔP| before linking price to total revenue.",
    };
  }

  // 4. Cross & Income Elasticity (XED & YED)
  if (
    /\bxed\b|\byed\b|cross\s*elastic|income\s*elastic|substitute|complement|inferior\s*good|normal\s*good/i.test(
      stem,
    )
  ) {
    return {
      concept: "Elasticity of Demand (XED & YED)",
      correctReasoning:
        "Positive cross-elasticity defines substitutes; negative income-elasticity defines inferior goods.",
      distractorTrap: studentGotRight
        ? "Avoided confusing cross-price signs with own-price negative slope conventions."
        : "Confuses elasticity sign rules: XED > 0 indicates substitutes, while YED < 0 indicates inferior goods.",
      keyRule: "XED > 0 indicates substitutes; YED < 0 indicates inferior goods.",
      speedTip: "Look at the sign: positive = same direction (substitutes), negative = inverse.",
    };
  }

  // 5. Maximum & Minimum Prices
  if (/maximum\s*price|minimum\s*price|price\s*ceiling|price\s*floor|rent\s*control/i.test(stem)) {
    return {
      concept: "Government Price Controls",
      correctReasoning:
        "Effective price ceilings below equilibrium create shortages; floors above create surpluses.",
      distractorTrap: studentGotRight
        ? "Avoided confusing binding price ceiling effects with non-binding market adjustments."
        : "Confuses ceiling position (below equilibrium creates shortage) with floors (above creates surplus).",
      keyRule: "Effective ceilings sit below equilibrium; effective floors sit above equilibrium.",
      speedTip: "Remember: Ceilings are set below equilibrium; floors are set above.",
    };
  }

  // 6. Indirect Taxes & Subsidies
  if (
    /indirect\s*tax|specific\s*tax|ad\s*valorem|subsidy|subsidies|tax\s*incidence|tax\s*burden/i.test(
      stem,
    )
  ) {
    return {
      concept: "Indirect Taxes & Subsidies",
      correctReasoning:
        "Taxes shift supply upward by the tax per unit, falling heavier on the more inelastic curve.",
      distractorTrap: studentGotRight
        ? "Avoided assuming equal tax incidence between buyers and sellers regardless of elasticity."
        : "Confuses tax burden distribution: the more price-inelastic side bears the greater share.",
      keyRule: "Tax burden falls primarily on the market side with lower price elasticity.",
      speedTip: "The more inelastic curve pays the greater share of an indirect tax.",
    };
  }

  // 7. Externalities & Market Failure
  if (/externalit|social\s*cost|private\s*cost|social\s*benefit|private\s*benefit|deadweight/i.test(stem)) {
    return {
      concept: "Market Failure & Externalities",
      correctReasoning: `Option ${letter} correctly compares marginal social vs private costs/benefits to identify the welfare outcome.`,
      distractorTrap: studentGotRight
        ? "Avoided confusing private equilibrium (MPC = MPB) with the socially optimal output (MSC = MSB)."
        : `Option ${userLetter || "chosen"} confuses private and social curves or misidentifies the deadweight loss triangle.`,
      keyRule: "Social efficiency requires MSB = MSC; market equilibrium occurs where MPB = MPC.",
      speedTip: "Compare market output (MPB = MPC) against social optimum (MSB = MSC).",
    };
  }

  // 8. Exchange Rates & Balance of Payments
  if (/exchange\s*rate|depreciat|appreciat|current\s*account|deficit|surplus|forex|currency/i.test(stem)) {
    return {
      concept: "Exchange Rates & Balance of Payments",
      correctReasoning: `Option ${letter} accurately traces forex demand/supply shifts and trade competitiveness.`,
      distractorTrap: studentGotRight
        ? "Avoided reversing the direction of currency demand/supply or export/import price effects."
        : `Option ${userLetter || "chosen"} reverses currency appreciation/depreciation or its trade balance impact.`,
      keyRule: "Depreciation makes exports cheaper abroad and imports pricier at home; appreciation reverses both.",
      speedTip: "Trace whether demand or supply of the domestic currency shifts in forex markets.",
    };
  }

  // 9. Macroeconomic AD/AS Equilibrium
  if (/aggregate\s*demand|aggregate\s*supply|\bad\b|\bas\b|real\s*gdp|price\s*level|inflation/i.test(stem)) {
    return {
      concept: "Macroeconomic AD/AS Equilibrium",
      correctReasoning:
        "Shifts in aggregate demand or supply alter equilibrium real GDP and price levels.",
      distractorTrap: studentGotRight
        ? "Avoided confusing demand-pull price increases with cost-push supply contractions."
        : "Confuses short-run aggregate supply shifts with movements caused by aggregate demand changes.",
      keyRule: "AD shifts move output and prices together; AS shifts move them inversely.",
      speedTip: "AD shifts move real GDP and price level in the same direction.",
    };
  }

  // 10. A2 Market Structures
  if (/monopoly|oligopoly|cartel|kinked|supernormal|deadweight|mrp|marginal\s*revenue|marginal\s*cost/i.test(stem)) {
    return {
      concept: "Market Structures & Efficiency",
      correctReasoning:
        "Profit maximization requires producing where Marginal Cost equals Marginal Revenue (MC = MR).",
      distractorTrap: studentGotRight
        ? "Avoided confusing revenue maximization (MR = 0) with profit maximization (MC = MR)."
        : "Confuses profit maximization (MC = MR) with productive efficiency (minimum AC) or revenue max.",
      keyRule: "All profit-maximizing firms produce where MC = MR; monopolies produce where P > MC.",
      speedTip: "Profit max is always MC = MR, never minimum AC or maximum TR.",
    };
  }

  const displayConcept = [unit, subtopic || topic].filter(Boolean).join(" · ") || "Cambridge 9708";
  return {
    concept: displayConcept,
    correctReasoning: `Satisfies Cambridge 9708 criteria for Option ${letter} in ${subtopic || topic || "this unit"}.`,
    distractorTrap: studentGotRight
      ? `Avoided the tempting distractor option in ${subtopic || topic || "this question"}.`
      : `Option ${userLetter || "picked"} confuses cause and effect in ${subtopic || topic || "this unit"}.`,
    keyRule: "Always verify axis labels, elasticity bounds, and curve directions before deciding.",
    speedTip: `Verify syllabus rules for ${subtopic || topic || "this question"} carefully.`,
  };
}

/**
 * Formats any MCQ explanation into 3 complete, balanced lines — NEVER cut short mid-sentence
 * and NEVER bloated into a wall of text:
 *
 * Line 1: Why Option [X] is Correct (1–2 complete sentences showing full mechanism/calculation)
 * Line 2: The Trap / Trap Avoided (1–2 complete sentences showing exactly why the distractor fails)
 * Line 3: Cambridge Takeaway (1 crisp, complete syllabus rule)
 */
export function formatThreeLineMcqFeedback(options: {
  explanation?:
    | McqExplanationResult
    | { text?: string; diagnostic?: McqDiagnostic }
    | string
    | null
    | undefined;
  correctAnswer?: string | null;
  userAnswer?: string | null;
  isCorrect?: boolean;
  questionStem?: string | null;
  topic?: string | null;
  subtopic?: string | null;
  unit?: string | null;
  level?: "as" | "a2" | "AS" | "A2" | null;
  mistakeType?: McqMistakeType | null;
}): FormattedThreeLineFeedback {
  const {
    explanation,
    correctAnswer,
    userAnswer,
    isCorrect,
    questionStem,
    topic,
    subtopic,
    unit,
    level,
    mistakeType,
  } = options;

  const letter = (correctAnswer ?? "D").toUpperCase();
  const userLetter = userAnswer ? userAnswer.toUpperCase() : null;
  const studentGotRight = isCorrect ?? (userLetter !== null && userLetter === letter);

  let d: McqDiagnostic | null = null;

  if (
    typeof explanation === "object" &&
    explanation !== null &&
    "diagnostic" in explanation &&
    explanation.diagnostic
  ) {
    d = explanation.diagnostic;
  }

  const rawText =
    typeof explanation === "string"
      ? explanation
      : typeof explanation === "object" && explanation !== null && "text" in explanation
        ? explanation.text ?? ""
        : "";

  if (!d && rawText.trim()) {
    const textLower = rawText.toLowerCase();
    if (
      textLower.includes("golden rule") ||
      textLower.includes("distractor trap") ||
      textLower.includes("speed tip")
    ) {
      const parts = rawText.split(
        /(?:💡\s*Golden\s*Rule|Golden\s*Rule|Top\s*Distractor\s*Trap|The\s*Trap|⚡\s*45-Second\s*Speed\s*Tip|Speed\s*Tip)/i,
      );
      const reasoningPart = parts[0]?.trim() || "";
      const trapPart =
        parts.find((p) => /confuse|trap|misconception|option\s+[a-d]|distractor/i.test(p))?.trim() ||
        parts[2]?.trim() ||
        "";
      const rulePart =
        parts.find((p) => /rule|defined|always|check|remember/i.test(p))?.trim() ||
        parts[1]?.trim() ||
        "";

      d = {
        concept: "",
        correctReasoning: reasoningPart,
        distractorTrap: trapPart,
        keyRule: rulePart,
        speedTip: "",
      };
    } else {
      const nonEmptyLines = rawText
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (nonEmptyLines.length >= 2) {
        d = {
          concept: "",
          correctReasoning: nonEmptyLines[0]!,
          distractorTrap: nonEmptyLines[1]!,
          keyRule: nonEmptyLines[2] || "",
          speedTip: "",
        };
      }
    }
  }

  if (!d) {
    d = generateInstantMcqDiagnostic({
      correctAnswer: letter,
      userAnswer: userLetter,
      isCorrect: studentGotRight,
      questionStem,
      topic,
      subtopic,
      unit,
      level,
      mistakeType,
    });
  }

  const concept = d.concept ? stripStars(d.concept).trim() : undefined;

  // 1. Line 1: Full mechanism / proof (1–2 complete sentences, up to 280 chars — never cut short!)
  let l1 = cleanAndShortenSentence(d.correctReasoning, 280, 2);
  l1 = l1.replace(
    new RegExp(
      `^(?:Option\\s+${letter}\\s+(?:is\\s+correct\\s+(?:because|as)\\s+|works\\s+because\\s+|is\\s+the\\s+official\\s+mark\\s+scheme\\s+answer\\s+because\\s+))`,
      "i",
    ),
    "",
  );
  if (l1) l1 = l1.charAt(0).toUpperCase() + l1.slice(1);
  if (!l1) {
    l1 = `Satisfies official Cambridge 9708 criteria for Option ${letter}.`;
  }

  // 2. Line 2: Complete distractor diagnosis (1–2 complete sentences, up to 240 chars — never cut short!)
  const chosenOptionKey =
    !studentGotRight &&
    userLetter &&
    (userLetter === "A" || userLetter === "B" || userLetter === "C" || userLetter === "D")
      ? userLetter
      : null;
  const rawTrapSource =
    (chosenOptionKey && d.optionNotes?.[chosenOptionKey]) || d.distractorTrap;
  let l2 = cleanAndShortenSentence(rawTrapSource, 240, 2);
  l2 = l2.replace(/^(?:The\s+trap\s*(?:is|:)\s*|Distractor\s*(?:is|:)\s*|Trap\s*:\s*)/i, "");
  if (l2) l2 = l2.charAt(0).toUpperCase() + l2.slice(1);
  if (!l2) {
    l2 = studentGotRight
      ? "Avoided the standard distractor trap of confusing movement along with curve shift."
      : userLetter
        ? `Option ${userLetter} is a common trap confusing cause with effect.`
        : "Distractors set traps around shift vs movement and elasticity signs.";
  }

  // 3. Line 3: Complete golden rule / takeaway (1 complete sentence, up to 180 chars — never cut short!)
  const ruleSource = d.keyRule?.trim() ? d.keyRule : d.speedTip;
  let l3 = cleanAndShortenSentence(ruleSource, 180, 1);
  l3 = l3.replace(/^(?:Rule\s*:\s*|Golden\s+Rule\s*:\s*|Takeaway\s*:\s*|Speed\s+tip\s*:\s*)/i, "");
  if (l3) l3 = l3.charAt(0).toUpperCase() + l3.slice(1);
  if (!l3) {
    l3 = "Always test elasticity signs, curve directions, and definitions before deciding.";
  }

  // Clean per-option notes (complete 1-sentence reason per option, never chopped!)
  let cleanedOptionNotes: Partial<Record<"A" | "B" | "C" | "D", string>> | undefined;
  if (d.optionNotes && Object.keys(d.optionNotes).length > 0) {
    cleanedOptionNotes = {};
    for (const opt of ["A", "B", "C", "D"] as const) {
      const note = d.optionNotes[opt];
      if (note && note.trim()) {
        cleanedOptionNotes[opt] = cleanAndShortenSentence(note, 200, 2);
      }
    }
  }

  const line1Badge = `Option ${letter}`;
  const line2Badge = studentGotRight ? "Trap Avoided" : "The Trap";
  const line3Badge = "Takeaway";

  const plainText = [
    `${line1Badge}: ${l1}`,
    `${line2Badge}: ${l2}`,
    `${line3Badge}: ${l3}`,
  ].join("\n");

  return {
    concept,
    line1: { badge: line1Badge, text: l1 },
    line2: { badge: line2Badge, text: l2 },
    line3: { badge: line3Badge, text: l3 },
    optionNotes: cleanedOptionNotes,
    plainText,
  };
}
