import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCw,
  Sparkles,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getFlashcardsQueue, reviewFlashcardSm2 } from "@/lib/learning/phase2.functions";
import { getSyllabusNode } from "@/lib/learning/syllabus-graph";
import { cn } from "@/lib/utils";

const searchSchema = z
  .object({
    topic: z.string().optional().catch(undefined),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/flashcards")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [{ title: "Active Recall Flashcards — Marginal" }],
  }),
  component: FlashcardsPage,
});

function FlashcardsPage() {
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const fetchQueue = useServerFn(getFlashcardsQueue);
  const reviewFn = useServerFn(reviewFlashcardSm2);

  const queueQuery = useQuery({
    queryKey: ["flashcards-queue", search.topic ?? "all"],
    queryFn: () => fetchQueue({ data: { topicSlug: search.topic } }),
  });

  const reviewMutation = useMutation({
    mutationFn: (quality: 1 | 3 | 4 | 5) => {
      const card = queueQuery.data?.cards[index];
      if (!card) return Promise.reject(new Error("No card"));
      return reviewFn({
        data: { cardKey: card.cardKey, topicSlug: card.topicSlug, quality },
      });
    },
    onSuccess: (next, quality) => {
      toast.success(
        quality === 1
          ? "Re-queued for tomorrow — you'll lock it in."
          : `Scheduled in ${next.intervalDays} day(s)`,
      );
      setFlipped(false);
      setIndex((i) => i + 1);
      queryClient.invalidateQueries({ queryKey: ["learning-overview"] });
    },
  });

  const cards = queueQuery.data?.cards ?? [];
  const card = cards[index];

  // Keyboard shortcuts: Space flips, 1–4 rates
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card) return;
      if (e.code === "Space" && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && !reviewMutation.isPending) {
        if (e.key === "1") reviewMutation.mutate(1);
        if (e.key === "2") reviewMutation.mutate(3);
        if (e.key === "3") reviewMutation.mutate(4);
        if (e.key === "4") reviewMutation.mutate(5);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, reviewMutation]);

  const topicNode = card ? getSyllabusNode(card.topicSlug) : undefined;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="secondary" className="gap-1 text-[11px]">
            <Zap className="h-3 w-3 text-emerald-600" />
            SM-2 Spaced Repetition · $0 AI Cost
          </Badge>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Daily Active Recall</h1>
        </div>
        <div className="text-xs text-muted-foreground font-medium">
          {queueQuery.data ? `${queueQuery.data.dueCount} due · ${queueQuery.data.totalCount} total` : ""}
        </div>
      </div>

      {queueQuery.isLoading ? (
        <div className="flex justify-center py-24 rounded-2xl border border-border/60">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : card ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Card {index + 1} of {cards.length}
            </span>
            <span className="flex items-center gap-1.5">
              <Badge variant="outline" className="text-[10px] capitalize">
                {card.cardKind}
              </Badge>
              {topicNode?.shortTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className={cn(
              "w-full min-h-[260px] rounded-2xl border p-8 text-left transition-all flex flex-col justify-between shadow-sm",
              flipped
                ? "border-emerald-500/40 bg-emerald-500/5"
                : "border-border/70 bg-card hover:border-primary/40",
            )}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>{flipped ? "Answer" : "Prompt"}</span>
              <span className="flex items-center gap-1">
                <RotateCw className="h-3 w-3" /> {flipped ? "Click to flip back" : "Space to reveal"}
              </span>
            </div>

            <div className="py-6 space-y-3">
              <p className="text-xl font-medium leading-relaxed">
                {flipped ? card.back : card.front}
              </p>
              {flipped && card.examinerTip && (
                <p className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
                  Examiner tip: {card.examinerTip}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Reps: {card.repetitions} · Interval: {card.intervalDays}d</span>
              {card.diagramId && (
                <Link
                  to="/diagram-lab"
                  search={{ preset: card.diagramId }}
                  onClick={(e) => e.stopPropagation()}
                  className="text-primary font-medium hover:underline"
                >
                  Open linked diagram →
                </Link>
              )}
            </div>
          </button>

          {flipped && (
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { q: 1, label: "Again", sub: "1 · 1d", cls: "hover:border-rose-500 hover:bg-rose-500/10" },
                  { q: 3, label: "Hard", sub: "2", cls: "hover:border-amber-500 hover:bg-amber-500/10" },
                  { q: 4, label: "Good", sub: "3", cls: "hover:border-emerald-500 hover:bg-emerald-500/10" },
                  { q: 5, label: "Easy", sub: "4", cls: "hover:border-sky-500 hover:bg-sky-500/10" },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.q}
                  type="button"
                  disabled={reviewMutation.isPending}
                  onClick={() => reviewMutation.mutate(btn.q)}
                  className={cn(
                    "rounded-xl border border-border/70 bg-card py-3 text-center transition-all",
                    btn.cls,
                  )}
                >
                  <div className="text-xs font-semibold">{btn.label}</div>
                  <div className="text-[10px] text-muted-foreground">{btn.sub}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-border/70 bg-card p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-semibold">Session complete!</h2>
          <p className="text-sm text-muted-foreground">
            Your recall scores have been logged to your topic mastery map.
          </p>
          <div className="flex justify-center gap-2">
            <Button asChild size="sm" className="gap-1.5">
              <Link to="/notes">
                <Sparkles className="h-3.5 w-3.5" /> Open Pristine Notes
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIndex(0)}
            >
              <Layers className="h-3.5 w-3.5 mr-1" /> Restart Deck
            </Button>
          </div>
        </div>
      )}

      <div className="flex justify-center pt-2">
        <Button asChild variant="ghost" size="sm" className="text-xs gap-1">
          <Link to="/dashboard">
            Back to Dashboard <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
