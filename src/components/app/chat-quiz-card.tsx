import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  LineChart,
  Loader2,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

import { renderInlineFormatting } from "@/components/app/econ-markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChatQuizAttempt, ChatQuizPayload, QuizLetter } from "@/lib/chat-quiz";
import { cn } from "@/lib/utils";

interface ChatQuizCardProps {
  quiz: ChatQuizPayload;
  questionNumber: number;
  attempt?: ChatQuizAttempt | null;
  disabled?: boolean;
  onSelectMcqOption: (letter: QuizLetter) => void;
  onSubmitWrittenAnswer: (answer: string) => void;
  onRevealAnswer: () => void;
  onUseHint: () => void;
  onNextQuestion: (style?: "same" | "harder" | "diagram" | "switch_format") => void;
  onAskTutorWhy: () => void;
}

export function ChatQuizCard({
  quiz,
  questionNumber,
  attempt,
  disabled = false,
  onSelectMcqOption,
  onSubmitWrittenAnswer,
  onRevealAnswer,
  onUseHint,
  onNextQuestion,
  onAskTutorWhy,
}: ChatQuizCardProps) {
  const [writtenInput, setWrittenInput] = useState(attempt?.writtenAnswer ?? "");
  const [hintOpen, setHintOpen] = useState(Boolean(attempt?.hintUsed));
  const [eliminated, setEliminated] = useState<Set<QuizLetter>>(new Set());
  const [showAllOptionNotes, setShowAllOptionNotes] = useState(false);

  useEffect(() => {
    if (attempt?.hintUsed) setHintOpen(true);
  }, [attempt?.hintUsed]);

  useEffect(() => {
    if (attempt?.writtenAnswer && !writtenInput) {
      setWrittenInput(attempt.writtenAnswer);
    }
  }, [attempt?.writtenAnswer, writtenInput]);

  const isGrading = attempt?.status === "grading";
  const isGraded = attempt?.status === "graded";
  const isRevealed = Boolean(attempt?.revealed);

  const resolvedCorrectOption = attempt?.correctOption ?? quiz.correctOption;
  const maxMarks = attempt?.maxMarks ?? quiz.marks ?? 1;
  const marksAwarded = attempt?.marksAwarded ?? (attempt?.isCorrect ? maxMarks : 0);

  const isFullMarks = isGraded && !isRevealed && marksAwarded >= maxMarks;
  const isPartialMarks = isGraded && !isRevealed && marksAwarded > 0 && marksAwarded < maxMarks;
  const isWrongOrZero = isGraded && !isRevealed && marksAwarded === 0;

  const toggleEliminate = (letter: QuizLetter, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGraded || isGrading) return;
    setEliminated((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const handleToggleHint = () => {
    const next = !hintOpen;
    setHintOpen(next);
    if (next && !attempt?.hintUsed) {
      onUseHint();
    }
  };

  const handleWrittenSubmit = () => {
    const trimmed = writtenInput.trim();
    if (!trimmed || isGrading || isGraded || disabled) return;
    onSubmitWrittenAnswer(trimmed);
  };

  const hasExtraOptionNotes = Boolean(
    quiz.options?.some(
      (opt) =>
        opt.explanation && opt.id !== resolvedCorrectOption && opt.id !== attempt?.selectedOption,
    ),
  );

  return (
    <div
      className={cn(
        "my-4 rounded-2xl border bg-card overflow-hidden shadow-xs transition-colors",
        isFullMarks && "border-emerald-500/45",
        isPartialMarks && "border-amber-500/45",
        isWrongOrZero && "border-rose-500/45",
        (!isGraded || isRevealed) && "border-border/80",
      )}
    >
      {/* Header Strip */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border/60",
          isFullMarks
            ? "bg-emerald-500/[0.06]"
            : isPartialMarks
              ? "bg-amber-500/[0.06]"
              : isWrongOrZero
                ? "bg-rose-500/[0.06]"
                : "bg-muted/25",
        )}
      >
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/12 text-primary text-[11px] font-bold font-mono">
            Q{questionNumber}
          </span>
          <span className="text-xs font-semibold text-foreground truncate max-w-[200px] sm:max-w-xs">
            {quiz.topic}
          </span>
          {quiz.difficulty && (
            <Badge
              variant="outline"
              className="text-[10px] font-mono px-1.5 py-0 border-border/80 text-muted-foreground"
            >
              {quiz.difficulty}
            </Badge>
          )}
          <Badge
            variant="outline"
            className="text-[10px] font-medium px-1.5 py-0 border-border/80 text-muted-foreground"
          >
            {quiz.type === "mcq"
              ? "MCQ · 1 Mark"
              : `Written · ${quiz.marks} Mark${quiz.marks > 1 ? "s" : ""}`}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {!isGraded && quiz.hint && (
            <button
              type="button"
              onClick={handleToggleHint}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer",
                hintOpen
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted",
              )}
            >
              <Lightbulb className="size-3" />
              <span>{hintOpen ? "Hide hint" : "Hint"}</span>
            </button>
          )}

          {isGrading && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold">
              <Loader2 className="size-3 animate-spin" />
              <span>Marking…</span>
            </span>
          )}

          {isGraded && (
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                isRevealed
                  ? "bg-muted text-muted-foreground"
                  : isFullMarks
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : isPartialMarks
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
              )}
            >
              {isRevealed ? (
                <>
                  <Eye className="size-3" />
                  <span>Revealed</span>
                </>
              ) : isFullMarks ? (
                <>
                  <CheckCircle2 className="size-3" />
                  <span>
                    {quiz.type === "mcq" ? "Correct · 1/1" : `${marksAwarded}/${maxMarks} Marks`}
                  </span>
                </>
              ) : isPartialMarks ? (
                <>
                  <Sparkles className="size-3" />
                  <span>
                    {marksAwarded}/{maxMarks} Marks
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="size-3" />
                  <span>{quiz.type === "mcq" ? "Incorrect · 0/1" : `0/${maxMarks} Marks`}</span>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Main Question Body */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="text-[15px] font-semibold text-foreground leading-relaxed">
          {renderInlineFormatting(quiz.question)}
        </div>

        {/* Collapsible Hint */}
        {hintOpen && quiz.hint && (
          <div className="border-l-2 border-amber-500/70 bg-amber-500/[0.06] pl-3.5 pr-3 py-2 rounded-r-lg text-xs text-foreground/90 leading-relaxed flex items-start gap-2">
            <Lightbulb className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-amber-700 dark:text-amber-300 mr-1">Hint:</span>
              {renderInlineFormatting(quiz.hint)}
            </div>
          </div>
        )}

        {/* MCQ Interactive Options */}
        {quiz.type === "mcq" && quiz.options && quiz.options.length > 0 && (
          <div className="space-y-2">
            {quiz.options.map((opt) => {
              const isSelected = attempt?.selectedOption === opt.id;
              const isCorrectOpt = resolvedCorrectOption === opt.id;
              const isWrongSelected = isGraded && isSelected && !isCorrectOpt;
              const isEliminated = !isGraded && eliminated.has(opt.id);
              const showOptExplanation =
                isGraded &&
                Boolean(opt.explanation) &&
                (isSelected || isCorrectOpt || showAllOptionNotes);

              return (
                <div key={opt.id} className="space-y-1">
                  <div
                    role="button"
                    tabIndex={isGraded || isGrading || disabled ? -1 : 0}
                    aria-disabled={isGraded || isGrading || disabled}
                    onClick={() => {
                      if (isGraded || isGrading || disabled) return;
                      onSelectMcqOption(opt.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (!isGraded && !isGrading && !disabled) {
                          onSelectMcqOption(opt.id);
                        }
                      }
                    }}
                    className={cn(
                      "group w-full flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all",
                      !isGraded && !isGrading && !disabled && "cursor-pointer",
                      !isGraded &&
                        !isEliminated &&
                        "border-border/80 bg-background hover:border-primary/50 hover:bg-primary/[0.04] active:scale-[0.995]",
                      !isGraded && isEliminated && "border-border/50 bg-muted/30 opacity-55",
                      isGraded && isCorrectOpt && "border-emerald-500/70 bg-emerald-500/[0.08]",
                      isWrongSelected && "border-rose-500/70 bg-rose-500/[0.08]",
                      isGraded &&
                        !isCorrectOpt &&
                        !isWrongSelected &&
                        "border-border/50 bg-muted/20 opacity-75",
                    )}
                  >
                    {/* Letter / Status Pill */}
                    <span
                      className={cn(
                        "size-6 rounded-lg border font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors",
                        !isGraded &&
                          "border-border/80 bg-muted/50 text-foreground group-hover:border-primary/50 group-hover:bg-primary/10 group-hover:text-primary",
                        isGraded && isCorrectOpt && "border-emerald-500 bg-emerald-500 text-white",
                        isWrongSelected && "border-rose-500 bg-rose-500 text-white",
                        isGraded &&
                          !isCorrectOpt &&
                          !isWrongSelected &&
                          "border-border/60 bg-muted/50 text-muted-foreground",
                      )}
                    >
                      {isGraded && isCorrectOpt ? (
                        <Check className="size-3.5" />
                      ) : isWrongSelected ? (
                        <XCircle className="size-3.5" />
                      ) : (
                        opt.id
                      )}
                    </span>

                    {/* Option Label */}
                    <div className="flex-1 min-w-0 text-[13.5px] leading-relaxed text-foreground">
                      <span className={cn(isEliminated && "line-through")}>
                        {renderInlineFormatting(opt.text)}
                      </span>
                    </div>

                    {/* Right-side Eliminate or Status Badge */}
                    <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                      {!isGraded && !isGrading && (
                        <button
                          type="button"
                          onClick={(e) => toggleEliminate(opt.id, e)}
                          title={
                            isEliminated ? `Restore option ${opt.id}` : `Cross out option ${opt.id}`
                          }
                          aria-label={
                            isEliminated ? `Restore option ${opt.id}` : `Cross out option ${opt.id}`
                          }
                          className={cn(
                            "p-1 rounded-md text-muted-foreground/70 hover:text-foreground hover:bg-muted transition-opacity cursor-pointer",
                            isEliminated
                              ? "opacity-100 text-primary"
                              : "opacity-0 group-hover:opacity-100 focus:opacity-100",
                          )}
                        >
                          {isEliminated ? (
                            <Eye className="size-3.5" />
                          ) : (
                            <EyeOff className="size-3.5" />
                          )}
                        </button>
                      )}

                      {isGraded && isCorrectOpt && (
                        <span className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-500/12">
                          {isSelected ? "Your pick · Correct" : "Correct"}
                        </span>
                      )}
                      {isWrongSelected && (
                        <span className="text-[10.5px] font-semibold text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded bg-rose-500/12">
                          Your pick
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Per-option explanation */}
                  {showOptExplanation && opt.explanation && (
                    <p
                      className={cn(
                        "ml-9 text-xs leading-relaxed px-2.5 py-1.5 rounded-lg",
                        isCorrectOpt
                          ? "text-emerald-800 dark:text-emerald-200 bg-emerald-500/[0.06]"
                          : isWrongSelected
                            ? "text-rose-800 dark:text-rose-200 bg-rose-500/[0.06]"
                            : "text-muted-foreground bg-muted/35",
                      )}
                    >
                      <span className="font-semibold mr-1">{opt.id}:</span>
                      {renderInlineFormatting(opt.explanation)}
                    </p>
                  )}
                </div>
              );
            })}

            {!isGraded && !isGrading && (
              <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                <span>Click an option above — or type A, B, C, or D in chat</span>
                <button
                  type="button"
                  onClick={onRevealAnswer}
                  disabled={disabled}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer font-medium"
                >
                  <Eye className="size-3" />
                  <span>Reveal answer</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Short-Answer Interactive Area */}
        {quiz.type === "short_answer" && !isGraded && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-border/80 bg-background focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 transition-all p-2.5">
              <textarea
                rows={3}
                value={writtenInput}
                disabled={isGrading || disabled}
                onChange={(e) => setWrittenInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleWrittenSubmit();
                  }
                }}
                placeholder={`Write your ${quiz.marks}-mark Cambridge 9708 answer here (include definitions, causal links →, and key terms)…`}
                className="w-full resize-none bg-transparent text-xs sm:text-[13.5px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 mt-1.5">
                <span className="text-[11px] text-muted-foreground">
                  Ctrl+Enter to submit · or reply in the chat bar below
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isGrading || disabled}
                    onClick={onRevealAnswer}
                    className="h-7 px-2.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Eye className="size-3 mr-1" />
                    Reveal Mark Scheme
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!writtenInput.trim() || isGrading || disabled}
                    onClick={handleWrittenSubmit}
                    className="h-7 px-3 text-xs font-semibold cursor-pointer"
                  >
                    {isGrading ? (
                      <>
                        <Loader2 className="size-3 mr-1.5 animate-spin" />
                        Checking…
                      </>
                    ) : (
                      <>
                        <Send className="size-3 mr-1.5" />
                        Check Answer
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Short-Answer Graded Feedback Panel */}
        {quiz.type === "short_answer" && isGraded && (
          <div className="space-y-3">
            {attempt?.writtenAnswer && (
              <div className="rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5 space-y-1">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                  Your Response
                </p>
                <p className="text-xs sm:text-[13px] text-foreground leading-relaxed whitespace-pre-wrap">
                  {attempt.writtenAnswer}
                </p>
              </div>
            )}

            {attempt?.feedback && (
              <div
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 space-y-2",
                  isFullMarks
                    ? "border-emerald-500/35 bg-emerald-500/[0.06]"
                    : isPartialMarks
                      ? "border-amber-500/35 bg-amber-500/[0.06]"
                      : isWrongOrZero
                        ? "border-rose-500/35 bg-rose-500/[0.06]"
                        : "border-border/70 bg-muted/25",
                )}
              >
                <p className="text-xs sm:text-[13px] text-foreground leading-relaxed">
                  {renderInlineFormatting(attempt.feedback)}
                </p>

                {attempt.strengths && attempt.strengths.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Marks earned:
                    </p>
                    <ul className="space-y-1">
                      {attempt.strengths.map((s, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-1.5 text-xs text-foreground/90"
                        >
                          <Check className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{renderInlineFormatting(s)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {attempt.missingPoints && attempt.missingPoints.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      To reach full marks:
                    </p>
                    <ul className="space-y-1">
                      {attempt.missingPoints.map((m, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-1.5 text-xs text-foreground/90"
                        >
                          <ArrowRight className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <span>{renderInlineFormatting(m)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {quiz.markSchemePoints && quiz.markSchemePoints.length > 0 && (
              <div className="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                  Cambridge 9708 Mark Scheme Points
                </p>
                <ol className="space-y-1 pl-4 list-decimal text-xs text-foreground/90">
                  {quiz.markSchemePoints.map((pt, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {renderInlineFormatting(pt)}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {(attempt?.modelAnswer || quiz.modelAnswer) && (
              <div className="border-l-2 border-sky-500/70 bg-sky-500/[0.05] pl-3.5 pr-3 py-2.5 rounded-r-lg space-y-0.5">
                <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  A* Model Answer
                </p>
                <p className="text-xs sm:text-[13px] text-foreground/90 leading-relaxed">
                  {renderInlineFormatting(attempt?.modelAnswer || quiz.modelAnswer || "")}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Post-Answer Explanation & Examiner Tip */}
        {isGraded && (
          <div className="space-y-2.5 pt-1 border-t border-border/50">
            {quiz.type === "mcq" && (attempt?.feedback || quiz.explanation) && (
              <div className="space-y-1.5">
                <p className="text-xs sm:text-[13px] text-foreground/90 leading-relaxed">
                  <span className="font-semibold text-foreground mr-1">
                    {isFullMarks
                      ? "Why this works:"
                      : resolvedCorrectOption
                        ? `Answer ${resolvedCorrectOption}:`
                        : "Explanation:"}
                  </span>
                  {renderInlineFormatting(
                    attempt?.feedback && attempt.feedback !== quiz.explanation
                      ? attempt.feedback
                      : quiz.explanation,
                  )}
                </p>

                {hasExtraOptionNotes && (
                  <button
                    type="button"
                    onClick={() => setShowAllOptionNotes((s) => !s)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    <span>
                      {showAllOptionNotes
                        ? "Hide distractor notes"
                        : "Why are the other options wrong?"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-3 transition-transform",
                        showAllOptionNotes && "rotate-180",
                      )}
                    />
                  </button>
                )}
              </div>
            )}

            {(attempt?.examinerTip || quiz.examinerTip) && (
              <div className="border-l-2 border-primary/60 bg-primary/[0.04] pl-3 pr-2.5 py-1.5 rounded-r-lg text-xs text-foreground/85 leading-relaxed flex items-start gap-1.5">
                <GraduationCap className="size-3.5 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold text-foreground mr-1">Examiner Tip:</strong>
                  {renderInlineFormatting(attempt?.examinerTip || quiz.examinerTip || "")}
                </span>
              </div>
            )}

            {/* Next Question / Interactive Actions */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Button
                type="button"
                size="sm"
                disabled={disabled}
                onClick={() => onNextQuestion("same")}
                className="h-7 px-3 text-xs font-semibold cursor-pointer"
              >
                <span>Next Question</span>
                <ArrowRight className="size-3 ml-1" />
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => onNextQuestion("harder")}
                className="h-7 px-2.5 text-[11px] font-medium cursor-pointer"
              >
                <Flame className="size-3 mr-1 text-amber-500" />
                Harder Twist
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => onNextQuestion("diagram")}
                className="h-7 px-2.5 text-[11px] font-medium cursor-pointer"
              >
                <LineChart className="size-3 mr-1 text-primary" />+ Diagram Q
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => onNextQuestion("switch_format")}
                className="h-7 px-2.5 text-[11px] font-medium cursor-pointer"
              >
                <Sparkles className="size-3 mr-1 text-violet-500" />
                {quiz.type === "mcq" ? "Try 2–4 Mark" : "Try MCQ"}
              </Button>

              <button
                type="button"
                disabled={disabled}
                onClick={onAskTutorWhy}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer ml-auto"
              >
                <HelpCircle className="size-3" />
                <span>Ask Tutor Why</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
