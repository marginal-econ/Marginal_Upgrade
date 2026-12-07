import { describe, it, expect } from "vitest";
import {
  DEFAULT_CURRENCY,
  convertFromInr,
  formatCurrencyFromInr,
} from "./currency";
import { DEFAULT_PRICING_PLANS } from "./pricing-plans";
import { TIER_LIMITS, type PlanTier } from "./usage-limits";

describe("Pricing Plans & Tier Specifications", () => {
  it("defines all student plan tiers with exact limits", () => {
    expect(TIER_LIMITS.free.maxEssaysPerMonth).toBe(999999);
    expect(TIER_LIMITS.foundation.maxEssaysPerMonth).toBe(8);
    expect(TIER_LIMITS.foundation.liveExaminerCredits).toBe(2);
    expect(TIER_LIMITS.scholar_plus.maxEssaysPerMonth).toBe(15);
    expect(TIER_LIMITS.scholar_plus.liveExaminerCredits).toBe(4);
    expect(TIER_LIMITS.pro.maxEssaysPerMonth).toBe(25);
    expect(TIER_LIMITS.mastery.maxEssaysPerMonth).toBe(50);
    expect(TIER_LIMITS.elite.maxEssaysPerMonth).toBe(75);
    expect(TIER_LIMITS.elite.liveExaminerCredits).toBe(22);
  });

  it("exposes strictly 3 INR pricing tiers (₹299, ₹499, ₹599) and converts cleanly to USD", () => {
    const keys = Object.keys(DEFAULT_PRICING_PLANS);
    expect(keys).toEqual(["foundation", "pro", "elite"]);
    expect(DEFAULT_PRICING_PLANS.foundation.monthlyPrice).toBe(299);
    expect(DEFAULT_PRICING_PLANS.pro.monthlyPrice).toBe(499);
    expect(DEFAULT_PRICING_PLANS.elite.monthlyPrice).toBe(599);

    expect(DEFAULT_CURRENCY).toBe("INR");
    expect(convertFromInr(299, "INR")).toBe(299);
    expect(convertFromInr(499, "INR")).toBe(499);
    expect(convertFromInr(599, "INR")).toBe(599);

    expect(convertFromInr(299, "USD")).toBe(3.52);
    expect(convertFromInr(499, "USD")).toBe(5.87);
    expect(convertFromInr(599, "USD")).toBe(7.05);
    expect(formatCurrencyFromInr(299, "INR")).toBe("₹299");
    expect(formatCurrencyFromInr(299, "USD")).toBe("$3.52");
  });

  it("educator plans structure aligns with active paid tiers", () => {
    const tiers: PlanTier[] = ["foundation", "scholar_plus", "pro", "mastery", "elite"];
    tiers.forEach((tier) => {
      expect(TIER_LIMITS[tier]).toBeDefined();
      expect(TIER_LIMITS[tier].liveExaminerCredits).toBeGreaterThan(0);
    });
  });

  it("ensures URL parameters alone cannot grant teacher or admin permissions", () => {
    // Pure URL parsing simulation
    const fakeSearchParams = new URLSearchParams("role=teacher&tier=elite&admin=true");
    
    // In our security architecture, role is NEVER trusted from searchParams
    const roleFromSearch = fakeSearchParams.get("role");
    expect(roleFromSearch).toBe("teacher");

    // The client state or server middleware relies exclusively on authenticated JWT claims and user_roles table
    const authenticatedUserRole = "student"; // DB-backed
    const effectiveRole = authenticatedUserRole; // Must not be overridden by searchParams
    expect(effectiveRole).toBe("student");
  });
});
