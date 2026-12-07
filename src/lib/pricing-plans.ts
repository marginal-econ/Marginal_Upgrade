/**
 * Dynamic Pricing Plans configuration for Cambridge 9708 Economics.
 * Default tiers with prices, monthly essay quotas, live credits, and feature flags.
 */

export interface PlanRestrictions {
  // ── Segregation 1: AI Evaluation & Diagnostic Engine ──
  allowSentenceAnalysis?: boolean; // Sub-second AO1/AO2/AO3 sentence diagnostics & causal chains
  allowEvaluativeEngine?: boolean; // Level 4 & 5 Evaluative Refinement Engine (synoptic balance)
  allowArbitration: boolean; // Dual-Examiner Principal Consensus Arbitration
  allowDefinitionsDrills?: boolean; // Cambridge Definitions Hub & Vocabulary flashcard drills

  // ── Segregation 2: Exam Revision & Generation Studio ──
  allowHandwritingOcr: boolean; // Handwritten Essay OCR Photo Scanning (Camera/Upload)
  allowModelAnswers: boolean; // Perfect Model Answer Generator (20/20 Exemplars)
  allowDiagramStudio: boolean; // Interactive Cambridge Diagram Studio & Drills
  allowPdfExport?: boolean; // Downloadable Official Diagnostic PDF Reports

  // ── Segregation 3: Live Examiner Coaching & Classrooms ──
  allowLiveExaminer?: boolean; // Real-Time Live Examiner Voice & Timed Coaching Sessions
  allowClassrooms: boolean; // School Classrooms & Teacher Assignment Integration
  allowDirectExaminerSupport?: boolean; // Priority 1-on-1 pedagogical review desk

  // ── Segregation 4: Quotas, Speed & Infrastructure ──
  allowPriorityQueue: boolean; // Dedicated High-Speed Flash Acceleration Queue
  mcqAccessLevel: "full" | "topics_only" | "locked"; // Past Paper MCQ Exam Access Policy
  maxEssayWords: number; // 0 = unlimited
  dailyEssayLimit?: number; // 0 = unlimited
}

export interface PricingTierConfig {
  id?: string;
  name: string;
  tagline: string;
  currency?: "INR" | "USD";
  monthlyPrice: number;
  annualPrice: number;
  annualEquivalentMonthly: number;
  savePct: number;
  essaysPerMonth: number;
  liveCredits: number;
  hasExperimentalLabs: boolean;
  isPublic?: boolean; // false = hidden / unlisted / admin-only
  badge?: string;
  restrictions?: PlanRestrictions;
  features: string[];
}

export type PlatformPricingPlans = Record<string, PricingTierConfig>;

export const DEFAULT_RESTRICTIONS: PlanRestrictions = {
  // ── Segregation 1: AI Evaluation Engine ──
  allowSentenceAnalysis: true,
  allowEvaluativeEngine: false,
  allowArbitration: false,
  allowDefinitionsDrills: true,

  // ── Segregation 2: Revision Studio ──
  allowHandwritingOcr: false,
  allowModelAnswers: false,
  allowDiagramStudio: true,
  allowPdfExport: true,

  // ── Segregation 3: Live Coaching & Classrooms ──
  allowLiveExaminer: true,
  allowClassrooms: false,
  allowDirectExaminerSupport: false,

  // ── Segregation 4: Quotas & Infrastructure ──
  allowPriorityQueue: false,
  mcqAccessLevel: "full",
  maxEssayWords: 2000,
  dailyEssayLimit: 0,
};

export const DEFAULT_PRICING_PLANS: PlatformPricingPlans = {
  foundation: {
    id: "foundation",
    name: "Pro Starter",
    tagline: "Accessible entry point: ₹299/mo for V10-Frontier essays, Live Examiner & full Pro suite.",
    currency: "INR",
    monthlyPrice: 299,
    annualPrice: 2990,
    annualEquivalentMonthly: 249,
    savePct: 17,
    essaysPerMonth: 8,
    liveCredits: 2,
    hasExperimentalLabs: false,
    isPublic: true,
    badge: "Starter",
    restrictions: {
      allowSentenceAnalysis: true,
      allowEvaluativeEngine: true,
      allowArbitration: false,
      allowDefinitionsDrills: true,
      allowHandwritingOcr: true,
      allowModelAnswers: true,
      allowDiagramStudio: true,
      allowPdfExport: true,
      allowLiveExaminer: true,
      allowClassrooms: false,
      allowDirectExaminerSupport: false,
      allowPriorityQueue: false,
      mcqAccessLevel: "full",
      maxEssayWords: 2000,
      dailyEssayLimit: 0,
    },
    features: [
      "8 V10-Frontier (9-Channel Max) Essays / month",
      "2 Live Examiner Coaching Credits / month",
      "Marginal Tutor Chatbot & Diagram CAD Studio",
      "Real-World Examples & Past Paper Simulator",
      "Full AO1, AO2, AO3 Diagnostic Reports & PDF Export",
      "All Free Community Core features included",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro Accelerator",
    tagline: "Most popular for Cambridge 9708 candidates: ₹499/mo with 25 Frontier essays & arbitration.",
    currency: "INR",
    monthlyPrice: 499,
    annualPrice: 4990,
    annualEquivalentMonthly: 416,
    savePct: 17,
    essaysPerMonth: 25,
    liveCredits: 8,
    hasExperimentalLabs: false,
    isPublic: true,
    badge: "Most Popular",
    restrictions: {
      allowSentenceAnalysis: true,
      allowEvaluativeEngine: true,
      allowArbitration: true,
      allowDefinitionsDrills: true,
      allowHandwritingOcr: true,
      allowModelAnswers: true,
      allowDiagramStudio: true,
      allowPdfExport: true,
      allowLiveExaminer: true,
      allowClassrooms: true,
      allowDirectExaminerSupport: false,
      allowPriorityQueue: false,
      mcqAccessLevel: "full",
      maxEssayWords: 3000,
      dailyEssayLimit: 0,
    },
    features: [
      "25 V10-Frontier (9-Channel Max) Essays / month",
      "8 Live Examiner Credits / month (35m timed coaching)",
      "Full Paper Timed Mock Simulator (Paper 2 & 4)",
      "Dual-Model Principal Examiner Arbitration",
      "Marginal Tutor Chatbot, Diagram CAD & Real-World Examples",
      "All Pro Starter features included",
    ],
  },
  elite: {
    id: "elite",
    name: "Cambridge Elite",
    tagline: "All-inclusive A* mastery pass: ₹599/mo for 75 essays, 22 Live Examiner sessions & priority queue.",
    currency: "INR",
    monthlyPrice: 599,
    annualPrice: 5990,
    annualEquivalentMonthly: 499,
    savePct: 17,
    essaysPerMonth: 75,
    liveCredits: 22,
    hasExperimentalLabs: false,
    isPublic: true,
    badge: "All-Access Pass",
    restrictions: {
      allowSentenceAnalysis: true,
      allowEvaluativeEngine: true,
      allowArbitration: true,
      allowDefinitionsDrills: true,
      allowHandwritingOcr: true,
      allowModelAnswers: true,
      allowDiagramStudio: true,
      allowPdfExport: true,
      allowLiveExaminer: true,
      allowClassrooms: true,
      allowDirectExaminerSupport: true,
      allowPriorityQueue: true,
      mcqAccessLevel: "full",
      maxEssayWords: 0,
      dailyEssayLimit: 0,
    },
    features: [
      "75 V10-Frontier Graded Essays / month & Reworks",
      "22 Live Examiner Credits / month (45m Cambridge timing)",
      "Full Suite Unlock: Mock Simulator, Tutor Chatbot, CAD & OCR",
      "Level 4 & 5 Evaluative Refinement Engine",
      "Dedicated High-Speed Priority Grading Queue",
      "All Pro Accelerator features included",
    ],
  },
};

export const FREE_STARTER_TIER = {
  id: "free",
  name: "Free Community Edition",
  tagline: "Instant start: grade Cambridge 9708 essays with V10-Lite at zero cost.",
  price: "₹0",
  period: "Free Access",
  quota: "Unlimited V10-Lite Essays · 220 Past Paper MCQs",
  badge: "100% Free Access",
  features: [
    "Unlimited V10-Lite Cambridge Graded Essays + Handwriting OCR",
    "All 220 Cambridge Past Paper MCQs with Timers & Auto-Save Resume",
    "Data Response Studio, Sample Essays & Definitions Hub",
    "Full AO1, AO2, AO3 Diagnostic Reports & Diagram Library",
  ],
};
