import { describe, expect, it } from "vitest";
import {
  buildAutoDraftPrompt,
  cleanDiagramSymbol,
  sanitizeCustomDiagramSpec,
} from "./chat.functions";
import {
  classifyQuizChatReply,
  computeThreadQuizStats,
  extractMcqLetterChoice,
  extractQuizFromMarkdown,
  gradeMcqLocally,
  sanitizeQuizPayload,
  stripQuizSpoilersFromProse,
} from "./chat-quiz";

describe("Marginal Tutor Backend (chat.functions)", () => {
  describe("Zero-Overlap Custom Diagram Sanitiser", () => {
    it("shortens verbose labels to clean Cambridge exam symbols without mid-word truncation", () => {
      expect(cleanDiagramSymbol("P_black (Black Market Price)", "tick")).toBe("Pb");
      expect(cleanDiagramSymbol("Q* (Equilibrium)", "tick")).toBe("Q*");
      expect(cleanDiagramSymbol("P_max (Ceiling)", "tick")).toBe("Pmax");
      expect(cleanDiagramSymbol("A (Qd at P_max)", "marker")).toBe("A");
      expect(cleanDiagramSymbol("Black Market Gain (Profit)", "shade")).toBe("Black mkt");
      expect(cleanDiagramSymbol("Excess Demand (Shortage)", "shade")).toBe("Shortage");
      expect(cleanDiagramSymbol("S_2", "curve")).toBe("S₂");
    });

    it("de-conflicts overlapping markers, shades, and crowded axis ticks", () => {
      const spec = sanitizeCustomDiagramSpec({
        xLabel: "Quantity (Q)",
        yLabel: "Price (P)",
        curves: [
          {
            points: [
              [12, 86],
              [86, 14],
            ],
            label: "D",
            tone: "demand",
          },
          {
            points: [
              [14, 16],
              [84, 84],
            ],
            label: "S_1",
            tone: "supply",
          },
        ],
        markers: [
          { at: [50, 50], label: "E (Equilibrium)", guides: "both" },
          { at: [52, 51], label: "Duplicate too close", guides: "both" },
          { at: [34, 34], label: "B (Qs at P_max)", guides: "both" },
        ],
        shades: [
          {
            points: [
              [34, 66],
              [50, 50],
              [34, 34],
            ],
            label: "Excess Demand",
            tone: "danger",
          },
        ],
        xTicks: [
          { at: 34, label: "Qs (Supplied)" },
          { at: 36, label: "TooClose" },
          { at: 50, label: "Q* (Equilibrium)" },
          { at: 85, label: "Qd (Demanded)" },
        ],
        yTicks: [
          { at: 34, label: "P_max (Ceiling)" },
          { at: 50, label: "P*" },
          { at: 66, label: "P_black (Black Market)" },
        ],
      });

      expect(spec).not.toBeNull();
      expect(spec?.curves[1]?.label).toBe("S₁");
      expect(spec?.markers).toHaveLength(2);
      expect(spec?.markers?.[0]?.label).toBe("E");
      expect(spec?.xTicks?.every((t) => t.at <= 76 && t.label.length <= 7)).toBe(true);
      expect(spec?.yTicks?.map((t) => t.label)).toEqual(["Pmax", "P*", "Pb"]);
    });

    it("rejects empty or invalid diagram specs gracefully", () => {
      expect(sanitizeCustomDiagramSpec(null)).toBeNull();
      expect(sanitizeCustomDiagramSpec({ curves: [] })).toBeNull();
      expect(sanitizeCustomDiagramSpec({ curves: [{ points: [[10, 20]] }] })).toBeNull();
    });
  });

  describe("Auto-Draft Essay Generation", () => {
    it("builds a structured 12-mark Cambridge essay draft from chat context", () => {
      const query = "Explain the economic effects of subsidies on renewable energy";
      const replyText = "Subsidies lower production costs and shift supply right.";
      const sources = [
        {
          title: "Chapter 3: Government Microeconomic Intervention",
          chapter: "Chapter 3",
          type: "mark_scheme" as const,
        },
      ];

      const draft = buildAutoDraftPrompt(query, replyText, sources);

      expect(draft).toBeDefined();
      expect(draft?.marks).toBe(12);
      expect(draft?.question).toContain("subsidies on renewable energy");
      expect(draft?.essayDraft).toContain("### Introduction");
      expect(draft?.essayDraft).toContain("### Critical Evaluation");
      expect(draft?.essayDraft).toContain("Chapter 3: Government Microeconomic Intervention");
    });
  });

  describe("Interactive Quiz Mode Engine (chat-quiz)", () => {
    it("sanitizes MCQ and short-answer payloads across varied AI schemas", () => {
      const mcq = sanitizeQuizPayload({
        type: "mcq",
        topic: "Keynesian Multiplier",
        difficulty: "AS",
        question: "Challenge Question: If MPC = 0.8 and G rises by $10bn, what is ΔY?",
        options: ["A) $12.5bn", "B) $40bn", "C) $50bn", "D) $80bn"],
        correctOption: "Option C",
        explanation: "k = 1 / (1 - 0.8) = 5, so 5 × $10bn = $50bn.",
      });

      expect(mcq).not.toBeNull();
      expect(mcq?.type).toBe("mcq");
      expect(mcq?.options?.map((o) => o.id)).toEqual(["A", "B", "C", "D"]);
      expect(mcq?.options?.[2]?.text).toBe("$50bn");
      expect(mcq?.correctOption).toBe("C");

      const sa = sanitizeQuizPayload({
        type: "short_answer",
        topic: "Crowding Out",
        question: "Explain how higher fiscal deficits cause crowding out. [3 marks]",
        markSchemePoints: ["Higher borrowing raises r", "Higher r reduces I", "AD rise offset"],
        modelAnswer: "Higher government borrowing increases demand for loanable funds...",
      });

      expect(sa?.type).toBe("short_answer");
      expect(sa?.marks).toBe(3);
      expect(sa?.markSchemePoints).toHaveLength(3);
    });

    it("promotes markdown MCQ blocks into interactive quizzes and strips duplicate options/spoilers", () => {
      const rawMarkdown = `Here are the core points:
- Higher indirect taxes shift supply left.
- Consumers bear more tax when PED is inelastic.

### Challenge Question
Who bears most of a specific tax when demand is perfectly inelastic?
A) Producers bear 100%
B) Consumers bear 100%
C) Split 50/50
D) Government absorbs the tax
Answer: B`;

      const { cleanedMarkdown, quiz } = extractQuizFromMarkdown(rawMarkdown, "Tax Incidence");

      expect(quiz).not.toBeNull();
      expect(quiz?.type).toBe("mcq");
      expect(quiz?.options).toHaveLength(4);
      expect(quiz?.correctOption).toBe("B");
      expect(cleanedMarkdown).toContain("Higher indirect taxes shift supply left.");
      expect(cleanedMarkdown).not.toContain("Consumers bear 100%");
      expect(cleanedMarkdown).not.toContain("Answer: B");

      const stripped = stripQuizSpoilersFromProse(rawMarkdown, quiz!);
      expect(stripped).not.toContain("A) Producers bear 100%");
      expect(stripped).not.toContain("Answer: B");
    });

    it("accurately classifies student replies typed directly in chat", () => {
      const mcqQuiz = sanitizeQuizPayload({
        type: "mcq",
        question: "What happens to equilibrium price when supply shifts left?",
        options: [
          { id: "A", text: "Falls" },
          { id: "B", text: "Rises" },
          { id: "C", text: "Stays constant" },
          { id: "D", text: "Becomes zero" },
        ],
        correctOption: "B",
      })!;

      expect(extractMcqLetterChoice("b")).toEqual({ letter: "B", hasExtraReasoning: false });
      expect(extractMcqLetterChoice("Option C")).toEqual({ letter: "C", hasExtraReasoning: false });
      expect(extractMcqLetterChoice("B because supply decreases at every price")).toEqual({
        letter: "B",
        hasExtraReasoning: true,
      });
      expect(extractMcqLetterChoice("Why isn't A right?")).toEqual({
        letter: null,
        hasExtraReasoning: false,
      });

      expect(classifyQuizChatReply("B", mcqQuiz)).toMatchObject({
        kind: "mcq_answer",
        letter: "B",
        hasExtraReasoning: false,
      });
      expect(classifyQuizChatReply("Rises", mcqQuiz)).toMatchObject({
        kind: "mcq_answer",
        letter: "B",
      });
      expect(classifyQuizChatReply("hint", mcqQuiz)).toEqual({ kind: "hint" });
      expect(classifyQuizChatReply("next question", mcqQuiz)).toEqual({ kind: "next" });
      expect(classifyQuizChatReply("Why isn't A correct?", mcqQuiz)).toEqual({
        kind: "tutor_question",
      });

      const saQuiz = sanitizeQuizPayload({
        type: "short_answer",
        marks: 2,
        question: "Explain one cause of demand-pull inflation. [2 marks]",
      })!;
      expect(
        classifyQuizChatReply("A cut in interest rates boosts C and I, shifting AD right.", saQuiz),
      ).toEqual({
        kind: "written_answer",
        answer: "A cut in interest rates boosts C and I, shifting AD right.",
      });
    });

    it("grades MCQs locally in 0ms and tracks live thread accuracy & streaks", () => {
      const q1 = sanitizeQuizPayload({
        type: "mcq",
        question: "Which shifts SRAS left?",
        options: [
          { id: "A", text: "Lower wages", explanation: "Lowers unit costs, shifting SRAS right." },
          {
            id: "B",
            text: "Higher energy costs",
            explanation: "Raises unit costs, shifting SRAS left.",
          },
          { id: "C", text: "Income tax cut", explanation: "Shifts AD right." },
          { id: "D", text: "Higher productivity", explanation: "Shifts SRAS right." },
        ],
        correctOption: "B",
      })!;

      const right = gradeMcqLocally(q1, "B");
      expect(right?.isCorrect).toBe(true);
      expect(right?.marksAwarded).toBe(1);

      const wrong = gradeMcqLocally(q1, "A");
      expect(wrong?.isCorrect).toBe(false);
      expect(wrong?.correctOption).toBe("B");

      const stats = computeThreadQuizStats([
        {
          quiz: q1,
          quizAttempt: { status: "graded", isCorrect: true, marksAwarded: 1, maxMarks: 1 },
        },
        {
          quiz: q1,
          quizAttempt: { status: "graded", isCorrect: true, marksAwarded: 1, maxMarks: 1 },
        },
        { quiz: q1, quizAttempt: { status: "unanswered" } },
      ]);

      expect(stats).toEqual({
        totalQuestions: 3,
        answeredCount: 2,
        correctCount: 2,
        accuracyPct: 100,
        marksAwarded: 2,
        maxMarks: 2,
        streak: 2,
        bestStreak: 2,
      });
    });
  });
});
