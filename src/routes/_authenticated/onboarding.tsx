import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDiagnosticItemsForTrack } from "@/lib/learning/diagnostic-bank";
import { saveOnboardingAndDiagnostic } from "@/lib/learning/phase2.functions";
import { getSyllabusForQualification } from "@/lib/learning/syllabus-graph";
import type { ExperienceLevel, QualificationTrack, SprintTrack } from "@/lib/learning/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [{ title: "Personalise Your Path — Marginal" }],
  }),
  component: OnboardingPage,
});

const EXPERIENCE_OPTIONS: Array<{ id: ExperienceLevel; title: string; desc: string }> = [
  { id: "zero", title: "Zero prior Economics", desc: "Start from absolute scratch with analogies and basics." },
  { id: "igcse", title: "Studied IGCSE Economics", desc: "I know basics, moving up to AS/A-Level depth." },
  { id: "as", title: "Completed AS Level", desc: "Ready to master A2 and extended 20-mark essays." },
  { id: "struggling", title: "Know theory, struggle in exams", desc: "Focus on AO2 chains, AO3 evaluation & diagrams." },
  { id: "revising", title: "Revising for final exams", desc: "High-speed recall, past papers & weak-spot fixing." },
];

const SPRINT_OPTIONS: Array<{ id: SprintTrack; title: string; pace: string; desc: string }> = [
  { id: "30_day", title: "30-Day Intensive", pace: "2.5–3.5 hrs / day", desc: "Fast-track AS or A2 to full exam readiness." },
  { id: "60_day", title: "60-Day Complete", pace: "2.5–3 hrs / day", desc: "Zero to full A-Level (Papers 1–4) mastery." },
  { id: "self_paced", title: "Flexible Pace", pace: "45–90 min / day", desc: "Balanced schedule stretched to your exam date." },
];

function OnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("zero");
  const [qualification, setQualification] = useState<QualificationTrack>("full_a_level");
  const [sprintTrack, setSprintTrack] = useState<SprintTrack>("60_day");
  const [targetGrade, setTargetGrade] = useState<"A*" | "A" | "B" | "C" | "D" | "E">("A");
  const [dailyMinutes, setDailyMinutes] = useState<number>(150);
  const [selfConfidence, setSelfConfidence] = useState<Record<string, number>>({});
  const [diagIdx, setDiagIdx] = useState(0);
  const [diagAnswers, setDiagAnswers] = useState<Record<string, number>>({});

  const diagItems = useMemo(() => getDiagnosticItemsForTrack(qualification), [qualification]);
  const syllabusNodes = useMemo(
    () => getSyllabusForQualification(qualification).slice(0, 8),
    [qualification],
  );

  const saveFn = useServerFn(saveOnboardingAndDiagnostic);
  const submitMutation = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          experienceLevel,
          qualification,
          examSession: "june_2026",
          targetGrade,
          sprintTrack,
          dailyStudyMinutes: dailyMinutes,
          selfConfidenceByTopic: selfConfidence,
          diagnosticAnswers: Object.entries(diagAnswers).map(([itemId, selectedIndex]) => ({
            itemId,
            selectedIndex,
          })),
        },
      }),
    onSuccess: () => {
      toast.success("Your personalised Economics path is ready!");
      setStep(3);
    },
    onError: () => {
      toast.error("Could not save onboarding right now. Continuing to dashboard.");
      navigate({ to: "/dashboard" });
    },
  });

  const activeDiag = diagItems[diagIdx];
  const result = submitMutation.data;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <div className="mb-8 space-y-2 text-center">
        <Badge variant="secondary" className="gap-1 text-[11px]">
          <Zap className="h-3 w-3 text-emerald-600" />
          $0 AI Diagnostic · Cambridge 9708
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight">
          {step === 3 ? "Your Starting Profile" : "Build Your Personalised Path"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {step === 0 && "Tell us where you are starting from — no prior knowledge required."}
          {step === 1 && "Choose your exam target and realistic sprint pace."}
          {step === 2 && `Quick adaptive check (${diagIdx + 1}/${diagItems.length}) — self-confidence never counts as mastery.`}
          {step === 3 && "We mapped what you genuinely know vs where to begin."}
        </p>
      </div>

      {/* Step Indicator */}
      <div className="mb-8 flex justify-center gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 rounded-full transition-all",
              i === step ? "w-10 bg-primary" : i < step ? "w-6 bg-emerald-500" : "w-6 bg-muted",
            )}
          />
        ))}
      </div>

      <div className="rounded-2xl border border-border/70 bg-card p-6 sm:p-8 shadow-sm">
        {/* Step 0: Starting Level */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid gap-2.5">
              {EXPERIENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExperienceLevel(opt.id)}
                  className={cn(
                    "w-full rounded-xl border p-4 text-left transition-all",
                    experienceLevel === opt.id
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border/70 hover:border-primary/40",
                  )}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-between pt-4">
              <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/dashboard" })}>
                Skip for now
              </Button>
              <Button size="sm" className="gap-1.5" onClick={() => setStep(1)}>
                Next <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 1: Qualification & Sprint Track */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Qualification
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "as", label: "AS Only" },
                    { id: "a2", label: "A2 Only" },
                    { id: "full_a_level", label: "Full A-Level" },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQualification(q.id)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-semibold transition-all",
                      qualification === q.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/70 hover:bg-muted/40",
                    )}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sprint Track
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {SPRINT_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSprintTrack(s.id);
                      setDailyMinutes(s.id === "30_day" ? 180 : s.id === "60_day" ? 150 : 60);
                    }}
                    className={cn(
                      "rounded-xl border p-3.5 text-left transition-all",
                      sprintTrack === s.id
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border/70 hover:border-primary/40",
                    )}
                  >
                    <div className="text-xs font-semibold">{s.title}</div>
                    <div className="text-[11px] font-medium text-primary mt-0.5">{s.pace}</div>
                    <div className="text-[11px] text-muted-foreground mt-1">{s.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Target Grade
              </p>
              <div className="flex flex-wrap gap-2">
                {(["A*", "A", "B", "C", "D", "E"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTargetGrade(g)}
                    className={cn(
                      "h-9 w-12 rounded-xl border text-xs font-semibold transition-all",
                      targetGrade === g
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border/70 hover:bg-muted/40",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick self-confidence baseline */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Optional: Rate your current confidence (1–5)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {syllabusNodes.slice(0, 4).map((node) => (
                  <div
                    key={node.slug}
                    className="flex items-center justify-between rounded-xl border border-border/50 px-3 py-2 text-xs"
                  >
                    <span className="truncate mr-2">{node.shortTitle}</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            setSelfConfidence((prev) => ({ ...prev, [node.slug]: n }))
                          }
                          className={cn(
                            "h-6 w-6 rounded-md text-[11px] font-semibold",
                            selfConfidence[node.slug] === n
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between pt-3">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setStep(0)}>
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
              <Button size="sm" className="gap-1.5" onClick={() => setStep(2)}>
                Start Diagnostic <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Adaptive Diagnostic */}
        {step === 2 && activeDiag && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <Badge variant="outline" className="text-[11px] capitalize">
                Tests: {activeDiag.skillTested}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Question {diagIdx + 1} of {diagItems.length}
              </span>
            </div>
            <p className="text-base font-medium leading-relaxed">{activeDiag.prompt}</p>
            <div className="grid gap-2">
              {activeDiag.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setDiagAnswers((prev) => ({ ...prev, [activeDiag.id]: idx }));
                  }}
                  className={cn(
                    "w-full rounded-xl border px-4 py-3 text-left text-sm transition-all",
                    diagAnswers[activeDiag.id] === idx
                      ? "border-primary bg-primary/10 font-medium"
                      : "border-border/70 hover:border-primary/40",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => (diagIdx > 0 ? setDiagIdx((i) => i - 1) : setStep(1))}
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Back
              </Button>
              {diagIdx < diagItems.length - 1 ? (
                <Button
                  size="sm"
                  disabled={diagAnswers[activeDiag.id] === undefined}
                  onClick={() => setDiagIdx((i) => i + 1)}
                >
                  Next <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={submitMutation.isPending}
                  onClick={() => submitMutation.mutate()}
                >
                  {submitMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Generate My Profile
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Results */}
        {step === 3 && (
          <div className="space-y-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-4xl font-semibold tracking-tight">
                {result?.overallScore ?? 0}%
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Demonstrated baseline ({result?.correctCount ?? 0}/{result?.totalItems ?? diagItems.length} correct)
              </p>
            </div>

            {result?.skillScores && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-left">
                {Object.entries(result.skillScores).map(([skill, score]) => (
                  <div key={skill} className="rounded-xl border border-border/60 bg-muted/25 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      {skill}
                    </div>
                    <div className="text-lg font-semibold mt-0.5">{score}%</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
              <Button
                className="gap-1.5"
                onClick={() =>
                  navigate({
                    to: "/notes",
                    search: {
                      topic: result?.recommendedStartSlug || "as-basic-ideas",
                      mode: "beginner",
                    },
                  })
                }
              >
                <Target className="h-4 w-4" />
                Start Recommended First Lesson
              </Button>
              <Button variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
                Go to Dashboard
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
