import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Loader2,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getMe } from "@/lib/account.functions";
import { isMarginalAdmin } from "@/lib/auth-admin";
import { supabase } from "@/integrations/backend/client";

const PRO_HIGHLIGHTS = [
  "V10-Frontier 9-Channel Max Grader (220+ Past Paper Rubrics)",
  "Full Paper Simulator (90-Mark P1+P2 / P3+P4 Mock + Real PDF Inserts)",
  "Live Examiner Real-Time AI Paragraph Coaching",
  "Marginal Tutor Chatbot (Grounded Cambridge 9708 + Diagrams)",
  "19-Model Interactive Diagram CAD Lab & Drills",
  "Real-World Examples & 20/20 Evidence Bank",
];

/**
 * Wraps Pro-only workspaces inside the unified Combined app.
 * - Admin and any active Paid subscriber (`isPaid`) render `children` immediately.
 * - Free users stay signed in and inside the main AppShell, seeing an upgrade gate
 *   with one-click Checkout (`/payment`), Plan Comparison (`/pricing`),
 *   `Refresh Access`, and quick links back to Free core workspaces.
 */
export function ProFeatureGate({
  featureName,
  featureTag = "Marginal Pro Feature",
  description,
  children,
}: {
  featureName: string;
  featureTag?: string;
  description: string;
  children: ReactNode;
}) {
  const fetchMe = useServerFn(getMe);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchMe(),
    staleTime: 15_000,
    refetchOnMount: "always",
  });

  const sessionQuery = useQuery({
    queryKey: ["supabase-session-user"],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      return s?.session?.user ?? null;
    },
    staleTime: 60_000,
  });

  const sessionUser = sessionQuery.data;
  const isSessionAdmin = isMarginalAdmin({
    userId: sessionUser?.id,
    email: sessionUser?.email,
  });

  const hasProAccess = Boolean(data?.isAdmin || isSessionAdmin || data?.subscription?.isPaid);

  if (hasProAccess) {
    return <>{children}</>;
  }

  if (isLoading && !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-7 animate-spin text-primary" />
          <p className="text-xs font-medium text-muted-foreground">
            Checking your plan access for {featureName}...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <div className="rounded-3xl border border-primary/30 bg-card p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex items-start gap-4">
          <div className="size-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
            <Crown className="size-6" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold uppercase tracking-wider">
                {featureTag}
              </Badge>
              <Badge variant="outline" className="text-[10px] font-mono">
                Current Plan: {data?.subscription?.tierName ?? "Free Community Edition"}
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              Unlock {featureName} with Marginal Pro
            </h1>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{description}</p>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-4 space-y-2.5 text-xs">
          <p className="font-bold text-foreground flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-primary" />
            Everything Unlocked Instantly Upon Payment:
          </p>
          <div className="grid sm:grid-cols-2 gap-2 text-muted-foreground">
            {PRO_HIGHLIGHTS.map((item) => (
              <div key={item} className="flex items-start gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <Button
            asChild
            className="flex-1 h-11 text-xs sm:text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
          >
            <Link to="/payment" search={{ tier: "pro", cycle: "monthly" }}>
              Upgrade &amp; Pay (UPI / Voucher) <ArrowRight className="ml-1.5 size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 text-xs font-semibold">
            <Link to="/pricing">Compare Free vs Pro Plans</Link>
          </Button>
        </div>

        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Already paid? Refresh Access
          </button>

          <div className="flex items-center gap-3">
            <Link
              to="/grade"
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <PenLine className="size-3.5 text-emerald-500" /> Free V10-Lite Grader
            </Link>
            <Link
              to="/mcq-live"
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ShieldCheck className="size-3.5 text-emerald-500" /> Free MCQs &amp; Data Response
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
