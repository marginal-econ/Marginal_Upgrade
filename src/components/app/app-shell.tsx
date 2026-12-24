import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  ClipboardCheck,
  Dumbbell,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquarePlus,
  PenLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import * as React from "react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { CommandPalette } from "@/components/app/command-palette";
import { LockedFeatureModal, type LockedFeatureType } from "@/components/app/locked-feature-modal";
import {
  StudentMessagesDialog,
  playMessageNotificationChime,
} from "@/components/app/student-messages-dialog";
import { SubjectSwitcher } from "@/components/app/subject-switcher";
import { UserAvatar } from "@/components/app/user-avatar";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";
import { ThemeToggle } from "@/components/marketing/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePresenceHeartbeat } from "@/hooks/use-presence";
import { supabase } from "@/integrations/backend/client";
import type { NavigationLayout } from "@/lib/account.functions";
import { getUnreadMessageCount } from "@/lib/messages.functions";
import type { UserSubscriptionDetails } from "@/lib/usage-limits";
import { cn } from "@/lib/utils";

export type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  staffOnly?: boolean;
  adminOnly?: boolean;
  requiresPaid?: boolean;
  requiresHigherTier?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  collapsible?: boolean;
  adminOnly?: boolean;
  staffOnly?: boolean;
  isExperimental?: boolean;
  items: NavItem[];
};

export const NAVIGATION_LAYOUT_STORAGE_KEY = "marginal.navigationLayout";

export function getPlatformNavLayout(): NavigationLayout {
  return "topbar";
}

export function setPlatformNavLayout(layout: NavigationLayout) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NAVIGATION_LAYOUT_STORAGE_KEY, layout);
  } catch {
    /* ignore */
  }
}

export function LayoutSwitcherButton(_props: {
  navLayout?: NavigationLayout;
  onChange?: (layout: NavigationLayout) => void;
  className?: string;
}) {
  return null;
}

const PRIMARY_NAV: Array<{
  to: string;
  label: string;
  icon: typeof Home;
  matchPrefixes: string[];
}> = [
  { to: "/dashboard", label: "Home", icon: Home, matchPrefixes: ["/dashboard"] },
  {
    to: "/learn",
    label: "Learn",
    icon: BookOpen,
    matchPrefixes: [
      "/learn",
      "/notes",
      "/flashcards",
      "/onboarding",
      "/plan",
      "/definitions",
      "/diagrams",
      "/diagram-lab",
      "/examples",
      "/command-words",
      "/response-structure",
      "/chat",
    ],
  },
  {
    to: "/practice",
    label: "Practice",
    icon: Dumbbell,
    matchPrefixes: ["/practice", "/mcq-live", "/mcq", "/question-bank", "/quiz"],
  },
  {
    to: "/grade",
    label: "Grade",
    icon: PenLine,
    matchPrefixes: ["/grade", "/live-examiner", "/data-response", "/full-paper", "/essay"],
  },
  {
    to: "/review",
    label: "Review",
    icon: ClipboardCheck,
    matchPrefixes: ["/review", "/showcase"],
  },
];

export function AppShell({
  children,
  role,
  name,
  school,
  avatarUrl,
  userId,
  subscription,
}: {
  children: ReactNode;
  role: "student" | "teacher" | "admin";
  name: string | null;
  school?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  birthday?: string | null;
  userId: string;
  subscription?: UserSubscriptionDetails;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  usePresenceHeartbeat(pathname, userId);

  const [commandOpen, setCommandOpen] = useState(false);
  const [lockedModalType, setLockedModalType] = useState<LockedFeatureType>(null);
  const [inExamSession, setInExamSession] = useState(false);

  useEffect(() => {
    const syncExamState = () => {
      setInExamSession(
        typeof document !== "undefined" &&
          (document.body.dataset.inExamSession === "true" ||
            document.body.hasAttribute("data-in-exam-session")),
      );
    };
    syncExamState();
    window.addEventListener("marginal-exam-state", syncExamState);
    return () => window.removeEventListener("marginal-exam-state", syncExamState);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName) &&
        !(e.target as HTMLElement)?.isContentEditable
      ) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isTeacherUser = role === "teacher" || Boolean(subscription?.isTeacher);
  const isUserAdmin = role === "admin" || Boolean(subscription?.isAdmin);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: isTeacherUser ? "/teacher-auth" : "/auth", replace: true });
  };

  const getUnreadFn = useServerFn(getUnreadMessageCount);
  const unreadMsgQuery = useQuery({
    queryKey: ["student-unread-count"],
    queryFn: () => getUnreadFn(),
    refetchInterval: 10_000,
  });
  const unreadMsgCount = unreadMsgQuery.data?.unreadCount ?? 0;

  const prevAdminCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isUserAdmin) return;
    if (prevAdminCountRef.current === null) {
      prevAdminCountRef.current = unreadMsgCount;
      return;
    }
    if (unreadMsgCount > prevAdminCountRef.current) {
      playMessageNotificationChime();
      toast.info("New message from student", {
        action: {
          label: "View",
          onClick: () => navigate({ to: "/admin", search: { tab: "messages" } }),
        },
      });
    }
    prevAdminCountRef.current = unreadMsgCount;
  }, [unreadMsgCount, isUserAdmin, navigate]);

  const candidateInitials = useMemo(() => {
    if (!name) return "M";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
    return (name[0] ?? "M").toUpperCase();
  }, [name]);

  const isNavActive = (prefixes: string[]) =>
    prefixes.some((p) => (p === "/dashboard" ? pathname === "/dashboard" : pathname === p || pathname.startsWith(`${p}/`)));

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {!inExamSession && (
        <header className="sticky top-0 z-40 h-14 border-b border-border/60 bg-background/85 backdrop-blur-md">
          <div className="mx-auto h-full max-w-6xl px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Left: Minimal Brand + Subject Switcher */}
            <div className="flex items-center gap-3 min-w-0">
              <Link
                to="/dashboard"
                className="flex items-center gap-2 shrink-0 text-sm font-semibold tracking-tight text-foreground hover:opacity-80 transition-opacity"
              >
                <img
                  src="/marginal-m-icon-clean.png"
                  alt=""
                  aria-hidden="true"
                  className="size-6 object-contain"
                />
                <span className="hidden sm:inline">Marginal</span>
              </Link>
              <span className="text-border hidden sm:inline">/</span>
              <SubjectSwitcher />
            </div>

            {/* Center: 5 Quiet Primary Tabs (Desktop) */}
            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1">
              {PRIMARY_NAV.map((item) => {
                const active = isNavActive(item.matchPrefixes);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                      active
                        ? "bg-muted text-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Minimal Utility Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border/60 bg-card/50 hover:bg-muted/60 text-xs text-muted-foreground transition-colors cursor-pointer"
                title="Quick search (Ctrl+K)"
              >
                <Search className="size-3.5" />
                <kbd className="hidden lg:inline font-mono text-[10px] opacity-70">⌘K</kbd>
              </button>

              <ThemeToggle className="size-8 shrink-0" />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative flex items-center gap-2 h-8 pl-1 pr-2 rounded-full border border-border/60 bg-card/50 hover:bg-muted/60 transition-colors cursor-pointer"
                    aria-label="Account menu"
                  >
                    <UserAvatar
                      avatarUrl={avatarUrl}
                      name={name}
                      fallbackInitials={candidateInitials}
                      className="size-6"
                      shape="circle"
                    />
                    {unreadMsgCount > 0 && (
                      <span className="size-2 rounded-full bg-rose-500" />
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 p-1.5 rounded-xl">
                  <DropdownMenuLabel className="px-2 py-1.5">
                    <div className="text-xs font-semibold truncate">{name || "Student"}</div>
                    {school && (
                      <div className="text-[11px] font-normal text-muted-foreground truncate">
                        {school}
                      </div>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/classes" className="flex items-center gap-2 text-xs cursor-pointer">
                      <UsersRound className="size-3.5" />
                      <span>{role === "student" ? "Classrooms" : "My Classes"}</span>
                    </Link>
                  </DropdownMenuItem>
                  {isUserAdmin ? (
                    <DropdownMenuItem asChild>
                      <Link
                        to="/admin"
                        search={{ tab: "messages" }}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <Send className="size-3.5" />
                        <span>Messages ({unreadMsgCount})</span>
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    <StudentMessagesDialog
                      trigger={
                        <button
                          type="button"
                          className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-sm hover:bg-muted text-left cursor-pointer"
                        >
                          <Send className="size-3.5" />
                          <span>Messages</span>
                        </button>
                      }
                    />
                  )}
                  <FeedbackDialog
                    trigger={
                      <button
                        type="button"
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-sm hover:bg-muted text-left cursor-pointer"
                      >
                        <MessageSquarePlus className="size-3.5" />
                        <span>Send Feedback</span>
                      </button>
                    }
                  />
                  <DropdownMenuItem asChild>
                    <Link to="/settings" className="flex items-center gap-2 text-xs cursor-pointer">
                      <Settings className="size-3.5" />
                      <span>Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  {isUserAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link to="/admin" className="flex items-center gap-2 text-xs cursor-pointer">
                          <ShieldCheck className="size-3.5 text-primary" />
                          <span>Admin Console</span>
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={signOut}
                    className="flex items-center gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
                  >
                    <LogOut className="size-3.5" />
                    <span>Sign Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>
      )}

      <main className={cn("flex-1 min-w-0", !inExamSession && "pb-16 md:pb-0")}>{children}</main>

      {/* Mobile Bottom Navigation (Clean 5-tab bar) */}
      {!inExamSession && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border/70 bg-background/95 backdrop-blur-md px-2 py-1.5 flex items-center justify-around pb-[calc(env(safe-area-inset-bottom,0px)+0.25rem)]"
        >
          {PRIMARY_NAV.map((item) => {
            const active = isNavActive(item.matchPrefixes);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-colors",
                  active ? "text-foreground font-semibold" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        role={role}
        isAdmin={isUserAdmin}
        onLayoutChange={() => {}}
        onSignOut={signOut}
      />

      <LockedFeatureModal
        open={lockedModalType !== null}
        onOpenChange={(open) => {
          if (!open) setLockedModalType(null);
        }}
        type={lockedModalType}
      />
    </div>
  );
}

export function PageHeader({
  title,
  description,
  subtitle,
  badge,
  action,
  maxWidthClassName = "max-w-5xl",
}: {
  title: string;
  description?: string;
  subtitle?: string;
  badge?: ReactNode;
  action?: ReactNode;
  backTo?: string;
  maxWidthClassName?: string;
}) {
  const effectiveDescription = description ?? subtitle;
  const effectiveAction = action ?? badge;

  return (
    <div className="border-b border-border/50 bg-background px-4 py-5 sm:px-6">
      <div
        className={cn(
          "mx-auto flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
          maxWidthClassName,
        )}
      >
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h1>
          {effectiveDescription ? (
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {effectiveDescription}
            </p>
          ) : null}
        </div>
        {effectiveAction ? <div className="shrink-0">{effectiveAction}</div> : null}
      </div>
    </div>
  );
}
