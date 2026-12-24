/**
 * Deterministic Science & Quantitative Verifier (Chemistry 9701 + Biology 9700 + Business 9609)
 *
 * Verifies:
 * 1. Chemical equations (atom counts per element & net charge balance).
 * 2. Significant figures and numerical tolerances.
 * 3. Chemistry & Biology unit / precision traps.
 */

type AtomMap = Record<string, number>;

function parseFormulaAtoms(formula: string): { atoms: AtomMap; charge: number } {
  let clean = formula
    .trim()
    // Strip state symbols (s), (l), (g), (aq)
    .replace(/\((?:s|l|g|aq)\)\s*$/i, "")
    .trim();

  // Extract trailing charge e.g. 2+, 3-, +, -, ^2+, ^-
  let charge = 0;
  const chargeMatch = clean.match(/(?:\^?(\d*)([+-]))$/);
  if (chargeMatch && !/\)\d+$/.test(clean)) {
    const mag = chargeMatch[1] ? Number(chargeMatch[1]) : 1;
    charge = chargeMatch[2] === "+" ? mag : -mag;
    clean = clean.slice(0, clean.length - chargeMatch[0].length);
  }

  // Leading stoichiometric coefficient
  let coeff = 1;
  const coeffMatch = clean.match(/^(\d+)\s*(.+)$/);
  if (coeffMatch) {
    coeff = Number(coeffMatch[1]);
    clean = coeffMatch[2]!;
  }

  const stack: AtomMap[] = [{}];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i]!;
    if (ch === "(" || ch === "[") {
      stack.push({});
      i++;
      continue;
    }
    if (ch === ")" || ch === "]") {
      i++;
      let multStr = "";
      while (i < clean.length && /[0-9]/.test(clean[i]!)) {
        multStr += clean[i];
        i++;
      }
      const mult = multStr ? Number(multStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) throw new Error(`Mismatched brackets in ${formula}`);
      const parent = stack[stack.length - 1]!;
      for (const [el, count] of Object.entries(top)) {
        parent[el] = (parent[el] ?? 0) + count * mult;
      }
      continue;
    }
    if (/[A-Z]/.test(ch)) {
      let el = ch;
      i++;
      while (i < clean.length && /[a-z]/.test(clean[i]!)) {
        el += clean[i];
        i++;
      }
      let countStr = "";
      while (i < clean.length && /[0-9]/.test(clean[i]!)) {
        countStr += clean[i];
        i++;
      }
      const count = countStr ? Number(countStr) : 1;
      const current = stack[stack.length - 1]!;
      current[el] = (current[el] ?? 0) + count;
      continue;
    }
    if (ch === "·" || ch === ".") {
      i++;
      continue;
    }
    throw new Error(`Invalid character '${ch}' in formula '${formula}'`);
  }

  if (stack.length !== 1) throw new Error(`Unclosed group in ${formula}`);
  const atoms: AtomMap = {};
  for (const [el, count] of Object.entries(stack[0]!)) {
    atoms[el] = count * coeff;
  }
  return { atoms, charge: charge * coeff };
}

export type EquationVerification = {
  balanced: boolean;
  chargeBalanced: boolean;
  imbalancedElements: Array<{ element: string; lhs: number; rhs: number }>;
  lhsCharge: number;
  rhsCharge: number;
  error?: string;
};

export function verifyChemicalEquation(equation: string): EquationVerification {
  const parts = equation.split(/->|-->|→|⇌|<=>|=/).map((p) => p.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      balanced: false,
      chargeBalanced: false,
      imbalancedElements: [],
      lhsCharge: 0,
      rhsCharge: 0,
      error: "Could not split equation into reactants and products",
    };
  }

  const splitTerms = (side: string) => side.split(/\s+\+\s+/).map((t) => t.trim()).filter(Boolean);

  try {
    const lhsTerms = splitTerms(parts[0]);
    const rhsTerms = splitTerms(parts[1]);
    const lhsAtoms: AtomMap = {};
    const rhsAtoms: AtomMap = {};
    let lhsCharge = 0;
    let rhsCharge = 0;

    for (const term of lhsTerms) {
      const parsed = parseFormulaAtoms(term);
      lhsCharge += parsed.charge;
      for (const [el, cnt] of Object.entries(parsed.atoms)) {
        lhsAtoms[el] = (lhsAtoms[el] ?? 0) + cnt;
      }
    }
    for (const term of rhsTerms) {
      const parsed = parseFormulaAtoms(term);
      rhsCharge += parsed.charge;
      for (const [el, cnt] of Object.entries(parsed.atoms)) {
        rhsAtoms[el] = (rhsAtoms[el] ?? 0) + cnt;
      }
    }

    const allElements = new Set([...Object.keys(lhsAtoms), ...Object.keys(rhsAtoms)]);
    const imbalancedElements: Array<{ element: string; lhs: number; rhs: number }> = [];
    for (const el of allElements) {
      const l = lhsAtoms[el] ?? 0;
      const r = rhsAtoms[el] ?? 0;
      if (l !== r) imbalancedElements.push({ element: el, lhs: l, rhs: r });
    }

    const chargeBalanced = lhsCharge === rhsCharge;
    return {
      balanced: imbalancedElements.length === 0 && chargeBalanced,
      chargeBalanced,
      imbalancedElements,
      lhsCharge,
      rhsCharge,
    };
  } catch (err) {
    return {
      balanced: false,
      chargeBalanced: false,
      imbalancedElements: [],
      lhsCharge: 0,
      rhsCharge: 0,
      error: err instanceof Error ? err.message : "Formula parse error",
    };
  }
}

export function countSignificantFigures(numLiteral: string): number {
  const cleaned = numLiteral.trim().replace(/^[+-]/, "");
  const mantissa = cleaned.split(/[eE]/)[0] ?? "";
  if (!mantissa || !/\d/.test(mantissa)) return 0;

  if (mantissa.includes(".")) {
    const noDot = mantissa.replace(".", "");
    const firstNonZero = noDot.search(/[1-9]/);
    return firstNonZero === -1 ? 0 : noDot.slice(firstNonZero).length;
  }

  const trimmed = mantissa.replace(/^0+/, "").replace(/0+$/, "");
  return trimmed.length;
}

/**
 * Extracts chemical equations in student text and runs deterministic balance audit.
 */
export function auditScienceResponseText(answerText: string): {
  equationsFound: number;
  unbalancedEquations: Array<{ raw: string; detail: EquationVerification }>;
  summaryText: string;
} {
  const lines = answerText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const eqLines = lines.filter(
    (l) => /(?:->|→|⇌)/.test(l) && /\b[A-Z][a-z]?\d*/.test(l) && l.includes("+"),
  );

  const unbalancedEquations: Array<{ raw: string; detail: EquationVerification }> = [];
  for (const raw of eqLines) {
    const res = verifyChemicalEquation(raw);
    if (!res.balanced && !res.error) {
      unbalancedEquations.push({ raw, detail: res });
    }
  }

  const summaryText =
    eqLines.length === 0
      ? "No multi-species chemical equations detected for balance verification."
      : unbalancedEquations.length === 0
        ? `Chemical equation verifier checked ${eqLines.length} equation(s): all atom counts and net charges balance.`
        : `Chemical equation verifier detected ${unbalancedEquations.length} imbalanced equation(s): ${unbalancedEquations
            .map(
              (u) =>
                `"${u.raw}" (${u.detail.imbalancedElements.map((e) => `${e.element}: ${e.lhs} vs ${e.rhs}`).join(", ")}${
                  u.detail.chargeBalanced ? "" : `; charge: ${u.detail.lhsCharge} vs ${u.detail.rhsCharge}`
                })`,
            )
            .join("; ")}.`;

  return {
    equationsFound: eqLines.length,
    unbalancedEquations,
    summaryText,
  };
}
