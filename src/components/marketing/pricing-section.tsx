import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";

import { CosmicAtmosphere } from "@/components/marketing/cosmic-atmosphere";
import { Reveal } from "@/components/marketing/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CurrencySelector } from "@/components/ui/currency-selector";
import { useCurrency } from "@/hooks/use-currency";
import { getPlatformPricing } from "@/lib/pricing.functions";
import {
  DEFAULT_PRICING_PLANS,
  FREE_STARTER_TIER,
  type PricingTierConfig,
} from "@/lib/pricing-plans";
import { cn } from "@/lib/utils";

export function MarketingPricingSection({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean | null;
}) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const { currency, setCurrency, format } = useCurrency();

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
    <section
      id="pricing"
      className="relative border-b-[1.5px] border-ink bg-background scroll-mt-20 overflow-hidden"
    >
      <CosmicAtmosphere variant="default" sparkles={true} density="medium" />
      <div className="relative z-10 mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16 py-16 md:py-20 space-y-10">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <Badge className="bg-primary/10 text-primary border border-primary/25 px-3 py-1 text-xs font-semibold">
                <Crown className="size-3.5 mr-1.5" /> Free Community Core + Marginal Pro
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                Start Free. Upgrade to{" "}
                <span className="text-primary">Marginal Pro</span> when you want the full examiner suite.
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Practice unlimited <strong>V10-Lite</strong> essay grading, <strong>220+ Paper 1 &amp; 3 MCQs</strong>, and <strong>Data Response</strong> free forever. Unlock <strong>V10-Frontier (9-Channel Grader)</strong>, <strong>Full Paper Simulator (90m Mock)</strong>, <strong>Live Examiner</strong>, <strong>Marginal Tutor Chatbot</strong>, and <strong>Diagram CAD Lab</strong> with Marginal Pro.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <CurrencySelector value={currency} onChange={setCurrency} />
              <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 transition-all cursor-pointer",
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
                    "rounded-full px-3.5 py-1.5 transition-all cursor-pointer flex items-center gap-1.5",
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
          </div>
        </Reveal>

        {/* Free Forever Strip */}
        <Reveal delay={60}>
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xs">
            <div className="space-y-2 max-w-3xl">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs font-bold">
                  Free Forever · {FREE_STARTER_TIER.name}
                </Badge>
                <span className="text-xs font-mono text-muted-foreground">No credit card required</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-foreground">
                {format(0)} / Forever Free Core Access
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Includes <strong>V10-Lite Essay Grader</strong> + <strong>Handwriting Vision OCR</strong>, <strong>220 Past Paper MCQs</strong> with auto-save resume, <strong>Data Response Studio</strong>, Sample Essay Generator, Definitions Hub &amp; Diagram Library.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <Button asChild variant="outline" className="font-semibold text-xs h-10 px-4">
                <Link to={isAuthenticated ? "/grade" : "/auth"}>
                  Start Free Now <ArrowRight className="ml-1.5 size-3.5" />
                </Link>
              </Button>
              <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs h-10 px-4">
                <Link to="/pricing">
                  <Crown className="mr-1.5 size-3.5" /> Compare All Plans
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>

        {/* Marginal Pro Paid Plans Grid (Strictly 3 Tiers) */}
        <div className="grid gap-5 md:grid-cols-3">
          {publicPaidPlans.map(([tierKey, plan]) => {
            const priceInr =
              billingCycle === "annual" ? plan.annualEquivalentMonthly : plan.monthlyPrice;
            const isPopular = tierKey === "pro";

            return (
              <Card
                key={tierKey}
                className={cn(
                  "flex flex-col justify-between border transition-all bg-card/90 backdrop-blur-xs",
                  isPopular
                    ? "border-primary shadow-xl ring-1 ring-primary/30"
                    : "border-border/80 hover:border-primary/40",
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
                        ₹{priceInr.toLocaleString("en-IN")} INR equivalent for UPI
                      </p>
                    )}
                    {billingCycle === "annual" && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        Billed {format(plan.annualPrice)} / year (Save {plan.savePct}%)
                      </p>
                    )}
                    <div className="pt-1.5 flex flex-wrap gap-2 text-[11px] font-mono text-muted-foreground">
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
                      <span>Full Marginal Pro suite: Full Paper Mock, Live Examiner, Tutor &amp; CAD Lab</span>
                    </li>
                    {plan.features.slice(0, 5).map((feat, idx) => (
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
                      Get {plan.name} <ArrowRight className="ml-1.5 size-3.5" />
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
              Sign in first, pay via <strong>Direct UPI (QR / GPay / PhonePe)</strong> or <strong>100% Voucher</strong>, and get unlocked right after admin verification.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/pricing" className="font-semibold text-foreground hover:text-primary transition-colors">
              Full plan breakdown
            </Link>
            <Link
              to="/payment"
              search={{ tier: "pro", cycle: billingCycle, role: "student" }}
              className="text-primary font-semibold hover:underline flex items-center gap-1"
            >
              Go to Payment Portal <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
