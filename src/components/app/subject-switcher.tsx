import { Check, ChevronDown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSubject } from "@/lib/subjects/context";
import { SUBJECT_ORDER, SUBJECT_REGISTRY } from "@/lib/subjects/registry";
import type { SubjectSlug } from "@/lib/subjects/types";
import { cn } from "@/lib/utils";

export function SubjectSwitcher({
  onChange,
  compact = false,
}: {
  onChange?: (slug: SubjectSlug) => void;
  compact?: boolean;
}) {
  const { subject, spec, setSubject } = useSubject();

  const handleSelect = (next: SubjectSlug) => {
    setSubject(next);
    onChange?.(next);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-medium text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0",
            compact && "px-2.5 py-1",
          )}
          title="Switch subject"
        >
          <span
            className="size-2 rounded-full shrink-0"
            style={{ backgroundColor: spec.accentHex }}
          />
          <span className="font-semibold tracking-tight">{spec.name}</span>
          {!compact && (
            <span className="hidden sm:inline font-mono text-[10px] text-muted-foreground">
              {spec.code}
            </span>
          )}
          <ChevronDown className="size-3 text-muted-foreground shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60 p-1.5 rounded-xl">
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">
          Select Subject
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-1" />
        {SUBJECT_ORDER.map((slug) => {
          const item = SUBJECT_REGISTRY[slug];
          const active = slug === subject;
          return (
            <DropdownMenuItem
              key={slug}
              onClick={() => handleSelect(slug)}
              className={cn(
                "flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs",
                active ? "bg-muted font-semibold" : "hover:bg-muted/60",
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.accentHex }}
                />
                <div className="min-w-0">
                  <div className="truncate text-foreground">{item.name}</div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    Cambridge {item.code}
                  </div>
                </div>
              </div>
              {active && <Check className="size-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
