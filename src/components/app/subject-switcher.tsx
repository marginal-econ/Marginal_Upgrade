import { cn } from "@/lib/utils";
import type { SubjectSlug } from "@/lib/subjects/types";

/**
 * Static Cambridge 9708 Economics indicator (multi-subject dropdown removed).
 */
export function SubjectSwitcher({
  compact = false,
}: {
  onChange?: (slug: SubjectSlug) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-medium text-foreground shrink-0",
        compact && "px-2.5 py-1",
      )}
      title="Cambridge International AS & A Level Economics (9708)"
    >
      <span className="size-2 rounded-full shrink-0 bg-emerald-500" />
      <span className="font-semibold tracking-tight">Economics</span>
      {!compact && (
        <span className="hidden sm:inline font-mono text-[10px] text-muted-foreground">
          9708
        </span>
      )}
    </div>
  );
}
