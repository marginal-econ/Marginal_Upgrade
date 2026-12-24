import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  PenLine,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { HandwritingUpload } from "@/components/app/handwriting-upload";
import {
  MarkSchemeScreenshots,
  type MarkSchemeImage,
} from "@/components/app/mark-scheme-screenshot";
import { RichAcademicRenderer } from "@/components/app/rich-academic-renderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { MultiSubjectGradingResult } from "@/lib/engines/multi-subject-grader.server";
import { gradeSubjectWork } from "@/lib/multi-subject.functions";
import { useSubject } from "@/lib/subjects/context";
import { cn } from "@/lib/utils";
export { extractDiagramReferences } from "@/lib/diagram-detection";

const gradeSearchSchema = z
  .object({
    q: z.string().trim().max(3000).optional().catch(undefined),
    marks: z.coerce.number().int().min(1).max(25).optional().catch(undefined),
    topic: z.string().optional().catch(undefined),
  })
  .passthrough()
  .catch({});

export const Route = createFileRoute("/_authenticated/grade")({
  validateSearch: gradeSearchSchema,
  head: () => ({
    meta: [{ title: "Grade — Marginal" }],
  }),
  component: UnifiedGradePage,
});

const MATH_SYMBOLS = ["^2", "sqrt()", "\\frac{}{}", "->", "Δ", "π", "∫", "±", "≤", "≥"];

function UnifiedGradePage() {
  const search = Route.useSearch();
  const { subject, spec } = useSubject();
  const queryClient = useQueryClient();

  const [modeId, setModeId] = useState<string>(spec.gradeModes[0]?.id ?? "essay");
  const activeMode = useMemo(
    () => spec.gradeModes.find((m) => m.id === modeId) ?? spec.gradeModes[0]!,
    [spec, modeId],
  );

  const [question, setQuestion] = useState(search.q ?? "");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [caseContext, setCaseContext] = useState("");
  const [maxMark, setMaxMark] = useState<number>(
    search.marks ?? activeMode.defaultMaxMarks,
  );
  const [msImages, setMsImages] = useState<MarkSchemeImage[]>([]);
  const [result, setResult] = useState<MultiSubjectGradingResult | null>(null);

  useEffect(() => {
    setModeId(spec.gradeModes[0]?.id ?? "essay");
    setMaxMark(search.marks ?? spec.gradeModes[0]?.defaultMaxMarks ?? 12);
    setResult(null);
  }, [spec, search.marks]);

  useEffect(() => {
    if (search.q) setQuestion(search.q);
  }, [search.q]);

  const gradeFn = useServerFn(gradeSubjectWork);
  const gradeMutation = useMutation({
    mutationFn: () =>
      gradeFn({
        data: {
          subject,
          topicSlug: search.topic,
          question: question.trim(),
          studentAnswer: studentAnswer.trim(),
          maxMark,
          caseContext: caseContext.trim() || undefined,
          markSchemeImageDataUrls:
            msImages.length > 0 ? msImages.map((m) => m.dataUrl) : undefined,
        },
      }),
    onSuccess: (res) => {
      setResult(res.result);
      queryClient.invalidateQueries({ queryKey: ["subject-dashboard", subject] });
      toast.success(`Graded: ${res.result.totalMark}/${res.result.maxMark}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not grade work");
    },
  });

  const insertSymbol = (sym: string) => {
    setStudentAnswer((prev) => (prev ? `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${sym}` : sym));
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            {spec.name} · {spec.code}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Grade Studio</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subject === "economics" && (
            <>
              <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                <Link to="/live-examiner">
                  Live Draft <ArrowUpRight className="size-3 ml-1" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                <Link to="/data-response">
                  Data Response <ArrowUpRight className="size-3 ml-1" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                <Link to="/full-paper">
                  Timed Paper <ArrowUpRight className="size-3 ml-1" />
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Mode & Quick Prompts */}
      <div className="space-y-3">
        {spec.gradeModes.length > 1 && (
          <div className="inline-flex items-center rounded-xl border border-border/60 bg-card/50 p-1">
            {spec.gradeModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setModeId(m.id);
                  setMaxMark(m.defaultMaxMarks);
                }}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                  modeId === m.id
                    ? "bg-muted text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {spec.quickPrompts.map((qp) => (
            <button
              key={qp.label}
              type="button"
              onClick={() => {
                setQuestion(qp.question);
                setMaxMark(qp.maxMarks);
              }}
              className="text-xs px-2.5 py-1 rounded-full border border-border/60 text-muted-foreground hover:text-foreground hover:border-border transition-colors cursor-pointer"
            >
              Load: {qp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Single-Column Grading Workspace */}
      <div className="space-y-5 rounded-2xl border border-border/70 bg-card/40 p-5 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Exam Question</label>
            <Textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
              placeholder={`Paste your ${spec.name} (${spec.code}) question...`}
              className="resize-none bg-background text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Max Marks</label>
            <select
              value={maxMark}
              onChange={(e) => setMaxMark(Number(e.target.value))}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm font-mono"
            >
              {activeMode.allowedMarks.map((m) => (
                <option key={m} value={m}>
                  {m} marks
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeMode.supportsCaseContext && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Case Study / Extract Context (optional, boosts AO2 verification)
            </label>
            <Textarea
              value={caseContext}
              onChange={(e) => setCaseContext(e.target.value)}
              rows={2}
              placeholder="Paste case figures, business type, or extract facts..."
              className="resize-none bg-background text-xs"
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-muted-foreground">
              Your Working / Answer
            </label>
            <HandwritingUpload
              onText={(text: string) =>
                setStudentAnswer((prev) => (prev ? `${prev}\n\n${text}` : text))
              }
            />
          </div>

          {activeMode.supportsMathPad && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {MATH_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insertSymbol(sym)}
                  className="px-2 py-0.5 rounded border border-border/60 bg-background text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {sym}
                </button>
              ))}
            </div>
          )}

          <Textarea
            value={studentAnswer}
            onChange={(e) => setStudentAnswer(e.target.value)}
            rows={10}
            placeholder={activeMode.placeholder}
            className="bg-background text-sm font-sans leading-relaxed"
          />
        </div>

        {activeMode.supportsMarkSchemeInput && (
          <MarkSchemeScreenshots
            images={msImages}
            onAdd={(img) => setMsImages((prev) => [...prev, img])}
            onRemove={(id) => setMsImages((prev) => prev.filter((m) => m.id !== id))}
          />
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/50">
          <span className="text-[11px] text-muted-foreground">
            {spec.engineKind === "symbolic_math"
              ? "Symbolic equivalence + M/A/B + ECF enabled"
              : spec.engineKind === "science_markpoint"
                ? "Atomic mark-point + Accept/Reject + equation check enabled"
                : "Multi-pass examiner + audit enabled"}
          </span>
          <Button
            type="button"
            disabled={
              gradeMutation.isPending ||
              question.trim().length < 8 ||
              studentAnswer.trim().length < 10
            }
            onClick={() => gradeMutation.mutate()}
          >
            {gradeMutation.isPending ? (
              <>
                <Loader2 className="size-4 mr-2 animate-spin" />
                Marking...
              </>
            ) : (
              <>
                <PenLine className="size-4 mr-2" />
                Grade Work
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Results Panel */}
      {result && (
        <div className="space-y-6 rounded-2xl border border-border/70 bg-card/60 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
            <div>
              <div className="text-xs font-mono text-muted-foreground">
                {spec.name} · {result.band}
              </div>
              <div className="text-3xl font-semibold tracking-tight mt-1 font-mono">
                {result.totalMark} / {result.maxMark}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  ({result.percentage}%)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 text-emerald-500" />
              <span>
                {result.audited ? "Audited" : "Graded"} · {Math.round(result.confidence * 100)}% conf.
              </span>
            </div>
          </div>

          {/* Deterministic Verification Banner */}
          <div className="rounded-xl border border-border/60 bg-background/70 px-4 py-3 text-xs text-muted-foreground">
            <strong className="text-foreground">Verification Audit:</strong>{" "}
            {result.deterministicAuditSummary}
          </div>

          {/* Criteria Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {result.criteriaBreakdown.map((c) => (
              <div
                key={c.key}
                className="rounded-xl border border-border/60 bg-background/60 p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold">{c.code}</span>
                  <span className="font-mono font-semibold">
                    {c.awarded}/{c.outOf}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-foreground">{c.name}</div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{c.comment}</p>
              </div>
            ))}
          </div>

          {/* Examiner Summary */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Examiner Verdict
            </h3>
            <p className="text-sm leading-relaxed text-foreground/90">{result.examinerSummary}</p>
          </div>

          {/* Mark-Point Annotations */}
          {result.markPoints.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Line-by-Line Mark Breakdown
              </h3>
              <div className="divide-y divide-border/50 rounded-xl border border-border/60 bg-background/60">
                {result.markPoints.map((mp, idx) => (
                  <div key={idx} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {mp.verdict === "credited" || mp.verdict === "ecf" ? (
                          <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="size-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="font-mono font-semibold">{mp.code}</span>
                        <span className="font-medium text-foreground">{mp.title}</span>
                        {mp.verdict === "ecf" && (
                          <Badge variant="outline" className="text-[10px]">
                            ECF
                          </Badge>
                        )}
                      </div>
                      <span className="font-mono text-muted-foreground">
                        {mp.awarded}/{mp.max}
                      </span>
                    </div>
                    {mp.quote && (
                      <blockquote className="border-l-2 border-border pl-2.5 text-muted-foreground italic">
                        “{mp.quote}”
                      </blockquote>
                    )}
                    <p className="text-foreground/85">{mp.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actionable Fixes */}
          {result.actionableFixes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                How to Gain the Missing Marks
              </h3>
              <ul className="space-y-1.5 text-xs text-foreground/90">
                {result.actionableFixes.map((fix, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Sparkles className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                    <span>{fix}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.modelUpgrade && (
            <div className="rounded-xl border border-border/60 bg-background/70 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-foreground">Full-Mark Model Upgrade</div>
              <div className="text-xs text-foreground/90">
                <RichAcademicRenderer content={result.modelUpgrade} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
