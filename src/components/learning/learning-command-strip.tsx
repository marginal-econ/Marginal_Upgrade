import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Flame,
  Layers,
  Sparkles,
  Target,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getLearningSystemOverview } from "@/lib/learning/learning.functions";
import { MASTERY_STATUS_META } from "@/lib/learning/mastery-engine";
import { cn } from "@/lib/utils";

/**
 * Expansion 1.0 Learning Command Strip mounted cleanly on /dashboard.
 * Surfaces the prominent "Continue Learning" action, live Mastery Map pills,
 * daily study plan tasks, and evidence-gated readiness — all at $0 AI cost.
 */
export function LearningCommandStrip() {
  const fetchOverview = useServerFn(getLearningSystemOverview);
  const { data } = useQuery({
    queryKey: ["learning-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 60_000,
  });

  if (!data) return null;

  const { profile, syllabus, snapshots, nextAction, dailyPlan, readiness } = data;
  const bySlug = Object.fromEntries(snapshots.map((s) => [s.topicSlug, s]));

  return (
    <section className="mb-6 space-y-4">
      {/* Hero Continue Learning Card */}
      <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/8 via-card to-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1 text-[11px]">
                <Sparkles className="h-3 w-3 text-primary" />
                Recommended Next Step
              </Badge>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> {nextAction.estimatedMinutes} min
              </span>
              {profile.streakDays > 0 && (
                <span className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <Flame className="h-3.5 w-3.5" /> {profile.streakDays}d streak
                </span>
              )}
              {profile.totalXp > 0 && (
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {profile.totalXp} XP
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
              {nextAction.title}
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              {nextAction.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button asChild size="sm" className="h-9 gap-1.5 px-4">
              <Link to={nextAction.route as any}>
                {nextAction.ctaLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link to="/notes">
                <BookOpen className="h-3.5 w-3.5" />
                Notes
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link to="/flashcards">
                <Layers className="h-3.5 w-3.5" />
                Cards
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link to="/plan">
                Plan
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Mastery Map + Today's Plan + Readiness */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Mastery Map */}
        <div className="lg:col-span-7 rounded-2xl border border-border/60 bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Cambridge 9708 Mastery Map</h3>
            <span className="text-xs text-muted-foreground">
              {readiness.coveragePct}% syllabus started
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {syllabus.map((node) => {
              const snap = bySlug[node.slug];
              const meta = MASTERY_STATUS_META[snap?.status ?? "not_started"];
              return (
                <Link
                  key={node.slug}
                  to="/notes"
                  search={{ topic: node.slug, mode: "beginner" }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-80",
                    meta.bgClass,
                    meta.colorClass,
                  )}
                  title={`${node.title} — ${meta.label} (${snap?.overallScore ?? 0}%)`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: meta.ringColor }}
                  />
                  {node.shortTitle}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Readiness + Plan Snapshot */}
        <div className="lg:col-span-5 rounded-2xl border border-border/60 bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Target className="h-4 w-4 text-primary" />
              Exam Readiness
            </h3>
            <Badge variant="outline" className="text-[10px]">
              Target: {profile.targetGrade}
            </Badge>
          </div>
          <p className="text-sm font-medium">
            {readiness.hasSufficientEvidence
              ? readiness.currentBandLabel
              : "Gathering evidence before projecting a grade"}
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {readiness.hasSufficientEvidence
              ? readiness.evidenceSummary
              : readiness.gapsRemaining.join(" · ")}
          </p>
          {dailyPlan.length > 0 && (
            <div className="pt-2 border-t border-border/50 flex flex-wrap gap-1.5">
              {dailyPlan.slice(0, 3).map((t) => (
                <Link
                  key={t.id}
                  to={t.route as any}
                  className="rounded-lg bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                >
                  {t.estimatedMinutes}m · {t.type}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
