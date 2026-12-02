import { DIAGRAMS, type DiagramEntry } from "./diagrams/catalog";

export const GENERIC_ECONOMICS_VOCAB = new Set([
  "market equilibrium",
  "free market equilibrium",
  "supply curve",
  "demand curve",
  "supply",
  "demand",
  "equilibrium",
  "price mechanism",
  "elasticity",
  "price elasticity",
  "income elasticity",
  "cross elasticity",
  "consumer surplus",
  "producer surplus",
  "aggregate demand",
  "aggregate supply",
  "inflation",
  "unemployment",
  "economic growth",
  "balance of payments",
  "exchange rate",
  "fiscal policy",
  "monetary policy",
  "supply-side policy",
  "market failure",
  "deadweight loss",
]);

export type DiagramRefMatch = {
  title: string;
  entry: DiagramEntry;
  matchText: string;
  isCustom?: boolean;
};

export type DiagramRefResult = {
  matches: DiagramRefMatch[];
  detectedTags: string[];
  inlineReplacements: { matchText: string; tag: string }[];
};

const GENERIC_PLACEHOLDER_DIAGRAM_NAMES = new Set([
  "none",
  "n/a",
  "na",
  "nil",
  "null",
  "no",
  "no diagram",
  "image",
  "img",
  "photo",
  "picture",
  "screenshot",
  "custom",
  "custom student",
  "custom diagram",
  "student",
  "untitled",
  "blank",
]);

/**
 * Detects empty, non-existent, or placeholder diagram tags such as
 * `[DIAGRAM: none | ... no diagram is present ...]` or `[DIAGRAM: Image ...]`.
 */
export function isEmptyOrInvalidDiagramTag(rawTag: string): boolean {
  if (!rawTag || !rawTag.trim()) return true;
  const trimmed = rawTag.trim();
  if (/^\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:\s*(?:none|n\/a|nil|null|no\s+diagram|blank)\b/i.test(trimmed)) {
    return true;
  }
  if (
    /no\s+diagram\s+(?:is\s+)?(?:present|found|detected|visible|drawn)|consists\s+entirely\s+of\s+(?:handwritten\s+)?text|accuracy:\s*(?:nothing\s+visible|none\b)/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  const innerMatch = trimmed.match(/^\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:\s*([^\]|]+)/i);
  if (innerMatch) {
    const rawName = innerMatch[1]!
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+(?:diagram|figure|graph)$/i, "")
      .trim()
      .toLowerCase();
    if (!rawName || GENERIC_PLACEHOLDER_DIAGRAM_NAMES.has(rawName)) {
      // Allow `[DIAGRAM: Economics Diagram | axes: ...]` only if real axes/curves were described
      const hasRealAxesOrCurves = /\baxes:\s*(?!none\b|unlabelled\b)[a-z]/i.test(trimmed) || /\bcurves:\s*(?!none\b)[a-z]/i.test(trimmed);
      if (!hasRealAxesOrCurves) return true;
    }
  }
  return false;
}

/**
 * Strips `[DIAGRAM: none ...]`, corrupted nested `[DIAGRAM: ... [DIAGRAM: ...] ...]` fragments,
 * and placeholder `[DIAGRAM: Image / Custom Student ...]` noise from essay text.
 */
export function stripEmptyAndBrokenDiagramTags(text: string): string {
  if (!text) return "";
  let current = text;

  // Iteratively peel innermost `[DIAGRAM: ...]` tags that are invalid/empty/placeholder,
  // which automatically unwraps nested corrupted tags from the inside out.
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    current = current.replace(
      /\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:[^[\]]*\]/gi,
      (match) => {
        if (isEmptyOrInvalidDiagramTag(match)) {
          changed = true;
          return "";
        }
        return match;
      },
    );
    if (!changed) break;
  }

  // Clean up any orphaned outer wrapper fragments left behind after inner tag removal:
  // e.g. `[DIAGRAM: Image \n | candidate has drawn and referenced Image ...]`
  current = current.replace(
    /\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:\s*(?:Image|Custom(?:\s+Student)?|Photo|Picture|none)\b[^[\]]*\]/gi,
    "",
  );
  current = current.replace(
    /\|\s*candidate\s+has\s+drawn\s+and\s+referenced\s+[^\n\]]*\]/gi,
    "",
  );

  return current.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Counts pure candidate prose words, completely excluding `[DIAGRAM: ...]` and standalone `(Diagram: ...)` tags.
 */
export function countPureEssayWords(text: string): number {
  if (!text) return 0;
  let cleaned = stripEmptyAndBrokenDiagramTags(text);
  for (let i = 0; i < 4; i++) {
    cleaned = cleaned.replace(/\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:[^[\]]*\]/gi, " ");
  }
  cleaned = cleaned.replace(/\(\s*(?:Diagram|Figure|Fig\.?|Graph)\s*:[^)]*\)/gi, " ");
  const trimmed = cleaned.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Deduplicates valid diagram tags by normalized diagram name and enforces the Cambridge tariff cap
 * (max 1 diagram on 8m/12m essays; max 2 diagrams on 20m essays).
 */
export function capAndDeduplicateDiagramTags(tags: string[], maxDiagrams = 1): string[] {
  const out: string[] = [];
  const seenKeys = new Set<string>();
  for (const raw of tags) {
    if (!raw || isEmptyOrInvalidDiagramTag(raw)) continue;
    const trimmed = raw.trim();
    const head = trimmed
      .replace(/^\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:\s*/i, "")
      .split("|")[0]!
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+(?:diagram|figure|graph)$/i, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const key = head || trimmed.slice(0, 48).toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push(trimmed);
    if (out.length >= maxDiagrams) break;
  }
  return out;
}

export function extractDiagramReferences(text: string): DiagramRefResult {
  if (!text) return { matches: [], detectedTags: [], inlineReplacements: [] };

  const sanitizedInput = stripEmptyAndBrokenDiagramTags(text);
  const matches: DiagramRefMatch[] = [];
  const detectedTags: string[] = [];
  const inlineReplacements: { matchText: string; tag: string }[] = [];
  const seenIds = new Set<string>();

  // 1. Explicit square bracket tags: e.g. [DIAGRAM: ...], [Figure: ...], [Graph: ...]
  const squareRegex = /\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:\s*([^\][\]]+)\]/gi;
  let sm: RegExpExecArray | null;
  while ((sm = squareRegex.exec(sanitizedInput)) !== null) {
    const fullTag = sm[0];
    if (isEmptyOrInvalidDiagramTag(fullTag)) continue;
    const rawInner = sm[1].trim();

    // Extract diagram name: before pipe '|', or before 'showing', or before 'representing', or before '('
    let cleanName = rawInner;
    if (cleanName.includes("|")) {
      cleanName = cleanName.split("|")[0].trim();
    }
    cleanName = cleanName.replace(/\s+(?:showing|representing|illustrating)\b[\s\S]*/i, "").trim();
    if (cleanName.includes("(") && !cleanName.startsWith("(")) {
      cleanName = cleanName.replace(/\s*\([^)]*\)\s*/g, " ").trim();
    }
    cleanName = cleanName.replace(/\s+(?:diagram|figure|graph)$/i, "").trim();

    const lowerClean = cleanName.toLowerCase();
    if (GENERIC_PLACEHOLDER_DIAGRAM_NAMES.has(lowerClean)) continue;
    const idKey = `diag-${lowerClean.replace(/[^a-z0-9]+/g, "-")}`;

    if (!seenIds.has(idKey) && cleanName.length >= 2) {
      seenIds.add(idKey);
      const titleDisplay = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

      // Match against official catalog
      const found = DIAGRAMS.find((d) => {
        const titleLower = d.title.toLowerCase();
        const strippedTitle = titleLower.replace(/^the\s+/i, "");
        if (lowerClean === titleLower || lowerClean === strippedTitle) return true;
        if (d.id === "ad-as-growth" && (lowerClean.includes("ad/as") || lowerClean.includes("ad-as") || lowerClean.includes("ad/sras"))) return true;
        if (d.id === "j-curve" && lowerClean.includes("j-curve")) return true;
        if (titleLower.includes(lowerClean) || lowerClean.includes(titleLower)) return true;
        return false;
      });

      const entry: DiagramEntry = found || {
        id: idKey,
        title: titleDisplay,
        section: /lras|sras|ad[\s/-]*as|macro|inflation|gdp|monetary/i.test(cleanName) ? "Macroeconomics" : "Microeconomics",
        topic: "Candidate Integrated Diagram",
        represents: `${titleDisplay} economics diagram`,
        whyUsed: `Visual model integrated directly into candidate script.`,
        spec: {
          type: "custom",
          xLabel: "Real GDP (Y)",
          yLabel: "Price Level (PL)",
          curves: [],
        } as any,
        rules: ["Accurate axis labels and curve shifts required for credit"],
      } as any;

      matches.push({
        title: entry.title,
        entry,
        matchText: fullTag,
        isCustom: !found,
      });
      detectedTags.push(fullTag);
      inlineReplacements.push({ matchText: fullTag, tag: fullTag });
    }
  }

  // Mask out all existing `[...]` tags before scanning `(...)` so `(Custom Student Diagram)`
  // inside `[DIAGRAM: ...]` can NEVER recursively trigger a nested replacement!
  const textWithoutSquareTags = sanitizedInput.replace(
    /\[\s*(?:DIAGRAM|FIGURE|FIG|GRAPH)\s*:[^[\]]*\]/gi,
    (m) => " ".repeat(m.length),
  );

  // 2. Parenthesis tags: e.g. (Diagram: ...), (Maximum price), (The J-Curve Effect)
  const parenRegex = /\(([^)]+)\)/g;
  let pm: RegExpExecArray | null;
  while ((pm = parenRegex.exec(textWithoutSquareTags)) !== null) {
    const rawContent = pm[1].trim();

    // Check if bracket explicitly indicates a diagram/figure
    const hasExplicitPrefix = /^(?:diagram|figure|fig\b|graph|see\s+diagram|see\s+figure|refer\s+to\s+diagram|refer\s+to\s+figure)[\s:\-–—]+/i.test(rawContent);
    const hasDiagramWord = /\b(?:diagram|graph|figure)\b/i.test(rawContent);

    // Clean core name
    const cleanContent = rawContent
      .replace(/^(?:diagram|figure|fig\.?|graph|see\s+diagram|see\s+figure|refer\s+to\s+diagram|refer\s+to\s+figure)[\s:\-–—]*/i, "")
      .replace(/\s+(?:diagram|graph|figure)$/i, "")
      .trim()
      .toLowerCase();

    // Skip short tokens, variables, acronyms: e.g. "px", "pm", "ad", "as", "ped", "12", "x - m"
    if (cleanContent.length < 3) continue;
    // Skip math/inequality expressions: e.g. "ped < 1", "pedx + pedm > 1", "qm > qopt", "x - m"
    if (/[=<>+*]/.test(cleanContent) || /\s-\s/.test(cleanContent)) continue;
    // Skip common non-diagram economic acronyms in brackets
    if (/^(?:sras|lras|mpc|msc|msb|mpb|mec|meb|ped|pes|yed|xed|gdp|cpi|rpi|hdi)\b/i.test(cleanContent)) continue;

    // RULE 1: Core economic vocabulary ("market equilibrium", "supply curve", "demand curve", etc.)
    // MUST have an explicit prefix like "(Diagram: Market Equilibrium)" or explicit word "diagram"/"figure".
    // Bare occurrences like "(market equilibrium)" or "(supply curve)" are regular economic sentences and MUST NOT match!
    if (GENERIC_ECONOMICS_VOCAB.has(cleanContent) && !hasExplicitPrefix && !hasDiagramWord) {
      continue;
    }

    // Attempt to find in the official 30+ Cambridge diagram library
    const found = DIAGRAMS.find((d) => {
      const titleLower = d.title.toLowerCase();
      const strippedTitle = titleLower.replace(/^the\s+/i, "");

      // If generic vocabulary term, only match if explicit prefix was given
      if (GENERIC_ECONOMICS_VOCAB.has(titleLower) || GENERIC_ECONOMICS_VOCAB.has(strippedTitle)) {
        if (!hasExplicitPrefix && !hasDiagramWord) return false;
      }

      // Exact title match: e.g. "the j-curve effect", "maximum price", "minimum price"
      if (cleanContent === titleLower || cleanContent === strippedTitle) return true;

      // Exact known aliases (MUST be full phrase, NEVER loose substring matching!)
      if (d.id === "minimum-price" && (cleanContent === "minimum price" || cleanContent === "price floor")) return true;
      if (d.id === "maximum-price" && (cleanContent === "maximum price" || cleanContent === "price ceiling")) return true;
      if (d.id === "tariff" && (cleanContent === "tariff on imported goods" || (hasExplicitPrefix && cleanContent === "tariff"))) return true;
      if (d.id === "quota" && (cleanContent === "import quota" || (hasExplicitPrefix && cleanContent === "quota"))) return true;
      if (d.id === "j-curve" && (cleanContent === "j-curve" || cleanContent === "j-curve effect" || cleanContent === "j curve")) return true;
      if (d.id === "phillips-curve" && (cleanContent === "phillips curve" || cleanContent === "short-run phillips curve")) return true;
      if (d.id === "ad-as-growth" && (cleanContent === "ad/as" || cleanContent === "ad-as" || cleanContent === "aggregate demand and supply")) return true;
      if (d.id === "ppc-growth" && (cleanContent === "production possibility curve" || cleanContent === "production possibility frontier" || (hasExplicitPrefix && cleanContent === "ppc"))) return true;
      if (d.id === "negative-externality-production" && (cleanContent === "negative externality of production" || (hasExplicitPrefix && cleanContent === "negative externality"))) return true;
      if (d.id === "positive-externality-consumption" && (cleanContent === "positive externality of consumption" || (hasExplicitPrefix && cleanContent === "positive externality"))) return true;

      // When the user explicitly typed "Diagram: ..." or "... diagram", allow targeted matching
      if (hasExplicitPrefix || hasDiagramWord) {
        if (cleanContent === titleLower || cleanContent === strippedTitle) return true;
        if (cleanContent.startsWith(strippedTitle) || strippedTitle.startsWith(cleanContent)) return true;
        if (d.id === "j-curve" && cleanContent.includes("j-curve")) return true;
        if (d.id === "tariff" && cleanContent.includes("tariff")) return true;
        if (d.id === "ad-as-growth" && (cleanContent.includes("ad/as") || cleanContent.includes("ad-as"))) return true;
        if (titleLower.includes(cleanContent) || cleanContent.includes(titleLower)) return true;
      }

      return false;
    });

    if (found && !seenIds.has(found.id)) {
      seenIds.add(found.id);
      matches.push({ title: found.title, entry: found, matchText: pm[0], isCustom: false });
      const curves = found.spec.curves.map((c) => c.label).filter(Boolean).join(", ") || "standard curves";
      const tag = `[DIAGRAM: ${found.title} (${found.section}, ${found.topic}) | represents: ${found.represents} | axes: ${found.spec.yLabel} (y) / ${found.spec.xLabel} (x) | curves: ${curves} | referenced in candidate script: candidate has directly drawn and referenced ${found.title} at this position in their written response]`;
      detectedTags.push(tag);
      inlineReplacements.push({ matchText: pm[0], tag });
    } else if (!found && (hasExplicitPrefix || hasDiagramWord)) {
      // CUSTOM / NON-CATALOG DIAGRAM SUPPORT:
      // If candidate explicitly writes (Diagram: Lorenz Curve) or (Figure: Monopsony Labour Market),
      // support it with full Cambridge examiner credit.
      const formattedTitle = rawContent
        .replace(/^(?:diagram|figure|fig\.?|graph|see\s+diagram|see\s+figure|refer\s+to\s+diagram|refer\s+to\s+figure)[\s:\-–—]*/i, "")
        .replace(/\s+(?:diagram|graph|figure)$/i, "")
        .trim();

      if (
        formattedTitle.length >= 3 &&
        !GENERIC_PLACEHOLDER_DIAGRAM_NAMES.has(formattedTitle.toLowerCase())
      ) {
        const customId = `custom-${formattedTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        if (!seenIds.has(customId)) {
          seenIds.add(customId);
          const displayTitle = formattedTitle.charAt(0).toUpperCase() + formattedTitle.slice(1);
          const customEntry: DiagramEntry = {
            id: customId,
            title: displayTitle,
            section: "Microeconomics",
            topic: "Candidate Custom Diagram",
            represents: `Custom candidate diagram: ${displayTitle}`,
            whyUsed: `Student-drawn diagram referenced at this position in candidate script.`,
            spec: {
              type: "custom",
              xLabel: "Quantity (Q)",
              yLabel: "Price / Value",
              curves: [],
            } as any,
            rules: ["Accurate axis labels and curve shifts required for credit"],
          } as any;
          matches.push({
            title: displayTitle,
            entry: customEntry,
            matchText: pm[0],
            isCustom: true,
          });
          const tag = `[DIAGRAM: ${displayTitle} (Custom Student Diagram) | candidate has drawn and referenced ${displayTitle} at this exact position in their script — evaluate candidate's diagrammatic analysis, axes, shifts, and explanations directly based on this referenced diagram]`;
          detectedTags.push(tag);
          inlineReplacements.push({ matchText: pm[0], tag });
        }
      }
    }
  }

  return { matches, detectedTags, inlineReplacements };
}
