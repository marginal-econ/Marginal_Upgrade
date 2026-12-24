import type { SubjectCurriculum } from "../types";

export const MATHEMATICS_CURRICULUM: SubjectCurriculum = {
  subject: "mathematics",
  units: [
    {
      slug: "math-p1-alg",
      code: "P1 1–3",
      title: "Quadratics, Functions & Coordinate Geometry",
      level: "AS",
      description: "Discriminants, completing the square, inverse/composite functions, circles.",
    },
    {
      slug: "math-p1-calc",
      code: "P1 7–8",
      title: "Differentiation & Integration",
      level: "AS",
      description: "Stationary points, chain rule, rates of change, definite integrals & volumes.",
    },
    {
      slug: "math-p3-adv",
      code: "P3 1–8",
      title: "Pure 3: Logarithms, Differential Equations & Vectors",
      level: "A2",
      description: "Product/quotient rules, integration by parts, separable ODEs, vector planes.",
    },
    {
      slug: "math-s1-m1",
      code: "P4 & P5",
      title: "Mechanics & Probability/Statistics",
      level: "AS",
      description: "SUVAT, forces & equilibrium, normal & binomial distributions.",
    },
  ],
  topics: [
    {
      slug: "p1-quadratics",
      unitSlug: "math-p1-alg",
      code: "1.1",
      title: "Quadratics & Discriminant Conditions",
      level: "AS",
      summary: "Completing the square, quadratic inequalities, and discriminant conditions for roots/tangency.",
      learningOutcomes: [
        "Express ax^2 + bx + c in the form a(x + p)^2 + q.",
        "Use b^2 − 4ac > 0, = 0, < 0 for intersection & tangency problems.",
        "Solve quadratic inequalities accurately with critical values and sign sketches.",
      ],
      coreNotes: [
        "Completing the square: a(x + b/(2a))^2 + (c − b^2/(4a)). Vertex is (−p, q).",
        "Line y = mx + c is tangent to curve y = f(x) when substituting gives a quadratic with b^2 − 4ac = 0.",
        "For inequalities like (x − 2)(x − 5) < 0, NEVER write x < 2 and x < 5; sketch the U-shaped parabola to get 2 < x < 5.",
      ],
      commonTraps: [
        "Dividing an inequality by an unknown k without checking whether k < 0.",
        "Dropping the coefficient a when factoring out before completing the square.",
      ],
      keyFormulasOrTerms: [
        { label: "Discriminant", value: "Δ = b² − 4ac" },
        { label: "Vertex Form", value: "a(x − h)² + k, vertex at (h, k)" },
      ],
      flashcards: [
        {
          key: "math-disc-tangent",
          kind: "formula",
          front: "What discriminant condition shows a line is tangent to a quadratic curve?",
          back: "Set line = curve, form Ax² + Bx + C = 0, and solve B² − 4AC = 0 (exactly one repeated root).",
        },
        {
          key: "math-ineq-trap",
          kind: "trap",
          front: "Solve x² − 9 > 0 cleanly without losing a region.",
          back: "Critical values x = ±3; outside region: x < −3 or x > 3 (never 'x > ±3').",
        },
      ],
      workedExamples: [
        {
          id: "math-ex-disc",
          question: "Find the set of values of k for which the line y = kx − 1 does not intersect the curve y = x^2 + 3x + 3. [4]",
          maxMarks: 4,
          steps: [
            {
              label: "M1 Equate & Rearrange",
              content: "x^2 + 3x + 3 = kx − 1  ⇒  x^2 + (3 − k)x + 4 = 0",
              examinerNote: "M1 earned for eliminating y and collecting into standard quadratic form.",
            },
            {
              label: "M1 Discriminant < 0",
              content: "No intersection ⇒ b^2 − 4ac < 0  ⇒  (3 − k)^2 − 4(1)(4) < 0",
              examinerNote: "M1 for applying Δ < 0 strictly.",
            },
            {
              label: "A1 Critical Values",
              content: "k^2 − 6k − 7 < 0  ⇒  (k − 7)(k + 1) < 0  ⇒  critical values k = −1, 7",
              examinerNote: "Factoring cleanly prevents arithmetic errors.",
            },
            {
              label: "A1 Final Interval",
              content: "−1 < k < 7",
              examinerNote: "A1 requires strict inequalities and single connected interval.",
            },
          ],
          finalTakeaway: "Always verify your interval by testing k = 0: (3−0)² − 16 = −7 < 0 ✓.",
        },
      ],
      drillQuestions: [
        {
          id: "math-q-quad-1",
          type: "mcq",
          prompt: "What is the minimum value of f(x) = 2x^2 − 8x + 11?",
          options: ["3", "11", "−3", "2"],
          correctOptionIndex: 0,
          explanation: "2(x − 2)^2 + 11 − 8 = 2(x − 2)^2 + 3. Since 2(x − 2)^2 ≥ 0, minimum value is 3 at x = 2.",
        },
      ],
    },
    {
      slug: "p1-differentiation",
      unitSlug: "math-p1-calc",
      code: "7.1",
      title: "Differentiation, Tangents & Stationary Points",
      level: "AS",
      summary: "Power & chain rules, equations of tangents/normals, stationary point classification, and connected rates of change.",
      learningOutcomes: [
        "Differentiate (ax + b)^n using the chain rule.",
        "Find equations of tangents and normals using m_tangent · m_normal = −1.",
        "Classify stationary points via second derivative f''(x) or sign change of f'(x).",
      ],
      coreNotes: [
        "Always rewrite roots and fractions as fractional/negative powers BEFORE differentiating: √x = x^(1/2), 1/x^2 = x^(−2).",
        "At a stationary point, dy/dx = 0. If d²y/dx² > 0 ⇒ minimum; d²y/dx² < 0 ⇒ maximum; if d²y/dx² = 0, test dy/dx sign on both sides.",
        "Connected rates: dy/dt = (dy/dx) × (dx/dt).",
      ],
      commonTraps: [
        "Forgetting to multiply by the inner derivative a when differentiating (ax + b)^n.",
        "Writing the x-coordinate only when the question asks for 'coordinates' (x, y).",
      ],
      keyFormulasOrTerms: [
        { label: "Chain Rule", value: "d/dx [f(g(x))] = f'(g(x)) · g'(x)" },
        { label: "Normal Gradient", value: "m_N = −1 / m_T" },
      ],
      flashcards: [
        {
          key: "math-chain-rule",
          kind: "formula",
          front: "Differentiate y = (3x − 5)^4 with respect to x.",
          back: "dy/dx = 4(3x − 5)^3 × 3 = 12(3x − 5)^3.",
        },
        {
          key: "math-d2y-zero",
          kind: "trap",
          front: "What must you do if d²y/dx² = 0 at a stationary point?",
          back: "Second derivative test is inconclusive — evaluate the sign of dy/dx slightly before and slightly after the point.",
        },
      ],
      workedExamples: [
        {
          id: "math-ex-stat",
          question: "Find the stationary point on y = 2x^3 − 6x^2 + 5 for x > 0 and determine its nature. [6]",
          maxMarks: 6,
          steps: [
            {
              label: "M1 Differentiate",
              content: "dy/dx = 6x^2 − 12x",
              examinerNote: "M1 for reducing powers correctly.",
            },
            {
              label: "M1 Set dy/dx = 0",
              content: "6x(x − 2) = 0  ⇒  x = 0 or x = 2. Since x > 0, x = 2.",
              examinerNote: "Rejecting x = 0 via domain x > 0 is checked explicitly.",
            },
            {
              label: "A1 Find y-coordinate",
              content: "y = 2(2)^3 − 6(2)^2 + 5 = 16 − 24 + 5 = −3  ⇒  (2, −3)",
              examinerNote: "Coordinates (2, −3) required.",
            },
            {
              label: "M1 A1 Classify Nature",
              content: "d²y/dx² = 12x − 12. At x = 2, d²y/dx² = 12 > 0  ⇒  minimum point.",
              examinerNote: "Must show value 12 > 0 (not just state 'minimum').",
            },
          ],
          finalTakeaway: "Always state the numerical value of d²y/dx² (or sign pair) to earn the final justification mark.",
        },
      ],
      drillQuestions: [
        {
          id: "math-q-diff-1",
          type: "mcq",
          prompt: "A curve has dy/dx = 6x − 2 and passes through (1, 5). What is the gradient of the normal at x = 2?",
          options: ["10", "−1/10", "1/10", "−10"],
          correctOptionIndex: 1,
          explanation: "At x = 2, m_tangent = 6(2) − 2 = 10, so m_normal = −1/10.",
        },
      ],
    },
    {
      slug: "p1-integration",
      unitSlug: "math-p1-calc",
      code: "8.1",
      title: "Integration & Area Under Curves",
      level: "AS",
      summary: "Indefinite/definite integration, finding constants +C, areas between curves, and volumes of revolution.",
      learningOutcomes: [
        "Integrate ax^n (n ≠ −1) and (ax + b)^n.",
        "Recover f(x) from f'(x) and a given point using +C.",
        "Compute area between two curves and volume π ∫ y^2 dx.",
      ],
      coreNotes: [
        "∫ (ax + b)^n dx = [(ax + b)^(n+1)] / [a(n + 1)] + C (only valid for linear inner expressions!).",
        "Area between y1 (upper) and y2 (lower) from a to b is ∫_a^b (y1 − y2) dx.",
        "Volume rotated 360° about x-axis: V = π ∫_a^b y^2 dx (remember to square y and include π!).",
      ],
      commonTraps: [
        "Omitting + C on indefinite integrals when recovering a curve equation.",
        "Forgetting to divide by inner coefficient a in ∫ (ax + b)^n dx.",
      ],
      keyFormulasOrTerms: [
        { label: "Reverse Chain", value: "∫ (ax + b)^n dx = (ax + b)^(n+1) / [a(n+1)] + C" },
        { label: "Volume (x-axis)", value: "V = π ∫ y² dx" },
      ],
      flashcards: [
        {
          key: "math-vol-pi",
          kind: "trap",
          front: "What are the two most common mark-losers in Volume of Revolution questions?",
          back: "Forgetting to square y (computing ∫ y dx instead of ∫ y² dx) and omitting π in the final answer.",
        },
      ],
      workedExamples: [],
      drillQuestions: [],
    },
  ],
};
