/**
 * Deterministic Symbolic & Numeric Math Verifier (Cambridge 9709 + Quantitative Science/Business)
 *
 * Pure TypeScript expression parser, multi-point algebraic equivalence checker,
 * finite-difference derivative verifier, and step-by-step working analyzer for ECF.
 */

type Token =
  | { type: "num"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "ln",
  "log",
  "exp",
  "sqrt",
  "abs",
]);

export function normalizeLatexMath(raw: string): string {
  let s = raw.trim();
  // Strip outer $ delimiters
  s = s.replace(/^\$\$?|\$\$?$/g, "").trim();
  // Iteratively unwrap nested \frac{a}{b}
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))");
    if (next === s) break;
    s = next;
  }
  s = s
    .replace(/\\sqrt\{([^{}]+)\}/g, "sqrt($1)")
    .replace(/\\left|\\right/g, "")
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi/g, "pi")
    .replace(/\\ln/g, "ln")
    .replace(/\\log/g, "log")
    .replace(/\\sin/g, "sin")
    .replace(/\\cos/g, "cos")
    .replace(/\\tan/g, "tan")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/√\(/g, "sqrt(")
    .replace(/π/g, "pi")
    .replace(/\^\{([^{}]+)\}/g, "^($1)");
  return s;
}

function tokenize(expr: string): Token[] {
  const s = normalizeLatexMath(expr);
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < s.length && /[0-9.]/.test(s[i]!)) {
        numStr += s[i];
        i++;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error(`Invalid number: ${numStr}`);
      rawTokens.push({ type: "num", value });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = "";
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i]!)) {
        ident += s[i];
        i++;
      }
      const lower = ident.toLowerCase();
      if (FUNCTIONS.has(lower) || lower in CONSTANTS || ident.length === 1) {
        rawTokens.push({ type: "ident", value: lower });
      } else {
        // Split implicit single-letter product e.g. "xy" -> x * y
        for (const letter of lower) {
          rawTokens.push({ type: "ident", value: letter });
        }
      }
      continue;
    }
    if (ch === "(") {
      rawTokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      rawTokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if ("+-*/^".includes(ch)) {
      rawTokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported character '${ch}' in expression`);
  }

  // Insert implicit multiplication: 3x, 2(x+1), (x+1)(x-1), x(y)
  const tokens: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const prev = tokens[tokens.length - 1];
    const curr = rawTokens[idx]!;
    if (prev) {
      const prevEndsOperand =
        prev.type === "num" ||
        prev.type === "rparen" ||
        (prev.type === "ident" && !FUNCTIONS.has(prev.value));
      const currStartsOperand =
        curr.type === "num" || curr.type === "lparen" || curr.type === "ident";
      if (prevEndsOperand && currStartsOperand) {
        tokens.push({ type: "op", value: "*" });
      }
    }
    tokens.push(curr);
  }
  return tokens;
}

export function evaluateExpression(
  expr: string,
  vars: Record<string, number> = {},
): number {
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parseUnary();
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === "op") {
      const op = (peek() as { value: string }).value;
      if (op === "+" || op === "-") {
        consume();
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
    }
    return parsePow();
  }

  function parsePow(): number {
    const base = parsePrimary();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");

    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "lparen") {
      consume();
      const val = parseAddSub();
      if (peek()?.type !== "rparen") throw new Error("Missing closing parenthesis");
      consume();
      return val;
    }
    if (tok.type === "ident") {
      consume();
      if (FUNCTIONS.has(tok.value)) {
        if (peek()?.type !== "lparen") throw new Error(`Expected '(' after ${tok.value}`);
        consume();
        const arg = parseAddSub();
        if (peek()?.type !== "rparen") throw new Error(`Expected ')' after ${tok.value}`);
        consume();
        switch (tok.value) {
          case "sin":
            return Math.sin(arg);
          case "cos":
            return Math.cos(arg);
          case "tan":
            return Math.tan(arg);
          case "asin":
            return Math.asin(arg);
          case "acos":
            return Math.acos(arg);
          case "atan":
            return Math.atan(arg);
          case "ln":
            return Math.log(arg);
          case "log":
            return Math.log10(arg);
          case "exp":
            return Math.exp(arg);
          case "sqrt":
            return Math.sqrt(arg);
          case "abs":
            return Math.abs(arg);
        }
      }
      if (tok.value in vars) return vars[tok.value]!;
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value]!;
      throw new Error(`Unbound variable '${tok.value}'`);
    }
    throw new Error("Unexpected token");
  }

  const result = parseAddSub();
  if (pos < tokens.length) throw new Error("Trailing tokens in expression");
  return result;
}

function extractVariables(expr: string): string[] {
  const tokens = tokenize(expr);
  const vars = new Set<string>();
  for (const t of tokens) {
    if (t.type === "ident" && !FUNCTIONS.has(t.value) && !(t.value in CONSTANTS)) {
      vars.add(t.value);
    }
  }
  return Array.from(vars);
}

const PROBE_POINTS = [0.43, 1.17, 1.89, 2.71, 3.47, -0.71, -1.63];

/**
 * Checks whether two mathematical expressions are algebraically equivalent
 * across randomized positive & negative domain probes.
 */
export function areExpressionsEquivalent(
  exprA: string,
  exprB: string,
  tolerance = 1e-6,
): { equivalent: boolean; testedPoints: number; reason?: string } {
  try {
    const vars = Array.from(new Set([...extractVariables(exprA), ...extractVariables(exprB)]));
    if (vars.length === 0) {
      const a = evaluateExpression(exprA);
      const b = evaluateExpression(exprB);
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        return { equivalent: false, testedPoints: 0, reason: "Non-finite expression value" };
      }
      return {
        equivalent: Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b)),
        testedPoints: 1,
      };
    }

    let validSamples = 0;
    for (let i = 0; i < PROBE_POINTS.length; i++) {
      const env: Record<string, number> = {};
      vars.forEach((v, idx) => {
        env[v] = PROBE_POINTS[(i + idx * 2) % PROBE_POINTS.length]!;
      });
      const valA = evaluateExpression(exprA, env);
      const valB = evaluateExpression(exprB, env);
      if (!Number.isFinite(valA) || !Number.isFinite(valB)) continue;
      validSamples++;
      const scale = Math.max(1, Math.abs(valA), Math.abs(valB));
      if (Math.abs(valA - valB) > tolerance * scale) {
        return {
          equivalent: false,
          testedPoints: validSamples,
          reason: `Mismatch at ${JSON.stringify(env)}: ${valA.toFixed(4)} vs ${valB.toFixed(4)}`,
        };
      }
    }

    if (validSamples < 2) {
      return { equivalent: false, testedPoints: validSamples, reason: "Insufficient valid domain points" };
    }
    return { equivalent: true, testedPoints: validSamples };
  } catch (err) {
    return {
      equivalent: false,
      testedPoints: 0,
      reason: err instanceof Error ? err.message : "Parse error",
    };
  }
}

/**
 * Checks whether `candidateDerivative` equals d/d(variable) of `originalExpr`
 * using high-accuracy central finite differences.
 */
export function verifyDerivative(
  originalExpr: string,
  candidateDerivative: string,
  variable = "x",
): { valid: boolean; testedPoints: number; reason?: string } {
  const h = 1e-5;
  let validSamples = 0;
  try {
    for (const pt of [0.65, 1.37, 2.23, 3.11]) {
      const fPlus = evaluateExpression(originalExpr, { [variable]: pt + h });
      const fMinus = evaluateExpression(originalExpr, { [variable]: pt - h });
      const numericalDeriv = (fPlus - fMinus) / (2 * h);
      const candidateVal = evaluateExpression(candidateDerivative, { [variable]: pt });
      if (!Number.isFinite(numericalDeriv) || !Number.isFinite(candidateVal)) continue;
      validSamples++;
      if (Math.abs(numericalDeriv - candidateVal) > 1e-4 * Math.max(1, Math.abs(numericalDeriv))) {
        return {
          valid: false,
          testedPoints: validSamples,
          reason: `At ${variable}=${pt}, d/d${variable} ≈ ${numericalDeriv.toFixed(4)} but got ${candidateVal.toFixed(4)}`,
        };
      }
    }
    return { valid: validSamples >= 2, testedPoints: validSamples };
  } catch (err) {
    return {
      valid: false,
      testedPoints: 0,
      reason: err instanceof Error ? err.message : "Parse error",
    };
  }
}

export type MathLineCheck = {
  lineNumber: number;
  raw: string;
  lhs?: string;
  rhs?: string;
  equationTrue?: boolean;
  note?: string;
};

export type MathWorkingAudit = {
  totalLines: number;
  checkedEquations: number;
  validEquations: number;
  brokenEquations: MathLineCheck[];
  lineChecks: MathLineCheck[];
  summaryText: string;
};

/**
 * Audits line-by-line working for equations `A = B` so the AI examiner
 * knows deterministically where any algebraic slip occurred (for M/A/B + ECF).
 */
export function analyzeMathWorking(workingText: string): MathWorkingAudit {
  const rawLines = workingText
    .split(/\r?\n|⇒|=>/)
    .map((l) => l.trim())
    .filter(Boolean);

  const lineChecks: MathLineCheck[] = [];
  const brokenEquations: MathLineCheck[] = [];
  let checkedEquations = 0;
  let validEquations = 0;

  rawLines.forEach((raw, idx) => {
    const lineNumber = idx + 1;
    // Match simple "LHS = RHS" without inequalities
    const eqParts = raw.split("=").map((p) => p.trim());
    if (eqParts.length >= 2 && !/[<>]/.test(raw)) {
      // Strip leading label like "y =" or "f'(x) =" or "dy/dx =" when comparing subsequent chained equalities
      const cleanParts = eqParts.filter((p) => p.length > 0);
      if (cleanParts.length >= 2) {
        const left = cleanParts[cleanParts.length - 2]!;
        const right = cleanParts[cleanParts.length - 1]!;
        // Only check when left isn't just a single variable assignment like "x = 2" or "dy/dx = ..."
        const isAssignment =
          /^(?:[a-zA-Z]|f'?\(x\)|dy\/dx|d²y\/dx²|y|x|k|t|u|v|s|a|r|A|V|P)$/i.test(left);
        if (!isAssignment) {
          const check = areExpressionsEquivalent(left, right);
          if (check.testedPoints > 0) {
            checkedEquations++;
            if (check.equivalent) {
              validEquations++;
              lineChecks.push({ lineNumber, raw, lhs: left, rhs: right, equationTrue: true });
            } else {
              const broken: MathLineCheck = {
                lineNumber,
                raw,
                lhs: left,
                rhs: right,
                equationTrue: false,
                note: check.reason,
              };
              lineChecks.push(broken);
              brokenEquations.push(broken);
            }
            return;
          }
        }
      }
    }
    lineChecks.push({ lineNumber, raw });
  });

  const summaryText =
    checkedEquations === 0
      ? `Parsed ${rawLines.length} working line(s). No chained algebraic equalities required symbolic check.`
      : brokenEquations.length === 0
        ? `Symbolic verifier checked ${checkedEquations} equality step(s): ALL ${validEquations}/${checkedEquations} verified algebraically/numerically equivalent.`
        : `Symbolic verifier checked ${checkedEquations} equality step(s): ${validEquations} valid, ${brokenEquations.length} FAILED equivalence (${brokenEquations.map((b) => `Line ${b.lineNumber}: ${b.note}`).join("; ")}).`;

  return {
    totalLines: rawLines.length,
    checkedEquations,
    validEquations,
    brokenEquations,
    lineChecks,
    summaryText,
  };
}
