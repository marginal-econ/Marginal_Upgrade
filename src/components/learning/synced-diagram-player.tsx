import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Sparkles,
} from "lucide-react";

import { InteractiveDiagramCanvas } from "@/components/diagram-lab/interactive-diagram-canvas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculateMetrics } from "@/lib/diagram-lab/math";
import type { DiagramPreset, DiagramState } from "@/lib/diagram-lab/types";
import type { SyncedDiagramConfig } from "@/lib/learning/types";
import { cn } from "@/lib/utils";

export function createBaseDiagramState(
  preset: DiagramPreset,
  patch?: Partial<DiagramState>,
): DiagramState {
  return {
    preset,
    demandIntercept: 90,
    demandSlope: 0.8,
    demandShift: 0,
    supplyIntercept: 10,
    supplySlope: 0.8,
    supplyShift: 0,
    taxAmount: 0,
    subsidyAmount: 0,
    priceControl: null,
    worldPrice: 28,
    tariffAmount: 0,
    tradeMode: "tariff",
    externalityCost: 18,
    externalityMode: "neg_prod",
    ppcMaxX: 80,
    ppcMaxY: 80,
    ppcCurvature: 2.0,
    ppcGrowthX: 0,
    ppcGrowthY: 0,
    ppcPointT: 0.5,
    ppcEfficiency: 1,
    firmFixedCost: 22,
    marketPrice: 52,
    mcShift: 0,
    labourMode: "competitive",
    lrasMode: "classical",
    lrasOutput: 52,
    lrasShift: 0,
    nairu: 5,
    srpcShift: 0,
    unemploymentRate: 5,
    moneySupply: 45,
    moneySupplyShift: 0,
    giniExponent: 2.4,
    giniCompareExponent: 0,
    jCurveDip: 24,
    jCurveRecovery: 28,
    ...patch,
  };
}

interface SyncedDiagramPlayerProps {
  config: SyncedDiagramConfig;
  onCheckComplete?: (correct: boolean) => void;
  compact?: boolean;
}

export function SyncedDiagramPlayer({
  config,
  onCheckComplete,
  compact = false,
}: SyncedDiagramPlayerProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showDrawGuide, setShowDrawGuide] = useState(false);

  const activeStep = config.steps[stepIdx] ?? config.steps[0];

  const diagramState = useMemo(
    () =>
      createBaseDiagramState(config.preset, {
        ...config.initialState,
        ...activeStep?.statePatch,
      }),
    [config.preset, config.initialState, activeStep],
  );

  const metrics = useMemo(() => calculateMetrics(diagramState), [diagramState]);

  const goTo = (next: number) => {
    const clamped = Math.max(0, Math.min(config.steps.length - 1, next));
    setStepIdx(clamped);
    setSelectedOption(null);
  };

  return (
    <div className="rounded-2xl border border-border/70 bg-card overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5 bg-muted/25">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-[11px] font-medium">
              Synced Diagram
            </Badge>
            <h3 className="text-sm font-semibold tracking-tight">{config.title}</h3>
          </div>
          {!compact && (
            <p className="mt-0.5 text-xs text-muted-foreground">{config.subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1"
            onClick={() => setShowDrawGuide((v) => !v)}
          >
            <Eye className="h-3.5 w-3.5" />
            {showDrawGuide ? "Hide Exam Guide" : "How to Draw"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => goTo(0)}
            title="Restart walkthrough"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Body: Live Canvas + Stepper */}
      <div className={cn("grid gap-0", compact ? "grid-cols-1" : "lg:grid-cols-12")}>
        <div
          className={cn(
            "p-3 sm:p-4 bg-background/60 flex items-center justify-center",
            !compact && "lg:col-span-7 border-b lg:border-b-0 lg:border-r border-border/60",
          )}
        >
          <div className="w-full max-w-[540px]">
            <InteractiveDiagramCanvas state={diagramState} metrics={metrics} />
          </div>
        </div>

        <div className={cn("p-5 flex flex-col justify-between gap-4", !compact && "lg:col-span-5")}>
          <div className="space-y-4">
            {/* Step Pills */}
            <div className="flex flex-wrap gap-1.5">
              {config.steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goTo(idx)}
                  className={cn(
                    "h-6 min-w-6 rounded-full px-2 text-[11px] font-semibold transition-colors",
                    idx === stepIdx
                      ? "bg-primary text-primary-foreground"
                      : idx < stepIdx
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground hover:bg-muted/80",
                  )}
                >
                  {idx + 1}
                </button>
              ))}
            </div>

            {/* Active Step Text */}
            {activeStep && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                  <h4 className="text-sm font-semibold">{activeStep.title}</h4>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {activeStep.instruction}
                </p>
              </div>
            )}

            {/* Inline Diagram Check */}
            {activeStep?.checkQuestion && (
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-foreground">
                  Quick Diagram Check
                </p>
                <p className="text-xs text-muted-foreground">{activeStep.checkQuestion.prompt}</p>
                <div className="grid gap-1.5">
                  {activeStep.checkQuestion.options.map((opt, idx) => {
                    const picked = selectedOption === idx;
                    const isCorrect = idx === activeStep.checkQuestion!.correctIndex;
                    const revealed = selectedOption !== null;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={revealed}
                        onClick={() => {
                          setSelectedOption(idx);
                          onCheckComplete?.(isCorrect);
                        }}
                        className={cn(
                          "w-full rounded-lg border px-3 py-2 text-left text-xs transition-all",
                          !revealed && "border-border hover:border-primary/50 hover:bg-background",
                          revealed && isCorrect && "border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100",
                          revealed && picked && !isCorrect && "border-rose-500 bg-rose-500/10 text-rose-900 dark:text-rose-100",
                          revealed && !picked && !isCorrect && "opacity-60 border-border/50",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {selectedOption !== null && (
                  <p className="text-xs leading-relaxed text-foreground/90 pt-1">
                    {activeStep.checkQuestion.explanation}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Step Controls */}
          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={stepIdx === 0}
              onClick={() => goTo(stepIdx - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <span className="text-[11px] font-medium text-muted-foreground">
              Step {stepIdx + 1} of {config.steps.length}
            </span>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={stepIdx === config.steps.length - 1}
              onClick={() => goTo(stepIdx + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Expandable Exam Drawing Guide */}
      {showDrawGuide && (
        <div className="grid gap-4 border-t border-border/60 bg-muted/20 p-5 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              How to Draw It in 20 Seconds (Full Marks)
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
              {config.examDrawChecklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Common Examiner-Reported Diagram Errors
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
              {config.commonDiagramErrors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
