import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Compass, Search, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CAMBRIDGE_CORE_DEFINITIONS } from "@/lib/cambridge-definitions";
import { ECONOMICS_EXAMPLES } from "@/lib/economics-examples";
import { SYLLABUS_GRAPH } from "@/lib/learning/syllabus-graph";

interface ConceptDrawerProps {
  initialQuery?: string;
  trigger?: React.ReactNode;
}

/**
 * Global Instant Concept Drawer ($0 AI cost).
 * Lets students look up any Cambridge 9708 definition, topic note, interactive diagram,
 * or A* real-world example at ANY moment from anywhere inside Marginal.
 */
export function ConceptDrawer({ initialQuery = "", trigger }: ConceptDrawerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);

  const normalized = query.trim().toLowerCase();

  const matchingTopics = useMemo(() => {
    if (!normalized) return SYLLABUS_GRAPH.slice(0, 6);
    return SYLLABUS_GRAPH.filter(
      (n) =>
        n.title.toLowerCase().includes(normalized) ||
        n.shortTitle.toLowerCase().includes(normalized) ||
        n.definitionTerms.some((t) => t.toLowerCase().includes(normalized)),
    ).slice(0, 6);
  }, [normalized]);

  const matchingDefinitions = useMemo(() => {
    if (!normalized) return CAMBRIDGE_CORE_DEFINITIONS.slice(0, 6);
    return CAMBRIDGE_CORE_DEFINITIONS.filter(
      (d) =>
        d.term.toLowerCase().includes(normalized) ||
        d.definition_text.toLowerCase().includes(normalized),
    ).slice(0, 8);
  }, [normalized]);

  const matchingExamples = useMemo(() => {
    if (!normalized) return ECONOMICS_EXAMPLES.slice(0, 3);
    return ECONOMICS_EXAMPLES.filter(
      (e) =>
        e.title.toLowerCase().includes(normalized) ||
        e.topic.toLowerCase().includes(normalized) ||
        e.keywords.some((k) => k.toLowerCase().includes(normalized)),
    ).slice(0, 3);
  }, [normalized]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <Compass className="h-3.5 w-3.5" />
            Instant Lookup
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="pb-4">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            Instant Concept Lookup
          </SheetTitle>
          <SheetDescription className="text-xs">
            Search definitions, notes, synced diagrams, and A* examples instantly — 0 AI tokens.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search e.g. opportunity cost, PED, tax, monopoly..."
              className="pl-9 h-9 text-sm"
            />
          </div>

          {/* Matching Topics */}
          {matchingTopics.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Notes & Synced Diagrams
              </p>
              <div className="grid gap-2">
                {matchingTopics.map((topic) => (
                  <Link
                    key={topic.slug}
                    to="/notes"
                    search={{ topic: topic.slug, mode: "beginner" }}
                    onClick={() => setOpen(false)}
                    className="group flex items-center justify-between rounded-xl border border-border/70 p-3 hover:border-primary/50 hover:bg-muted/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px]">
                          {topic.unitLabel}
                        </Badge>
                        <span className="truncate text-sm font-medium">{topic.shortTitle}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">
                        {topic.revisionTip}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0 ml-2" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Matching Definitions */}
          {matchingDefinitions.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Exact Cambridge 9708 Definitions
              </p>
              <div className="space-y-2">
                {matchingDefinitions.map((def) => (
                  <div
                    key={def.id}
                    className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{def.term}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        AO1
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {def.definition_text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Matching Real-World Examples */}
          {matchingExamples.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                A* Real-World Proof
              </p>
              <div className="space-y-2">
                {matchingExamples.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-border/60 bg-card p-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="text-xs font-semibold">{ex.title}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{ex.keyData}</p>
                    <p className="text-xs leading-relaxed text-foreground/90 bg-emerald-500/8 border border-emerald-500/20 rounded-lg p-2">
                      {ex.aStarIntegration}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
