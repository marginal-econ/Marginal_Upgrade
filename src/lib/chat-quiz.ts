export type EconQuizFormat = "mcq" | "short_answer" | "mixed";
export type QuizLetter = "A" | "B" | "C" | "D";

export interface ChatQuizOption {
  id: QuizLetter;
  text: string;
  explanation?: string;
}

export interface ChatQuizPayload {
  id: string;
  type: "mcq" | "short_answer";
  topic: string;
  difficulty?: "AS" | "A2";
  marks: number;
  question: string;
  hint?: string;
  options?: ChatQuizOption[];
  correctOption?: QuizLetter;
  markSchemePoints?: string[];
  modelAnswer?: string;
  explanation: string;
  examinerTip?: string;
}

export interface ChatQuizAttempt {
  status: "unanswered" | "grading" | "graded";
  selectedOption?: QuizLetter;
  writtenAnswer?: string;
  isCorrect?: boolean;
  marksAwarded?: number;
  maxMarks?: number;
  feedback?: string;
  strengths?: string[];
  missingPoints?: string[];
  modelAnswer?: string;
  examinerTip?: string;
  correctOption?: QuizLetter;
  revealed?: boolean;
  hintUsed?: boolean;
  answeredAt?: string;
}

export interface GradedQuizAnswerResult {
  isCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
  correctOption?: QuizLetter;
  feedback: string;
  strengths: string[];
  missingPoints: string[];
  modelAnswer: string;
  examinerTip?: string;
}

export interface ThreadQuizStats {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  accuracyPct: number;
  marksAwarded: number;
  maxMarks: number;
  streak: number;
  bestStreak: number;
}

const VALID_LETTERS: QuizLetter[] = ["A", "B", "C", "D"];

/**
 * Normalizes LaTeX expressions & raw underscore economics variables
 * (e.g. $S_1 \to S_2$ -> S₁ → S₂, P_max -> Pmax, Q_s -> Qs, P_black -> Pb).
 */
export function prettifyEconNotation(raw: string): string {
  const subMap: Record<string, string> = {
    "0": "₀",
    "1": "₁",
    "2": "₂",
    "3": "₃",
    "4": "₄",
    "5": "₅",
    "6": "₆",
    "7": "₇",
    "8": "₈",
    "9": "₉",
  };

  const cleanMathExpr = (expr: string) =>
    expr
      .replace(/\\text\{([^}]+)\}/g, "$1")
      .replace(/\\mathrm\{([^}]+)\}/g, "$1")
      .replace(/\\to|\\rightarrow/g, "→")
      .replace(/\\leftarrow/g, "←")
      .replace(/\\uparrow/g, "↑")
      .replace(/\\downarrow/g, "↓")
      .replace(/\\Delta/g, "Δ")
      .replace(/\\times/g, "×")
      .replace(/\\div/g, "÷")
      .replace(/\\infty/g, "∞")
      .replace(/\\geq|\\ge/g, "≥")
      .replace(/\\leq|\\le/g, "≤")
      .replace(/\\neq/g, "≠")
      .replace(/\\approx/g, "≈")
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1 / $2)")
      .replace(/_\{?([0-9])\}?/g, (_, d) => subMap[d] ?? d)
      .replace(/\\([a-zA-Z]+)/g, "$1")
      .trim();

  return raw
    .replace(/\$\$([^$]+)\$\$/g, (_, m) => cleanMathExpr(m))
    .replace(/\$([^$\n]+)\$/g, (_, m) => cleanMathExpr(m))
    .replace(/\bP_max\b/gi, "Pmax")
    .replace(/\bP_min\b/gi, "Pmin")
    .replace(/\bP_black\b/gi, "Pb")
    .replace(/\bP_world\b/gi, "Pw")
    .replace(/\bP_e\b/g, "Pe")
    .replace(/\bQ_e\b/g, "Qe")
    .replace(/\bQ_s\b/g, "Qs")
    .replace(/\bQ_d\b/g, "Qd")
    .replace(/\bQ_m\b/g, "Qm")
    .replace(/\bY_fe\b/gi, "Yf")
    .replace(/\bY_f\b/gi, "Yf")
    .replace(/\b([A-Za-z]+)_([0-9])\b/g, (_, base, d) => `${base}${subMap[d] ?? d}`);
}

function normalizeQuizLetter(raw: unknown): QuizLetter | undefined {
  if (typeof raw === "number" && Number.isInteger(raw)) {
    if (raw >= 0 && raw < 4) return VALID_LETTERS[raw];
    return undefined;
  }
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  const direct = trimmed.match(/^(?:option|choice|answer)?\s*[:\-.]?\s*\(?([A-Da-d])\)?[).:\]]?$/i);
  if (direct?.[1]) {
    return direct[1].toUpperCase() as QuizLetter;
  }
  const prefix = trimmed.match(/^([A-Da-d])[).:\]]\s*/);
  if (prefix?.[1]) {
    return prefix[1].toUpperCase() as QuizLetter;
  }
  return undefined;
}

function stripOptionPrefix(text: string): string {
  return text.replace(/^(?:\*\*)?[A-Da-d](?:\*\*)?[).:\]]\s*/, "").trim();
}

function makeQuizId(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `quiz-${Math.abs(hash).toString(36)}`;
}

/**
 * Validates and normalizes AI-generated quiz JSON payloads across any common schema
 * shape (object options, string array options, letter variants) into a clean ChatQuizPayload.
 */
export function sanitizeQuizPayload(
  raw: unknown,
  fallbackTopic = "Cambridge 9708 Economics",
): ChatQuizPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const rawQuestion =
    typeof obj.question === "string"
      ? obj.question
          .replace(
            /^(?:#{1,4}\s*)?(?:\*\*)?(?:challenge\s+question|quiz\s+question|quick\s+check|question)\s*(?:\([^)]+\))?\s*[:—–-]?\s*(?:\*\*)?/i,
            "",
          )
          .trim()
      : "";

  if (!rawQuestion || rawQuestion.length < 8) return null;

  // Parse options if provided
  const parsedOptions: ChatQuizOption[] = [];
  const rawOptions = obj.options;

  if (Array.isArray(rawOptions)) {
    rawOptions.slice(0, 4).forEach((item, idx) => {
      const fallbackLetter = VALID_LETTERS[idx];
      if (!fallbackLetter) return;
      if (typeof item === "string") {
        const cleanText = stripOptionPrefix(item);
        if (cleanText) {
          parsedOptions.push({ id: fallbackLetter, text: cleanText });
        }
      } else if (item && typeof item === "object") {
        const io = item as Record<string, unknown>;
        const letter =
          normalizeQuizLetter(io.id ?? io.letter ?? io.label ?? io.key) ?? fallbackLetter;
        const textSource =
          typeof io.text === "string"
            ? io.text
            : typeof io.label === "string" && io.label.length > 2
              ? io.label
              : typeof io.option === "string"
                ? io.option
                : typeof io.value === "string"
                  ? io.value
                  : "";
        const cleanText = stripOptionPrefix(textSource);
        if (cleanText && !parsedOptions.some((o) => o.id === letter)) {
          const exp =
            typeof io.explanation === "string"
              ? io.explanation.trim()
              : typeof io.rationale === "string"
                ? io.rationale.trim()
                : typeof io.reason === "string"
                  ? io.reason.trim()
                  : undefined;
          parsedOptions.push({
            id: letter,
            text: cleanText,
            ...(exp ? { explanation: exp.slice(0, 260) } : {}),
          });
        }
      }
    });
  } else if (rawOptions && typeof rawOptions === "object") {
    for (const letter of VALID_LETTERS) {
      const val =
        (rawOptions as Record<string, unknown>)[letter] ??
        (rawOptions as Record<string, unknown>)[letter.toLowerCase()];
      if (typeof val === "string" && val.trim()) {
        parsedOptions.push({ id: letter, text: stripOptionPrefix(val) });
      } else if (val && typeof val === "object") {
        const vo = val as Record<string, unknown>;
        if (typeof vo.text === "string") {
          const exp = typeof vo.explanation === "string" ? vo.explanation.trim() : undefined;
          parsedOptions.push({
            id: letter,
            text: stripOptionPrefix(vo.text),
            ...(exp ? { explanation: exp.slice(0, 260) } : {}),
          });
        }
      }
    }
  }

  // Sort options A -> D
  parsedOptions.sort((a, b) => VALID_LETTERS.indexOf(a.id) - VALID_LETTERS.indexOf(b.id));

  const rawType = typeof obj.type === "string" ? obj.type.toLowerCase() : "";
  const isMcq =
    parsedOptions.length >= 2 &&
    !rawType.includes("short") &&
    !rawType.includes("written") &&
    !rawType.includes("open");

  const topic =
    typeof obj.topic === "string" && obj.topic.trim()
      ? obj.topic.trim().slice(0, 80)
      : fallbackTopic.slice(0, 80);

  const rawDiff = typeof obj.difficulty === "string" ? obj.difficulty.trim().toUpperCase() : "";
  const difficulty: "AS" | "A2" | undefined =
    rawDiff === "AS" || rawDiff === "A2" ? rawDiff : undefined;

  const hint =
    typeof obj.hint === "string" && obj.hint.trim() ? obj.hint.trim().slice(0, 280) : undefined;
  const examinerTip =
    typeof obj.examinerTip === "string" && obj.examinerTip.trim()
      ? obj.examinerTip.trim().slice(0, 280)
      : undefined;

  const explanation =
    typeof obj.explanation === "string" && obj.explanation.trim()
      ? obj.explanation.trim().slice(0, 600)
      : "";

  const id =
    typeof obj.id === "string" && obj.id.trim()
      ? obj.id.trim().slice(0, 48)
      : makeQuizId(rawQuestion);

  if (isMcq) {
    const rawCorrect = obj.correctOption ?? obj.correctAnswer ?? obj.answer ?? obj.correct;
    let correctOption = normalizeQuizLetter(rawCorrect);

    if (!correctOption && typeof rawCorrect === "string") {
      const target = rawCorrect.trim().toLowerCase();
      const matched = parsedOptions.find((o) => o.text.toLowerCase() === target);
      if (matched) correctOption = matched.id;
    }
    if (correctOption && !parsedOptions.some((o) => o.id === correctOption)) {
      correctOption = undefined;
    }

    const correctOptExplanation = correctOption
      ? parsedOptions.find((o) => o.id === correctOption)?.explanation
      : undefined;

    return {
      id,
      type: "mcq",
      topic,
      ...(difficulty ? { difficulty } : {}),
      marks: 1,
      question: rawQuestion.slice(0, 800),
      ...(hint ? { hint } : {}),
      options: parsedOptions,
      ...(correctOption ? { correctOption } : {}),
      explanation:
        explanation ||
        correctOptExplanation ||
        "Check the core Cambridge 9708 causal mechanism behind the correct option.",
      ...(examinerTip ? { examinerTip } : {}),
    };
  }

  // Short-answer / 2-4 mark question
  const rawMarks = typeof obj.marks === "number" ? obj.marks : Number(obj.marks);
  const marksMatch = rawQuestion.match(/\[(\d+)\s*marks?\]|\((\d+)\s*marks?\)/i);
  const inferredMarks = marksMatch ? Number(marksMatch[1] || marksMatch[2]) : NaN;
  const marks =
    Number.isFinite(rawMarks) && rawMarks >= 1
      ? Math.min(12, Math.max(1, Math.round(rawMarks)))
      : Number.isFinite(inferredMarks) && inferredMarks >= 1
        ? Math.min(12, Math.max(1, Math.round(inferredMarks)))
        : 2;

  const markSchemePoints = Array.isArray(obj.markSchemePoints)
    ? obj.markSchemePoints
        .map((p) => String(p).trim())
        .filter(Boolean)
        .slice(0, 6)
    : Array.isArray(obj.markScheme)
      ? obj.markScheme
          .map((p) => String(p).trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

  const modelAnswer =
    typeof obj.modelAnswer === "string" && obj.modelAnswer.trim()
      ? obj.modelAnswer.trim().slice(0, 900)
      : undefined;

  return {
    id,
    type: "short_answer",
    topic,
    ...(difficulty ? { difficulty } : {}),
    marks,
    question: rawQuestion.slice(0, 800),
    ...(hint ? { hint } : {}),
    ...(markSchemePoints.length > 0 ? { markSchemePoints } : {}),
    ...(modelAnswer ? { modelAnswer } : {}),
    explanation:
      explanation ||
      modelAnswer ||
      "Award 1 mark per valid economic point linked with a clear causal chain.",
    ...(examinerTip ? { examinerTip } : {}),
  };
}

const MCQ_OPTION_LINE_RE = /^(?:[-*•]\s*)?(?:\*\*)?([A-D])(?:\*\*)?[).:\]]\s*(?:\*\*)?\s*(.+)$/;
const ANSWER_SPOILER_LINE_RE =
  /^(?:\*\*)?(?:correct\s+)?answer(?:\s*key)?(?:\*\*)?\s*[:-]\s*\(?([A-D])\)?.*$/i;

/**
 * Strips duplicate MCQ option blocks or accidental answer spoilers from markdown prose
 * when an interactive QuizCard already renders them.
 */
export function stripQuizSpoilersFromProse(markdown: string, quiz: ChatQuizPayload): string {
  const lines = markdown.split(/\r?\n/);
  const filtered: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (quiz.type === "mcq" && MCQ_OPTION_LINE_RE.test(trimmed)) {
      continue;
    }
    if (quiz.type === "mcq" && ANSWER_SPOILER_LINE_RE.test(trimmed)) {
      continue;
    }
    // Strip an exact trailing repetition of the question text if the card already displays it
    if (
      trimmed &&
      quiz.question.length > 20 &&
      trimmed.replace(/\*\*/g, "").toLowerCase().includes(quiz.question.slice(0, 48).toLowerCase())
    ) {
      // Also pop an immediately preceding orphan quiz heading if present
      while (filtered.length > 0 && !(filtered[filtered.length - 1] ?? "").trim()) {
        filtered.pop();
      }
      if (
        filtered.length > 0 &&
        /^#{1,4}\s*(?:challenge|quiz|quick check|your turn|question)/i.test(
          (filtered[filtered.length - 1] ?? "").trim(),
        )
      ) {
        filtered.pop();
      }
      continue;
    }

    filtered.push(line);
  }

  // Clean trailing orphan quiz headings or horizontal rules left behind after stripping options
  while (filtered.length > 0) {
    const tail = (filtered[filtered.length - 1] ?? "").trim();
    if (
      !tail ||
      /^---+$/.test(tail) ||
      /^#{1,4}\s*(?:challenge|quiz|quick check|your turn|test yourself)/i.test(tail) ||
      /^\*\*(?:challenge|quiz|quick check|your turn).*\*\*:?$/i.test(tail)
    ) {
      filtered.pop();
    } else {
      break;
    }
  }

  return filtered.join("\n").trim();
}

/**
 * Fallback parser: if the model wrote a multiple-choice or challenge question
 * directly in Markdown instead of `econ-kit.quiz`, promote it to a real
 * interactive `ChatQuizPayload` so the user can always click/answer it.
 */
export function extractQuizFromMarkdown(
  markdown: string,
  topicHint = "Cambridge 9708 Economics",
  allowShortAnswerExtraction = false,
): { cleanedMarkdown: string; quiz: ChatQuizPayload | null } {
  const lines = markdown.split(/\r?\n/);

  // 1. Scan for sequential A/B/C/D options
  const optionHits: Array<{ lineIndex: number; letter: QuizLetter; text: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = (lines[i] ?? "").trim();
    const m = trimmed.match(MCQ_OPTION_LINE_RE);
    if (m?.[1] && m[2]) {
      optionHits.push({
        lineIndex: i,
        letter: m[1].toUpperCase() as QuizLetter,
        text: m[2].replace(/\*\*$/g, "").trim(),
      });
    }
  }

  // Look for a contiguous block starting with A and containing B, C (and optionally D)
  let blockStart = -1;
  let blockEnd = -1;
  let blockOptions: ChatQuizOption[] = [];

  for (let i = 0; i < optionHits.length; i++) {
    if (optionHits[i]!.letter !== "A") continue;
    const candidate: ChatQuizOption[] = [{ id: "A", text: optionHits[i]!.text }];
    let lastLine = optionHits[i]!.lineIndex;
    let prevOrd = 0;

    for (let j = i + 1; j < optionHits.length; j++) {
      const hit = optionHits[j]!;
      const ord = VALID_LETTERS.indexOf(hit.letter);
      if (ord === prevOrd + 1 && hit.lineIndex - lastLine <= 3) {
        candidate.push({ id: hit.letter, text: hit.text });
        lastLine = hit.lineIndex;
        prevOrd = ord;
      } else {
        break;
      }
    }

    if (candidate.length >= 3) {
      blockStart = optionHits[i]!.lineIndex;
      blockEnd = lastLine;
      blockOptions = candidate;
    }
  }

  if (blockStart >= 0 && blockOptions.length >= 3) {
    // Find question stem right above option A
    let stemLineIdx = blockStart - 1;
    while (stemLineIdx >= 0 && !(lines[stemLineIdx] ?? "").trim()) {
      stemLineIdx--;
    }

    let questionText = "";
    let removeStartIdx = blockStart;
    if (stemLineIdx >= 0) {
      const candidateStem = (lines[stemLineIdx] ?? "").trim();
      if (
        !/^[-*•]\s+/.test(candidateStem) ||
        /\?$/.test(candidateStem) ||
        /question/i.test(candidateStem)
      ) {
        questionText = candidateStem
          .replace(/^#{1,4}\s*/, "")
          .replace(
            /^(?:\*\*)?(?:challenge\s+question|quiz\s+question|question)\s*:?\s*(?:\*\*)?/i,
            "",
          )
          .replace(/^\*\*|\*\*$/g, "")
          .trim();
        removeStartIdx = stemLineIdx;
      }
    }

    if (!questionText) {
      questionText = `Select the best Cambridge 9708 option for ${topicHint}:`;
    }

    // Check if an Answer spoiler was printed after the options
    let correctOption: QuizLetter | undefined;
    let removeEndIdx = blockEnd;
    for (let k = blockEnd + 1; k < Math.min(lines.length, blockEnd + 5); k++) {
      const after = (lines[k] ?? "").trim();
      if (!after) continue;
      const ansMatch = after.match(ANSWER_SPOILER_LINE_RE);
      if (ansMatch?.[1]) {
        correctOption = ansMatch[1].toUpperCase() as QuizLetter;
        removeEndIdx = k;
      }
      break;
    }

    const remainingLines = [...lines.slice(0, removeStartIdx), ...lines.slice(removeEndIdx + 1)];

    const quiz = sanitizeQuizPayload(
      {
        type: "mcq",
        topic: topicHint,
        question: questionText,
        options: blockOptions,
        ...(correctOption ? { correctOption } : {}),
        explanation: "Review the underlying economic relationship and causal steps above.",
      },
      topicHint,
    );

    if (quiz) {
      return {
        cleanedMarkdown: stripQuizSpoilersFromProse(remainingLines.join("\n"), quiz),
        quiz,
      };
    }
  }

  // 2. Fallback extraction for an explicit Short-Answer / Challenge Question in quiz mode
  if (allowShortAnswerExtraction) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const trimmed = (lines[i] ?? "").trim();
      if (!trimmed) continue;
      const cleanLine = trimmed
        .replace(/^#{1,4}\s*/, "")
        .replace(/^\*\*|\*\*$/g, "")
        .trim();
      const hasQuestionMark = /\?\s*(?:\[\d+\s*marks?\]|\(\d+\s*marks?\))?$/i.test(cleanLine);
      const prevLine = i > 0 ? (lines[i - 1] ?? "").trim() : "";
      const explicitlyTagged =
        /^(?:challenge\s+question|quiz\s+question|quick\s+check|question\s*\(\d+\s*marks?\)|your\s+turn)/i.test(
          cleanLine,
        ) || /^#{1,4}\s*(?:challenge|quiz|quick check|question)/i.test(prevLine);

      if (hasQuestionMark || explicitlyTagged) {
        const cleanedQ = cleanLine
          .replace(
            /^(?:challenge\s+question|quiz\s+question|quick\s+check|your\s+turn)\s*[:—–-]?\s*/i,
            "",
          )
          .trim();
        if (cleanedQ.length >= 16) {
          const quiz = sanitizeQuizPayload(
            {
              type: "short_answer",
              topic: topicHint,
              question: cleanedQ,
              explanation: "Write a clear Cambridge 9708 causal chain and check your mark points.",
            },
            topicHint,
          );
          if (quiz) {
            const cutIdx = /^#{1,4}\s*(?:challenge|quiz|quick check|question)/i.test(prevLine)
              ? i - 1
              : i;
            return {
              cleanedMarkdown: lines.slice(0, cutIdx).join("\n").trim(),
              quiz,
            };
          }
        }
      }
      // Only inspect the trailing non-empty block
      break;
    }
  }

  return { cleanedMarkdown: markdown, quiz: null };
}

/**
 * Parses a student's chat input to see if they typed an MCQ choice like "B", "option C",
 * "answer is A", or "B because interest rates rise".
 */
export function extractMcqLetterChoice(
  rawInput: string,
  options?: ChatQuizOption[],
): { letter: QuizLetter | null; hasExtraReasoning: boolean } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { letter: null, hasExtraReasoning: false };

  // Never treat questions like "Why isn't B right?" or "What about A?" as an answer submission
  if (
    trimmed.endsWith("?") ||
    /^(?:why|what|how|when|where|which|explain|clarify|could you|can you|tell me|draw|show|quiz me|test me)\b/i.test(
      trimmed,
    )
  ) {
    return { letter: null, hasExtraReasoning: false };
  }

  // Exact single letter or short choice phrasing
  const pureMatch = trimmed.match(
    /^(?:(?:i\s+think|it'?s|it\s+is|my\s+answer(?:\s+is)?|answer(?:\s+is)?|option|choice|pick|select)\s*[:-]?\s*)?\(?([A-Da-d])\)?[).!:\]]?$/i,
  );
  if (pureMatch?.[1]) {
    return {
      letter: pureMatch[1].toUpperCase() as QuizLetter,
      hasExtraReasoning: false,
    };
  }

  // Choice followed by explanation (e.g. "B because ...", "Option C - ...")
  const reasonedMatch = trimmed.match(
    /^(?:(?:i\s+think|it'?s|it\s+is|my\s+answer\s+is|answer\s+is|option|choice)\s+)?\(?([A-Da-d])\)?[).:\]]?\s*(?:,|—|–|-|:|\bbecause\b|\bsince\b|\bas\b)\s+(.{6,})$/i,
  );
  if (reasonedMatch?.[1]) {
    return {
      letter: reasonedMatch[1].toUpperCase() as QuizLetter,
      hasExtraReasoning: true,
    };
  }

  // Match typed option text directly if unambiguous
  if (options && options.length >= 2) {
    const lower = trimmed.toLowerCase().replace(/[.!]+$/, "");
    const exactOpt = options.find((o) => o.text.trim().toLowerCase() === lower);
    if (exactOpt) {
      return { letter: exactOpt.id, hasExtraReasoning: false };
    }
  }

  return { letter: null, hasExtraReasoning: false };
}

export type QuizChatIntent =
  | { kind: "hint" }
  | { kind: "reveal" }
  | { kind: "next" }
  | { kind: "tutor_question" }
  | { kind: "mcq_answer"; letter: QuizLetter; hasExtraReasoning: boolean; raw: string }
  | { kind: "written_answer"; answer: string }
  | { kind: "new_prompt" };

/**
 * Routes user input typed into the main chat composer when an active unanswered quiz card exists.
 */
export function classifyQuizChatReply(
  rawInput: string,
  activeQuiz: ChatQuizPayload | null,
): QuizChatIntent {
  const trimmed = rawInput.trim();
  if (!trimmed || !activeQuiz) return { kind: "new_prompt" };

  const lower = trimmed.toLowerCase();

  if (/^(?:give\s+me\s+a\s+)?hint\??$|^clue\??$/i.test(lower)) {
    return { kind: "hint" };
  }

  if (
    /^(?:reveal|show\s+(?:the\s+)?answer|give\s+up|i\s+give\s+up|i\s+don'?t\s+know|idk|what(?:'s|\s+is)\s+the\s+answer\??)$/i.test(
      lower,
    )
  ) {
    return { kind: "reveal" };
  }

  if (
    /^(?:next(?:\s+question)?|skip(?:\s+this)?|another(?:\s+question|\s+one)?|new\s+question)$/i.test(
      lower,
    )
  ) {
    return { kind: "next" };
  }

  if (/^(?:quiz\s+me|test\s+me|give\s+me\s+a\s+(?:new\s+)?question)\b/i.test(lower)) {
    return { kind: "new_prompt" };
  }

  // Check MCQ selection first
  if (activeQuiz.type === "mcq") {
    const choice = extractMcqLetterChoice(trimmed, activeQuiz.options);
    if (choice.letter) {
      return {
        kind: "mcq_answer",
        letter: choice.letter,
        hasExtraReasoning: choice.hasExtraReasoning,
        raw: trimmed,
      };
    }

    if (
      trimmed.endsWith("?") ||
      /^(?:why|what|how|explain|clarify|draw|show|tell me|can you|could you)\b/i.test(lower)
    ) {
      return { kind: "tutor_question" };
    }

    // If they wrote a substantive conceptual reply even to an MCQ, treat as tutor question or answer
    return { kind: "tutor_question" };
  }

  // Short-answer active quiz: distinguish a student's clarifying question from an answer attempt
  if (
    trimmed.endsWith("?") ||
    /^(?:why|what\s+does|what\s+is\s+the\s+question|explain|clarify|draw|show|can\s+you\s+explain)\b/i.test(
      lower,
    )
  ) {
    return { kind: "tutor_question" };
  }

  return { kind: "written_answer", answer: trimmed };
}

/**
 * Deterministic 0ms grader when an MCQ already carries its verified `correctOption`.
 */
export function gradeMcqLocally(
  quiz: ChatQuizPayload,
  selected: QuizLetter,
): GradedQuizAnswerResult | null {
  if (quiz.type !== "mcq" || !quiz.correctOption) return null;
  const isCorrect = selected === quiz.correctOption;
  const selectedOpt = quiz.options?.find((o) => o.id === selected);
  const correctOpt = quiz.options?.find((o) => o.id === quiz.correctOption);

  const feedback = isCorrect
    ? selectedOpt?.explanation || quiz.explanation
    : [
        selectedOpt?.explanation,
        correctOpt
          ? `Correct option ${quiz.correctOption} (${correctOpt.text}): ${correctOpt.explanation || quiz.explanation}`
          : quiz.explanation,
      ]
        .filter(Boolean)
        .join(" ");

  return {
    isCorrect,
    marksAwarded: isCorrect ? 1 : 0,
    maxMarks: 1,
    correctOption: quiz.correctOption,
    feedback: feedback || quiz.explanation,
    strengths: isCorrect ? [`Selected accurate option ${selected}`] : [],
    missingPoints: isCorrect
      ? []
      : [`Option ${quiz.correctOption} is the accurate Cambridge 9708 answer`],
    modelAnswer: correctOpt ? `${quiz.correctOption}) ${correctOpt.text}` : quiz.correctOption,
    examinerTip: quiz.examinerTip,
  };
}

/**
 * Computes live quiz progress, accuracy, marks, and consecutive answer streak for a thread.
 */
export function computeThreadQuizStats(
  messages: Array<{ quiz?: ChatQuizPayload | null; quizAttempt?: ChatQuizAttempt | null }>,
): ThreadQuizStats {
  let totalQuestions = 0;
  let answeredCount = 0;
  let correctCount = 0;
  let marksAwarded = 0;
  let maxMarks = 0;
  let streak = 0;
  let bestStreak = 0;

  for (const msg of messages) {
    if (!msg.quiz) continue;
    totalQuestions++;
    const att = msg.quizAttempt;
    if (!att || att.status !== "graded") continue;
    answeredCount++;
    const qMax = att.maxMarks ?? msg.quiz.marks ?? 1;
    const qAwarded = att.marksAwarded ?? (att.isCorrect ? qMax : 0);
    marksAwarded += qAwarded;
    maxMarks += qMax;

    const passed =
      typeof att.isCorrect === "boolean"
        ? att.isCorrect
        : qAwarded >= Math.max(1, Math.ceil(qMax * 0.5));

    if (passed && !att.revealed) {
      correctCount++;
      streak++;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      streak = 0;
    }
  }

  return {
    totalQuestions,
    answeredCount,
    correctCount,
    accuracyPct: answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0,
    marksAwarded,
    maxMarks,
    streak,
    bestStreak,
  };
}
