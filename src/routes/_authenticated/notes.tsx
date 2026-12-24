import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  Lightbulb,
  Loader2,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { ConceptDrawer } from "@/components/learning/concept-drawer";
import { SyncedDiagramPlayer } from "@/components/learning/synced-diagram-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getCanonicalTopicNote,
  queueTopicStarterFlashcards,
  recordLearningEvidence,
} from "@/lib/learning/learning.functions";
import { SYLLABUS_GRAPH } from "@/lib/learning/syllabus-graph";
import type { NoteReadingMode } from "@/lib/learning/types";
import { cn } from "@/lib/utils";

const notesSearchSchema = z
  .object({
    topic: z.string().optional().catch("as-basic-ideas"),
    mode: z.enum(["beginner", "comprehensive", "revision", "exam"]).optional().catch("beginner"),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/notes")({
  validateSearch: notesSearchSchema,
  head: () => ({
    meta: [{ title: "Pristine Notes — Marginal" }],
  }),
  component: NotesStudioPage,
});

const MODE_OPTIONS: Array<{ id: NoteReadingMode; label: string; desc: string }> = [
  { id: "beginner", label: "Beginner", desc: "Zero jargon" },
  { id: "comprehensive", label: "Comprehensive", desc: "Full textbook" },
  { id: "revision", label: "Revision", desc: "Rapid recall" },
  { id: "exam", label: "Exam", desc: "A* technique" },
];

function NotesStudioPage() {
  const search = Route.useSearch();
  const [selectedTopic, setSelectedTopic] = useState<string>(
    search.topic || "as-basic-ideas",
  );
  const [mode, setMode] = useState<NoteReadingMode>(search.mode || "beginner");
  const [checkAnswers, setCheckAnswers] = useState<Record<string, number>>({});

  const fetchNote = useServerFn(getCanonicalTopicNote);
  const recordEvidence = useServerFn(recordLearningEvidence);
  const queueCards = useServerFn(queueTopicStarterFlashcards);

  const noteQuery = useQuery({
    queryKey: ["canonical-note", selectedTopic],
    queryFn: () => fetchNote({ data: { topicSlug: selectedTopic } }),
    staleTime: 5 * 60_000,
  });

  const evidenceMutation = useMutation({
    mutationFn: (payload: Parameters<typeof recordEvidence>[0]["data"]) =>
      recordEvidence({ data: payload }),
  });

  const queueCardsMutation = useMutation({
    mutationFn: () => queueCards({ data: { topicSlug: selectedTopic } }),
    onSuccess: (res) => {
      toast.success(
        res.added > 0
          ? `Added ${res.added} flashcards to your daily SM-2 queue`
          : "Flashcards are already queued for this topic",
      );
    },
  });

  const data = noteQuery.data;
  const note = data?.note;
  const node = data?.node;

  const selectTopic = (slug: string) => {
    setSelectedTopic(slug);
    setCheckAnswers({});
  };

  const asTopics = SYLLABUS_GRAPH.filter((t) => t.level === "AS");
  const a2Topics = SYLLABUS_GRAPH.filter((t) => t.level === "A2");

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1 text-[11px]">
              <Zap className="h-3 w-3 text-emerald-600" />
              $0 AI Cost · KB-Calibrated
            </Badge>
            <span className="text-xs text-muted-foreground">Cambridge 9708</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Pristine Notes Studio</h1>
        </div>
        <div className="flex items-center gap-2">
          <ConceptDrawer
            trigger={
              <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                <Compass className="h-3.5 w-3.5" />
                Instant Lookup
              </Button>
            }
          />
          {note && (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={queueCardsMutation.isPending}
              onClick={() => queueCardsMutation.mutate()}
            >
              {queueCardsMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              Queue Flashcards
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Syllabus Rail */}
        <aside className="lg:col-span-3 space-y-5">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              AS Level (Units 1–6)
            </p>
            <div className="space-y-1">
              {asTopics.map((t) => {
                const isPilot =
                  t.slug === "as-basic-ideas" ||
                  t.slug === "as-demand-supply" ||
                  t.slug === "as-elasticities";
                return (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => selectTopic(t.slug)}
                    className={cn(
                      "w-full rounded-xl px-3 py-2 text-left text-xs transition-colors flex items-center justify-between gap-2",
                      selectedTopic === t.slug
                        ? "bg-primary text-primary-foreground font-medium"
                        : "hover:bg-muted/60 text-foreground",
                    )}
                  >
                    <span className="truncate">
                      <span className="opacity-70 mr-1.5">{t.unitLabel}</span>
                      {t.shortTitle}
                    </span>
                    {isPilot && (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full shrink-0",
                          selectedTopic === t.slug ? "bg-primary-foreground" : "bg-emerald-500",
                        )}
                        title="Full gold-standard compiled note ready"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              A2 Level (Units 7–11)
            </p>
            <div className="space-y-1">
              {a2Topics.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  onClick={() => selectTopic(t.slug)}
                  className={cn(
                    "w-full rounded-xl px-3 py-2 text-left text-xs transition-colors flex items-center justify-between gap-2",
                    selectedTopic === t.slug
                      ? "bg-primary text-primary-foreground font-medium"
                      : "hover:bg-muted/60 text-muted-foreground",
                  )}
                >
                  <span className="truncate">
                    <span className="opacity-70 mr-1.5">{t.unitLabel}</span>
                    {t.shortTitle}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Reading Canvas */}
        <main className="lg:col-span-6 space-y-6">
          {noteQuery.isLoading ? (
            <div className="flex items-center justify-center rounded-2xl border border-border/60 py-24">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : note ? (
            <>
              {/* Title & 4 Instant Mode Switcher */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline">{node?.unitLabel ?? note.level}</Badge>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {note.estimatedMinutes} min read
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    10/10 Perfection Gate Verified
                  </span>
                </div>
                <h2 className="text-3xl font-semibold tracking-tight leading-tight">
                  {note.title}
                </h2>
                <p className="text-base leading-relaxed text-muted-foreground">{note.summary}</p>

                {/* Instant 0-token Mode Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-border/70 bg-muted/30 p-1.5">
                  {MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      className={cn(
                        "rounded-xl px-3 py-2 text-left transition-all",
                        mode === opt.id
                          ? "bg-background shadow-sm text-foreground ring-1 ring-border/70"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[10px] opacity-75">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* BEGINNER MODE */}
              {mode === "beginner" && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Lightbulb className="h-4 w-4" />
                      Start Here — The Human Story
                    </div>
                    <p className="text-sm leading-relaxed">{note.modes.beginner.humanStory}</p>
                    <p className="pt-2 text-sm font-medium border-t border-primary/15">
                      In one sentence: {note.modes.beginner.oneSentenceIdea}
                    </p>
                  </div>

                  {note.modes.beginner.sections.map((sec) => (
                    <article
                      key={sec.heading}
                      className="rounded-2xl border border-border/60 bg-card p-5 space-y-3"
                    >
                      <h3 className="text-lg font-semibold tracking-tight">{sec.heading}</h3>
                      <p className="text-sm leading-7 text-foreground/90">{sec.body}</p>
                      {sec.analogy && (
                        <p className="rounded-xl bg-muted/40 px-4 py-2.5 text-xs italic text-muted-foreground">
                          Analogy: {sec.analogy}
                        </p>
                      )}
                      {sec.workedNumbers && (
                        <div className="rounded-xl border border-border/70 bg-background p-4 space-y-2">
                          <p className="text-xs font-semibold">{sec.workedNumbers.label}</p>
                          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
                            {sec.workedNumbers.steps.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ul>
                          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 pt-1">
                            Takeaway: {sec.workedNumbers.takeaway}
                          </p>
                        </div>
                      )}
                      {(sec.mustSay || sec.avoidSaying) && (
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                          {sec.mustSay?.map((m) => (
                            <Badge key={m} className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-0">
                              ✓ Must say: “{m}”
                            </Badge>
                          ))}
                          {sec.avoidSaying?.map((a) => (
                            <Badge key={a} className="bg-rose-500/12 text-rose-700 dark:text-rose-300 border-0">
                              ✗ Avoid: “{a}”
                            </Badge>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}

                  <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 space-y-2">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      If You Only Remember 3 Things
                    </p>
                    <ul className="space-y-1.5 text-sm leading-relaxed list-disc pl-5">
                      {note.modes.beginner.rememberThree.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* COMPREHENSIVE MODE */}
              {mode === "comprehensive" && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-border/60 bg-muted/25 p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      Why This Topic Unlocks the Syllabus
                    </p>
                    <p className="text-sm leading-relaxed">{note.modes.comprehensive.whyItMatters}</p>
                  </div>

                  {note.modes.comprehensive.sections.map((sec) => (
                    <article
                      key={sec.heading}
                      className="rounded-2xl border border-border/60 bg-card p-5 space-y-2.5"
                    >
                      <h3 className="text-lg font-semibold tracking-tight">{sec.heading}</h3>
                      <p className="text-sm leading-7 text-foreground/90">{sec.body}</p>
                    </article>
                  ))}

                  {note.modes.comprehensive.chains.map((chain) => (
                    <div
                      key={chain.title}
                      className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-5 space-y-3"
                    >
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        AO2 Chain of Reasoning — {chain.title}
                      </p>
                      <div className="space-y-1.5">
                        {chain.steps.map((step, i) => (
                          <div key={step} className="flex items-start gap-2 text-xs">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 font-semibold text-indigo-700 dark:text-indigo-300">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </div>
                        ))}
                      </div>
                      <p className="rounded-xl border border-indigo-500/20 bg-background/80 p-3 text-xs leading-relaxed">
                        <span className="font-semibold">Exam sentence: </span>
                        {chain.examSentence}
                      </p>
                    </div>
                  ))}

                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4" />
                      Examiner-Reported Misconceptions
                    </div>
                    {note.modes.comprehensive.misconceptions.map((m) => (
                      <div key={m.myth} className="space-y-0.5 text-xs">
                        <p className="font-semibold text-rose-700 dark:text-rose-300">
                          Myth: {m.myth}
                        </p>
                        <p className="text-foreground/90">Reality: {m.reality}</p>
                        <p className="text-muted-foreground italic">{m.examinerNote}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* REVISION MODE */}
              {mode === "revision" && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-border/60 bg-card p-5 space-y-2.5">
                    <h3 className="text-sm font-semibold">Core Cheat Sheet</h3>
                    <ul className="space-y-1.5 text-sm list-disc pl-5 text-foreground/90">
                      {note.modes.revision.coreSummary.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  {note.modes.revision.keyFormulas.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {note.modes.revision.keyFormulas.map((f) => (
                        <div
                          key={f.label}
                          className="rounded-xl border border-border/60 bg-muted/25 p-3.5"
                        >
                          <div className="text-[11px] font-semibold text-muted-foreground">
                            {f.label}
                          </div>
                          <div className="mt-1 text-sm font-semibold">{f.formula}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-2xl border border-border/60 bg-card p-5 space-y-3">
                    <h3 className="text-sm font-semibold">Must-Know AO1 Definitions</h3>
                    {note.modes.revision.mustKnowDefinitions.map((d) => (
                      <div key={d.term} className="border-b border-border/40 pb-2.5 last:border-0 last:pb-0">
                        <p className="text-sm font-semibold">{d.term}</p>
                        <p className="text-xs text-foreground/90">{d.exact}</p>
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                          Trap: {d.trap}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* EXAM MODE */}
              {mode === "exam" && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-border/60 bg-card p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Target className="h-4 w-4" />
                      Weak vs Full-Mark Answer Comparison
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Question: {note.modes.exam.weakVsStrong.question}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3.5 space-y-1.5">
                        <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          Weak Response
                        </span>
                        <p className="text-xs leading-relaxed">
                          {note.modes.exam.weakVsStrong.weak}
                        </p>
                        <p className="text-[11px] text-muted-foreground italic">
                          {note.modes.exam.weakVsStrong.weakWhy}
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-1.5">
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          A* Cambridge Standard
                        </span>
                        <p className="text-xs leading-relaxed">
                          {note.modes.exam.weakVsStrong.strong}
                        </p>
                        <p className="text-[11px] text-muted-foreground italic">
                          {note.modes.exam.weakVsStrong.strongWhy}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-card p-5 space-y-3">
                    <h3 className="text-sm font-semibold">3-Level Application Ladder</h3>
                    {note.modes.exam.applicationPrompts.map((p) => (
                      <div
                        key={p.prompt}
                        className="rounded-xl border border-border/60 bg-muted/20 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {p.level}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">{p.context}</span>
                        </div>
                        <p className="text-xs font-semibold">{p.prompt}</p>
                        <p className="text-[11px] text-muted-foreground">Hint: {p.hint}</p>
                      </div>
                    ))}
                    <div className="pt-1">
                      <Button asChild size="sm" className="h-8 gap-1.5 text-xs">
                        <Link to="/grade">
                          Write & Mark Answer with V10 Grader
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Embedded Synced Interactive Diagram (Visible in ALL modes!) */}
              {note.syncedDiagram && (
                <SyncedDiagramPlayer
                  config={note.syncedDiagram}
                  onCheckComplete={(correct) => {
                    evidenceMutation.mutate({
                      topicSlug: note.topicSlug,
                      eventType: "diagram_check",
                      skillDimension: "diagram",
                      score: correct ? 1 : 0,
                      maxScore: 1,
                    });
                    toast[correct ? "success" : "info"](
                      correct
                        ? "Diagram mastery recorded (+15 XP)"
                        : "Review that shift step and retry!",
                    );
                  }}
                />
              )}

              {/* Instant Micro-Checks */}
              {note.microChecks.length > 0 && (
                <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">Verify Your Understanding</h3>
                  </div>
                  <div className="space-y-4">
                    {note.microChecks.map((mc, idx) => {
                      const chosen = checkAnswers[mc.id];
                      const revealed = chosen !== undefined;
                      return (
                        <div
                          key={mc.id}
                          className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {mc.kind}
                            </Badge>
                            <span className="text-xs font-medium text-muted-foreground">
                              Check {idx + 1}
                            </span>
                          </div>
                          <p className="text-sm font-medium">{mc.prompt}</p>
                          <div className="grid gap-1.5">
                            {mc.options.map((opt, oi) => {
                              const isCorrect = oi === mc.correctIndex;
                              const isPicked = chosen === oi;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={revealed}
                                  onClick={() => {
                                    setCheckAnswers((prev) => ({ ...prev, [mc.id]: oi }));
                                    evidenceMutation.mutate({
                                      topicSlug: note.topicSlug,
                                      eventType: "lesson_check",
                                      skillDimension: mc.skillDimension,
                                      score: isCorrect ? 1 : 0,
                                      maxScore: 1,
                                      sourceRefId: mc.id,
                                    });
                                  }}
                                  className={cn(
                                    "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                                    !revealed && "border-border hover:border-primary/50 hover:bg-background",
                                    revealed && isCorrect && "border-emerald-500 bg-emerald-500/10",
                                    revealed && isPicked && !isCorrect && "border-rose-500 bg-rose-500/10",
                                    revealed && !isPicked && !isCorrect && "opacity-60 border-border/50",
                                  )}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {revealed && (
                            <p className="text-xs leading-relaxed text-foreground/90 pt-1">
                              {mc.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-border/70 bg-card p-8 space-y-4">
              <Badge variant="secondary">{node?.unitLabel ?? "Cambridge 9708"}</Badge>
              <h2 className="text-2xl font-semibold">{node?.title ?? selectedTopic}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {node?.revisionTip}
              </p>
              <p className="rounded-xl bg-muted/40 p-4 text-xs text-muted-foreground">
                The full 4-mode canonical note for this unit is ready to be compiled once from your
                RAG knowledge base via <code className="font-mono">scripts/compile-economics-notes.ts</code>.
                In the meantime, all linked definitions, real-world examples, and interactive
                diagrams on the right are live right now at $0 AI cost.
              </p>
              <div className="flex flex-wrap gap-2">
                {node?.diagramPresets[0] && (
                  <Button asChild size="sm" className="h-8 text-xs gap-1.5">
                    <Link to="/diagram-lab" search={{ preset: node.diagramPresets[0] }}>
                      Open Interactive Diagram
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                  <Link to="/learn">Open AI Tutor & Drills</Link>
                </Button>
              </div>
            </div>
          )}
        </main>

        {/* Right Quick-Link Rail (Definitions + A* Examples + Citations) */}
        <aside className="lg:col-span-3 space-y-4">
          {/* Linked Definitions */}
          <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                Linked Definitions
              </span>
              <span className="text-[10px] text-muted-foreground">AO1 Vault</span>
            </div>
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {(data?.definitions ?? []).map((def) => (
                <div key={def.id} className="space-y-0.5 border-b border-border/40 pb-2 last:border-0">
                  <p className="text-xs font-semibold">{def.term}</p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {def.definition_text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Linked Real-World Examples */}
          {(data?.examples ?? []).length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-3">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Real-World A* Proof
              </span>
              <div className="space-y-3">
                {(data?.examples ?? []).map((ex) => (
                  <div key={ex.id} className="rounded-xl bg-muted/30 p-3 space-y-1.5">
                    <p className="text-xs font-semibold">{ex.title}</p>
                    <p className="text-[11px] text-muted-foreground">{ex.keyData}</p>
                    <p className="text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-200">
                      {ex.aStarIntegration}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grounded Citations */}
          {note && note.sourceCitations.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                KB Grounding Sources
              </p>
              <ul className="space-y-1 text-[11px] text-muted-foreground">
                {note.sourceCitations.map((c) => (
                  <li key={c.title}>• {c.title}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
