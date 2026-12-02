import { createFileRoute, Link, Outlet, redirect, isRedirect, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CheckCircle2, Crown, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";

import { AppShell } from "@/components/app/app-shell";
import { OnboardingTutorial } from "@/components/app/onboarding-tutorial";
import { AuthenticatedPlatformTourHost } from "@/components/app/platform-tour-video";
import { PrivacyConsent } from "@/components/app/privacy-consent";
import { FeatureTutorialProvider } from "@/components/tutorials/tutorial-context";
import { FeatureTutorialDialog } from "@/components/tutorials/feature-tutorial-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/backend/client";
import { getMe } from "@/lib/account.functions";
import { FREE_PORTAL_URL, TIER_LIMITS, type PlanTier } from "@/lib/usage-limits";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }],
  }),
  beforeLoad: async ({ location }) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        return { user: sessionData.session.user };
      }

      const { data, error } = await Promise.race([
        supabase.auth.getUser(),
        new Promise<{ data: { user: null }; error: Error }>((resolve) =>
          setTimeout(
            () => resolve({ data: { user: null }, error: new Error("Auth timeout") }),
            4000,
          ),
        ),
      ]);
      if (error || !data.user) {
        throw redirect({
          to: "/auth",
          search: { redirect: location.pathname },
        });
      }
      return { user: data.user };
    } catch (err) {
      if (isRedirect(err)) throw err;
      throw redirect({
        to: "/auth",
        search: { redirect: location.pathname },
      });
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const context = Route.useRouteContext();
  const user = context?.user;
  const location = useLocation();
  const [privacyResolved, setPrivacyResolved] = useState(false);
  const handlePrivacyResolved = useCallback(() => setPrivacyResolved(true), []);
  const fetchMe = useServerFn(getMe);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchMe(),
    staleTime: 0,
    refetchOnMount: "always",
  });

  if (!user) {
    return null;
  }

  const userRole =
    (user.user_metadata as any)?.role === "teacher" ||
    (user.app_metadata as any)?.role === "teacher"
      ? "teacher"
      : "student";

  const rawTier = ((user.app_metadata as any)?.tier as PlanTier) || "free";
  const validTier = (TIER_LIMITS as any)[rawTier] ? rawTier : "free";
  const tierLimits = TIER_LIMITS[validTier as keyof typeof TIER_LIMITS];

  const isClaimedAdmin =
    user.id === "00296414-0221-4d5b-aa1c-04dc9366a218" ||
    user.email?.toLowerCase().trim() === "marginal.econ.ai@gmail.com";

  const userSub = data?.subscription ?? {
    tier: validTier,
    tierName: tierLimits.name,
    isPaid: validTier !== "free",
    isAdmin: isClaimedAdmin,
    essaysGradedCount: 0,
    essaysLimit:
      (tierLimits as any).maxEssaysPerMonth ?? (tierLimits as any).monthlyEssayLimit ?? 999999,
    essaysRemaining:
      (tierLimits as any).maxEssaysPerMonth ?? (tierLimits as any).monthlyEssayLimit ?? 999999,
    canGradeEssay: true,
    liveExaminerCredits: tierLimits.liveExaminerCredits,
    canUseLiveExaminer: tierLimits.liveExaminerCredits > 0,
    mcqFreeDaysRemaining: 30,
    canUseMCQ: true,
  };

  // Authoritative gate: Wait briefly for DB entitlement resolution for non-admins
  if (isLoading && !isClaimedAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-xs font-semibold text-muted-foreground">
            Verifying Marginal Pro subscription...
          </p>
        </div>
      </div>
    );
  }

  const hasProAccess = Boolean(data?.isAdmin || isClaimedAdmin || data?.subscription?.isPaid);

  if (!hasProAccess) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-xl w-full rounded-3xl border border-primary/30 bg-card p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
                <Crown className="size-6" />
              </div>
              <div>
                <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold uppercase tracking-wider">
                  Marginal Pro · Paid Access Required
                </Badge>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">
                  Unlock Marginal Pro
                </h1>
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Signed in as <strong className="text-foreground">{user.email}</strong> ({userSub.tierName}). This portal (<code className="font-mono text-primary">marginal-pro</code>) is reserved exclusively for active Paid members and administrators.
          </p>

          <div className="rounded-2xl border border-border/70 bg-muted/30 p-4 space-y-2.5 text-xs">
            <p className="font-bold text-foreground">Included with Marginal Pro Membership:</p>
            <div className="grid sm:grid-cols-2 gap-2 text-muted-foreground">
              {[
                "V10-Frontier 9-Channel Max Grader",
                "Full Paper Simulator (90-Mark Mock)",
                "Live Examiner Real-Time AI Coaching",
                "Marginal Tutor Chatbot (Grounded 9708)",
                "19-Model Interactive Diagram CAD Lab",
                "Real-World Examples & 20/20 Models",
                "Handwriting Vision OCR Scanner",
                "AO1/AO2/AO3 Mastery Heatmaps",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button asChild className="flex-1 h-11 text-xs sm:text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground">
              <Link to="/payment" search={{ tier: "pro", cycle: "monthly" }}>
                Pay via Direct UPI / Voucher <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 text-xs font-semibold">
              <Link to="/pricing">Compare Plans</Link>
            </Button>
          </div>

          <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Already paid? Refresh Access
            </button>
            <a
              href={`${FREE_PORTAL_URL}${location.pathname === "/live-examiner" || location.pathname === "/chat" ? "/grade" : "/grade"}`}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ShieldCheck className="size-3.5 text-emerald-500" /> Continue Free on app.marginal
            </a>
          </div>
        </div>
      </div>
    );
  }

  const resolvedName =
    data?.fullName ||
    (user.user_metadata as any)?.full_name ||
    (user.user_metadata as any)?.name ||
    (user.email ? user.email.split("@")[0] : null);

  const resolvedRole = data?.role ?? userRole;
  const initialOnboardingActive = Boolean(privacyResolved && data?.tutorialCompleted === false);

  return (
    <FeatureTutorialProvider canAutoTrigger={!initialOnboardingActive && privacyResolved}>
      <AppShell
        role={resolvedRole}
        name={resolvedName}
        school={data?.school || (user.user_metadata as any)?.school || null}
        avatarUrl={data?.avatarUrl || (user.user_metadata as any)?.avatar_url || null}
        bio={data?.bio}
        birthday={data?.birthday}
        userId={user.id}
        subscription={userSub}
      >
        <Outlet />
        <PrivacyConsent userId={user.id} onResolved={handlePrivacyResolved} />
        <OnboardingTutorial
          open={initialOnboardingActive}
          initialFullName={resolvedName || ""}
          initialSchool={data?.school || (user.user_metadata as any)?.school || ""}
          role={resolvedRole}
          onFinished={() => {}}
        />
        <FeatureTutorialDialog />
        <AuthenticatedPlatformTourHost
          userId={user.id}
          canAutoShow={Boolean(privacyResolved && data !== undefined && !initialOnboardingActive)}
        />
      </AppShell>
    </FeatureTutorialProvider>
  );
}
