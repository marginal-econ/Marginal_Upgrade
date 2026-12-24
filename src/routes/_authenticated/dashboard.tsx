import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Dumbbell,
  PenLine,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";

import { LearningCommandStrip } from "@/components/learning/learning-command-strip";
import { Button } from "@/components/ui/button";
import { getSubjectDashboardData } from "@/lib/multi-subject.functions";
import { useSubject } from "@/lib/subjects/context";
import { getAllFlashcardsForSubject, getTopicsForSubject } from "@/lib/subjects/curriculum";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [{ title: "Home — Marginal" }],
  }),
  component: MinimalHomePage,
});

function MinimalHomePage() {
  const navigate = useNavigate();
  const { subject, spec } = useSubject();
  const [promptInput, setPromptInput] = useState("");

  const fetchDash = useServerFn(getSubjectDashboardData);
  const dashQuery = useQuery({
    queryKey: ["subject-dashboard", subject],
    queryFn: () => fetchDash({ data: { subject } }),
    staleTime: 30_000,
  });

  const topics = useMemo(() => getTopicsForSubject(subject), [subject]);
  const allCards = useMemo(() => getAllFlashcardsForSubject(subject), [subject]);

  const stats = useMemo(() => {
    const data = dashQuery.data;
    const progressMap = data?.topicProgress ?? {};
    const masteredCount = topics.filter(
      (t) => progressMap[t.slug]?.status === "mastered",
    ).length;

    const reviewsMap = data?.cardReviews ?? {};
    const now = Date.now();
    const dueCardsCount = allCards.filter((c) => {
      const r = reviewsMap[c.key];
      if (!r) return true;
      return new Date(r.dueAt).getTime() <= now;
    }).length;

    const openMistakesCount = data?.openMistakes.length ?? 0;
    const submissions = data?.recentSubmissions ?? [];
    const avgPct =
      submissions.length > 0
        ? Math.round(
            submissions.reduce(
              (acc, s) => acc + (s.maxMarks > 0 ? (s.awardedMarks / s.maxMarks) * 100 : 0),
              0,
            ) / submissions.length,
          )
        : null;

    return {
      masteredCount,
      dueCardsCount,
      openMistakesCount,
      submissions,
      avgPct,
    };
  }, [dashQuery.data, topics, allCards]);

  const handleUniversalSubmit = (mode: "grade" | "learn") => {
    const q = promptInput.trim();
    if (!q) return;
    if (mode === "grade") {
      navigate({ to: "/grade", search: { q } as any });
    } else {
      navigate({ to: "/learn", search: { ask: q } as any });
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      {subject === "economics" && <LearningCommandStrip />}
      {/* Quiet Subject Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: spec.accentHex }}
          />
          <span>
            {spec.level} · {spec.code}
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          {spec.name}
        </h1>
        <p className="text-sm text-muted-foreground">{spec.tagline}</p>
      </div>

      {/* Zero-UI Universal Action Bar */}
      <div className="space-y-3">
        <div className="rounded-2xl border border-border/80 bg-card/60 p-3 shadow-2xs focus-within:border-foreground/30 transition-colors">
          <textarea
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleUniversalSubmit("grade");
              }
            }}
            rows={2}
            placeholder={`Paste an ${spec.name} exam question to grade, or ask a concept to learn...`}
            className="w-full resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none px-1 py-1"
          />
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
            <span className="text-[11px] text-muted-foreground">
              Press Enter to open in Grade Studio
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                disabled={!promptInput.trim()}
                onClick={() => handleUniversalSubmit("learn")}
              >
                <Sparkles className="size-3.5 mr-1.5" />
                Ask Tutor
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs"
                disabled={!promptInput.trim()}
                onClick={() => handleUniversalSubmit("grade")}
              >
                <PenLine className="size-3.5 mr-1.5" />
                Grade Work
              </Button>
            </div>
          </div>
        </div>

        {/* Subtle Quick Prompts */}
        <div className="flex flex-wrap items-center gap-2">
          {spec.quickPrompts.map((qp) => (
            <button
              key={qp.label}
              type="button"
              onClick={() =>
                navigate({
                  to: "/grade",
                  search: { q: qp.question, marks: qp.maxMarks } as any,
                })
              }
              className="text-xs px-2.5 py-1 rounded-full border border-border/60 text-muted-foreground hover:text-foreground hover:border-border transition-colors cursor-pointer"
            >
              {qp.label} →
            </button>
          ))}
        </div>
      </div>

      {/* The 4-Step Self-Study Loop */}
      <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-card/40">
        <Link
          to="/learn"
          className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors first:rounded-t-2xl"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <BookOpen className="size-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">Learn</div>
              <div className="text-xs text-muted-foreground truncate">
                {stats.masteredCount}/{topics.length} core topics mastered · Notes, examples & tutor
              </div>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground shrink-0" />
        </Link>

        <Link
          to="/practice"
          className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <Dumbbell className="size-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">Practice</div>
              <div className="text-xs text-muted-foreground truncate">
                {stats.dueCardsCount} flashcard{stats.dueCardsCount === 1 ? "" : "s"} due · Topic drills
                {subject === "economics" ? " & 220+ MCQ past papers" : ""}
              </div>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground shrink-0" />
        </Link>

        <Link
          to="/grade"
          className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <PenLine className="size-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">Grade</div>
              <div className="text-xs text-muted-foreground truncate">
                {spec.gradeModes.map((m) => m.label).join(" · ")}
              </div>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground shrink-0" />
        </Link>

        <Link
          to="/review"
          className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40 transition-colors last:rounded-b-2xl"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <ClipboardCheck className="size-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">Review</div>
              <div className="text-xs text-muted-foreground truncate">
                {stats.openMistakesCount} open mistake{stats.openMistakesCount === 1 ? "" : "s"}
                {stats.avgPct !== null ? ` · ${stats.avgPct}% avg score` : " · Mastery & mistake ledger"}
              </div>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground shrink-0" />
        </Link>
      </div>

      {/* Recent Graded Activity (Minimalist List) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recent {spec.name} Submissions
          </h2>
          <Link
            to="/review"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            View all →
          </Link>
        </div>

        {stats.submissions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-xs text-muted-foreground">
            No {spec.name} work graded yet. Paste a question above or open{" "}
            <Link to="/grade" className="underline text-foreground">
              Grade
            </Link>{" "}
            to start.
          </div>
        ) : (
          <div className="divide-y divide-border/50 rounded-xl border border-border/60">
            {stats.submissions.slice(0, 5).map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <span className="truncate text-foreground/90">{sub.question}</span>
                <span className="font-mono text-xs font-semibold text-foreground shrink-0">
                  {sub.awardedMarks}/{sub.maxMarks}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
