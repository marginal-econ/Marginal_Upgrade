import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCw,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { RichAcademicRenderer } from "@/components/app/rich-academic-renderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  askContextualSubjectTutor,
  getSubjectDashboardData,
  recordCardReview,
  recordTopicProgress,
} from "@/lib/multi-subject.functions";
import { useSubject } from "@/lib/subjects/context";
import { getCurriculumForSubject, getTopicBySlug } from "@/lib/subjects/curriculum";
import { cn } from "@/lib/utils";

const learnSearchSchema = z
  .object({
    topic: z.string().optional().catch(undefined),
    ask: z.string().optional().catch(undefined),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/learn")({
  validateSearch: learnSearchSchema,
  head: () => ({
    meta: [{ title: "Learn — Marginal" }],
  }),
  component: LearnPage,
});

type LearnTab = "notes" | "flashcards" | "examples" | "tutor";

function LearnPage() {
  const search = Route.useSearch();
  const { subject, spec } = useSubject();
  const queryClient = useQueryClient();

  const curriculum = useMemo(() => getCurriculumForSubject(subject), [subject]);
  const [selectedTopicSlug, setSelectedTopicSlug] = useState<string>(
    () => search.topic || curriculum.topics[0]?.slug || "",
  );
  const [activeTab, setActiveTab] = useState<LearnTab>(() =>
    search.ask ? "tutor" : "notes",
  );

  // Sync topic when subject changes
  useEffect(() => {
    const valid = curriculum.topics.some((t) => t.slug === selectedTopicSlug);
    if (!valid) {
      setSelectedTopicSlug(curriculum.topics[0]?.slug || "");
    }
  }, [curriculum, selectedTopicSlug]);

  useEffect(() => {
    if (search.topic && curriculum.topics.some((t) => t.slug === search.topic)) {
      setSelectedTopicSlug(search.topic);
    }
  }, [search.topic, curriculum]);

  const activeTopic = useMemo(
    () => getTopicBySlug(subject, selectedTopicSlug) ?? curriculum.topics[0],
    [subject, selectedTopicSlug, curriculum],
  );

  const fetchDash = useServerFn(getSubjectDashboardData);
  const dashQuery = useQuery({
    queryKey: ["subject-dashboard", subject],
    queryFn: () => fetchDash({ data: { subject } }),
    staleTime: 30_000,
  });

  const markReadFn = useServerFn(recordTopicProgress);
  const markReadMutation = useMutation({
    mutationFn: (topicSlug: string) =>
      markReadFn({ data: { subject, topicSlug, notesRead: true } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
      toast.success("Topic marked as studied");
    },
  });

  // Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const reviewCardFn = useServerFn(recordCardReview);
  const reviewMutation = useMutation({
    mutationFn: (quality: 1 | 3 | 4 | 5) => {
      const card = activeTopic?.flashcards[cardIdx];
      if (!card || !activeTopic) throw new Error("No card");
      return reviewCardFn({
        data: { subject, topicSlug: activeTopic.slug, cardKey: card.key, quality },
      });
    },
    onSuccess: (next) => {
      setCardFlipped(false);
      setCardIdx((i) =>
        activeTopic && activeTopic.flashcards.length > 0
          ? (i + 1) % activeTopic.flashcards.length
          : 0,
      );
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
      toast.success(`Next review in ${next.intervalDays} day${next.intervalDays === 1 ? "" : "s"}`);
    },
  });

  useEffect(() => {
    setCardIdx(0);
    setCardFlipped(false);
  }, [activeTopic?.slug]);

  // Inline Contextual Tutor state
  const [tutorInput, setTutorInput] = useState(search.ask ?? "");
  const [chatHistory, setChatHistory] = useState<
    Array<{ role: "user" | "assistant"; content: string }>
  >([]);
  const askTutorFn = useServerFn(askContextualSubjectTutor);
  const tutorMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await askTutorFn({
        data: {
          subject,
          topicSlug: activeTopic?.slug,
          question: q,
          history: chatHistory.slice(-8),
        },
      });
      return { q, reply: res.reply };
    },
    onSuccess: ({ q, reply }) => {
      setChatHistory((prev) => [
        ...prev,
        { role: "user", content: q },
        { role: "assistant", content: reply },
      ]);
      setTutorInput("");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Tutor unavailable right now");
    },
  });

  const progressMap = dashQuery.data?.topicProgress ?? {};

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-8">
        {/* Left: Quiet Syllabus Tree */}
        <aside className="space-y-5">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              {spec.name} · {spec.code}
            </div>
            <h2 className="text-base font-semibold tracking-tight mt-0.5">Syllabus</h2>
          </div>

          <div className="space-y-4">
            {curriculum.units.map((unit) => {
              const unitTopics = curriculum.topics.filter((t) => t.unitSlug === unit.slug);
              if (unitTopics.length === 0) return null;
              return (
                <div key={unit.slug} className="space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground px-2">
                    {unit.code} · {unit.title}
                  </div>
                  <div className="space-y-0.5">
                    {unitTopics.map((topic) => {
                      const active = topic.slug === activeTopic?.slug;
                      const prog = progressMap[topic.slug];
                      return (
                        <button
                          key={topic.slug}
                          type="button"
                          onClick={() => setSelectedTopicSlug(topic.slug)}
                          className={cn(
                            "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer",
                            active
                              ? "bg-muted font-semibold text-foreground"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                          )}
                        >
                          <span className="truncate">
                            {topic.code} {topic.title}
                          </span>
                          {prog?.status === "mastered" ? (
                            <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                          ) : prog?.notesRead ? (
                            <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {subject === "economics" && (
            <div className="pt-4 border-t border-border/50 space-y-1.5 text-xs">
              <div className="text-[11px] font-medium text-muted-foreground px-2">
                Economics References
              </div>
              <Link
                to="/diagrams"
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40"
              >
                <span>69 Diagram Models</span>
                <ArrowRight className="size-3" />
              </Link>
              <Link
                to="/definitions"
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40"
              >
                <span>Full Definitions Hub</span>
                <ArrowRight className="size-3" />
              </Link>
            </div>
          )}
        </aside>

        {/* Right: Minimalist Content Canvas */}
        {activeTopic ? (
          <div className="max-w-3xl space-y-6">
            <div className="space-y-2 border-b border-border/50 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {activeTopic.level} · {activeTopic.code}
                  </Badge>
                  <span>{spec.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={markReadMutation.isPending}
                    onClick={() => markReadMutation.mutate(activeTopic.slug)}
                  >
                    {progressMap[activeTopic.slug]?.notesRead ? (
                      <>
                        <Check className="size-3.5 mr-1 text-emerald-500" />
                        Studied
                      </>
                    ) : (
                      "Mark Studied"
                    )}
                  </Button>
                  <Button asChild size="sm" className="h-7 text-xs">
                    <Link to="/practice" search={{ topic: activeTopic.slug } as any}>
                      Practice Topic →
                    </Link>
                  </Button>
                </div>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight">{activeTopic.title}</h1>
              <p className="text-sm text-muted-foreground">{activeTopic.summary}</p>
            </div>

            {/* Quiet 4-Tab Bar */}
            <div className="flex items-center gap-1 border-b border-border/50 pb-2">
              {(
                [
                  { id: "notes", label: "Core Notes", icon: BookOpen },
                  {
                    id: "flashcards",
                    label: `Flashcards (${activeTopic.flashcards.length})`,
                    icon: Layers,
                  },
                  {
                    id: "examples",
                    label: `Worked Examples (${activeTopic.workedExamples.length})`,
                    icon: CheckCircle2,
                  },
                  { id: "tutor", label: "Ask Tutor", icon: Sparkles },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                    activeTab === tab.id
                      ? "bg-muted text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <tab.icon className="size-3.5" />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab 1: Core Notes */}
            {activeTab === "notes" && (
              <div className="space-y-6">
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Syllabus Outcomes
                  </h3>
                  <ul className="space-y-1.5 text-sm text-foreground/90">
                    {activeTopic.learningOutcomes.map((out, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-muted-foreground mt-0.5">•</span>
                        <span>{out}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Core Concepts
                  </h3>
                  <div className="space-y-3 rounded-2xl border border-border/60 bg-card/40 p-5 text-sm leading-relaxed">
                    {activeTopic.coreNotes.map((note, idx) => (
                      <RichAcademicRenderer key={idx} content={note} />
                    ))}
                  </div>
                </section>

                {activeTopic.keyFormulasOrTerms.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Formulas & Definitions
                    </h3>
                    <div className="divide-y divide-border/50 rounded-xl border border-border/60">
                      {activeTopic.keyFormulasOrTerms.map((item) => (
                        <div
                          key={item.label}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-4 py-3 text-xs"
                        >
                          <span className="font-semibold text-foreground">{item.label}</span>
                          <span className="font-mono text-muted-foreground">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeTopic.commonTraps.length > 0 && (
                  <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="size-3.5" />
                      <span>Examiner Precision Traps</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-foreground/85 leading-relaxed">
                      {activeTopic.commonTraps.map((trap, i) => (
                        <li key={i}>• {trap}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {/* Tab 2: Active Recall Flashcards */}
            {activeTab === "flashcards" && (
              <div className="space-y-4">
                {activeTopic.flashcards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/70 p-8 text-center text-xs text-muted-foreground">
                    Flashcards for this topic are coming soon.
                  </div>
                ) : (
                  <>
                    <div
                      onClick={() => setCardFlipped((f) => !f)}
                      className="min-h-[220px] rounded-2xl border border-border/70 bg-card/60 p-6 flex flex-col justify-between cursor-pointer hover:border-foreground/30 transition-colors"
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span className="uppercase">{activeTopic.flashcards[cardIdx]?.kind}</span>
                        <span>
                          {cardIdx + 1} / {activeTopic.flashcards.length}
                        </span>
                      </div>
                      <div className="py-6 text-center space-y-3">
                        <div className="text-base font-medium text-foreground">
                          {cardFlipped
                            ? activeTopic.flashcards[cardIdx]?.back
                            : activeTopic.flashcards[cardIdx]?.front}
                        </div>
                        {cardFlipped && activeTopic.flashcards[cardIdx]?.examinerTip && (
                          <div className="text-xs text-muted-foreground pt-2 border-t border-border/40">
                            Tip: {activeTopic.flashcards[cardIdx]?.examinerTip}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                        <RotateCw className="size-3" />
                        <span>{cardFlipped ? "Rate recall below" : "Click card to reveal answer"}</span>
                      </div>
                    </div>

                    {cardFlipped && (
                      <div className="grid grid-cols-4 gap-2">
                        {(
                          [
                            { q: 1, label: "Again" },
                            { q: 3, label: "Hard" },
                            { q: 4, label: "Good" },
                            { q: 5, label: "Easy" },
                          ] as const
                        ).map((opt) => (
                          <Button
                            key={opt.q}
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={reviewMutation.isPending}
                            onClick={() => reviewMutation.mutate(opt.q)}
                            className="text-xs"
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Worked Examples */}
            {activeTab === "examples" && (
              <div className="space-y-5">
                {activeTopic.workedExamples.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/70 p-8 text-center text-xs text-muted-foreground">
                    No worked example seeded for this topic yet — try pasting a question into{" "}
                    <Link to="/grade" className="underline text-foreground">
                      Grade Studio
                    </Link>
                    .
                  </div>
                ) : (
                  activeTopic.workedExamples.map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-2xl border border-border/60 bg-card/40 p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium text-foreground">{ex.question}</p>
                        <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                          {ex.maxMarks} marks
                        </Badge>
                      </div>
                      <div className="space-y-3 border-l-2 border-border pl-4">
                        {ex.steps.map((st, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="text-xs font-mono font-semibold text-foreground">
                              {st.label}
                            </div>
                            <div className="text-sm text-foreground/90">
                              <RichAcademicRenderer content={st.content} />
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Examiner note: {st.examinerNote}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-foreground/90">
                        <strong>Takeaway:</strong> {ex.finalTakeaway}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 4: Contextual AI Tutor */}
            {activeTab === "tutor" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border/60 bg-card/40 p-4 space-y-3 min-h-[240px] max-h-[420px] overflow-y-auto">
                  {chatHistory.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-10">
                      Ask anything about <strong>{activeTopic.title}</strong> ({spec.name} {spec.code}).
                    </p>
                  ) : (
                    chatHistory.map((msg, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "rounded-xl px-3.5 py-2.5 text-sm",
                          msg.role === "user"
                            ? "bg-muted ml-10 text-foreground"
                            : "bg-background border border-border/60 mr-6",
                        )}
                      >
                        {msg.role === "assistant" ? (
                          <RichAcademicRenderer content={msg.content} />
                        ) : (
                          msg.content
                        )}
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!tutorInput.trim() || tutorMutation.isPending) return;
                    tutorMutation.mutate(tutorInput.trim());
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    placeholder={`Ask about ${activeTopic.title}...`}
                    className="flex-1 h-9 rounded-xl border border-border/70 bg-background px-3 text-sm focus:outline-none focus:border-foreground/40"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!tutorInput.trim() || tutorMutation.isPending}
                  >
                    {tutorMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                  </Button>
                </form>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
