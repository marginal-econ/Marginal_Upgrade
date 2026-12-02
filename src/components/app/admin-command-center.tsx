import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Ban,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Flame,
  Gauge,
  Layers,
  Loader2,
  Megaphone,
  PauseCircle,
  Power,
  Radar,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  adminGetSettings,
  adminSetSettings,
  type AiGatewayMode,
} from "@/lib/admin.functions";
import {
  adminGetGrowthAndFeatureTelemetry,
  adminSetUserSuspension,
  adminUpdatePlatformControls,
  DEFAULT_MAINTENANCE,
  PLATFORM_FEATURES,
  type AnnouncementTone,
  type DetectedFeatureTelemetry,
  type FeatureCategory,
  type UpdatePlatformControlsInput,
} from "@/lib/platform-controls";
import { timeAgo } from "@/components/app/admin-access";
import { cn } from "@/lib/utils";

const CATEGORY_META: Record<FeatureCategory, { label: string; color: string }> = {
  core_exam: {
    label: "Core Exam",
    color: "border-primary/40 bg-primary/10 text-primary",
  },
  ai_tools: {
    label: "AI Tools",
    color: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  curriculum: {
    label: "Curriculum",
    color: "border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  },
  community: {
    label: "Community",
    color: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  teacher: {
    label: "Teacher",
    color: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  },
  detected: {
    label: "Auto-Detected",
    color: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
};

export function AdminCommandCenter({
  initialSubTab = "growth",
  onTextUser,
}: {
  initialSubTab?: "growth" | "features" | "controls";
  onTextUser?: (userId: string) => void;
}) {
  const queryClient = useQueryClient();
  const fetchTelemetry = useServerFn(adminGetGrowthAndFeatureTelemetry);
  const fetchSettings = useServerFn(adminGetSettings);
  const saveSettings = useServerFn(adminSetSettings);
  const updateControls = useServerFn(adminUpdatePlatformControls);
  const setSuspension = useServerFn(adminSetUserSuspension);

  const [subTab, setSubTab] = useState<"growth" | "features" | "controls">(initialSubTab);
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30 | 90>(30);
  const [chartMode, setChartMode] = useState<"signups" | "cumulative" | "usage">("signups");
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [hideZeroDays, setHideZeroDays] = useState(true);

  const [featureSearch, setFeatureSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | FeatureCategory>("all");

  // Controls form state
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerMessage, setBannerMessage] = useState("");
  const [bannerTone, setBannerTone] = useState<AnnouncementTone>("info");
  const [bannerCtaLabel, setBannerCtaLabel] = useState("");
  const [bannerCtaHref, setBannerCtaHref] = useState("");
  const [maintTitle, setMaintTitle] = useState(DEFAULT_MAINTENANCE.title);
  const [maintMessage, setMaintMessage] = useState(DEFAULT_MAINTENANCE.message);
  const [controlsInitialized, setControlsInitialized] = useState(false);

  const telemetryQuery = useQuery({
    queryKey: ["admin-growth-feature-telemetry"],
    queryFn: () => fetchTelemetry(),
    refetchInterval: 30_000,
  });

  const settingsQuery = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => fetchSettings(),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (telemetryQuery.data?.controls && !controlsInitialized) {
      const c = telemetryQuery.data.controls;
      setBannerEnabled(c.announcement.enabled);
      setBannerTitle(c.announcement.title);
      setBannerMessage(c.announcement.message);
      setBannerTone(c.announcement.tone);
      setBannerCtaLabel(c.announcement.ctaLabel);
      setBannerCtaHref(c.announcement.ctaHref);
      setMaintTitle(c.maintenance.title || DEFAULT_MAINTENANCE.title);
      setMaintMessage(c.maintenance.message || DEFAULT_MAINTENANCE.message);
      setControlsInitialized(true);
    }
  }, [telemetryQuery.data, controlsInitialized]);

  const controlsMutation = useMutation({
    mutationFn: (payload: UpdatePlatformControlsInput) =>
      updateControls({ data: payload }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-growth-feature-telemetry"] }),
        queryClient.invalidateQueries({ queryKey: ["public-platform-controls"] }),
      ]);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const aiSettingsMutation = useMutation({
    mutationFn: (vars: { aiEnabled?: boolean; aiMode?: AiGatewayMode; aiBackupOnly?: boolean }) =>
      saveSettings({ data: vars }),
    onSuccess: (res) => {
      queryClient.setQueryData(["admin-settings"], res);
      toast.success("AI gateway control updated.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const suspendMutation = useMutation({
    mutationFn: (vars: { userId: string; suspended: boolean }) =>
      setSuspension({ data: vars }),
    onSuccess: async (res) => {
      toast.success(res.suspended ? "Account suspended." : "Account restored.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-growth-feature-telemetry"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
      ]);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const data = telemetryQuery.data;

  const slicedDaily = useMemo(() => {
    if (!data?.dailySeries) return [];
    return data.dailySeries.slice(-rangeDays);
  }, [data?.dailySeries, rangeDays]);

  const tableDays = useMemo(() => {
    const rev = [...slicedDaily].reverse();
    return hideZeroDays ? rev.filter((d) => d.newUsers > 0 || d.essays > 0 || d.mcqs > 0 || d.aiCalls > 0) : rev;
  }, [slicedDaily, hideZeroDays]);

  const filteredFeatures = useMemo(() => {
    if (!data?.features) return [];
    const q = featureSearch.trim().toLowerCase();
    return data.features.filter((f) => {
      if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.routePrefix.toLowerCase().includes(q)
      );
    });
  }, [data?.features, featureSearch, categoryFilter]);

  const topChartFeatures = useMemo(() => {
    if (!data?.features) return [];
    return [...data.features]
      .sort((a, b) => b.totalEvents - a.totalEvents)
      .slice(0, 10)
      .map((f) => ({
        name: f.shortLabel,
        total: f.totalEvents,
        last7d: f.events7d,
        users: f.uniqueUsers,
      }));
  }, [data?.features]);

  const handleToggleFeature = (feature: DetectedFeatureTelemetry, nextEnabled: boolean) => {
    controlsMutation.mutate(
      { featureFlags: { [feature.id]: nextEnabled } },
      {
        onSuccess: () => {
          toast.success(
            nextEnabled
              ? `${feature.name} is now LIVE for all users.`
              : `${feature.name} has been PAUSED platform-wide.`,
          );
        },
      },
    );
  };

  const handleEnableAllFeatures = () => {
    const allOn: Record<string, boolean> = {};
    for (const f of PLATFORM_FEATURES) allOn[f.id] = true;
    controlsMutation.mutate(
      { featureFlags: allOn },
      {
        onSuccess: () => toast.success("All platform features enabled."),
      },
    );
  };

  const handleSaveAnnouncement = (forceEnabled?: boolean) => {
    const nextEnabled = forceEnabled !== undefined ? forceEnabled : bannerEnabled;
    if (nextEnabled && !bannerMessage.trim() && !bannerTitle.trim()) {
      toast.error("Add a banner title or message before publishing.");
      return;
    }
    controlsMutation.mutate(
      {
        announcement: {
          enabled: nextEnabled,
          title: bannerTitle.trim(),
          message: bannerMessage.trim(),
          tone: bannerTone,
          ctaLabel: bannerCtaLabel.trim(),
          ctaHref: bannerCtaHref.trim(),
        },
      },
      {
        onSuccess: () => {
          setBannerEnabled(nextEnabled);
          toast.success(
            nextEnabled
              ? "Global announcement banner is now LIVE across Marginal."
              : "Announcement banner cleared.",
          );
        },
      },
    );
  };

  const handleExportCsv = () => {
    if (!slicedDaily.length) return;
    const header = [
      "Date",
      "New Users",
      "New Students",
      "New Teachers",
      "Cumulative Users",
      "Essays Graded",
      "MCQ Attempts",
      "Live Examiner Sessions",
      "AI Calls",
      "Active Users",
    ];
    const rows = slicedDaily.map((d) => [
      d.date,
      d.newUsers,
      d.newStudents,
      d.newTeachers,
      d.cumulativeUsers,
      d.essays,
      d.mcqs,
      d.liveSessions,
      d.aiCalls,
      d.activeUsers,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marginal-daily-growth-${rangeDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rangeDays}-day growth CSV.`);
  };

  if (telemetryQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  if (telemetryQuery.isError || !data) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center space-y-3">
        <AlertTriangle className="mx-auto size-8 text-destructive" />
        <p className="text-sm font-semibold text-destructive">Failed to load Growth &amp; Feature Telemetry</p>
        <p className="text-xs text-muted-foreground">
          {(telemetryQuery.error as Error)?.message || "Unexpected error"}
        </p>
        <Button size="sm" variant="outline" onClick={() => telemetryQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const g = data.growthSummary;
  const ctrl = data.controls;
  const aiSettings = settingsQuery.data;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ── Top Live Status Banner ── */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-indigo-500/5 to-card p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Radar className="size-4" />
              </span>
              <h2 className="text-lg font-bold tracking-tight sm:text-xl">
                Growth, All-Feature Radar &amp; Live Command Controls
              </h2>
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
                {data.detectedFeatureCount} FEATURES DETECTED
              </Badge>
              {ctrl.maintenance.enabled && (
                <Badge variant="destructive" className="font-mono text-[10px] animate-pulse">
                  MAINTENANCE MODE ON
                </Badge>
              )}
              {ctrl.announcement.enabled && (
                <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-mono text-[10px]">
                  BANNER LIVE
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground max-w-3xl">
              Track daily new signups, inspect usage across every feature on Marginal (including auto-detected AI endpoints), and toggle features, maintenance mode, or announcements in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportCsv}
              className="h-8 text-xs gap-1.5"
            >
              <Download className="size-3.5" />
              Export Growth CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => telemetryQuery.refetch()}
              disabled={telemetryQuery.isFetching}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={cn("size-3.5", telemetryQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* ── 6 Hero KPI Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* New Today */}
        <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-card to-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>New Today</span>
            <UserPlus className="size-3.5 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums">{g.newToday}</span>
            {g.dayOverDayPct !== null && (
              <span
                className={cn(
                  "inline-flex items-center text-[11px] font-semibold",
                  g.dayOverDayPct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500",
                )}
              >
                {g.dayOverDayPct >= 0 ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )}
                {Math.abs(g.dayOverDayPct)}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Yesterday: <strong className="text-foreground">{g.newYesterday}</strong>
          </p>
        </div>

        {/* Last 7 Days */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>New (7d)</span>
            <TrendingUp className="size-3.5 text-primary" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{g.newLast7d}</div>
          <p className="text-[11px] text-muted-foreground">
            Avg <strong className="text-foreground">{g.avgPerDay7d}</strong> / day
          </p>
        </div>

        {/* Last 30 Days */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>New (30d)</span>
            <Calendar className="size-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{g.newLast30d}</div>
          <p className="text-[11px] text-muted-foreground">
            Avg <strong className="text-foreground">{g.avgPerDay30d}</strong> / day
          </p>
        </div>

        {/* Peak Signup Day */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Peak Day</span>
            <Flame className="size-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{g.peakDay?.count ?? 0}</div>
          <p className="text-[11px] text-muted-foreground truncate">
            {g.peakDay ? g.peakDay.label : "No signups yet"}
          </p>
        </div>

        {/* Activation Rate */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Activated</span>
            <UserCheck className="size-3.5 text-cyan-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{g.activationRatePct}%</div>
          <p className="text-[11px] text-muted-foreground">
            {g.activatedUsers} / {g.totalUsers} used ≥1 tool
          </p>
        </div>

        {/* Active Features */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Features</span>
            <Layers className="size-3.5 text-purple-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {data.activeFeatureCount}
            <span className="text-sm font-normal text-muted-foreground">/{data.detectedFeatureCount}</span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {g.onlineNow} online now
          </p>
        </div>
      </div>

      {/* ── Main 3-Tab Switcher ── */}
      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as typeof subTab)} className="space-y-5">
        <TabsList className="grid grid-cols-3 w-full max-w-2xl h-auto p-1 bg-muted/60 rounded-xl border border-border/70">
          <TabsTrigger value="growth" className="py-2 text-xs font-semibold gap-1.5 cursor-pointer">
            <TrendingUp className="size-3.5 text-emerald-500" />
            <span>New Users / Day</span>
          </TabsTrigger>
          <TabsTrigger value="features" className="py-2 text-xs font-semibold gap-1.5 cursor-pointer">
            <Radar className="size-3.5 text-primary" />
            <span>All Features ({data.detectedFeatureCount})</span>
          </TabsTrigger>
          <TabsTrigger value="controls" className="py-2 text-xs font-semibold gap-1.5 cursor-pointer">
            <Sliders className="size-3.5 text-amber-500" />
            <span>Power Controls</span>
          </TabsTrigger>
        </TabsList>

        {/* ================================================================
            TAB 1: DAILY NEW USERS & GROWTH
        ================================================================ */}
        <TabsContent value="growth" className="space-y-5">
          {/* Chart Panel */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <BarChart3 className="size-4 text-emerald-500" />
                  {chartMode === "signups"
                    ? `New Users Per Day (Last ${rangeDays} Days)`
                    : chartMode === "cumulative"
                      ? `Cumulative User Growth (Last ${rangeDays} Days)`
                      : `Daily Platform Usage & Active Users (Last ${rangeDays} Days)`}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  UTC daily buckets across students, teachers, essays, MCQs, and AI calls.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Chart Mode Switcher */}
                <div className="inline-flex rounded-lg bg-muted/60 p-0.5 border border-border text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setChartMode("signups")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                      chartMode === "signups" ? "bg-background text-foreground shadow-2xs" : "text-muted-foreground",
                    )}
                  >
                    New Users
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("cumulative")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                      chartMode === "cumulative" ? "bg-background text-foreground shadow-2xs" : "text-muted-foreground",
                    )}
                  >
                    Cumulative
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("usage")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                      chartMode === "usage" ? "bg-background text-foreground shadow-2xs" : "text-muted-foreground",
                    )}
                  >
                    Daily Usage
                  </button>
                </div>

                {/* Window Selector */}
                <div className="inline-flex rounded-lg bg-muted/60 p-0.5 border border-border text-[11px] font-semibold">
                  {([7, 14, 30, 90] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRangeDays(d)}
                      className={cn(
                        "px-2 py-1 rounded-md transition-colors cursor-pointer",
                        rangeDays === d ? "bg-primary text-primary-foreground shadow-2xs" : "text-muted-foreground",
                      )}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === "signups" ? (
                  <ComposedChart data={slicedDaily} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="newStudents" name="New Students" stackId="a" fill="#10b981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="newTeachers" name="New Teachers" stackId="a" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                    <Line
                      type="monotone"
                      dataKey="activeUsers"
                      name="Daily Active Users"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={false}
                    />
                  </ComposedChart>
                ) : chartMode === "cumulative" ? (
                  <ComposedChart data={slicedDaily} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Area
                      type="monotone"
                      dataKey="cumulativeUsers"
                      name="Total Registered Users"
                      stroke="#6366f1"
                      fill="#6366f1"
                      fillOpacity={0.2}
                      strokeWidth={2.5}
                    />
                  </ComposedChart>
                ) : (
                  <ComposedChart data={slicedDaily} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="essays" name="Essays Graded" fill="#6366f1" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="mcqs" name="MCQ Attempts" fill="#06b6d4" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="liveSessions" name="Live Examiner" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                    <Line type="monotone" dataKey="aiCalls" name="Total AI Calls" stroke="#10b981" strokeWidth={2} dot={false} />
                  </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Daily Signups & Activity Breakdown Table */}
          <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border bg-card/60">
              <div>
                <h3 className="text-sm font-semibold">Day-by-Day New Users &amp; Usage Log</h3>
                <p className="text-[11px] text-muted-foreground">
                  Click any day with signups to inspect exactly who joined and whether they activated.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Label htmlFor="hide-zero-days" className="text-xs text-muted-foreground cursor-pointer">
                  Hide quiet days
                </Label>
                <Switch
                  id="hide-zero-days"
                  checked={hideZeroDays}
                  onCheckedChange={setHideZeroDays}
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Date (UTC)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">New Users</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Students / Tch</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Total Users</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Active Users</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Essays</th>
                    <th className="px-3 py-2.5 text-right font-semibold">MCQs</th>
                    <th className="px-4 py-2.5 text-right font-semibold">AI Calls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {tableDays.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                        No signup or usage activity in this date window.
                      </td>
                    </tr>
                  ) : (
                    tableDays.map((day) => {
                      const isExpanded = expandedDay === day.date;
                      const canExpand = day.users.length > 0;
                      return (
                        <tr key={day.date} className="group">
                          <td colSpan={8} className="p-0">
                            <div
                              onClick={() => canExpand && setExpandedDay(isExpanded ? null : day.date)}
                              className={cn(
                                "grid grid-cols-8 items-center transition-colors",
                                canExpand ? "cursor-pointer hover:bg-muted/40" : "opacity-75",
                                isExpanded && "bg-primary/5",
                              )}
                            >
                              <div className="px-4 py-2.5 font-medium flex items-center gap-1.5">
                                {canExpand ? (
                                  isExpanded ? (
                                    <ChevronDown className="size-3.5 text-primary shrink-0" />
                                  ) : (
                                    <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                                  )
                                ) : (
                                  <span className="size-3.5 inline-block" />
                                )}
                                <span>{day.label}</span>
                                <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
                                  {day.date}
                                </span>
                              </div>
                              <div className="px-3 py-2.5 text-right tabular-nums">
                                {day.newUsers > 0 ? (
                                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-mono text-[11px]">
                                    +{day.newUsers}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">0</span>
                                )}
                              </div>
                              <div className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                                {day.newStudents} / {day.newTeachers}
                              </div>
                              <div className="px-3 py-2.5 text-right tabular-nums font-medium">
                                {day.cumulativeUsers}
                              </div>
                              <div className="px-3 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                                {day.activeUsers}
                              </div>
                              <div className="px-3 py-2.5 text-right tabular-nums">{day.essays}</div>
                              <div className="px-3 py-2.5 text-right tabular-nums">{day.mcqs}</div>
                              <div className="px-4 py-2.5 text-right tabular-nums font-mono text-muted-foreground">
                                {day.aiCalls}
                              </div>
                            </div>

                            {isExpanded && day.users.length > 0 && (
                              <div className="bg-muted/25 border-t border-border/60 px-6 py-3 space-y-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                  {day.users.length} Account{day.users.length === 1 ? "" : "s"} Created on {day.date}
                                </p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                  {day.users.map((u) => (
                                    <div
                                      key={u.id}
                                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-semibold truncate">{u.fullName}</span>
                                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 uppercase">
                                            {u.role}
                                          </Badge>
                                          {u.activated ? (
                                            <Badge className="text-[9px] px-1.5 py-0 h-4 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                              Activated
                                            </Badge>
                                          ) : (
                                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">
                                              Not yet active
                                            </Badge>
                                          )}
                                          {u.banned && (
                                            <Badge variant="destructive" className="text-[9px] px-1.5 py-0 h-4">
                                              Suspended
                                            </Badge>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground truncate">
                                          {u.email || "No email"} {u.school ? `· ${u.school}` : ""}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {onTextUser && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-[11px]"
                                            onClick={() => onTextUser(u.id)}
                                          >
                                            <Send className="size-3" />
                                          </Button>
                                        )}
                                        {u.role !== "admin" && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            disabled={suspendMutation.isPending}
                                            className={cn(
                                              "h-7 px-2 text-[11px]",
                                              u.banned
                                                ? "text-emerald-600 hover:text-emerald-700"
                                                : "text-destructive hover:text-destructive",
                                            )}
                                            onClick={() =>
                                              suspendMutation.mutate({
                                                userId: u.id,
                                                suspended: !u.banned,
                                              })
                                            }
                                            title={u.banned ? "Restore account" : "Suspend account"}
                                          >
                                            <Ban className="size-3" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ================================================================
            TAB 2: ALL-FEATURE DETECTION & USAGE RADAR
        ================================================================ */}
        <TabsContent value="features" className="space-y-5">
          {/* Feature Usage Comparison Bar Chart */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Activity className="size-4 text-primary" />
                Top Platform Features by Usage Volume
              </h3>
              <p className="text-xs text-muted-foreground">
                Detects every canonical Marginal module plus any dynamically logged AI feature key.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topChartFeatures} layout="vertical" margin={{ top: 4, right: 20, left: 20, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis type="number" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="total" name="All-Time Events" fill="#6366f1" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="last7d" name="Last 7 Days" fill="#10b981" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={featureSearch}
                onChange={(e) => setFeatureSearch(e.target.value)}
                placeholder="Search features, routes, or AI keys..."
                className="pl-8 h-9 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "core_exam", "ai_tools", "curriculum", "community", "teacher", "detected"] as const).map(
                (cat) => (
                  <Button
                    key={cat}
                    type="button"
                    size="sm"
                    variant={categoryFilter === cat ? "default" : "outline"}
                    onClick={() => setCategoryFilter(cat)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    {cat === "all" ? `All (${data.features.length})` : CATEGORY_META[cat].label}
                  </Button>
                ),
              )}
            </div>
          </div>

          {/* Complete Feature Detection Matrix */}
          <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/70 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Feature</th>
                    <th className="px-3 py-3 text-right font-semibold">Online</th>
                    <th className="px-3 py-3 text-right font-semibold">Total Usage</th>
                    <th className="px-3 py-3 text-right font-semibold">24h / 7d</th>
                    <th className="px-3 py-3 text-left font-semibold">Adoption</th>
                    <th className="px-3 py-3 text-right font-semibold">AI Calls / Cost</th>
                    <th className="px-3 py-3 text-right font-semibold">Last Used</th>
                    <th className="px-4 py-3 text-right font-semibold">Live Switch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredFeatures.map((f) => {
                    const cat = CATEGORY_META[f.category];
                    return (
                      <tr key={f.id} className={cn("hover:bg-muted/30 transition-colors", !f.enabled && "bg-destructive/5")}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">{f.name}</span>
                            <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0 h-4", cat.color)}>
                              {cat.label}
                            </Badge>
                            {f.routePrefix && (
                              <span className="text-[10px] font-mono text-muted-foreground">
                                {f.routePrefix}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                            {f.description}
                          </p>
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums">
                          {f.onlineNow > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              {f.onlineNow}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums font-bold">
                          {f.totalEvents.toLocaleString()}
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          <span className={cn(f.events24h > 0 ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                            {f.events24h}
                          </span>
                          <span className="text-muted-foreground"> / {f.events7d}</span>
                        </td>

                        <td className="px-3 py-3 min-w-[120px]">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-medium tabular-nums">{f.uniqueUsers} users</span>
                            <span className="text-muted-foreground tabular-nums">{f.adoptionPct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${f.adoptionPct}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          {f.aiCalls > 0 ? (
                            <div>
                              <span className="font-medium">{f.aiCalls}</span>
                              <span className="text-muted-foreground"> · ₹{f.estCostInr.toFixed(1)}</span>
                              <div className="text-[10px] text-muted-foreground">
                                {f.aiSuccessRate}% ok · {f.avgLatencyMs}ms
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3 text-right text-[11px] text-muted-foreground whitespace-nowrap">
                          {f.lastUsedAt ? timeAgo(f.lastUsedAt) : "never"}
                        </td>

                        <td className="px-4 py-3 text-right">
                          {f.isControllable ? (
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={cn(
                                  "text-[10px] font-semibold uppercase",
                                  f.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
                                )}
                              >
                                {f.enabled ? "Live" : "Paused"}
                              </span>
                              <Switch
                                checked={f.enabled}
                                disabled={controlsMutation.isPending}
                                onCheckedChange={(checked) => handleToggleFeature(f, checked)}
                              />
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              Telemetry
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ================================================================
            TAB 3: POWERFUL ADMIN CONTROLS
        ================================================================ */}
        <TabsContent value="controls" className="space-y-6">
          {/* 1. Master Kill-Switches & Platform State */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Maintenance Mode Card */}
            <div
              className={cn(
                "rounded-xl border p-5 space-y-4 transition-colors",
                ctrl.maintenance.enabled
                  ? "border-destructive/50 bg-destructive/5"
                  : "border-border bg-card",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Wrench className={cn("size-4", ctrl.maintenance.enabled ? "text-destructive" : "text-amber-500")} />
                    Maintenance Mode (Global Lock)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Instantly locks all non-admin accounts behind a maintenance screen while Marginal Admin retains full access.
                  </p>
                </div>
                <Switch
                  checked={ctrl.maintenance.enabled}
                  disabled={controlsMutation.isPending}
                  onCheckedChange={(checked) =>
                    controlsMutation.mutate(
                      {
                        maintenance: {
                          enabled: checked,
                          title: maintTitle,
                          message: maintMessage,
                        },
                      },
                      {
                        onSuccess: () =>
                          toast.warning(
                            checked
                              ? "Maintenance Mode ENABLED — students & teachers see the maintenance screen."
                              : "Maintenance Mode DISABLED — platform is live again.",
                          ),
                      },
                    )
                  }
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <div className="space-y-1">
                  <Label className="text-xs">Maintenance Headline</Label>
                  <Input
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Maintenance Notice</Label>
                  <Textarea
                    value={maintMessage}
                    onChange={(e) => setMaintMessage(e.target.value)}
                    rows={2}
                    className="text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={controlsMutation.isPending}
                  onClick={() =>
                    controlsMutation.mutate(
                      {
                        maintenance: {
                          enabled: ctrl.maintenance.enabled,
                          title: maintTitle,
                          message: maintMessage,
                        },
                      },
                      { onSuccess: () => toast.success("Maintenance notice saved.") },
                    )
                  }
                  className="h-7 text-xs"
                >
                  Save Maintenance Copy
                </Button>
              </div>
            </div>

            {/* AI & Signup Master Switches */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Power className="size-4 text-primary" />
                  Master Platform Switches
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Instant global controls for AI grading, Gemini fallback, and new account signups.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <Zap className="size-3.5 text-emerald-500" /> AI Engine Master Switch
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Pause all AI calls site-wide in an emergency.
                    </p>
                  </div>
                  <Switch
                    checked={aiSettings?.aiEnabled ?? true}
                    disabled={!aiSettings || aiSettingsMutation.isPending}
                    onCheckedChange={(checked) => aiSettingsMutation.mutate({ aiEnabled: checked })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <Cpu className="size-3.5 text-amber-500" /> Gemini Bypass (Backup Providers Only)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Route 100% of traffic to Groq / OpenRouter / Mistral.
                    </p>
                  </div>
                  <Switch
                    checked={aiSettings?.aiBackupOnly ?? false}
                    disabled={!aiSettings || aiSettingsMutation.isPending}
                    onCheckedChange={(checked) => aiSettingsMutation.mutate({ aiBackupOnly: checked })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="size-3.5 text-rose-500" /> Pause New Account Signups
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Flag to halt new registrations during high-load exams.
                    </p>
                  </div>
                  <Switch
                    checked={ctrl.signupsPaused}
                    disabled={controlsMutation.isPending}
                    onCheckedChange={(checked) =>
                      controlsMutation.mutate(
                        { signupsPaused: checked },
                        {
                          onSuccess: () =>
                            toast.success(checked ? "New signups paused." : "New signups resumed."),
                        },
                      )
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <Gauge className="size-3.5 text-primary" /> AI Cost / Quality Mode
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Switch between Max Quality, Balanced, or Economy.
                    </p>
                  </div>
                  <Select
                    value={aiSettings?.aiMode ?? "max"}
                    disabled={!aiSettings || aiSettingsMutation.isPending}
                    onValueChange={(v) => aiSettingsMutation.mutate({ aiMode: v as AiGatewayMode })}
                  >
                    <SelectTrigger className="w-36 h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="max">Max quality</SelectItem>
                      <SelectItem value="balanced">Balanced</SelectItem>
                      <SelectItem value="economy">Max savings</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Global Announcement Banner Studio */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Megaphone className="size-4 text-primary" />
                  Global Announcement Banner Studio
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Broadcast a live top banner to every signed-in student and teacher across Marginal immediately.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ctrl.announcement.enabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={controlsMutation.isPending}
                    onClick={() => handleSaveAnnouncement(false)}
                    className="h-8 text-xs text-destructive border-destructive/40"
                  >
                    <PauseCircle className="size-3.5 mr-1" />
                    Take Down Banner
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={controlsMutation.isPending}
                  onClick={() => handleSaveAnnouncement(true)}
                  className="h-8 text-xs"
                >
                  {controlsMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin mr-1" />
                  ) : (
                    <Megaphone className="size-3.5 mr-1" />
                  )}
                  Publish Live Banner
                </Button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Banner Title</Label>
                <Input
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="e.g. Oct/Nov 2026 Past Papers Live!"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Banner Tone</Label>
                <Select value={bannerTone} onValueChange={(v) => setBannerTone(v as AnnouncementTone)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info (Indigo / Blue)</SelectItem>
                    <SelectItem value="success">Success (Emerald)</SelectItem>
                    <SelectItem value="warning">Warning (Amber)</SelectItem>
                    <SelectItem value="urgent">Urgent (Rose / Red)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">CTA Label (optional)</Label>
                  <Input
                    value={bannerCtaLabel}
                    onChange={(e) => setBannerCtaLabel(e.target.value)}
                    placeholder="Try Now"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">CTA Path (optional)</Label>
                  <Input
                    value={bannerCtaHref}
                    onChange={(e) => setBannerCtaHref(e.target.value)}
                    placeholder="/mcq"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Message</Label>
              <Input
                value={bannerMessage}
                onChange={(e) => setBannerMessage(e.target.value)}
                placeholder="Write a concise announcement that every student will see..."
                className="h-9 text-xs"
              />
            </div>

            {/* Live Preview */}
            {(bannerTitle.trim() || bannerMessage.trim()) && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Live Preview
                </span>
                <div
                  className={cn(
                    "rounded-lg border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2",
                    bannerTone === "info" && "border-primary/40 bg-primary/10 text-foreground",
                    bannerTone === "success" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200",
                    bannerTone === "warning" && "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-200",
                    bannerTone === "urgent" && "border-rose-500/50 bg-rose-500/15 text-rose-950 dark:text-rose-200",
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Megaphone className="size-3.5 shrink-0" />
                    <span className="font-semibold">{bannerTitle}</span>
                    {bannerTitle && bannerMessage && <span className="opacity-50">·</span>}
                    <span className="opacity-90">{bannerMessage}</span>
                  </div>
                  {bannerCtaLabel && (
                    <Badge variant="secondary" className="text-[10px] font-semibold">
                      {bannerCtaLabel} →
                    </Badge>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Per-Feature Live Kill-Switches Grid */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  Per-Feature Live Kill-Switches ({PLATFORM_FEATURES.length} Modules)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Instantly enable or pause individual features for students &amp; teachers. Marginal Admin always bypasses pauses.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={controlsMutation.isPending}
                onClick={handleEnableAllFeatures}
                className="h-8 text-xs gap-1.5"
              >
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Enable All Features
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.features
                .filter((f) => f.isControllable)
                .map((f) => (
                  <div
                    key={f.id}
                    className={cn(
                      "rounded-lg border p-3.5 flex items-start justify-between gap-3 transition-colors",
                      f.enabled
                        ? "border-border/80 bg-background/60"
                        : "border-destructive/40 bg-destructive/5",
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{f.name}</span>
                        {f.onlineNow > 0 && (
                          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                            ({f.onlineNow} live)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        {f.description}
                      </p>
                      <div className="text-[10px] font-mono text-muted-foreground pt-0.5">
                        {f.totalEvents.toLocaleString()} events · {f.uniqueUsers} users
                      </div>
                    </div>
                    <Switch
                      checked={f.enabled}
                      disabled={controlsMutation.isPending}
                      onCheckedChange={(checked) => handleToggleFeature(f, checked)}
                    />
                  </div>
                ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
