"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Laptop,
  LogOut,
  Menu,
  Moon,
  Plus,
  Radio,
  Sun,
  X,
} from "lucide-react";
import { TripReflowLogo } from "@/components/branding/tripreflow-logo";
import { useTheme } from "@/components/shared/theme-provider";
import { Button } from "@/components/ui/button";
import {
  DASHBOARD_SIDEBAR_GROUPS,
  MOBILE_BOTTOM_NAV_ITEMS,
  type WorkspaceSectionId,
} from "@/config/dashboard-nav";
import { cn } from "@/lib/utils";

const SIDEBAR_COLLAPSED_KEY = "tripreflow-sidebar-collapsed";

export interface DashboardShellProps {
  mode: "authenticated" | "guest";
  userDisplayName: string;
  userEmail: string;
  homeCity?: string;
  unreadNotificationsCount?: number;
  contextualStatusLabel?: string;
  /** Used in `/demo` guest mode so visitors can explore every sidebar view without hitting login */
  activeGuestSection?: WorkspaceSectionId;
  onSelectGuestSection?: (section: WorkspaceSectionId) => void;
  headerBanner?: React.ReactNode;
  children: React.ReactNode;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "TR";
  if (parts.length === 1) return (parts[0]?.slice(0, 2) ?? "TR").toUpperCase();
  return `${parts[0]?.[0] ?? "T"}${parts[parts.length - 1]?.[0] ?? "R"}`.toUpperCase();
}

export function DashboardShell({
  mode,
  userDisplayName,
  userEmail,
  homeCity,
  unreadNotificationsCount = 0,
  contextualStatusLabel,
  activeGuestSection,
  onSelectGuestSection,
  headerBanner,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const cycleTheme = () => {
    const order: ("light" | "dark" | "system")[] = ["light", "dark", "system"];
    const idx = order.indexOf(theme);
    const next = order[(idx + 1) % order.length] ?? "light";
    setTheme(next);
  };

  const isItemActive = (id: WorkspaceSectionId, href: string): boolean => {
    if (mode === "guest" && activeGuestSection) {
      return activeGuestSection === id;
    }
    return pathname === href || Boolean(pathname?.startsWith(`${href}/`));
  };

  const handleLogout = async () => {
    if (mode === "guest") {
      router.push("/");
      return;
    }
    setIsLoggingOut(true);
    try {
      const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "x-csrf-token": csrfData.csrfToken ?? "",
        },
      });
    } catch {
      // Proceed to redirect regardless
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  const logoVariant = resolvedTheme === "dark" ? "dark" : "light";
  const initials = getInitials(userDisplayName);

  const renderNavAction = (
    item: {
      id: WorkspaceSectionId;
      label: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: string;
    },
    isSidebarCollapsed: boolean,
    onDone?: () => void
  ) => {
    const Icon = item.icon;
    const active = isItemActive(item.id, item.href);
    const showUnreadDot =
      item.id === "notifications" && unreadNotificationsCount > 0;

    const sharedClassName = cn(
      "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
      isSidebarCollapsed && "justify-center px-2",
      active
        ? "bg-primary text-primary-foreground shadow-subtle font-semibold"
        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
    );

    const inner = (
      <>
        <span className="relative shrink-0">
          <Icon className="h-4 w-4" />
          {showUnreadDot && isSidebarCollapsed && (
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-brand-teal" />
          )}
        </span>

        {!isSidebarCollapsed && (
          <>
            <span className="flex-1 whitespace-nowrap text-left">{item.label}</span>
            {showUnreadDot ? (
              <span
                className={cn(
                  "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-primary/15 text-primary"
                )}
              >
                {unreadNotificationsCount}
              </span>
            ) : item.badge ? (
              <span
                className={cn(
                  "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                {item.badge}
              </span>
            ) : null}
          </>
        )}

        {/* Accessible Hover/Focus Tooltip when Sidebar is Collapsed */}
        {isSidebarCollapsed && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full ml-3 z-50 whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground opacity-0 shadow-elevated transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            {item.label}
          </span>
        )}
      </>
    );

    if (mode === "guest" && onSelectGuestSection) {
      return (
        <button
          key={item.id}
          type="button"
          aria-current={active ? "page" : undefined}
          onClick={() => {
            onSelectGuestSection(item.id);
            onDone?.();
          }}
          className={sharedClassName}
        >
          {inner}
        </button>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={onDone}
        className={sharedClassName}
      >
        {inner}
      </Link>
    );
  };

  return (
    <div className="min-h-screen flex bg-secondary/35 text-foreground">
      {/* DESKTOP COLLAPSIBLE LEFT SIDEBAR */}
      <aside
        aria-label="Workspace navigation"
        className={cn(
          "hidden lg:flex flex-col shrink-0 border-r border-border bg-card transition-[width] duration-200 sticky top-0 h-screen z-30",
          collapsed ? "w-[4.5rem]" : "w-[17rem]"
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-border px-4",
            collapsed ? "justify-center px-2" : "justify-between"
          )}
        >
          <Link
            href={mode === "guest" ? "/demo" : "/dashboard"}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <TripReflowLogo
              variant={logoVariant}
              layout={collapsed ? "symbol" : "horizontal"}
              size="sm"
            />
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-border py-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Grouped Navigation Items */}
        <nav
          className={cn(
            "flex-1 space-y-4 py-4 px-3",
            collapsed ? "overflow-visible" : "overflow-y-auto"
          )}
        >
          {DASHBOARD_SIDEBAR_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-1">
              {!collapsed && (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                  {group.groupLabel}
                </p>
              )}
              {group.items.map((item) => renderNavAction(item, collapsed))}
            </div>
          ))}
        </nav>

        {/* User Profile & Logout Footer */}
        <div className="border-t border-border p-3 space-y-2">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl bg-secondary/60 p-2",
              collapsed && "justify-center"
            )}
          >
            <div
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-midnight text-xs font-semibold text-white dark:bg-primary dark:text-primary-foreground"
            >
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">
                  {userDisplayName}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {mode === "guest" ? "Isolated Guest Demo" : userEmail}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className={cn(
              "group relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              collapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span>{mode === "guest" ? "Exit Guest Demo" : "Logout"}</span>
            )}
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-full ml-3 z-50 whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground opacity-0 shadow-elevated transition-opacity group-hover:opacity-100"
              >
                {mode === "guest" ? "Exit Guest Demo" : "Logout"}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* MOBILE DRAWER OVERLAY */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-card border-r border-border h-full shadow-elevated">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <TripReflowLogo variant={logoVariant} size="sm" />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              {DASHBOARD_SIDEBAR_GROUPS.map((group) => (
                <div key={group.groupLabel} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {group.groupLabel}
                  </p>
                  {group.items.map((item) =>
                    renderNavAction(item, false, () => setMobileDrawerOpen(false))
                  )}
                </div>
              ))}
            </nav>

            <div className="border-t border-border p-3 space-y-2">
              <div className="flex items-center gap-2.5 rounded-xl bg-secondary/60 p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-midnight text-xs font-semibold text-white">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">
                    {userDisplayName}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {mode === "guest" ? "Isolated Guest Demo" : userEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
                <span>{mode === "guest" ? "Exit Guest Demo" : "Logout"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN WORKSPACE COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {/* TOP NAVIGATION BAR */}
        <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-xl border border-border p-2 text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="lg:hidden">
                <TripReflowLogo variant={logoVariant} size="sm" />
              </div>

              {/* Contextual Journey / Mode Pill */}
              <div className="hidden md:inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-3 py-1 text-xs text-muted-foreground max-w-md truncate">
                <Radio className="h-3.5 w-3.5 text-brand-teal shrink-0" />
                <span className="truncate">
                  {contextualStatusLabel ??
                    (mode === "guest"
                      ? "Demo Workspace • Sample data isolated from real accounts"
                      : homeCity
                        ? `Home hub: ${homeCity} • Connected Corridor Monitor`
                        : "Connected Corridor Monitor")}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Theme Cycle Control */}
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={`Appearance: ${theme}. Click to switch theme`}
                title={`Theme: ${theme}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {theme === "dark" ? (
                  <Moon className="h-3.5 w-3.5 text-brand-teal" />
                ) : theme === "system" ? (
                  <Laptop className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span className="hidden sm:inline capitalize">{theme}</span>
              </button>

              {/* Notifications Shortcut */}
              {mode === "guest" && onSelectGuestSection ? (
                <button
                  type="button"
                  onClick={() => onSelectGuestSection("notifications")}
                  aria-label="View notifications"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-royal px-1 text-[10px] font-bold text-white">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>
              ) : (
                <Link
                  href="/notifications"
                  aria-label="View notifications"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-royal px-1 text-[10px] font-bold text-white">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Primary Plan Journey Button */}
              {mode === "guest" && onSelectGuestSection ? (
                <Button
                  size="sm"
                  onClick={() => onSelectGuestSection("plan")}
                  className="hidden sm:inline-flex"
                >
                  <Plus className="h-4 w-4" />
                  Plan Journey
                </Button>
              ) : (
                <Button size="sm" asChild className="hidden sm:inline-flex">
                  <Link href="/plan">
                    <Plus className="h-4 w-4" />
                    Plan Journey
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {headerBanner && (
            <div className="border-t border-border bg-secondary/50 px-4 py-2 sm:px-6 lg:px-8">
              {headerBanner}
            </div>
          )}
        </header>

        {/* WORKSPACE MAIN CONTENT */}
        <main
          id="main-content"
          className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto"
        >
          {children}
        </main>

        {/* MOBILE TOUCH BOTTOM NAVIGATION */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur lg:hidden"
        >
          <div className="grid grid-cols-5 h-16">
            {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item.id, item.href);

              if (mode === "guest" && onSelectGuestSection) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectGuestSection(item.id)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                      active ? "text-primary font-semibold" : "text-muted-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate max-w-[64px]">{item.label}</span>
                  </button>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary font-semibold" : "text-muted-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate max-w-[64px]">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
