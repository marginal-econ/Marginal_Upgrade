import { createFileRoute, Link, Outlet, redirect, isRedirect, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Megaphone, PauseCircle, Wrench, X } from "lucide-react";
import { useCallback, useState } from "react";

import { AppShell } from "@/components/app/app-shell";
import { OnboardingTutorial } from "@/components/app/onboarding-tutorial";
import { AuthenticatedPlatformTourHost } from "@/components/app/platform-tour-video";
import { PrivacyConsent } from "@/components/app/privacy-consent";
import { FeatureTutorialProvider } from "@/components/tutorials/tutorial-context";
import { FeatureTutorialDialog } from "@/components/tutorials/feature-tutorial-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/backend/client";
import { getMe } from "@/lib/account.functions";
import { getPublicPlatformControls, PLATFORM_FEATURES } from "@/lib/platform-controls";
import { TIER_LIMITS, type PlanTier } from "@/lib/usage-limits";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }],
  }),
  beforeLoad: async ({ location }) => {
    const blockedPrefixes = ["/live-examiner", "/chat", "/diagram-lab", "/examples"];
    if (blockedPrefixes.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))) {
      throw redirect({ to: "/dashboard" });
    }
    try {
      // Fast-path: read cached session from localStorage in 0ms without blocking route entry on a network call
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
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [privacyResolved, setPrivacyResolved] = useState(false);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);
  const handlePrivacyResolved = useCallback(() => setPrivacyResolved(true), []);
  const fetchMe = useServerFn(getMe);
  const fetchControls = useServerFn(getPublicPlatformControls);
  const { data } = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchMe(),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const controlsQuery = useQuery({
    queryKey: ["public-platform-controls"],
    queryFn: () => fetchControls(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!user) {
    return null;
  }

  // Derive instant attributes directly from authenticated user session metadata
  const userRole =
    (user.user_metadata as any)?.role === "teacher" ||
    (user.app_metadata as any)?.role === "teacher"
      ? "teacher"
      : "student";

  const rawTier = ((user.app_metadata as any)?.tier as PlanTier) || "free";
  const validTier = (TIER_LIMITS as any)[rawTier] ? rawTier : "free";
  const tierLimits = TIER_LIMITS[validTier as keyof typeof TIER_LIMITS];

  const userSub = data?.subscription ?? {
    tier: validTier,
    tierName: tierLimits.name,
    isPaid: validTier !== "free",
    isAdmin:
      user.id === "00296414-0221-4d5b-aa1c-04dc9366a218" ||
      user.email?.toLowerCase().trim() === "marginal.econ.ai@gmail.com",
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

  const resolvedName =
    data?.fullName ||
    (user.user_metadata as any)?.full_name ||
    (user.user_metadata as any)?.name ||
    (user.email ? user.email.split("@")[0] : null);

  const resolvedRole = data?.role ?? userRole;
  const initialOnboardingActive = Boolean(privacyResolved && data?.tutorialCompleted === false);
  const controls = controlsQuery.data;
  const isAdminUser = Boolean(userSub.isAdmin || data?.isAdmin);

  const announcement = controls?.announcement;
  const bannerKey = announcement
    ? `${announcement.updatedAt || ""}|${announcement.title}|${announcement.message}`
    : null;
  const showAnnouncement = Boolean(
    announcement?.enabled &&
      (announcement.title || announcement.message) &&
      bannerKey !== dismissedBannerKey,
  );

  // Maintenance mode gate for non-admin users
  const isMaintenanceLocked = Boolean(controls?.maintenance?.enabled && !isAdminUser);

  // Per-feature pause gate for non-admin users
  const pausedFeature = !isAdminUser && controls?.featureFlags
    ? PLATFORM_FEATURES.find(
        (f) =>
          f.id !== "ocr" &&
          f.routePrefix &&
          controls.featureFlags[f.id] === false &&
          (pathname === f.routePrefix ||
            pathname.startsWith(`${f.routePrefix}/`) ||
            (f.id === "mcq" && pathname.startsWith("/mcq-live"))),
      )
    : undefined;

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
        {showAnnouncement && announcement && (
          <div
            className={cn(
              "mx-4 mt-3 mb-1 rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-2xs",
              announcement.tone === "info" && "border-primary/40 bg-primary/10 text-foreground",
              announcement.tone === "success" &&
                "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200",
              announcement.tone === "warning" &&
                "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-200",
              announcement.tone === "urgent" &&
                "border-rose-500/50 bg-rose-500/15 text-rose-950 dark:text-rose-200",
            )}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Megaphone className="size-3.5 shrink-0" />
              {announcement.title && <span className="font-bold">{announcement.title}</span>}
              {announcement.title && announcement.message && <span className="opacity-50">·</span>}
              {announcement.message && <span className="opacity-95">{announcement.message}</span>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {announcement.ctaLabel && announcement.ctaHref && (
                <Link
                  to={announcement.ctaHref as any}
                  className="rounded-md bg-background/80 border border-border px-2.5 py-1 text-[11px] font-semibold hover:bg-background transition-colors"
                >
                  {announcement.ctaLabel} →
                </Link>
              )}
              <button
                type="button"
                onClick={() => setDismissedBannerKey(bannerKey)}
                aria-label="Dismiss announcement"
                className="rounded-md p-1 opacity-70 hover:opacity-100 hover:bg-background/40 transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {isMaintenanceLocked ? (
          <div className="mx-auto max-w-lg px-6 py-20 text-center space-y-4">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
              <Wrench className="size-7" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              {controls?.maintenance?.title || "Marginal is undergoing quick maintenance"}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {controls?.maintenance?.message ||
                "We are upgrading our Cambridge 9708 engines. Please check back in a few minutes."}
            </p>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              Check again
            </Button>
          </div>
        ) : pausedFeature ? (
          <div className="mx-auto max-w-lg px-6 py-20 text-center space-y-4">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500 border border-rose-500/30">
              <PauseCircle className="size-7" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              {pausedFeature.name} is temporarily paused
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              The platform administrator has temporarily paused this module for maintenance or updates. Your saved progress is safe.
            </p>
            <Button asChild size="sm">
              <Link to="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        ) : (
          <Outlet />
        )}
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
