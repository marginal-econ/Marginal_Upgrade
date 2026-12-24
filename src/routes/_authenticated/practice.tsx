import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Dumbbell,
  Layers,
  ListChecks,
  RotateCw,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getSubjectDashboardData,
  recordCardReview,
  recordTopicProgress,
} from "@/lib/multi-subject.functions";
import { useSubject } from "@/lib/subjects/context";
import { getAllFlashcardsForSubject, getTopicsForSubject } from "@/lib/subjects/curriculum";
import { cn } from "@/lib/utils";

const practiceSearchSchema = z
  .object({
    topic: z.string().optional().catch(undefined),
    mode: z.enum(["drill", "srs", "papers"]).optional().catch(undefined),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/practice")({
  validateSearch: practiceSearchSchema,
  head: () => ({
    meta: [{ title: "Practice — Marginal" }],
  }),
  component: PracticeHubPage,
});

function PracticeHubPage() {
  const search = Route.useSearch();
  const { subject, spec } = useSubject();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"drill" | "srs" | "papers">(
    () => search.mode ?? "drill",
  );
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>(
    () => search.topic ?? "all",
  );

  const topics = useMemo(() => getTopicsForSubject(subject), [subject]);
  const allCards = useMemo(() => getAllFlashcardsForSubject(subject), [subject]);

  const fetchDash = useServerFn(getSubjectDashboardData);
  const dashQuery = useQuery({
    queryKey: ["subject-dashboard", subject],
    queryFn: () => fetchDash({ data: { subject } }),
    staleTime: 30_000,
  });

  // 1. Spaced Repetition Queue
  const dueCards = useMemo(() => {
    const reviews = dashQuery.data?.cardReviews ?? {};
    const now = Date.now();
    const due = allCards.filter((c) => {
      const r = reviews[c.key];
      return !r || new Date(r.dueAt).getTime() <= now;
    });
    return due.length > 0 ? due : allCards;
  }, [allCards, dashQuery.data]);

  const [srsIdx, setSrsIdx] = useState(0);
  const [srsFlipped, setSrsFlipped] = useState(false);

  const reviewFn = useServerFn(recordCardReview);
  const srsMutation = useMutation({
    mutationFn: (quality: 1 | 3 | 4 | 5) => {
      const card = dueCards[srsIdx % dueCards.length];
      if (!card) throw new Error("No card");
      return reviewFn({
        data: { subject, topicSlug: card.topicSlug, cardKey: card.key, quality },
      });
    },
    onSuccess: (res) => {
      setSrsFlipped(false);
      setSrsIdx((i) => (i + 1) % Math.max(1, dueCards.length));
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
      toast.success(`Scheduled next review in ${res.intervalDays}d`);
    },
  });

  // 2. Topic Drills
  const drillPool = useMemo(() => {
    const filtered =
      selectedTopicFilter === "all"
        ? topics
        : topics.filter((t) => t.slug === selectedTopicFilter);
    return filtered.flatMap((t) =>
      t.drillQuestions.map((q) => ({ ...q, topicSlug: t.slug, topicTitle: t.title })),
    );
  }, [topics, selectedTopicFilter]);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const progressFn = useServerFn(recordTopicProgress);
  const recordAttemptMutation = useMutation({
    mutationFn: (vars: { topicSlug: string; correct: boolean }) =>
      progressFn({
        data: {
          subject,
          topicSlug: vars.topicSlug,
          drillAttemptsDelta: 1,
          drillCorrectDelta: vars.correct ? 1 : 0,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
    },
  });

  const handleSelectOption = (
    questionId: string,
    topicSlug: string,
    optionIdx: number,
    correctIdx?: number,
  ) => {
    if (questionId in selectedAnswers) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
    recordAttemptMutation.mutate({
      topicSlug,
      correct: optionIdx === correctIdx,
    });
  };

  const activeSrsCard = dueCards[srsIdx % Math.max(1, dueCards.length)];

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            {spec.name} · {spec.code}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Practice</h1>
        </div>

        {/* Quiet Mode Switch */}
        <div className="inline-flex items-center rounded-xl border border-border/60 bg-card/50 p-1">
          {(
            [
              { id: "drill", label: "Topic Drills", icon: Dumbbell },
              { id: "srs", label: `Spaced Review (${dueCards.length})`, icon: Layers },
              { id: "papers", label: "Past Papers & Arena", icon: ListChecks },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                mode === m.id
                  ? "bg-muted text-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <m.icon className="size-3.5" />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Mode 1: Topic Drills */}
      {mode === "drill" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedTopicFilter("all")}
              className={cn(
                "px-3 py-1 rounded-full text-xs border cursor-pointer transition-colors",
                selectedTopicFilter === "all"
                  ? "bg-foreground text-background border-foreground"
                  : "border-border/70 text-muted-foreground hover:text-foreground",
              )}
            >
              All Topics
            </button>
            {topics.map((t) => (
              <button
                key={t.slug}
                type="button"
                onClick={() => setSelectedTopicFilter(t.slug)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border cursor-pointer transition-colors",
                  selectedTopicFilter === t.slug
                    ? "bg-foreground text-background border-foreground"
                    : "border-border/70 text-muted-foreground hover:text-foreground",
                )}
              >
                {t.code} {t.title}
              </button>
            ))}
          </div>

          {drillPool.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-xs text-muted-foreground">
              No quick drills for this filter yet. Try{" "}
              <Link to="/grade" className="underline text-foreground">
                Grade Studio
              </Link>{" "}
              for full exam questions.
            </div>
          ) : (
            <div className="space-y-4">
              {drillPool.map((q, idx) => {
                const chosen = selectedAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = answered && chosen === q.correctOptionIndex;

                return (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-border/60 bg-card/40 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        Q{idx + 1} · {q.topicTitle}
                      </Badge>
                      {answered && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 text-xs font-medium",
                            isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500",
                          )}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="size-3.5" /> Correct
                            </>
                          ) : (
                            <>
                              <XCircle className="size-3.5" /> Review explanation
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-foreground">{q.prompt}</p>

                    <div className="grid gap-2">
                      {(q.options ?? []).map((opt, oi) => {
                        const isThisChosen = chosen === oi;
                        const isRightOpt = q.correctOptionIndex === oi;
                        return (
                          <button
                            key={oi}
                            type="button"
                            disabled={answered}
                            onClick={() =>
                              handleSelectOption(q.id, q.topicSlug, oi, q.correctOptionIndex)
                            }
                            className={cn(
                              "w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer",
                              !answered && "border-border/70 hover:bg-muted/60",
                              answered &&
                                isRightOpt &&
                                "border-emerald-500/60 bg-emerald-500/10 text-foreground font-medium",
                              answered &&
                                isThisChosen &&
                                !isRightOpt &&
                                "border-rose-500/60 bg-rose-500/10 text-foreground",
                              answered && !isThisChosen && !isRightOpt && "opacity-55 border-border/40",
                            )}
                          >
                            <span className="font-mono mr-2 text-muted-foreground">
                              {String.fromCharCode(65 + oi)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {answered && (
                      <div className="rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-foreground/90 leading-relaxed">
                        <strong>Examiner Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Spaced Repetition Queue */}
      {mode === "srs" && (
        <div className="max-w-xl mx-auto space-y-4">
          {!activeSrsCard ? (
            <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-xs text-muted-foreground">
              No flashcards due right now.
            </div>
          ) : (
            <>
              <div
                onClick={() => setSrsFlipped((f) => !f)}
                className="min-h-[240px] rounded-2xl border border-border/70 bg-card/60 p-6 flex flex-col justify-between cursor-pointer hover:border-foreground/30 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                  <span>{activeSrsCard.topicTitle}</span>
                  <span>
                    {(srsIdx % dueCards.length) + 1} / {dueCards.length}
                  </span>
                </div>
                <div className="py-6 text-center space-y-3">
                  <div className="text-base font-medium text-foreground">
                    {srsFlipped ? activeSrsCard.back : activeSrsCard.front}
                  </div>
                  {srsFlipped && activeSrsCard.examinerTip && (
                    <div className="text-xs text-muted-foreground pt-2 border-t border-border/40">
                      {activeSrsCard.examinerTip}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                  <RotateCw className="size-3" />
                  <span>{srsFlipped ? "Rate how well you recalled this" : "Click to reveal"}</span>
                </div>
              </div>

              {srsFlipped && (
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { q: 1, label: "Again" },
                      { q: 3, label: "Hard" },
                      { q: 4, label: "Good" },
                      { q: 5, label: "Easy" },
                    ] as const
                  ).map((btn) => (
                    <Button
                      key={btn.q}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={srsMutation.isPending}
                      onClick={() => srsMutation.mutate(btn.q)}
                    >
                      {btn.label}
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Mode 3: Past Papers & Live Arena */}
      {mode === "papers" && (
        <div className="space-y-4">
          <div className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {subject === "economics" && (
              <>
                <Link
                  to="/mcq-live"
                  className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <div className="text-sm font-medium">Paper 1 & 3 MCQ Past Paper Suite</div>
                    <div className="text-xs text-muted-foreground">
                      Complete timed Cambridge 9708 MCQ papers with AI explanations
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
                <Link
                  to="/quiz"
                  className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <div className="text-sm font-medium">Live MCQ Quiz Arena</div>
                    <div className="text-xs text-muted-foreground">
                      Join or host real-time 6-digit PIN MCQ races
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
                <Link
                  to="/question-bank"
                  className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <div className="text-sm font-medium">Economics Question Bank</div>
                    <div className="text-xs text-muted-foreground">
                      Browse past prompts by unit and tariff
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              </>
            )}

            {spec.papers.map((paper) => (
              <div
                key={paper.code}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div>
                  <div className="text-sm font-medium">
                    {paper.code} — {paper.title}
                  </div>
                  <div className="text-xs text-muted-foreground">{paper.format}</div>
                </div>
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link to="/grade">Grade a {paper.code} Question →</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
