import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AiComparisonSection } from "@/components/marketing/ai-comparison-section";
import { SiteFooter } from "@/components/marketing/footer";
import { ThemeToggle } from "@/components/marketing/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CurrencySelector } from "@/components/ui/currency-selector";
import { useCurrency } from "@/hooks/use-currency";
import { supabase } from "@/integrations/backend/client";
import { getPlatformPricing } from "@/lib/pricing.functions";
import { DEFAULT_PRICING_PLANS, FREE_STARTER_TIER, type PricingTierConfig } from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Free & Pro Plans — Marginal AI Economics (Cambridge 9708)" },
      {
        name: "description",
        content:
          "Compare Marginal Free Community Edition (V10-Lite Grader, 220 MCQ Past Papers, Data Response) and Marginal Pro (V10-Frontier 9-Channel Grader, Live Examiner, Full Paper Simulator, Chatbot, Diagram CAD Lab & OCR).",
      },
      { name: "robots", content: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" },
      { property: "og:site_name", content: "Marginal AI" },
      {
        property: "og:title",
        content: "Free & Marginal Pro Plans — Cambridge 9708 Economics",
      },
      {
        property: "og:description",
        content:
          "Start free with V10-Lite & 220 MCQ past papers, or unlock Marginal Pro with V10-Frontier, Live Examiner, Full Paper Simulator, and Chatbot.",
      },
      { property: "og:url", content: "https://marginal-econ.com/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://marginal-econ.com/pricing" }],
  }),
  component: PricingPage,
});

function PricingPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const { currency, setCurrency, format } = useCurrency();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setIsAuthenticated(Boolean(data.session));
    });
  }, []);

  const getPricingFn = useServerFn(getPlatformPricing);
  const pricingQuery = useQuery({
    queryKey: ["platform-pricing"],
    queryFn: () => getPricingFn(),
    staleTime: 30_000,
  });

  const publicPaidPlans = useMemo(() => {
    const raw = pricingQuery.data?.plans ?? DEFAULT_PRICING_PLANS;
    const preferredOrder = ["foundation", "pro", "elite"];
    const entries: Array<[string, PricingTierConfig]> = [];
    for (const key of preferredOrder) {
      const cfg = raw[key] ?? (DEFAULT_PRICING_PLANS as any)[key];
      if (cfg && cfg.isPublic !== false) {
        entries.push([key, cfg]);
      }
    }
    return entries.slice(0, 3);
  }, [pricingQuery.data]);

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      {/* ── Navigation Header ── */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 md:px-8 gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="group flex items-center gap-2.5">
              <img
                src="/marginal-m-icon-clean.png"
                alt="Marginal AI Cambridge Economics 9708 Pricing"
                className="size-8 object-contain transition-transform duration-300 group-hover:-rotate-6"
              />
              <span className="text-base font-bold tracking-tight text-foreground">Marginal</span>
            </Link>
            <Badge
              variant="outline"
              className="hidden sm:inline-flex border-border/80 text-[10.5px] font-semibold text-muted-foreground bg-muted/40"
            >
              Cambridge 9708 Economics
            </Badge>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-muted-foreground">
            <Link to="/" className="hover:text-foreground transition-colors">
              Home
            </Link>
            <Link to={isAuthenticated ? "/grade" : "/auth"} className="hover:text-foreground transition-colors">
              Free Practice
            </Link>
            <Link
              to={isAuthenticated ? "/full-paper" : "/payment"}
              className="text-primary hover:underline font-bold transition-colors flex items-center gap-1"
            >
              <Crown className="size-3.5" /> Marginal Pro
            </Link>
            <Link
              to="/teacher-auth"
              search={{ tab: "signin" }}
              className="flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:text-purple-500 transition-colors"
            >
              <GraduationCap className="size-3.5" />
              Teacher Portal
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <CurrencySelector value={currency} onChange={setCurrency} />
            <ThemeToggle className="size-8" />
            {isAuthenticated ? (
              <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold h-8 px-3.5 shadow-xs">
                <Link to="/dashboard">
                  Dashboard <ArrowRight className="ml-1.5 size-3.5" />
                </Link>
              </Button>
            ) : (
              <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold h-8 px-3.5 shadow-xs">
                <Link to="/auth">
                  Sign In <ArrowRight className="ml-1.5 size-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="py-12 space-y-14">
        {/* ── Hero Section ── */}
        <section className="mx-auto max-w-5xl px-4 text-center space-y-5">
          <Badge className="bg-primary/10 text-primary border border-primary/25 px-3.5 py-1 text-xs font-semibold">
            <Crown className="size-3.5 mr-1.5" /> Free Core + Dedicated Marginal Pro Suite
          </Badge>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-foreground">
            Start Free. Upgrade to{" "}
            <span className="text-primary">Marginal Pro</span> for A* Mastery.
          </h1>

          <p className="mx-auto max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
            Every account starts free with V10-Lite grading, Handwriting OCR, all 220 MCQ past papers, and Data Response. Upgrade inside the same workspace to unlock <strong>V10-Frontier (9-Channel Max Grader)</strong>, <strong>Full Paper Simulator</strong>, <strong>Live Examiner</strong>, <strong>Marginal Tutor Chatbot</strong>, <strong>Diagram CAD Lab</strong>, and <strong>Real-World Examples</strong>.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="flex items-center justify-center pt-2">
            <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={cn(
                  "rounded-full px-4 py-1.5 transition-all cursor-pointer",
                  billingCycle === "monthly"
                    ? "bg-background text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={cn(
                  "rounded-full px-4 py-1.5 transition-all cursor-pointer flex items-center gap-1.5",
                  billingCycle === "annual"
                    ? "bg-primary text-primary-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>Annual</span>
                <Badge className="bg-emerald-500 text-white text-[10px] px-1.5 py-0">Save 17%</Badge>
              </button>
            </div>
          </div>
        </section>

        {/* ── Free Tier vs Live Paid Tiers Grid ── */}
        <section className="mx-auto max-w-7xl px-4 space-y-6">
          {/* Free Tier Banner Card */}
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-3xl">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs font-bold">
                  Free Forever · {FREE_STARTER_TIER.name}
                </Badge>
                <span className="text-xs text-muted-foreground font-mono">Included with every account</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-foreground">
                {format(0)} / Forever Free Core Access
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Includes <strong>V10-Lite Essay Grader</strong> + <strong>Handwriting Vision OCR</strong>, <strong>220 Past Paper MCQs</strong> with instant scoring, <strong>Data Response Grader</strong>, Sample Essay Generator, and Cambridge Definitions &amp; Showcase.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <Button asChild variant="outline" className="font-semibold text-xs h-10 px-4">
                <Link to={isAuthenticated ? "/grade" : "/auth"}>
                  Continue Free <ArrowRight className="ml-1.5 size-3.5" />
                </Link>
              </Button>
              <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs h-10 px-4">
                <Link to={isAuthenticated ? "/full-paper" : "/payment"}>
                  <Crown className="mr-1.5 size-3.5" /> Open Pro Suite
                </Link>
              </Button>
            </div>
          </div>

          {/* Paid Plans Grid (Strictly 3 Tiers) */}
          <div className="grid gap-5 md:grid-cols-3">
            {publicPaidPlans.map(([tierKey, plan]) => {
              const priceInr = billingCycle === "annual" ? plan.annualEquivalentMonthly : plan.monthlyPrice;
              const isPopular = tierKey === "pro";
              return (
                <Card
                  key={tierKey}
                  className={cn(
                    "flex flex-col justify-between border transition-all",
                    isPopular
                      ? "border-primary shadow-lg ring-1 ring-primary/30 bg-card"
                      : "border-border/80 bg-card/70 hover:border-primary/40",
                  )}
                >
                  <CardContent className="p-6 space-y-5 flex-1 flex flex-col">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-lg text-foreground">{plan.name}</h3>
                        {plan.badge && (
                          <Badge
                            variant={isPopular ? "default" : "secondary"}
                            className="text-[10px] font-bold shrink-0"
                          >
                            {plan.badge}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{plan.tagline}</p>
                    </div>

                    <div className="space-y-1 border-y border-border/60 py-4">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-3xl font-extrabold tracking-tight text-foreground">
                          {format(priceInr)}
                        </span>
                        <span className="text-xs text-muted-foreground">/ month</span>
                      </div>
                      {currency !== "INR" && (
                        <p className="text-[10.5px] font-mono text-muted-foreground">
                          ₹{priceInr.toLocaleString("en-IN")} INR exact UPI billing
                        </p>
                      )}
                      {billingCycle === "annual" && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                          Billed {format(plan.annualPrice)} / year (Save {plan.savePct}%)
                        </p>
                      )}
                      <div className="pt-1 flex flex-wrap gap-2 text-[11px] font-mono text-muted-foreground">
                        <span className="rounded bg-muted px-2 py-0.5 font-semibold text-foreground">
                          {plan.essaysPerMonth} V10-Frontier Essays/mo
                        </span>
                        <span className="rounded bg-muted px-2 py-0.5 font-semibold text-foreground">
                          {plan.liveCredits} Live Examiner Credits
                        </span>
                      </div>
                    </div>

                    <ul className="space-y-2 text-xs text-muted-foreground flex-1">
                      <li className="flex items-start gap-2 text-foreground font-medium">
                        <Zap className="size-3.5 text-primary shrink-0 mt-0.5" />
                        <span>Unlocks V10-Frontier, Full Paper Simulator, Live Examiner &amp; Tutor right in-app</span>
                      </li>
                      {plan.features.slice(0, 6).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      asChild
                      size="lg"
                      className={cn(
                        "w-full font-bold text-xs h-10 mt-2",
                        isPopular
                          ? "bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
                          : "bg-foreground text-background hover:opacity-90",
                      )}
                    >
                      <Link
                        to="/payment"
                        search={{
                          tier: tierKey,
                          cycle: billingCycle,
                          role: "student",
                        }}
                      >
                        Choose {plan.name} <ArrowRight className="ml-1.5 size-3.5" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/30 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-500 shrink-0" />
              <span>
                Instant Direct UPI (QR / GPay / PhonePe) verification &amp; 100% access vouchers supported · Administrators retain free unlimited Pro access.
              </span>
            </div>
            <Link
              to="/payment"
              search={{ tier: "pro", cycle: billingCycle, role: "student" }}
              className="text-primary font-semibold hover:underline flex items-center gap-1"
            >
              Open Payment Portal <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </section>

        <AiComparisonSection />
      </main>

      <SiteFooter />
    </div>
  );
}
