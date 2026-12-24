import React from "react";

import { EconMarkdown } from "@/components/app/econ-markdown";

/**
 * Normalizes lightweight LaTeX and chemistry notation into crisp, legible
 * Unicode/prose before rendering with EconMarkdown so Maths, Chemistry,
 * Biology, Business, and Economics notes always render cleanly.
 */
export function formatAcademicNotation(raw: string): string {
  return raw
    // Strip $$ / $ math delimiters gracefully while preserving content
    .replace(/\$\$([\s\S]+?)\$\$/g, "\n$1\n")
    .replace(/\$([^$\n]+?)\$/g, "$1")
    // Common LaTeX constructs -> readable mathematical typography
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1) / ($2)")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
    .replace(/\\int_\{?([^{}\s]+)\}?\^\{?([^{}\s]+)\}?/g, "∫[$1→$2]")
    .replace(/\\int/g, "∫")
    .replace(/\\sum/g, "Σ")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\pm/g, "±")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\cdot/g, "·")
    .replace(/\\leq/g, "≤")
    .replace(/\\geq/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\infty/g, "∞")
    .replace(/\\Rightarrow/g, "⇒")
    .replace(/\\rightarrow|\\to/g, "→")
    .replace(/\\rightleftharpoons/g, "⇌")
    .replace(/\\text\{([^{}]+)\}/g, "$1")
    .replace(/\\mathrm\{([^{}]+)\}/g, "$1");
}

export function RichAcademicRenderer({ content }: { content: string }) {
  const formatted = React.useMemo(() => formatAcademicNotation(content), [content]);
  return <EconMarkdown content={formatted} />;
}
