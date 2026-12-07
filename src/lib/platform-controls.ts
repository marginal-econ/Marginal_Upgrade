import { createServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/backend/auth-middleware";
import { isMarginalAdmin } from "@/lib/auth-admin";
import { ONLINE_WINDOW_SECONDS } from "@/lib/presence";

/* ============================================================================
 * CANONICAL PLATFORM FEATURE REGISTRY
 * ============================================================================ */

export type FeatureCategory = "core_exam" | "ai_tools" | "curriculum" | "community" | "teacher" | "detected";

export type PlatformFeatureMeta = {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  category: FeatureCategory;
  routePrefix: string;
  appSettingKey: string;
  aiPrefixes: string[];
};

export const PLATFORM_FEATURES: PlatformFeatureMeta[] = [
  {
    id: "grade",
    name: "Essay Grader",
    shortLabel: "Essay Grader",
    description: "Cambridge 9708 automated essay marking, AO1/AO2/AO3 breakdown & rubric audit.",
    category: "core_exam",
    routePrefix: "/grade",
    appSettingKey: "feature_grade",
    aiPrefixes: [
      "grade_essay",
      "essay_grade",
      "v5_",
      "v6_",
      "v9_",
      "v10_",
      "syllabus_guard",
      "LIVE_DRAFT_GRADE",
    ],
  },
  {
    id: "mcq",
    name: "MCQ Past Papers",
    shortLabel: "MCQ Papers",
    description: "Cambridge Paper 1 & 3 interactive past paper MCQs with AI explanations.",
    category: "core_exam",
    routePrefix: "/mcq",
    appSettingKey: "feature_mcq",
    aiPrefixes: ["mcq_explain", "mcq_"],
  },
  {
    id: "data_response",
    name: "Data Response Studio",
    shortLabel: "Data Response",
    description: "Section A case study extracts, multi-part questions, and strict mark scheme grading.",
    category: "core_exam",
    routePrefix: "/data-response",
    appSettingKey: "feature_data_response",
    aiPrefixes: ["data_response"],
  },
  {
    id: "live_examiner",
    name: "Live Examiner",
    shortLabel: "Live Examiner",
    description: "Real-time keystroke coaching, mark estimation, and paragraph-by-paragraph challenges.",
    category: "ai_tools",
    routePrefix: "/live-examiner",
    appSettingKey: "feature_live_examiner",
    aiPrefixes: ["live_examiner"],
  },
  {
    id: "full_paper",
    name: "Full Paper Simulator",
    shortLabel: "Full Paper",
    description: "Timed 90-mark Cambridge Paper 1+2 and Paper 3+4 mock simulator with Statement of Results.",
    category: "core_exam",
    routePrefix: "/full-paper",
    appSettingKey: "feature_full_paper",
    aiPrefixes: ["full_paper"],
  },
  {
    id: "chat",
    name: "Marginal Tutor Chatbot",
    shortLabel: "Marginal Tutor",
    description: "Grounded Cambridge 9708 AI tutor with diagrams, quizzes, and real-world evidence.",
    category: "ai_tools",
    routePrefix: "/chat",
    appSettingKey: "feature_chat",
    aiPrefixes: ["chat_", "grounded_chat"],
  },
  {
    id: "diagram_lab",
    name: "Diagram CAD Lab",
    shortLabel: "Diagram Lab",
    description: "Interactive 19-model Cambridge economics vector CAD studio.",
    category: "curriculum",
    routePrefix: "/diagram-lab",
    appSettingKey: "feature_diagram_lab",
    aiPrefixes: [],
  },
  {
    id: "examples",
    name: "Real-World Examples",
    shortLabel: "Examples",
    description: "Curated Cambridge 9708 AO2 & AO3 real-world case study evidence bank.",
    category: "curriculum",
    routePrefix: "/examples",
    appSettingKey: "feature_examples",
    aiPrefixes: [],
  },
  {
    id: "essay_generator",
    name: "Model Essay Generator",
    shortLabel: "Essay Generator",
    description: "Generates Level 4 / Level 5 exemplar Cambridge essays and exam questions.",
    category: "ai_tools",
    routePrefix: "/essay-generator",
    appSettingKey: "feature_essay_generator",
    aiPrefixes: ["essay_generate", "essay_question_generate"],
  },
  {
    id: "practice",
    name: "AO Skills Coach & Econ GPT",
    shortLabel: "AO Coach",
    description: "Targeted AO1/AO2/AO3 skill drills, AI tutor chat, and writing quality checks.",
    category: "ai_tools",
    routePrefix: "/practice",
    appSettingKey: "feature_practice",
    aiPrefixes: ["coach_", "econ_gpt", "check_writing_quality", "writing_check"],
  },
  {
    id: "ocr",
    name: "Handwriting OCR",
    shortLabel: "Handwriting OCR",
    description: "Multimodal vision extraction of handwritten student scripts and exam photos.",
    category: "ai_tools",
    routePrefix: "/grade",
    appSettingKey: "feature_ocr",
    aiPrefixes: ["transcribe_handwriting", "ocr_handwriting", "vision_chat"],
  },
  {
    id: "diagrams",
    name: "Diagram Studio",
    shortLabel: "Diagrams",
    description: "Interactive Cambridge economics graphs, custom diagrams, and vision diagram audit.",
    category: "curriculum",
    routePrefix: "/diagrams",
    appSettingKey: "feature_diagrams",
    aiPrefixes: ["describe_diagram", "autofill_diagram", "diagram_"],
  },
  {
    id: "definitions",
    name: "Definitions & Glossary",
    shortLabel: "Definitions",
    description: "Master Cambridge 9708 key terms, flashcards, and student contributions.",
    category: "curriculum",
    routePrefix: "/definitions",
    appSettingKey: "feature_definitions",
    aiPrefixes: [],
  },
  {
    id: "question_bank",
    name: "Question Bank",
    shortLabel: "Question Bank",
    description: "Searchable archive of Cambridge past paper essays and MCQs by syllabus topic.",
    category: "curriculum",
    routePrefix: "/question-bank",
    appSettingKey: "feature_question_bank",
    aiPrefixes: ["bank_extract"],
  },
  {
    id: "showcase",
    name: "Exemplar Showcase",
    shortLabel: "Showcase",
    description: "Curated top-scoring model essays with full examiner commentary.",
    category: "curriculum",
    routePrefix: "/showcase",
    appSettingKey: "feature_showcase",
    aiPrefixes: [],
  },
  {
    id: "classes",
    name: "Classrooms & Assignments",
    shortLabel: "Classrooms",
    description: "Teacher-led classes, announcements, essay assignments, and student submissions.",
    category: "community",
    routePrefix: "/classes",
    appSettingKey: "feature_classes",
    aiPrefixes: [],
  },
  {
    id: "quiz",
    name: "Live Multiplayer Quiz Arena",
    shortLabel: "Quiz Arena",
    description: "Real-time classroom MCQ quiz battles with PIN lobbies and leaderboards.",
    category: "community",
    routePrefix: "/quiz",
    appSettingKey: "feature_quiz",
    aiPrefixes: [],
  },
  {
    id: "examiner",
    name: "Teacher Examiner Desk",
    shortLabel: "Examiner Desk",
    description: "Institutional teacher marking sessions, script moderation, and benchmarks.",
    category: "teacher",
    routePrefix: "/examiner",
    appSettingKey: "feature_examiner",
    aiPrefixes: [],
  },
  {
    id: "knowledge",
    name: "Knowledge Base & RAG",
    shortLabel: "Knowledge RAG",
    description: "Vector-indexed syllabus documents, mark schemes, and semantic embeddings.",
    category: "teacher",
    routePrefix: "/knowledge",
    appSettingKey: "feature_knowledge",
    aiPrefixes: ["embedding"],
  },
];

export type AnnouncementTone = "info" | "success" | "warning" | "urgent";

export type PlatformAnnouncement = {
  enabled: boolean;
  title: string;
  message: string;
  tone: AnnouncementTone;
  ctaLabel: string;
  ctaHref: string;
  updatedAt?: string;
};

export type MaintenanceConfig = {
  enabled: boolean;
  title: string;
  message: string;
};

export type PlatformControlsState = {
  featureFlags: Record<string, boolean>;
  maintenance: MaintenanceConfig;
  announcement: PlatformAnnouncement;
  signupsPaused: boolean;
};

export const DEFAULT_ANNOUNCEMENT: PlatformAnnouncement = {
  enabled: false,
  title: "",
  message: "",
  tone: "info",
  ctaLabel: "",
  ctaHref: "",
};

export const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  title: "Marginal is undergoing quick maintenance",
  message:
    "We are upgrading our Cambridge 9708 grading engines. Your essays and progress are completely safe — check back in a few minutes.",
};

export function defaultFeatureFlags(): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  for (const f of PLATFORM_FEATURES) {
    flags[f.id] = true;
  }
  return flags;
}

const CONTROLS_SENTINEL_TERM = "__PLATFORM_CONTROLS_CONFIG__";
const IGNORED_SYSTEM_AI_FEATURES = new Set([
  "PAID_KEY_ALERT",
  "PAID_KEY_ALERT_DISMISSED",
  "USER_FEEDBACK",
  "DIRECT_MESSAGE",
  "AMBASSADOR_APPLICATION",
  "payment_activation",
  "admin_credit_grant",
]);

/* ============================================================================
 * INTERNAL HELPERS
 * ============================================================================ */

async function assertAdmin(context: { userId: string; email?: string; claims?: unknown }) {
  const isMarginal = isMarginalAdmin({
    userId: context.userId,
    claims: (context as any).claims,
    email: (context as any).email,
  });
  if (!isMarginal) {
    throw new Error("Admin access is restricted to Marginal Admin.");
  }
}

async function loadPlatformControlsServer(): Promise<PlatformControlsState> {
  const { supabaseAdmin } = await import("@/integrations/backend/client.server");
  const featureFlags = defaultFeatureFlags();
  let maintenance: MaintenanceConfig = { ...DEFAULT_MAINTENANCE };
  let announcement: PlatformAnnouncement = { ...DEFAULT_ANNOUNCEMENT };
  let signupsPaused = false;

  // 1. Load integer toggles from app_settings
  try {
    const { data: rows } = await supabaseAdmin
      .from("app_settings")
      .select("key, int_value");
    if (rows) {
      const map = new Map<string, number>();
      for (const r of rows as { key: string; int_value: number }[]) {
        map.set(r.key, r.int_value);
      }
      for (const f of PLATFORM_FEATURES) {
        if (map.has(f.appSettingKey)) {
          featureFlags[f.id] = map.get(f.appSettingKey) !== 0;
        }
      }
      if (map.has("maintenance_mode")) {
        maintenance.enabled = map.get("maintenance_mode") === 1;
      }
      if (map.has("signups_paused")) {
        signupsPaused = map.get("signups_paused") === 1;
      }
    }
  } catch (err) {
    console.warn("loadPlatformControlsServer app_settings fallback:", err);
  }

  // 2. Load rich JSON config (announcement + maintenance message) from definitions sentinel
  try {
    const { data: ext } = await supabaseAdmin
      .from("definitions")
      .select("definition_text, updated_at")
      .eq("term", CONTROLS_SENTINEL_TERM)
      .maybeSingle();
    if (ext?.definition_text) {
      const parsed = JSON.parse(ext.definition_text);
      if (parsed.announcement && typeof parsed.announcement === "object") {
        announcement = {
          ...DEFAULT_ANNOUNCEMENT,
          ...parsed.announcement,
          updatedAt: ext.updated_at ?? parsed.announcement.updatedAt,
        };
      }
      if (parsed.maintenance && typeof parsed.maintenance === "object") {
        maintenance = {
          ...maintenance,
          title: parsed.maintenance.title || maintenance.title,
          message: parsed.maintenance.message || maintenance.message,
        };
      }
    }
  } catch (err) {
    console.warn("loadPlatformControlsServer definitions fallback:", err);
  }

  return { featureFlags, maintenance, announcement, signupsPaused };
}

/* ============================================================================
 * PUBLIC (AUTHENTICATED) CONTROLS READER — USED BY APP SHELL FOR LIVE ENFORCEMENT
 * ============================================================================ */

export const getPublicPlatformControls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    return loadPlatformControlsServer();
  });

/* ============================================================================
 * ADMIN CONTROLS WRITER
 * ============================================================================ */

const updateControlsSchema = z.object({
  featureFlags: z.record(z.string(), z.boolean()).optional(),
  maintenance: z
    .object({
      enabled: z.boolean(),
      title: z.string().max(160).optional(),
      message: z.string().max(600).optional(),
    })
    .optional(),
  announcement: z
    .object({
      enabled: z.boolean(),
      title: z.string().max(160),
      message: z.string().max(600),
      tone: z.enum(["info", "success", "warning", "urgent"]),
      ctaLabel: z.string().max(60).optional(),
      ctaHref: z.string().max(240).optional(),
    })
    .optional(),
  signupsPaused: z.boolean().optional(),
});

export type UpdatePlatformControlsInput = z.infer<typeof updateControlsSchema>;

export const adminUpdatePlatformControls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateControlsSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/backend/client.server");
    const nowIso = new Date().toISOString();

    const upserts: { key: string; int_value: number; updated_at: string }[] = [];

    if (data.featureFlags) {
      for (const f of PLATFORM_FEATURES) {
        if (typeof data.featureFlags[f.id] === "boolean") {
          upserts.push({
            key: f.appSettingKey,
            int_value: data.featureFlags[f.id] ? 1 : 0,
            updated_at: nowIso,
          });
        }
      }
    }

    if (data.maintenance) {
      upserts.push({
        key: "maintenance_mode",
        int_value: data.maintenance.enabled ? 1 : 0,
        updated_at: nowIso,
      });
    }

    if (typeof data.signupsPaused === "boolean") {
      upserts.push({
        key: "signups_paused",
        int_value: data.signupsPaused ? 1 : 0,
        updated_at: nowIso,
      });
    }

    if (upserts.length > 0) {
      const { error } = await supabaseAdmin
        .from("app_settings")
        .upsert(upserts, { onConflict: "key" });
      if (error) throw new Error(`Failed saving app_settings: ${error.message}`);
    }

    if (data.announcement || data.maintenance) {
      const current = await loadPlatformControlsServer();
      const nextPayload = {
        announcement: data.announcement
          ? {
              enabled: data.announcement.enabled,
              title: data.announcement.title.trim(),
              message: data.announcement.message.trim(),
              tone: data.announcement.tone,
              ctaLabel: (data.announcement.ctaLabel ?? "").trim(),
              ctaHref: (data.announcement.ctaHref ?? "").trim(),
              updatedAt: nowIso,
            }
          : current.announcement,
        maintenance: data.maintenance
          ? {
              enabled: data.maintenance.enabled,
              title: (data.maintenance.title ?? current.maintenance.title).trim(),
              message: (data.maintenance.message ?? current.maintenance.message).trim(),
            }
          : current.maintenance,
      };

      const { error } = await supabaseAdmin.from("definitions").upsert(
        {
          term: CONTROLS_SENTINEL_TERM,
          definition_text: JSON.stringify(nextPayload),
          syllabus_section: "platform_controls",
          importance: "low",
          updated_at: nowIso,
        } as never,
        { onConflict: "term" },
      );
      if (error) throw new Error(`Failed saving platform controls config: ${error.message}`);
    }

    return loadPlatformControlsServer();
  });

/* ============================================================================
 * POWERFUL ADMIN USER ACTIONS (SUSPEND / UNSUSPEND)
 * ============================================================================ */

export const adminSetUserSuspension = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        suspended: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (isMarginalAdmin({ userId: data.userId })) {
      throw new Error("Cannot suspend the Marginal Admin account.");
    }
    const { supabaseAdmin } = await import("@/integrations/backend/client.server");
    const { data: updated, error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.suspended ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    return {
      ok: true,
      userId: data.userId,
      suspended: data.suspended,
      bannedUntil: (updated?.user as any)?.banned_until ?? null,
    };
  });

/* ============================================================================
 * GROWTH (NEW USERS PER DAY) & ALL-FEATURE DETECTION TELEMETRY
 * ============================================================================ */

export type DailySignupUser = {
  id: string;
  fullName: string;
  email: string | null;
  school: string | null;
  role: "student" | "teacher" | "admin";
  createdAt: string;
  activated: boolean;
  banned: boolean;
};

export type DailyGrowthPoint = {
  date: string; // YYYY-MM-DD (UTC)
  label: string; // e.g. "Dec 02"
  newUsers: number;
  newStudents: number;
  newTeachers: number;
  cumulativeUsers: number;
  essays: number;
  mcqs: number;
  liveSessions: number;
  aiCalls: number;
  activeUsers: number;
  users: DailySignupUser[];
};

export type DetectedFeatureTelemetry = {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  category: FeatureCategory;
  routePrefix: string;
  isControllable: boolean;
  enabled: boolean;
  totalEvents: number;
  events24h: number;
  events7d: number;
  uniqueUsers: number;
  adoptionPct: number;
  onlineNow: number;
  aiCalls: number;
  aiOkCalls: number;
  aiFailedCalls: number;
  aiSuccessRate: number;
  totalTokens: number;
  estCostInr: number;
  avgLatencyMs: number;
  lastUsedAt: string | null;
  status: "active" | "idle" | "disabled";
  autoDetected?: boolean;
};

export type GrowthAndFeatureTelemetryResponse = {
  generatedAt: string;
  growthSummary: {
    totalUsers: number;
    totalStudents: number;
    totalTeachers: number;
    suspendedUsers: number;
    newToday: number;
    newYesterday: number;
    dayOverDayPct: number | null;
    newLast7d: number;
    newLast30d: number;
    avgPerDay7d: number;
    avgPerDay30d: number;
    peakDay: { date: string; label: string; count: number } | null;
    activatedUsers: number;
    activationRatePct: number;
    onlineNow: number;
  };
  dailySeries: DailyGrowthPoint[];
  features: DetectedFeatureTelemetry[];
  controls: PlatformControlsState;
  detectedFeatureCount: number;
  activeFeatureCount: number;
};

function toDayKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return dt.toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "UTC" });
}

function estimateCostInr(model: string, promptTokens: number, completionTokens: number): number {
  const m = (model || "").toLowerCase();
  let inRate = 0.15 / 1_000_000;
  let outRate = 0.60 / 1_000_000;
  if (m.includes("pro") || m.includes("sonnet") || m.includes("opus")) {
    inRate = 1.25 / 1_000_000;
    outRate = 5.00 / 1_000_000;
  }
  return (promptTokens * inRate + completionTokens * outRate) * 86.5;
}

export const adminGetGrowthAndFeatureTelemetry = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GrowthAndFeatureTelemetryResponse> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/backend/client.server");

    // 1. Load all auth users (paginated)
    const authUsers: User[] = [];
    try {
      for (let page = 1; ; page += 1) {
        const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error || !data?.users) break;
        authUsers.push(...data.users);
        if (data.users.length < 1000) break;
      }
    } catch (err) {
      console.warn("Telemetry listUsers warning:", err);
    }

    // Helper for safe table fetch (up to 5000 rows for accurate telemetry without blowing memory)
    const safeSelect = async <T = any>(
      table: string,
      columns: string,
      opts?: { limit?: number; orderBy?: string },
    ): Promise<T[]> => {
      try {
        let q = supabaseAdmin.from(table as never).select(columns);
        if (opts?.orderBy) {
          q = q.order(opts.orderBy, { ascending: false });
        }
        if (opts?.limit) {
          q = q.limit(opts.limit);
        }
        const { data, error } = await q;
        if (error) return [];
        return (data ?? []) as T[];
      } catch {
        return [];
      }
    };

    const safeCount = async (table: string): Promise<number> => {
      try {
        const { count, error } = await supabaseAdmin
          .from(table as never)
          .select("*", { count: "exact", head: true });
        if (error) return 0;
        return count ?? 0;
      } catch {
        return 0;
      }
    };

    // 2. Fetch all feature tables + controls in parallel
    const [
      controls,
      profiles,
      roles,
      presenceRows,
      essaysRows,
      mcqAttemptsRows,
      mcqPdfRows,
      liveSessionsRows,
      aiUsageRows,
      diagramsRows,
      defSubmissionsRows,
      classroomsRows,
      classroomMembersRows,
      classroomSubmissionsRows,
      examinerSessionsRows,
      examinerScriptsRows,
      knowledgeDocsCount,
      bankMcqCount,
      bankEssayCount,
      definitionsCount,
    ] = await Promise.all([
      loadPlatformControlsServer(),
      safeSelect<{ id: string; full_name: string | null; school: string | null; created_at: string }>(
        "profiles",
        "id, full_name, school, created_at",
        { limit: 5000 },
      ),
      safeSelect<{ user_id: string; role: string }>("user_roles", "user_id, role", { limit: 5000 }),
      safeSelect<{ user_id: string; current_path: string | null; last_seen_at: string }>(
        "user_presence",
        "user_id, current_path, last_seen_at",
        { limit: 2000 },
      ),
      safeSelect<{ id: string; user_id: string; created_at: string }>(
        "essays",
        "id, user_id, created_at",
        { limit: 5000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; user_id: string; created_at: string }>(
        "mcq_attempts",
        "id, user_id, created_at",
        { limit: 5000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; user_id: string; created_at: string }>(
        "mcq_pdf_attempts",
        "id, user_id, created_at",
        { limit: 5000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; user_id: string; created_at: string }>(
        "live_examiner_sessions",
        "id, user_id, created_at",
        { limit: 5000, orderBy: "created_at" },
      ),
      safeSelect<{
        id: string;
        user_id: string | null;
        feature: string | null;
        model: string | null;
        prompt_tokens: number | null;
        completion_tokens: number | null;
        ok: boolean | null;
        latency_ms: number | null;
        created_at: string;
      }>(
        "ai_usage_log",
        "id, user_id, feature, model, prompt_tokens, completion_tokens, ok, latency_ms, created_at",
        { limit: 5000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; user_id?: string | null; created_at: string }>(
        "custom_diagrams",
        "id, created_at",
        { limit: 2000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; user_id: string | null; created_at: string }>(
        "definition_submissions",
        "id, user_id, created_at",
        { limit: 2000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; teacher_id: string | null; created_at: string }>(
        "classrooms",
        "id, teacher_id, created_at",
        { limit: 2000, orderBy: "created_at" },
      ),
      safeSelect<{ classroom_id: string; student_id: string; joined_at?: string; created_at?: string }>(
        "classroom_members",
        "classroom_id, student_id",
        { limit: 5000 },
      ),
      safeSelect<{ id: string; student_id: string; created_at: string }>(
        "classroom_submissions",
        "id, student_id, created_at",
        { limit: 3000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; created_by?: string | null; created_at: string }>(
        "examiner_marking_sessions",
        "id, created_at",
        { limit: 2000, orderBy: "created_at" },
      ),
      safeSelect<{ id: string; created_at: string }>(
        "examiner_candidate_scripts",
        "id, created_at",
        { limit: 2000, orderBy: "created_at" },
      ),
      safeCount("knowledge_documents"),
      safeCount("bank_mcq_questions"),
      safeCount("bank_essay_questions"),
      safeCount("definitions"),
    ]);

    const nowMs = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const cutoff24h = nowMs - DAY_MS;
    const cutoff7d = nowMs - 7 * DAY_MS;
    const cutoff30d = nowMs - 30 * DAY_MS;
    const onlineCutoff = nowMs - ONLINE_WINDOW_SECONDS * 1000;

    // Build role + profile lookup
    const roleMap = new Map<string, string[]>();
    for (const r of roles) {
      roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role]);
    }
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    // Build activated user set (any essay, mcq, live session, classroom submission, or AI call)
    const activatedUserIds = new Set<string>();
    for (const r of essaysRows) if (r.user_id) activatedUserIds.add(r.user_id);
    for (const r of mcqAttemptsRows) if (r.user_id) activatedUserIds.add(r.user_id);
    for (const r of mcqPdfRows) if (r.user_id) activatedUserIds.add(r.user_id);
    for (const r of liveSessionsRows) if (r.user_id) activatedUserIds.add(r.user_id);
    for (const r of classroomSubmissionsRows) if (r.student_id) activatedUserIds.add(r.student_id);
    for (const r of aiUsageRows) {
      if (r.user_id && r.feature && !IGNORED_SYSTEM_AI_FEATURES.has(r.feature)) {
        activatedUserIds.add(r.user_id);
      }
    }

    // Build normalized user list
    const allUsersMap = new Map<string, DailySignupUser>();
    let suspendedUsers = 0;

    for (const u of authUsers) {
      const prof = profileMap.get(u.id);
      const rList = roleMap.get(u.id) ?? [];
      const isAdmin = isMarginalAdmin({ userId: u.id, email: u.email, claims: u.user_metadata });
      const role: "student" | "teacher" | "admin" = isAdmin
        ? "admin"
        : rList.includes("teacher")
          ? "teacher"
          : "student";
      const bannedUntil = (u as any).banned_until ? new Date((u as any).banned_until).getTime() : 0;
      const banned = bannedUntil > nowMs;
      if (banned) suspendedUsers += 1;

      allUsersMap.set(u.id, {
        id: u.id,
        fullName:
          prof?.full_name ||
          (typeof u.user_metadata?.full_name === "string" ? u.user_metadata.full_name : null) ||
          u.email ||
          "Unnamed account",
        email: u.email ?? null,
        school: prof?.school ?? (u.user_metadata?.school as string | undefined) ?? null,
        role,
        createdAt: u.created_at || prof?.created_at || new Date().toISOString(),
        activated: activatedUserIds.has(u.id),
        banned,
      });
    }

    for (const prof of profiles) {
      if (!allUsersMap.has(prof.id)) {
        const rList = roleMap.get(prof.id) ?? [];
        const isAdmin = isMarginalAdmin({ userId: prof.id });
        allUsersMap.set(prof.id, {
          id: prof.id,
          fullName: prof.full_name || "Unnamed account",
          email: null,
          school: prof.school ?? null,
          role: isAdmin ? "admin" : rList.includes("teacher") ? "teacher" : "student",
          createdAt: prof.created_at,
          activated: activatedUserIds.has(prof.id),
          banned: false,
        });
      }
    }

    const allUsers = Array.from(allUsersMap.values());
    const totalUsers = allUsers.length;
    const totalStudents = allUsers.filter((u) => u.role === "student").length;
    const totalTeachers = allUsers.filter((u) => u.role === "teacher").length;

    // 3. Build 90-day Daily Series (New Users per Day + Daily Usage)
    const DAYS_WINDOW = 90;
    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);

    const dayBuckets = new Map<string, DailyGrowthPoint & { activeUserSet: Set<string> }>();
    const orderedKeys: string[] = [];
    for (let i = DAYS_WINDOW - 1; i >= 0; i -= 1) {
      const dt = new Date(todayUtc.getTime() - i * DAY_MS);
      const key = dt.toISOString().slice(0, 10);
      orderedKeys.push(key);
      dayBuckets.set(key, {
        date: key,
        label: formatDayLabel(key),
        newUsers: 0,
        newStudents: 0,
        newTeachers: 0,
        cumulativeUsers: 0,
        essays: 0,
        mcqs: 0,
        liveSessions: 0,
        aiCalls: 0,
        activeUsers: 0,
        users: [],
        activeUserSet: new Set<string>(),
      });
    }

    const windowStartKey = orderedKeys[0]!;
    let usersBeforeWindow = 0;

    for (const u of allUsers) {
      const k = toDayKey(u.createdAt);
      if (!k) continue;
      if (k < windowStartKey) {
        usersBeforeWindow += 1;
      } else {
        const bucket = dayBuckets.get(k);
        if (bucket) {
          bucket.newUsers += 1;
          if (u.role === "teacher") bucket.newTeachers += 1;
          else if (u.role === "student") bucket.newStudents += 1;
          bucket.users.push(u);
        }
      }
    }

    // Add daily activity counts into buckets
    for (const row of essaysRows) {
      const k = toDayKey(row.created_at);
      const b = k ? dayBuckets.get(k) : undefined;
      if (b) {
        b.essays += 1;
        if (row.user_id) b.activeUserSet.add(row.user_id);
      }
    }
    for (const row of [...mcqAttemptsRows, ...mcqPdfRows]) {
      const k = toDayKey(row.created_at);
      const b = k ? dayBuckets.get(k) : undefined;
      if (b) {
        b.mcqs += 1;
        if (row.user_id) b.activeUserSet.add(row.user_id);
      }
    }
    for (const row of liveSessionsRows) {
      const k = toDayKey(row.created_at);
      const b = k ? dayBuckets.get(k) : undefined;
      if (b) {
        b.liveSessions += 1;
        if (row.user_id) b.activeUserSet.add(row.user_id);
      }
    }
    for (const row of aiUsageRows) {
      if (row.feature && IGNORED_SYSTEM_AI_FEATURES.has(row.feature)) continue;
      const k = toDayKey(row.created_at);
      const b = k ? dayBuckets.get(k) : undefined;
      if (b) {
        b.aiCalls += 1;
        if (row.user_id) b.activeUserSet.add(row.user_id);
      }
    }

    let runningCumulative = usersBeforeWindow;
    let peakDay: { date: string; label: string; count: number } | null = null;
    const dailySeries: DailyGrowthPoint[] = orderedKeys.map((key) => {
      const b = dayBuckets.get(key)!;
      runningCumulative += b.newUsers;
      b.cumulativeUsers = runningCumulative;
      b.activeUsers = b.activeUserSet.size;
      b.users.sort((a, c) => new Date(c.createdAt).getTime() - new Date(a.createdAt).getTime());
      if (b.newUsers > 0 && (!peakDay || b.newUsers > peakDay.count)) {
        peakDay = { date: b.date, label: b.label, count: b.newUsers };
      }
      const { activeUserSet: _, ...clean } = b;
      return clean;
    });

    const todayBucket = dailySeries[dailySeries.length - 1];
    const yesterdayBucket = dailySeries[dailySeries.length - 2];
    const newToday = todayBucket?.newUsers ?? 0;
    const newYesterday = yesterdayBucket?.newUsers ?? 0;
    const dayOverDayPct =
      newYesterday > 0
        ? Math.round(((newToday - newYesterday) / newYesterday) * 100)
        : newToday > 0
          ? 100
          : null;
    const newLast7d = dailySeries.slice(-7).reduce((s, d) => s + d.newUsers, 0);
    const newLast30d = dailySeries.slice(-30).reduce((s, d) => s + d.newUsers, 0);

    // 4. Online presence by route
    const onlinePresence = presenceRows.filter(
      (p) => p.last_seen_at && new Date(p.last_seen_at).getTime() >= onlineCutoff,
    );

    // 5. Build Feature Detection Telemetry across ALL canonical + auto-detected features
    type MutableFeatureAcc = {
      meta: PlatformFeatureMeta;
      isControllable: boolean;
      autoDetected?: boolean;
      dbEvents: number;
      dbEvents24h: number;
      dbEvents7d: number;
      uniqueUsers: Set<string>;
      onlineNow: number;
      aiCalls: number;
      aiOkCalls: number;
      aiFailedCalls: number;
      aiEvents24h: number;
      aiEvents7d: number;
      totalTokens: number;
      estCostInr: number;
      totalLatencyMs: number;
      lastUsedAt: string | null;
    };

    const accMap = new Map<string, MutableFeatureAcc>();
    for (const meta of PLATFORM_FEATURES) {
      accMap.set(meta.id, {
        meta,
        isControllable: true,
        dbEvents: 0,
        dbEvents24h: 0,
        dbEvents7d: 0,
        uniqueUsers: new Set<string>(),
        onlineNow: 0,
        aiCalls: 0,
        aiOkCalls: 0,
        aiFailedCalls: 0,
        aiEvents24h: 0,
        aiEvents7d: 0,
        totalTokens: 0,
        estCostInr: 0,
        totalLatencyMs: 0,
        lastUsedAt: null,
      });
    }

    const recordDbRow = (featureId: string, userId: string | null | undefined, createdAt?: string | null) => {
      const acc = accMap.get(featureId);
      if (!acc) return;
      acc.dbEvents += 1;
      if (userId) acc.uniqueUsers.add(userId);
      if (createdAt) {
        const ts = new Date(createdAt).getTime();
        if (ts >= cutoff24h) acc.dbEvents24h += 1;
        if (ts >= cutoff7d) acc.dbEvents7d += 1;
        if (!acc.lastUsedAt || createdAt > acc.lastUsedAt) acc.lastUsedAt = createdAt;
      }
    };

    for (const r of essaysRows) recordDbRow("grade", r.user_id, r.created_at);
    for (const r of mcqAttemptsRows) recordDbRow("mcq", r.user_id, r.created_at);
    for (const r of mcqPdfRows) recordDbRow("mcq", r.user_id, r.created_at);
    for (const r of liveSessionsRows) recordDbRow("live_examiner", r.user_id, r.created_at);
    for (const r of diagramsRows) recordDbRow("diagrams", r.user_id, r.created_at);
    for (const r of defSubmissionsRows) recordDbRow("definitions", r.user_id, r.created_at);
    for (const r of classroomsRows) recordDbRow("classes", r.teacher_id, r.created_at);
    for (const r of classroomMembersRows) recordDbRow("classes", r.student_id, null);
    for (const r of classroomSubmissionsRows) recordDbRow("classes", r.student_id, r.created_at);
    for (const r of examinerSessionsRows) recordDbRow("examiner", r.created_by, r.created_at);
    for (const r of examinerScriptsRows) recordDbRow("examiner", null, r.created_at);

    // Seed baseline content counts for library/catalog features
    if (definitionsCount > 0) {
      const acc = accMap.get("definitions")!;
      acc.dbEvents = Math.max(acc.dbEvents, definitionsCount);
    }
    if (bankMcqCount + bankEssayCount > 0) {
      const acc = accMap.get("question_bank")!;
      acc.dbEvents = Math.max(acc.dbEvents, bankMcqCount + bankEssayCount);
    }
    if (knowledgeDocsCount > 0) {
      const acc = accMap.get("knowledge")!;
      acc.dbEvents = Math.max(acc.dbEvents, knowledgeDocsCount);
    }

    // Match online users to features by route prefix
    for (const p of onlinePresence) {
      const path = p.current_path || "";
      for (const f of PLATFORM_FEATURES) {
        if (f.id === "ocr") continue; // shares /grade prefix
        if (path === f.routePrefix || path.startsWith(`${f.routePrefix}/`) || (f.id === "mcq" && path.startsWith("/mcq-live"))) {
          const acc = accMap.get(f.id);
          if (acc) acc.onlineNow += 1;
        }
      }
    }

    // Match EVERY ai_usage_log row to canonical feature OR dynamically auto-detect new features!
    for (const row of aiUsageRows) {
      const rawFeature = (row.feature || "").trim();
      if (!rawFeature || IGNORED_SYSTEM_AI_FEATURES.has(rawFeature)) continue;

      let matchedId: string | null = null;
      for (const f of PLATFORM_FEATURES) {
        if (f.aiPrefixes.some((prefix) => rawFeature === prefix || rawFeature.startsWith(prefix))) {
          matchedId = f.id;
          break;
        }
      }

      if (!matchedId) {
        // Dynamically auto-detect any uncatalogued feature!
        const dynamicId = `detected:${rawFeature}`;
        if (!accMap.has(dynamicId)) {
          const prettyName = rawFeature
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
          accMap.set(dynamicId, {
            meta: {
              id: dynamicId,
              name: prettyName,
              shortLabel: prettyName,
              description: `Auto-detected AI telemetry feature key: "${rawFeature}"`,
              category: "detected",
              routePrefix: "",
              appSettingKey: "",
              aiPrefixes: [rawFeature],
            },
            isControllable: false,
            autoDetected: true,
            dbEvents: 0,
            dbEvents24h: 0,
            dbEvents7d: 0,
            uniqueUsers: new Set<string>(),
            onlineNow: 0,
            aiCalls: 0,
            aiOkCalls: 0,
            aiFailedCalls: 0,
            aiEvents24h: 0,
            aiEvents7d: 0,
            totalTokens: 0,
            estCostInr: 0,
            totalLatencyMs: 0,
            lastUsedAt: null,
          });
        }
        matchedId = dynamicId;
      }

      const acc = accMap.get(matchedId)!;
      const pTokens = row.prompt_tokens ?? 0;
      const cTokens = row.completion_tokens ?? 0;
      acc.aiCalls += 1;
      if (row.ok !== false) acc.aiOkCalls += 1;
      else acc.aiFailedCalls += 1;
      acc.totalTokens += pTokens + cTokens;
      acc.estCostInr += estimateCostInr(row.model || "", pTokens, cTokens);
      acc.totalLatencyMs += row.latency_ms ?? 0;
      if (row.user_id) acc.uniqueUsers.add(row.user_id);

      if (row.created_at) {
        const ts = new Date(row.created_at).getTime();
        if (ts >= cutoff24h) acc.aiEvents24h += 1;
        if (ts >= cutoff7d) acc.aiEvents7d += 1;
        if (!acc.lastUsedAt || row.created_at > acc.lastUsedAt) acc.lastUsedAt = row.created_at;
      }
    }

    const features: DetectedFeatureTelemetry[] = Array.from(accMap.values())
      .map((acc) => {
        const enabled = acc.isControllable
          ? (controls.featureFlags[acc.meta.id] ?? true)
          : true;
        // Total events uses max(dbEvents, aiCalls) for features where both are recorded, or sum where distinct
        const totalEvents = acc.dbEvents > 0 ? Math.max(acc.dbEvents, acc.aiCalls) : acc.aiCalls;
        const events24h = acc.dbEvents24h > 0 ? Math.max(acc.dbEvents24h, acc.aiEvents24h) : acc.aiEvents24h;
        const events7d = acc.dbEvents7d > 0 ? Math.max(acc.dbEvents7d, acc.aiEvents7d) : acc.aiEvents7d;
        const uniqueUsers = acc.uniqueUsers.size;
        const adoptionPct = totalUsers > 0 ? Math.min(100, Math.round((uniqueUsers / totalUsers) * 100)) : 0;
        const aiSuccessRate = acc.aiCalls > 0 ? Math.round((acc.aiOkCalls / acc.aiCalls) * 100) : 100;
        const avgLatencyMs = acc.aiCalls > 0 ? Math.round(acc.totalLatencyMs / acc.aiCalls) : 0;
        const status: "active" | "idle" | "disabled" = !enabled
          ? "disabled"
          : events7d > 0 || acc.onlineNow > 0 || totalEvents > 0
            ? "active"
            : "idle";

        return {
          id: acc.meta.id,
          name: acc.meta.name,
          shortLabel: acc.meta.shortLabel,
          description: acc.meta.description,
          category: acc.meta.category,
          routePrefix: acc.meta.routePrefix,
          isControllable: acc.isControllable,
          enabled,
          totalEvents,
          events24h,
          events7d,
          uniqueUsers,
          adoptionPct,
          onlineNow: acc.onlineNow,
          aiCalls: acc.aiCalls,
          aiOkCalls: acc.aiOkCalls,
          aiFailedCalls: acc.aiFailedCalls,
          aiSuccessRate,
          totalTokens: acc.totalTokens,
          estCostInr: acc.estCostInr,
          avgLatencyMs,
          lastUsedAt: acc.lastUsedAt,
          status,
          autoDetected: acc.autoDetected,
        };
      })
      .sort((a, b) => b.totalEvents - a.totalEvents || b.aiCalls - a.aiCalls);

    const activatedUsers = allUsers.filter((u) => u.activated).length;
    const activationRatePct = totalUsers > 0 ? Math.round((activatedUsers / totalUsers) * 100) : 0;

    return {
      generatedAt: new Date().toISOString(),
      growthSummary: {
        totalUsers,
        totalStudents,
        totalTeachers,
        suspendedUsers,
        newToday,
        newYesterday,
        dayOverDayPct,
        newLast7d,
        newLast30d,
        avgPerDay7d: Number((newLast7d / 7).toFixed(1)),
        avgPerDay30d: Number((newLast30d / 30).toFixed(1)),
        peakDay,
        activatedUsers,
        activationRatePct,
        onlineNow: onlinePresence.length,
      },
      dailySeries,
      features,
      controls,
      detectedFeatureCount: features.length,
      activeFeatureCount: features.filter((f) => f.status === "active").length,
    };
  });
