import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, CheckCircle2, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getSubjectDashboardData,
  resolveMistakeItem,
} from "@/lib/multi-subject.functions";
import { useSubject } from "@/lib/subjects/context";
import { getTopicsForSubject } from "@/lib/subjects/curriculum";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => ({
    meta: [{ title: "Review — Marginal" }],
  }),
  component: MinimalReviewPage,
});

function predictGradeFromPct(
  pct: number | null,
  thresholds: { aStar: number; a: number; b: number; c: number; d: number; e: number },
): string {
  if (pct === null) return "—";
  if (pct >= thresholds.aStar) return "A*";
  if (pct >= thresholds.a) return "A";
  if (pct >= thresholds.b) return "B";
  if (pct >= thresholds.c) return "C";
  if (pct >= thresholds.d) return "D";
  if (pct >= thresholds.e) return "E";
  return "U";
}

function MinimalReviewPage() {
  const { subject, spec } = useSubject();
  const queryClient = useQueryClient();

  const fetchDash = useServerFn(getSubjectDashboardData);
  const dashQuery = useQuery({
    queryKey: ["subject-dashboard", subject],
    queryFn: () => fetchDash({ data: { subject } }),
    staleTime: 30_000,
  });

  const resolveFn = useServerFn(resolveMistakeItem);
  const resolveMutation = useMutation({
    mutationFn: (mistakeId: string) => resolveFn({ data: { mistakeId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
      toast.success("Mistake marked resolved");
    },
  });

  const topics = useMemo(() => getTopicsForSubject(subject), [subject]);
  const submissions = dashQuery.data?.recentSubmissions ?? [];
  const mistakes = dashQuery.data?.openMistakes ?? [];
  const progressMap = dashQuery.data?.topicProgress ?? {};

  const avgPct = useMemo(() => {
    if (submissions.length === 0) return null;
    const total = submissions.reduce(
      (acc, s) => acc + (s.maxMarks > 0 ? (s.awardedMarks / s.maxMarks) * 100 : 0),
      0,
    );
    return Math.round(total / submissions.length);
  }, [submissions]);

  const predictedGrade = useMemo(
    () => predictGradeFromPct(avgPct, spec.thresholds),
    [avgPct, spec.thresholds],
  );

  const masteredTopics = topics.filter((t) => progressMap[t.slug]?.status === "mastered").length;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            {spec.name} · {spec.code}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Review & Mastery</h1>
        </div>
        <Button asChild size="sm" variant="outline" className="text-xs">
          <Link to="/practice" search={{ mode: "srs" } as any}>
            Review Due Flashcards →
          </Link>
        </Button>
      </div>

      {/* Minimalist Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border/60 bg-card/40 p-4">
          <div className="text-xs text-muted-foreground">Projected Grade</div>
          <div className="text-2xl font-semibold font-mono mt-1">{predictedGrade}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/40 p-4">
          <div className="text-xs text-muted-foreground">Average Score</div>
          <div className="text-2xl font-semibold font-mono mt-1">
            {avgPct !== null ? `${avgPct}%` : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/40 p-4">
          <div className="text-xs text-muted-foreground">Topics Mastered</div>
          <div className="text-2xl font-semibold font-mono mt-1">
            {masteredTopics}/{topics.length}
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/40 p-4">
          <div className="text-xs text-muted-foreground">Open Mistakes</div>
          <div className="text-2xl font-semibold font-mono mt-1">{mistakes.length}</div>
        </div>
      </div>

      {/* Mistake Ledger */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Mistake Ledger
          </h2>
          <span className="text-[11px] text-muted-foreground">
            Auto-captured from dropped marks
          </span>
        </div>

        {mistakes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
            No unresolved mistakes in {spec.name}. Grade work in{" "}
            <Link to="/grade" className="underline text-foreground">
              Grade Studio
            </Link>{" "}
            to automatically log areas to fix.
          </div>
        ) : (
          <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-card/40">
            {mistakes.map((m) => (
              <div key={m.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {m.errorCategory}
                      </Badge>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        -{m.marksLost}m
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{m.questionPreview}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.topicSlug !== "general" && (
                      <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
                        <Link to="/learn" search={{ topic: m.topicSlug } as any}>
                          <Sparkles className="size-3 mr-1" /> Fix
                        </Link>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={resolveMutation.isPending}
                      onClick={() => resolveMutation.mutate(m.id)}
                    >
                      <Check className="size-3 mr-1" /> Resolved
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-foreground/90">{m.whatWentWrong}</p>
                {m.correctionRule && (
                  <p className="text-[11px] text-muted-foreground">
                    <strong>Rule:</strong> {m.correctionRule}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Topic Mastery Breakdown */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Syllabus Mastery
        </h2>
        <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-card/40">
          {topics.map((t) => {
            const p = progressMap[t.slug];
            const acc =
              p && p.drillAttempts > 0
                ? Math.round((p.drillCorrect / p.drillAttempts) * 100)
                : null;
            return (
              <div
                key={t.slug}
                className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2
                    className={cn(
                      "size-4 shrink-0",
                      p?.status === "mastered"
                        ? "text-emerald-500"
                        : p?.notesRead
                          ? "text-amber-500"
                          : "text-muted-foreground/40",
                    )}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">
                      {t.code} {t.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {p?.status === "mastered"
                        ? "Mastered"
                        : p?.notesRead
                          ? "In progress"
                          : "Not started"}
                      {acc !== null ? ` · ${acc}% drill accuracy` : ""}
                    </div>
                  </div>
                </div>
                <Link
                  to="/learn"
                  search={{ topic: t.slug } as any}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground shrink-0"
                >
                  Study <ArrowRight className="size-3" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Graded History */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Graded Submissions ({submissions.length})
        </h2>
        {submissions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
            No graded {spec.name} submissions yet.
          </div>
        ) : (
          <div className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{sub.question}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {sub.band || "Graded"} · {new Date(sub.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold">
                    {sub.awardedMarks}/{sub.maxMarks}
                  </span>
                  {subject === "economics" && (
                    <Link
                      to="/essay/$essayId"
                      params={{ essayId: sub.id }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      Open →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
