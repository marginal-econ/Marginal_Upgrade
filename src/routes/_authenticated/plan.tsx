import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Layers,
  Target,
  Zap,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getLearningSystemOverview } from "@/lib/learning/learning.functions";
import { MASTERY_STATUS_META } from "@/lib/learning/mastery-engine";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/plan")({
  head: () => ({
    meta: [{ title: "30/60-Day Study Plan — Marginal" }],
  }),
  component: StudyPlanPage,
});

function StudyPlanPage() {
  const fetchOverview = useServerFn(getLearningSystemOverview);
  const { data } = useQuery({
    queryKey: ["learning-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 60_000,
  });

  const profile = data?.profile;
  const syllabus = data?.syllabus ?? [];
  const snapshots = data?.snapshots ?? [];
  const dailyPlan = data?.dailyPlan ?? [];
  const bySlug = Object.fromEntries(snapshots.map((s) => [s.topicSlug, s]));

  const is30Day = profile?.sprintTrack === "30_day";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div className="space-y-1.5">
          <Badge variant="secondary" className="gap-1 text-[11px]">
            <Zap className="h-3 w-3 text-emerald-600" />
            Adaptive Sprint Planner · $0 AI Cost
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight">
            {is30Day ? "30-Day Intensive Exam Sprint" : "60-Day Complete Mastery Roadmap"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Target Grade: <strong>{profile?.targetGrade ?? "A"}</strong> ·{" "}
            {profile?.dailyMinutes ?? 150} min/day · Built for genuine understanding with zero wasted motion.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 text-xs">
            <Link to="/onboarding">Adjust Pace / Diagnostic</Link>
          </Button>
          <Button asChild size="sm" className="h-8 text-xs gap-1">
            <Link to="/flashcards">
              <Layers className="h-3.5 w-3.5" /> Recall Queue
            </Link>
          </Button>
        </div>
      </div>

      {/* Today's Structured Session */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          Today&apos;s Optimal Session Loop
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {dailyPlan.map((task) => (
            <Link
              key={task.id}
              to={task.route as any}
              className="group rounded-2xl border border-border/70 bg-card p-5 hover:border-primary/50 transition-all flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {task.type}
                  </Badge>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" /> {task.estimatedMinutes} min
                  </span>
                </div>
                <p className="text-sm font-semibold group-hover:text-primary transition-colors">
                  {task.title}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">{task.reason}</p>
              </div>
              <span className="text-xs font-medium text-primary inline-flex items-center gap-1">
                Start task <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Full Syllabus Sprint Timeline */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          Full Syllabus Sequence ({syllabus.length} Topics)
        </h2>
        <div className="grid gap-2.5">
          {syllabus.map((node) => {
            const snap = bySlug[node.slug];
            const meta = MASTERY_STATUS_META[snap?.status ?? "not_started"];
            const range = is30Day ? node.sprint30DayRange : node.sprint60DayRange;
            return (
              <Link
                key={node.slug}
                to="/notes"
                search={{ topic: node.slug, mode: snap && snap.overallScore >= 60 ? "revision" : "beginner" }}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 py-3.5 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground shrink-0">
                    Days {range[0]}–{range[1]}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold truncate">{node.title}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {node.level}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {node.estimatedMinutes}m core note · {node.diagramPresets.length} linked diagram(s)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
                      meta.bgClass,
                      meta.colorClass,
                    )}
                  >
                    {snap?.status === "mastered" && <CheckCircle2 className="h-3 w-3" />}
                    {meta.label} ({snap?.overallScore ?? 0}%)
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
